import { useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import {
  aggregatePresencePeers,
  type PresencePeer,
  type TrackedPresence,
} from "../lib/collabPresence";
import { colorForId } from "./useCollab";
import {
  fetchOnlineRoster,
  isDemoRoster,
  type OnlineRosterUser,
} from "../lib/online";

export type OnlinePlayer = {
  id: string;
  username: string;
  avatar: string | null;
  color: string;
  osuId: number | null;
  online: boolean;
  status: string | null;
  lastSeen: number | null;
};

const PRESENCE_CHANNEL = "cascade:online";
/**
 * How often the status ("mapping X") is looked at. It is sent only when it
 * changed: presence stays on the channel for as long as the tab is joined,
 * and every send reaches every online player.
 */
const STATUS_CHECK_MS = 15_000;
/** Reconnects back off from the first to the last, with jitter. */
const RECONNECT_MIN_MS = 3_000;
const RECONNECT_MAX_MS = 60_000;

/**
 * Who is using the app right now. Every signed-in tab tracks itself on a
 * shared presence channel (avatar + username + what they are working on),
 * while everyone else simply reads the channel. The roster fetch fills in
 * "known but offline" players, which the menu's online list shows as
 * recently active.
 */
export function useOnlinePresence(
  getStatus?: () => string | null,
  hideStatus?: boolean,
): OnlinePlayer[] {
  const { user } = useAuth();
  const [peers, setPeers] = useState<PresencePeer[]>([]);
  const [roster, setRoster] = useState<OnlineRosterUser[]>([]);
  const sessionIdRef = useRef(crypto.randomUUID());
  const lastPayloadRef = useRef<TrackedPresence | null>(null);
  const userRef = useRef(user);
  userRef.current = user;
  const statusRef = useRef(getStatus);
  statusRef.current = getStatus;
  const hiddenRef = useRef(hideStatus ?? false);
  hiddenRef.current = hideStatus ?? false;

  const signedIn = Boolean(user);

  useEffect(() => {
    if (!signedIn) {
      setRoster([]);
      return;
    }
    let cancelled = false;
    void fetchOnlineRoster().then((rows) => {
      if (!cancelled) setRoster(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) {
      setPeers([]);
      return;
    }
    if (!import.meta.env.VITE_SUPABASE_URL) return;
    let disposed = false;
    let currentChannel: RealtimeChannel | null = null;
    let reconnectTimer: number | undefined;
    let reconnectAttempt = 0;
    /** A reconnect that came due while the tab was hidden waits to be shown. */
    let reconnectWhenVisible = false;

    const payload = (): TrackedPresence | null => {
      const me = userRef.current;
      if (!me || hiddenRef.current) return null;
      return {
        id: me.id,
        username: me.username,
        avatar: me.avatar_url,
        color: colorForId(me.id),
        osuId: me.osu_id,
        status: statusRef.current?.() ?? null,
        sessionId: sessionIdRef.current,
        updatedAt: Date.now(),
      };
    };

    const sync = (ch: RealtimeChannel) => {
      if (disposed || currentChannel !== ch) return;
      setPeers([
        ...aggregatePresencePeers(
          ch.presenceState<TrackedPresence>(),
          user?.id ?? "",
        ).values(),
      ]);
    };

    const track = (ch: RealtimeChannel, force = false) => {
      const p = payload();
      if (!p) return;
      if (!force && lastPayloadRef.current?.status === p.status) return;
      lastPayloadRef.current = p;
      void ch.track(p);
    };

    let client: SupabaseClient | null = null;
    const connect = () => {
      if (disposed) return;
      void getSupabase()
        .then((supabase) => {
          if (disposed) return;
          client = supabase;
          open(supabase);
        })
        .catch(() => {});
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== undefined || reconnectWhenVisible) return;
      const ceiling = Math.min(RECONNECT_MIN_MS * 2 ** reconnectAttempt, RECONNECT_MAX_MS);
      reconnectAttempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined;
        if (document.visibilityState === "hidden") {
          reconnectWhenVisible = true;
          return;
        }
        connect();
      }, ceiling / 2 + Math.random() * (ceiling / 2));
    };

    const open = (supabase: SupabaseClient) => {
      const ch = supabase.channel(PRESENCE_CHANNEL, {
        config: { presence: { key: sessionIdRef.current } },
      });
      currentChannel = ch;
      ch.on("presence", { event: "sync" }, () => sync(ch));
      ch.subscribe((status) => {
        if (disposed || currentChannel !== ch) return;
        if (status === "SUBSCRIBED") {
          reconnectAttempt = 0;
          track(ch, true);
          sync(ch);
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          if (currentChannel === ch) currentChannel = null;
          void supabase.removeChannel(ch);
          scheduleReconnect();
        }
      });
    };

    connect();

    const onVisibility = () => {
      if (document.visibilityState === "visible" && reconnectWhenVisible) {
        reconnectWhenVisible = false;
        connect();
        return;
      }
      const ch = currentChannel;
      if (!ch) return;
      if (document.visibilityState === "visible") track(ch, true);
      else {
        lastPayloadRef.current = null;
        void ch.untrack();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const heartbeat = window.setInterval(() => {
      const ch = currentChannel;
      if (ch && document.visibilityState === "visible") track(ch);
    }, STATUS_CHECK_MS);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(heartbeat);
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      const ch = currentChannel;
      currentChannel = null;
      if (ch) {
        void ch.untrack();
        void client?.removeChannel(ch);
      }
    };
  }, [signedIn, user?.id, hideStatus]);

  return useMemo(() => {
    if (!signedIn) return [];
    const selfId = user?.id;
    const onlineIds = new Set<string>();
    const out: OnlinePlayer[] = [];
    for (const p of peers) {
      if (p.id === selfId) continue;
      onlineIds.add(p.id);
      out.push({
        id: p.id,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        osuId: p.osuId ?? null,
        online: true,
        status: p.status ?? null,
        lastSeen: null,
      });
    }
    // In dev, when nobody is actually present and the roster is the demo set,
    // mark every third face "online" so both looks are visible at a glance.
    const demoPreview =
      import.meta.env.DEV && peers.length === 0 && isDemoRoster(roster);
    let rosterIndex = 0;
    for (const u of roster) {
      if (u.id === selfId || onlineIds.has(u.id)) continue;
      out.push({
        id: u.id,
        username: u.username,
        avatar: u.avatar_url,
        color: colorForId(u.id),
        osuId: u.osu_id,
        online: demoPreview && rosterIndex % 3 === 0,
        status: u.status ?? null,
        lastSeen: u.last_seen ?? null,
      });
      rosterIndex += 1;
    }
    return out;
  }, [signedIn, peers, roster, user?.id]);
}
