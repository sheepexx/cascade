import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabase, getSupabaseToken } from "../lib/supabase";
import type { CollabOp } from "../lib/ops";
import { CollabInbox, isOwnMessage, readSaveNotice, type SaveNotice } from "../lib/collabInbox";
import {
  aggregatePresencePeers,
  type PresencePeer,
  type TrackedPresence,
} from "../lib/collabPresence";
import { t } from "../lib/i18n/core";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

async function restBroadcast(
  projectId: string,
  event: string,
  payload: unknown,
): Promise<void> {
  if (!SUPABASE_URL || !projectId) return;
  const token = getSupabaseToken() ?? SUPABASE_ANON;
  const response = await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messages: [{ topic: `project:${projectId}`, event, payload, private: true }],
    }),
  });
  if (!response.ok) throw new Error(t("lib.broadcastFailed", { status: response.status }));
}

/**
 * Tells a map's collaborators about a save made after this window left the
 * map's channel, so they load it without waiting for their own next save.
 */
export function announceSave(projectId: string, saved: SaveNotice): Promise<void> {
  return restBroadcast(projectId, "doc.bump", {
    revision: saved.revision,
    mutationId: saved.mutationId,
    updatedBy: saved.updatedBy,
  });
}

export type Peer = PresencePeer;

export type CollabStatus = "idle" | "connecting" | "connected" | "error";

type PresenceFields = {
  activeDiffId?: string;
  playheadMs?: number;
  cursorTimeMs?: number;
  cursorColumn?: number;
};

export type AssetChange = {
  event: "INSERT" | "UPDATE" | "DELETE";
  filename: string | null;
  kind: "audio" | "bg" | null;
  sha256: string | null;
};

export type ProjectSyncChange = SaveNotice;

type Me = { id: string; username: string; avatar: string | null };

/** A changed difficulty is sent at once; any other change at most this often. */
const PRESENCE_SEND_MS = 800;
/**
 * The playhead alone moves all the time while the song plays. Peers draw it
 * on the whole song's overview, where a few seconds' step doesn't show, and
 * every send reaches every window on the map.
 */
const PLAYHEAD_SEND_MS = 2_500;
const LEAVE_GRACE_MS = 12_000;
/** Reconnects back off up to this, with jitter so windows don't retry together. */
const RECONNECT_MAX_MS = 60_000;

export function colorForId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return `hsl(${h} 70% 60%)`;
}

