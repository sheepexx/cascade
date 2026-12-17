import type { AuthUser } from "../lib/auth";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import type { InviteNotice } from "../components/InviteNotifications";
import { listMyProjectsRich } from "../lib/cloud";
import type { InboxNotification } from "../lib/notifications";
import {
  dismissNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
} from "../lib/notifications";
import { subscribeSupabase } from "../lib/supabase";
import { playUiSound } from "../lib/uiSounds";

/**
 * Realtime keeps the inbox live, so coming back to the window reloads it
 * only when the last load is this old (a safety net for missed events).
 */
const INBOX_STALE_MS = 2 * 60 * 1000;
/** Several changes in a row (marking all read, a burst of messages) load once. */
const INBOX_RELOAD_DEBOUNCE_MS = 400;

const NOTIFICATION_KEYS = [
  "id",
  "recipient",
  "kind",
  "title",
  "body",
  "project_id",
  "actor",
  "actor_username",
  "actor_avatar_url",
  "action_url",
  "read_at",
  "created_at",
] as const satisfies readonly (keyof InboxNotification)[];

/** A changed row from Realtime, merged over the one the inbox shows. */
export function mergeNotificationRow(
  current: InboxNotification,
  row: Record<string, unknown>,
): InboxNotification {
  const next: Record<string, unknown> = { ...current };
  for (const key of NOTIFICATION_KEYS) {
    if (key in row) next[key] = row[key];
  }
  return next as InboxNotification;
}

const newestFirst = (a: InboxNotification, b: InboxNotification) =>
  a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;

/**
 * The signed-in user's notification inbox and the invite toasts that pop up
 * when someone shares a map with them, both kept live over Realtime.
 */
