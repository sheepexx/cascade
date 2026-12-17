import { useEffect, useState } from "react";
import { Modal } from "../ui/Modal";
import { Button, TextInput } from "../ui/Controls";
import { Dropdown } from "../ui/Dropdown";
import { HoldConfirmDialog } from "../ui/HoldConfirmDialog";
import { SkeletonRows } from "../ui/Skeleton";
import { TimeAgo } from "../comments/PostText";
import { Avatar } from "../social/socialUi";
import { useT } from "../../lib/i18n";
import {
  listCollaborators,
  addCollaborator,
  setCollaboratorRole,
  removeCollaborator,
  type Collaborator,
  type CollabRole,
} from "../../lib/collab";

export function ShareModal({
  open,
  onClose,
  projectId,
  canPublish = false,
  publicLink = null,
  onPublish,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string | null;
  canPublish?: boolean;
  /** The map's public link, and when it last took a version of the map. */
  publicLink?: { url: string; updatedAt: string } | null;
  /** Publishes the map; with `update`, its existing link takes the version open now. */
  onPublish?: (update?: boolean) => Promise<string>;
}) {
  const [publishing, setPublishing] = useState<"create" | "update" | null>(null);
  const [updated, setUpdated] = useState(false);
  const [copied, setCopied] = useState(false);
  const [list, setList] = useState<Collaborator[] | null>(null);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<CollabRole>("editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmUser, setConfirmUser] = useState<Collaborator | null>(null);
  const t = useT();

  const reload = () => {
    if (!projectId) return;
    listCollaborators(projectId)
      .then(setList)
      .catch((e) =>
        setError(e instanceof Error ? e.message : t("share.loadFailed")),
      );
  };

  const publish = (update: boolean) => {
    if (!onPublish || publishing) return;
    setPublishing(update ? "update" : "create");
    setError(null);
    onPublish(update)
      .then(() => {
        if (!update) return;
        setUpdated(true);
        setTimeout(() => setUpdated(false), 2000);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : t("share.publishFailed")),
      )
      .finally(() => setPublishing(null));
  };

  useEffect(() => {
    if (!open || !projectId) return;
    setList(null);
    setError(null);
    setUsername("");
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  const invite = async () => {
    if (!projectId || !username.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addCollaborator(projectId, username.trim(), role);
      setUsername("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("share.inviteFailed"));
    } finally {
      setBusy(false);
    }
  };

  const changeRole = (c: Collaborator, next: CollabRole) =>
    void (async () => {
      if (!projectId) return;
      try {
        await setCollaboratorRole(projectId, c.user_id, next);
        reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : t("share.roleFailed"));
      }
    })();

  const remove = (c: Collaborator) =>
    void (async () => {
      if (!projectId) return;
      try {
        await removeCollaborator(projectId, c.user_id);
        reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : t("share.removeFailed"));
      }
    })();

  return (
    <>
    <Modal open={open} title={t("share.title")} onClose={onClose} width="max-w-lg">
      {!projectId ? (
        <p className="text-sm text-slate-400">{t("share.saveFirst")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-xs font-medium text-slate-300">
                {t("share.inviteLabel")}
              </span>
              <TextInput
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void invite()}
                placeholder={t("share.usernamePlaceholder")}
              />
            </label>
            <Dropdown
              aria-label={t("share.roleEditor")}
              value={role}
              options={[
                { value: "editor", label: t("share.roleEditor") },
                { value: "viewer", label: t("share.roleViewer") },
              ]}
              onChange={(next: CollabRole) => setRole(next)}
            />
            <Button variant="accent" onClick={() => void invite()} disabled={busy}>
              {busy ? "…" : t("share.invite")}
            </Button>
          </div>

          <p className="text-[11px] text-slate-500">{t("share.mustSignIn")}</p>

          {error && <p className="text-sm text-rose-400">{error}</p>}

          {canPublish && onPublish && (
            <div className="rounded-lg bg-white/[0.03] p-3">
              <div className="mb-2 text-xs font-semibold text-slate-300">
                {t("share.publicLink")}
              </div>
              {publicLink ? (
                <>
                  <div className="flex items-center gap-2">
                    <TextInput value={publicLink.url} readOnly className="flex-1" />
                    <Button
                      data-sound="copy"
                      onClick={() => {
                        void navigator.clipboard.writeText(publicLink.url).then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1500);
                        });
                      }}
                    >
                      {copied ? t("common.copied") : t("common.copy")}
                    </Button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="min-w-0 flex-1 text-[11px] text-slate-400">
                      {t("share.lastUpdated")}{" "}
                      <TimeAgo iso={publicLink.updatedAt} className="text-slate-300" />
                    </span>
                    <Button
                      size="sm"
                      disabled={publishing !== null}
                      onClick={() => publish(true)}
                      title={t("share.updateHint")}
                    >
                      {publishing === "update"
                        ? t("share.updating")
                        : updated
                          ? t("share.updated")
                          : t("share.update")}
                    </Button>
                  </div>
                </>
              ) : (
                <Button
                  variant="accent"
                  disabled={publishing !== null}
                  onClick={() => publish(false)}
                >
                  {publishing ? "…" : t("share.publish")}
                </Button>
              )}
              <p className="mt-2 text-[11px] text-slate-500">
                {t("share.publicHint")}
              </p>
            </div>
          )}

          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">
              {t("share.collaborators")}
            </div>
            {!list && (
              <SkeletonRows
                count={2}
                lines={1}
                avatar
                label={t("common.loading")}
              />
            )}
            {list && list.length === 0 && (
              <p className="text-sm text-slate-400">{t("share.noCollaborators")}</p>
            )}
            {list && list.length > 0 && (
              <ul className="skeleton-swap-in flex flex-col gap-2">
                {list.map((c) => (
                  <li
                    key={c.user_id}
                    className="flex items-center gap-3 rounded-md bg-white/[0.03] p-2"
                  >
                    <Avatar
                      url={c.avatar_url}
                      name={c.username ?? "?"}
                      size="sm"
                    />
                    <span
                      className={`min-w-0 flex-1 truncate text-sm ${
                        c.username ? "text-slate-200" : "italic text-slate-400"
                      }`}
                    >
                      {c.username ?? t("share.unknownUser")}
                    </span>
                    <Dropdown
                      size="sm"
                      aria-label={t("share.roleEditor")}
                      value={c.role}
                      options={[
                        { value: "editor", label: t("share.roleEditor") },
                        { value: "viewer", label: t("share.roleViewer") },
                      ]}
                      onChange={(next: CollabRole) => changeRole(c, next)}
                    />
                    <Button
                      onClick={() => setConfirmUser(c)}
                      title={t("share.removeTitle", {
                        name: c.username ?? t("share.thisUser"),
                      })}
                    >
                      {t("common.remove")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>

    <HoldConfirmDialog
      open={confirmUser !== null}
      title={t("share.removeConfirmTitle")}
      message={
        confirmUser
          ? t("share.removeConfirmMessage", {
              name: confirmUser.username ?? t("share.thisUserCapitalized"),
            })
          : ""
      }
      confirmLabel={t("share.holdToRemove")}
      onConfirm={() => {
        const c = confirmUser;
        setConfirmUser(null);
        if (c) remove(c);
      }}
      onCancel={() => setConfirmUser(null)}
    />
    </>
  );
}