export function useCollab(opts: {
  projectId: string | null;
  enabled: boolean;
  invisible?: boolean;
  me: Me | null;
  onRemoteOp: (op: CollabOp) => void;
  onRefresh: (change?: ProjectSyncChange) => void;
  onAssetChange?: (change: AssetChange) => void;
  onPeerJoin?: (peer: Peer) => void;
  onPeerLeave?: (peer: Peer) => void;
  onNotice?: (notice: { text: string; avatar: string | null }) => void;
}) {
  const { projectId, enabled, me } = opts;
  const [status, setStatus] = useState<CollabStatus>("idle");
  const [peers, setPeers] = useState<Peer[]>([]);

  const onRemoteOpRef = useRef(opts.onRemoteOp);
  onRemoteOpRef.current = opts.onRemoteOp;
  const onRefreshRef = useRef(opts.onRefresh);
  onRefreshRef.current = opts.onRefresh;
  const onAssetChangeRef = useRef(opts.onAssetChange);
  onAssetChangeRef.current = opts.onAssetChange;
  const onPeerJoinRef = useRef(opts.onPeerJoin);
  onPeerJoinRef.current = opts.onPeerJoin;
  const onPeerLeaveRef = useRef(opts.onPeerLeave);
  onPeerLeaveRef.current = opts.onPeerLeave;
  const onNoticeRef = useRef(opts.onNotice);
  onNoticeRef.current = opts.onNotice;

  const channelRef = useRef<RealtimeChannel | null>(null);
  const statusRef = useRef<CollabStatus>("idle");
  const sessionIdRef = useRef(crypto.randomUUID());
  const invisibleRef = useRef(!!opts.invisible);
  const presenceRef = useRef<PresenceFields>({});
  const meRef = useRef<Me | null>(me);
  meRef.current = me;
  const peersRef = useRef<Map<string, Peer>>(new Map());
  const lastPresenceSendRef = useRef(0);
  /** The fields as last sent, so an unchanged playhead isn't sent again. */
  const lastSentPresenceRef = useRef<PresenceFields | null>(null);
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const sendQueueRef = useRef<Promise<void>>(Promise.resolve());
  const opSequenceRef = useRef(0);
  const inboxRef = useRef<CollabInbox | null>(null);
  inboxRef.current ??= new CollabInbox(sessionIdRef.current);

  const updateStatus = (next: CollabStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  /** Sends this window's presence as it stands now. */
  const pushPresence = (activeChannel: RealtimeChannel) => {
    const currentMe = meRef.current;
    if (!currentMe) return;
    lastPresenceSendRef.current = Date.now();
    lastSentPresenceRef.current = { ...presenceRef.current };
    void activeChannel.track({
      id: currentMe.id,
      username: currentMe.username,
      avatar: currentMe.avatar,
      color: colorForId(currentMe.id),
      sessionId: sessionIdRef.current,
      updatedAt: Date.now(),
      ...presenceRef.current,
    } satisfies TrackedPresence);
  };

  useEffect(() => {
    if (!enabled || !projectId || !me) {
      updateStatus("idle");
      setPeers([]);
      peersRef.current.clear();
      return;
    }

    updateStatus("connecting");
    inboxRef.current?.reset();
    peersRef.current.clear();
    lastSentPresenceRef.current = null;
    setPeers([]);

    let disposed = false;
    let channel: RealtimeChannel | null = null;
    let syncChannel: RealtimeChannel | null = null;
    let reconnectTimer: number | undefined;
    /** A reconnect that came due while the tab was hidden waits to be shown. */
    let reconnectWhenVisible = false;
    let attempt = 0;
    let presenceInitialized = false;
    const leaveTimers = new Map<string, number>();

    const publishPeers = () => setPeers([...peersRef.current.values()]);
    const clearLeaveTimer = (id: string) => {
      const timer = leaveTimers.get(id);
      if (timer !== undefined) window.clearTimeout(timer);
      leaveTimers.delete(id);
    };
    const scheduleLeave = (peer: Peer) => {
      if (leaveTimers.has(peer.id)) return;
      leaveTimers.set(
        peer.id,
        window.setTimeout(() => {
          leaveTimers.delete(peer.id);
          const current = peersRef.current.get(peer.id);
          if (!current || current !== peer) return;
          peersRef.current.delete(peer.id);
          publishPeers();
          onPeerLeaveRef.current?.(peer);
        }, LEAVE_GRACE_MS),
      );
    };

    const shouldTrack = () =>
      !disposed &&
      !invisibleRef.current &&
      document.visibilityState === "visible" &&
      statusRef.current === "connected";
    const trackPresence = () => {
      const activeChannel = channelRef.current;
      if (!activeChannel || !shouldTrack()) return;
      pushPresence(activeChannel);
    };
    const syncPresence = (ch: RealtimeChannel) => {
      const next = aggregatePresencePeers(ch.presenceState<TrackedPresence>(), me.id);
      const current = peersRef.current;

      for (const [id, peer] of next) {
        clearLeaveTimer(id);
        const isNew = !current.has(id);
        current.set(id, peer);
        if (presenceInitialized && isNew) onPeerJoinRef.current?.(peer);
      }
      for (const [id, peer] of current) {
        if (!next.has(id)) scheduleLeave(peer);
      }

      presenceInitialized = true;
      publishPeers();
    };

    let client: SupabaseClient | null = null;
    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== undefined || reconnectWhenVisible) return;
      const ceiling = Math.min(1000 * 2 ** attempt, RECONNECT_MAX_MS);
      const delay = ceiling / 2 + Math.random() * (ceiling / 2);
      attempt += 1;
      updateStatus(attempt >= 5 ? "error" : "connecting");
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        // Nobody is looking: try again once the tab is shown, which then
        // checks the saved revision and picks up anything missed.
        if (document.visibilityState === "hidden") {
          reconnectWhenVisible = true;
          return;
        }
        connect();
      }, delay);
    };

    const connect = () => {
      if (disposed) return;
      const supabase = client;
      if (!supabase) {
        // The client loads with the first session, and again on a retry if
        // that load failed.
        updateStatus("connecting");
        void getSupabase()
          .then((loaded) => {
            if (disposed) return;
            client = loaded;
            connect();
            connectDurableSync();
          })
          .catch(() => scheduleReconnect());
        return;
      }
      updateStatus("connecting");
      const ch = supabase.channel(`project:${projectId}`, {
        config: {
          private: true,
          broadcast: { self: false, ack: true },
          presence: { key: sessionIdRef.current },
        },
      });
      channel = ch;
      channelRef.current = ch;

      // Own messages are told apart by window, not account, so another tab
      // or device signed in to the same account still receives these.
      const own = (payload: unknown) =>
        isOwnMessage(payload, {
          clientId: sessionIdRef.current,
          userId: meRef.current?.id ?? null,
        });
      ch.on("broadcast", { event: "op" }, ({ payload }) => {
        const op = inboxRef.current?.accept(payload, meRef.current?.id ?? null);
        if (op) onRemoteOpRef.current(op);
      });
      // A collaborator's save, and the database's own notice of every save
      // (migration 0051). Both name the revision, so a window that already
      // has it loads nothing; this window's own saves are skipped by id.
      ch.on("broadcast", { event: "doc.bump" }, ({ payload }) => {
        if (own(payload)) return;
        onRefreshRef.current(readSaveNotice(payload));
      });
      ch.on("broadcast", { event: "doc.saved" }, ({ payload }) => {
        onRefreshRef.current(readSaveNotice(payload));
      });
      ch.on("broadcast", { event: "notice" }, ({ payload }) => {
        const p = payload as {
          text?: string;
          avatar?: string | null;
        };
        if (!p?.text || own(payload)) return;
        onNoticeRef.current?.({ text: p.text, avatar: p.avatar ?? null });
      });
      ch.on("presence", { event: "sync" }, () => syncPresence(ch));
      ch.subscribe((nextStatus, err) => {
        if (disposed || channel !== ch) return;
        if (nextStatus === "SUBSCRIBED") {
          attempt = 0;
          updateStatus("connected");
          trackPresence();
          // Anything saved while this window wasn't listening. Without a
          // revision this asks only for the current one before loading.
          onRefreshRef.current();
        } else if (
          nextStatus === "CHANNEL_ERROR" ||
          nextStatus === "TIMED_OUT" ||
          nextStatus === "CLOSED"
        ) {
          console.warn(
            `[collab] channel ${nextStatus} for project:${projectId} - reconnecting`,
            err ?? "",
          );
          channel = null;
          if (channelRef.current === ch) channelRef.current = null;
          void supabase.removeChannel(ch);
          scheduleReconnect();
        }
      });
    };

    const connectDurableSync = () => {
      const supabase = client;
      if (disposed || !supabase || syncChannel) return;
      // Saves are announced on the project channel (doc.bump and the
      // database's doc.saved) rather than through Postgres Changes on the
      // projects table, which would send every window the whole saved
      // chart after every save only for it to read the revision.
      const ch = supabase
        .channel(`project-sync:${projectId}`, {
          config: { private: true },
        })
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "project_assets",
            filter: `project_id=eq.${projectId}`,
          },
          (payload) => {
            const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as Record<
              string,
              unknown
            >;
            // Realtime can't filter deletions by map and sends them with only
            // the row's key: one names no file of this map, and a replaced
            // file arrives as its own insert anyway.
            if (payload.eventType === "DELETE" && typeof row.filename !== "string") return;
            const kind = row.kind === "audio" || row.kind === "bg" ? row.kind : null;
            onAssetChangeRef.current?.({
              event: payload.eventType,
              filename: typeof row.filename === "string" ? row.filename : null,
              kind,
              sha256: typeof row.sha256 === "string" ? row.sha256 : null,
            });
          },
        );
      syncChannel = ch;
      ch.subscribe((nextStatus, err) => {
        if (disposed || syncChannel !== ch) return;
        if (
          nextStatus === "CHANNEL_ERROR" ||
          nextStatus === "TIMED_OUT"
        ) {
          console.warn(
            `[collab] durable sync ${nextStatus} for project:${projectId}`,
            err ?? "",
          );
        }
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && reconnectWhenVisible) {
        reconnectWhenVisible = false;
        connect();
        return;
      }
      const activeChannel = channelRef.current;
      if (!activeChannel || statusRef.current !== "connected") return;
      if (document.visibilityState === "visible" && !invisibleRef.current) {
        trackPresence();
      } else {
        void activeChannel.untrack();
      }
    };

    connect();
    document.addEventListener("visibilitychange", onVisibilityChange);
    const activePeers = peersRef.current;

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      for (const timer of leaveTimers.values()) window.clearTimeout(timer);
      leaveTimers.clear();
      const activeChannel = channel;
      const activeSyncChannel = syncChannel;
      channel = null;
      syncChannel = null;
      channelRef.current = null;
      if (activeChannel) {
        void activeChannel.untrack();
        void client?.removeChannel(activeChannel);
      }
      if (activeSyncChannel) void client?.removeChannel(activeSyncChannel);
      activePeers.clear();
      updateStatus("idle");
      setPeers([]);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, enabled, me?.id]);

  useEffect(() => {
    const wasInvisible = invisibleRef.current;
    invisibleRef.current = !!opts.invisible;
    const activeChannel = channelRef.current;
    if (!activeChannel || statusRef.current !== "connected") return;
    if (opts.invisible && !wasInvisible) {
      void activeChannel.untrack();
    } else if (!opts.invisible && wasInvisible && document.visibilityState === "visible") {
      pushPresence(activeChannel);
    }
  }, [opts.invisible, projectId]);

  const sendBroadcast = (event: string, payload: unknown) => {
    if (!projectId) return;
    const targetProject = projectId;
    const deliver = async () => {
      const activeChannel = channelRef.current;
      if (
        activeChannel &&
        statusRef.current === "connected" &&
        projectIdRef.current === targetProject
      ) {
        try {
          const result = await activeChannel.send({
            type: "broadcast",
            event,
            payload,
          });
          if (result === "ok") return;
        } catch {
        }
      }
      await restBroadcast(targetProject, event, payload);
    };
    sendQueueRef.current = sendQueueRef.current
      .catch(() => {})
      .then(deliver)
      .catch((error) => {
        console.warn("[collab] broadcast delivery failed", error);
      });
  };
  const sendOp = (op: CollabOp) => {
    opSequenceRef.current += 1;
    sendBroadcast("op", {
      ...op,
      _from: meRef.current?.id,
      _opId: crypto.randomUUID(),
      _clientId: sessionIdRef.current,
      _seq: opSequenceRef.current,
    });
  };
  /** Tells collaborators a save went through, naming its revision. */
  const sendRefresh = (saved?: SaveNotice | null) => {
    sendBroadcast("doc.bump", {
      ...(saved?.revision != null
        ? { revision: saved.revision, mutationId: saved.mutationId, updatedBy: saved.updatedBy }
        : {}),
      _from: meRef.current?.id,
      _clientId: sessionIdRef.current,
    });
  };
  const sendNotice = (text: string) => {
    const currentMe = meRef.current;
    if (!currentMe) return;
    sendBroadcast("notice", {
      text,
      avatar: currentMe.avatar,
      _from: currentMe.id,
      _clientId: sessionIdRef.current,
    });
  };
  /**
   * Updates this window's presence. Only what changed since the last send
   * goes out: a paused playhead sends nothing, a playing one every few
   * seconds, and a difficulty switch at once. The caller's regular calls
   * carry the last value out once the wait is over.
   */
  const updatePresence = (fields: PresenceFields) => {
    presenceRef.current = { ...presenceRef.current, ...fields };
    const activeChannel = channelRef.current;
    if (
      !activeChannel ||
      !meRef.current ||
      invisibleRef.current ||
      document.visibilityState !== "visible" ||
      statusRef.current !== "connected"
    ) {
      return;
    }
    const now = presenceRef.current;
    const sent = lastSentPresenceRef.current ?? {};
    const diffChanged = now.activeDiffId !== sent.activeDiffId;
    const cursorChanged =
      now.cursorTimeMs !== sent.cursorTimeMs || now.cursorColumn !== sent.cursorColumn;
    const playheadChanged = now.playheadMs !== sent.playheadMs;
    if (!diffChanged && !cursorChanged && !playheadChanged) return;
    const wait = diffChanged ? 0 : cursorChanged ? PRESENCE_SEND_MS : PLAYHEAD_SEND_MS;
    if (Date.now() - lastPresenceSendRef.current < wait) return;
    pushPresence(activeChannel);
  };

  return { status, peers, sendOp, sendRefresh, updatePresence, sendNotice };
}