export function useNotificationInbox({
  authUser,
  authUserRef,
  cloudProjectIdRef,
  loadCloudProject,
  openInternal,
}: {
  authUser: AuthUser | null;
  authUserRef: MutableRefObject<AuthUser | null>;
  cloudProjectIdRef: MutableRefObject<string | null>;
  loadCloudProject: (id: string) => Promise<unknown>;
  /** Opens an in-app path (a profile, a conversation); false when it can't. */
  openInternal?: (path: string) => boolean;
}) {
  const [invites, setInvites] = useState<InviteNotice[]>([]);
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(
    null,
  );
  const inviteNoticeProjectsRef = useRef<Set<string>>(new Set());
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  const lastLoadRef = useRef(0);
  const reloadTimerRef = useRef<number | undefined>(undefined);
  const authUserId = authUser?.id ?? null;

  const addInviteNotice = useCallback(async (
    projectId: string,
    notificationId?: string,
  ) => {
    if (projectId === cloudProjectIdRef.current) return;
    if (inviteNoticeProjectsRef.current.has(projectId)) {
      if (notificationId) {
        setInvites((prev) =>
          prev.map((notice) =>
            notice.projectId === projectId && !notice.notificationId
              ? { ...notice, notificationId }
              : notice,
          ),
        );
      }
      return;
    }
    inviteNoticeProjectsRef.current.add(projectId);
    try {
      const rows = await listMyProjectsRich();
      const proj = rows.find((r) => r.id === projectId);
      if (!proj) {
        inviteNoticeProjectsRef.current.delete(projectId);
        return;
      }
      const owner = proj.participants.find((x) => x.role === "owner");
      setInvites((prev) =>
        prev.some((n) => n.projectId === projectId)
          ? prev.map((notice) =>
              notice.projectId === projectId && !notice.notificationId
                ? { ...notice, notificationId }
                : notice,
            )
          : [
              ...prev,
              {
                notificationId,
                projectId,
                title: proj.title || "Untitled",
                who: owner?.username ?? null,
                avatar: owner?.avatar_url ?? null,
              },
            ],
      );
      playUiSound("invite");
    } catch {
      inviteNoticeProjectsRef.current.delete(projectId);
    }
  }, [cloudProjectIdRef]);

  const refreshNotifications = useCallback(async () => {
    const userId = authUserRef.current?.id;
    if (!userId) {
      setNotifications([]);
      setNotificationsLoading(false);
      setNotificationsError(null);
      return;
    }
    setNotificationsLoading(true);
    try {
      const rows = await listNotifications();
      if (authUserRef.current?.id !== userId) return;
      lastLoadRef.current = Date.now();
      setNotifications(rows);
      setNotificationsError(null);
    } catch (error) {
      setNotificationsError(
        error instanceof Error ? error.message : "Couldn't load notifications.",
      );
    } finally {
      setNotificationsLoading(false);
    }
  }, [authUserRef]);

  // Keyed on the account's id: a refreshed session is the same inbox.
  useEffect(() => {
    if (!authUserId) {
      setInvites([]);
      inviteNoticeProjectsRef.current.clear();
      return;
    }
    return subscribeSupabase((supabase) =>
      supabase
        .channel(`invites:${authUserId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "project_collaborators",
            filter: `user_id=eq.${authUserId}`,
          },
          (payload) => {
            const pid = (payload.new as { project_id?: string })?.project_id;
            if (pid) void addInviteNotice(pid);
          },
        )
        .subscribe(),
    );
  }, [authUserId, addInviteNotice]);

  useEffect(() => {
    if (!authUserId) {
      setNotifications([]);
      setNotificationsError(null);
      setNotificationsLoading(false);
      return;
    }

    const scheduleReload = () => {
      window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = window.setTimeout(
        () => void refreshNotifications(),
        INBOX_RELOAD_DEBOUNCE_MS,
      );
    };

    void refreshNotifications();
    let joined = false;
    const unsubscribe = subscribeSupabase((supabase) =>
      supabase
        .channel(`notification-inbox:${authUserId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `recipient=eq.${authUserId}`,
          },
          (payload) => {
            // The event carries the row (replica identity full), so a read,
            // an edit or a dismissal changes the list in place; only a new
            // notice, or one the list doesn't have, loads it again.
            if (payload.eventType === "INSERT") {
              scheduleReload();
              const notification = payload.new as Partial<InboxNotification>;
              if (
                notification.kind === "invite" &&
                notification.project_id &&
                notification.id
              ) {
                void addInviteNotice(notification.project_id, notification.id);
              }
              return;
            }
            if (payload.eventType === "DELETE") {
              // Realtime can't filter deletions by recipient, so one may be
              // someone else's; only a row this list has is removed.
              const id = (payload.old as { id?: unknown })?.id;
              if (typeof id !== "string" || !notificationsRef.current.some((item) => item.id === id)) {
                return;
              }
              setNotifications((prev) => prev.filter((item) => item.id !== id));
              return;
            }
            const row = payload.new as Record<string, unknown>;
            const id = typeof row?.id === "string" ? row.id : null;
            if (!id || !notificationsRef.current.some((item) => item.id === id)) {
              scheduleReload();
              return;
            }
            if (row.dismissed_at) {
              setNotifications((prev) => prev.filter((item) => item.id !== id));
              return;
            }
            setNotifications((prev) =>
              prev
                .map((item) => (item.id === id ? mergeNotificationRow(item, row) : item))
                .sort(newestFirst),
            );
          },
        )
        .subscribe((status) => {
          // A rejoin after a dropped connection may have missed changes.
          if (status !== "SUBSCRIBED") return;
          if (joined) scheduleReload();
          joined = true;
        }),
    );

    const refreshIfStale = () => {
      if (Date.now() - lastLoadRef.current >= INBOX_STALE_MS) void refreshNotifications();
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshIfStale();
    };
    window.addEventListener("focus", refreshIfStale);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearTimeout(reloadTimerRef.current);
      window.removeEventListener("focus", refreshIfStale);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      unsubscribe();
    };
  }, [authUserId, addInviteNotice, refreshNotifications]);

  const markInboxNotificationRead = useCallback(
    (id: string) => {
      const readAt = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, read_at: item.read_at ?? readAt } : item,
        ),
      );
      void markNotificationRead(id).catch(() => refreshNotifications());
    },
    [refreshNotifications],
  );

  const markInboxNotificationUnread = useCallback(
    (id: string) => {
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, read_at: null } : item)),
      );
      void markNotificationUnread(id).catch(() => refreshNotifications());
    },
    [refreshNotifications],
  );

  const markInboxAllRead = useCallback(() => {
    const readAt = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) => ({ ...item, read_at: item.read_at ?? readAt })),
    );
    void markAllNotificationsRead().catch(() => refreshNotifications());
  }, [refreshNotifications]);

  const dismissInboxNotification = useCallback(
    (id: string) => {
      const notification = notifications.find((item) => item.id === id);
      setNotifications((prev) => prev.filter((item) => item.id !== id));
      if (notification?.project_id) {
        inviteNoticeProjectsRef.current.delete(notification.project_id);
        setInvites((prev) =>
          prev.filter((item) => item.projectId !== notification.project_id),
        );
      }
      void dismissNotification(id).catch(() => refreshNotifications());
    },
    [notifications, refreshNotifications],
  );

  const joinInvite = useCallback(
    (n: InviteNotice) => {
      setInvites((prev) => prev.filter((x) => x.projectId !== n.projectId));
      inviteNoticeProjectsRef.current.delete(n.projectId);
      const notificationId =
        n.notificationId ??
        notifications.find(
          (item) =>
            item.kind === "invite" && item.project_id === n.projectId,
        )?.id;
      if (notificationId) markInboxNotificationRead(notificationId);
      void loadCloudProject(n.projectId);
    },
    [loadCloudProject, markInboxNotificationRead, notifications],
  );
  const ignoreInvite = useCallback((n: InviteNotice) => {
    setInvites((prev) => prev.filter((x) => x.projectId !== n.projectId));
    inviteNoticeProjectsRef.current.delete(n.projectId);
  }, []);

  const openInboxNotification = useCallback(
    (notification: InboxNotification) => {
      markInboxNotificationRead(notification.id);
      if (notification.kind === "invite" && notification.project_id) {
        inviteNoticeProjectsRef.current.delete(notification.project_id);
        setInvites((prev) =>
          prev.filter((item) => item.projectId !== notification.project_id),
        );
        void loadCloudProject(notification.project_id);
        return;
      }
      if (notification.action_url) {
        // Friend and message notices point inside the app.
        if (notification.action_url.startsWith("/")) {
          openInternal?.(notification.action_url);
          return;
        }
        window.open(notification.action_url, "_blank", "noopener,noreferrer");
      }
    },
    [loadCloudProject, markInboxNotificationRead, openInternal],
  );

  return {
    dismissInboxNotification,
    ignoreInvite,
    invites,
    joinInvite,
    markInboxAllRead,
    markInboxNotificationRead,
    markInboxNotificationUnread,
    notifications,
    notificationsError,
    notificationsLoading,
    openInboxNotification,
    refreshNotifications,
  };
}
