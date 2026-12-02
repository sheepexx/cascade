import { useEffect, useMemo, useState } from "react";
import { CheckIcon, ChevronDownIcon, ErrorIcon, UndoIcon, WarningIcon } from "../ui/Icons";
import {
  AIMOD_BG_MAX,
  AIMOD_BG_MAX_MB,
  AIMOD_CATEGORIES,
  AIMOD_MAX_BITRATE_KBPS,
  aiModFixKey,
  aiModRowId,
  formatAiModObjects,
  formatAiModTime,
  type AiModCategory,
  type AiModFixFailure,
  type AiModFixProgress,
  type AiModIssue,
  type AiModReport,
  type ResolvedAiModFix,
  type ResolvedAiModIssue,
} from "../../lib/aimod";
import { patternCorpus } from "../../lib/patternCorpus";
import { InfoTip } from "../ui/Tooltip";
import { SlidingHitLine } from "../ui/SlidingHitLine";
import { Modal } from "../ui/Modal";
import { Button, Toggle } from "../ui/Controls";
import { useT, type MessageKey } from "../../lib/i18n";

type Tab = "All" | AiModCategory;
const TABS: Tab[] = ["All", ...AIMOD_CATEGORIES];
const PREVIEW_DETAILS = 5;

const TAB_LABELS: Record<Tab, MessageKey> = {
  All: "aimodUi.tabAll",
  Criteria: "aimodUi.tabCriteria",
  Guidelines: "aimodUi.tabGuidelines",
  Patterns: "aimodUi.tabPatterns",
  Compose: "aimodUi.tabCompose",
  Design: "aimodUi.tabDesign",
  Timing: "aimodUi.tabTiming",
  Meta: "aimodUi.tabMeta",
  Mapset: "aimodUi.tabMapset",
};

const FAILURE_LABELS: Record<AiModFixFailure, MessageKey> = {
  decode: "aimodUi.fixFailedDecode",
  encode: "aimodUi.fixFailedEncode",
  tooLarge: "aimodUi.fixFailedTooLarge",
};

/** An issue still open, or one a fix took care of, kept in place with Undo. */
type Row =
  | { kind: "open"; issue: AiModIssue }
  | { kind: "resolved"; fix: ResolvedAiModFix; issue: ResolvedAiModIssue };

/**
 * Open issues, errors first, with each applied fix's rows put back just above
 * the row that followed them when it was applied. Rows are matched by
 * content, since every report numbers its issues afresh. A group whose anchor
 * is gone goes to the end of its severity.
 */
function mergeRows(open: AiModIssue[], fixes: ResolvedAiModFix[], inView: (issue: ResolvedAiModIssue) => boolean): Row[] {
  const rows: Row[] = [...open]
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1))
    .map((issue) => ({ kind: "open", issue }));
  let pending = fixes
    .map((fix) => ({
      fix,
      group: fix.issues.filter(inView).map((issue): Row => ({ kind: "resolved", fix, issue })),
    }))
    .filter((entry) => entry.group.length > 0);
  // A group can anchor on another group's row, so place them until none moves.
  for (let placed = true; placed && pending.length; ) {
    placed = false;
    pending = pending.filter(({ fix, group }) => {
      const at = fix.anchor === null ? rows.length : rows.findIndex((r) => aiModRowId(r.issue) === fix.anchor);
      if (at < 0) return true;
      rows.splice(at, 0, ...group);
      placed = true;
      return false;
    });
  }
  for (const { group } of pending) {
    const severity = group[0].issue.severity;
    let end = rows.length;
    while (end > 0 && rows[end - 1].issue.severity !== severity) end--;
    rows.splice(end, 0, ...group);
  }
  return rows;
}

type Props = {
  open: boolean;
  onClose: () => void;
  report: AiModReport | null;
  activeDiffId: string;
  activeDiffName: string;
  onRefresh: () => void;
  onJump: (issue: AiModIssue, time?: number) => void;
  unsnappedCount: number;
  onResnap: () => void;
  /** Viewers of a shared map can't change its files. */
  canEdit: boolean;
  fixProgress: Record<string, AiModFixProgress>;
  resolvedFixes: ResolvedAiModFix[];
  onResolve: (issue: AiModIssue, key: string, issues: ResolvedAiModIssue[], anchor: string | null) => void;
  onUndo: (key: string) => void;
};

export function AiModModal({
  open,
  onClose,
  report,
  activeDiffId,
  activeDiffName,
  onRefresh,
  onJump,
  unsnappedCount,
  onResnap,
  canEdit,
  fixProgress,
  resolvedFixes,
  onResolve,
  onUndo,
}: Props) {
  const t = useT();
  const [tab, setTab] = useState<Tab>("All");
  const [allDifficulties, setAllDifficulties] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, number>>({});

  useEffect(() => {
    setExpanded({});
  }, [report]);

  const scoped = useMemo(() => {
    if (!report) return [];
    if (allDifficulties) return report.issues;
    return report.issues.filter(
      (i) => i.diffId === undefined || i.diffId === activeDiffId,
    );
  }, [report, allDifficulties, activeDiffId]);

  const counts = useMemo(() => {
    let warnings = 0;
    let errors = 0;
    for (const i of scoped) {
      if (i.severity === "error") errors += 1;
      else warnings += 1;
    }
    return { warnings, errors };
  }, [scoped]);

  const byCategory = useMemo(() => {
    const map = new Map<AiModCategory, number>();
    for (const c of AIMOD_CATEGORIES) map.set(c, 0);
    for (const i of scoped) map.set(i.category, (map.get(i.category) ?? 0) + 1);
    return map;
  }, [scoped]);

  const shown = useMemo(() => {
    const inView = (issue: ResolvedAiModIssue) =>
      (tab === "All" || issue.category === tab) &&
      (allDifficulties || issue.diffId === undefined || issue.diffId === activeDiffId);
    return mergeRows(scoped.filter(inView), resolvedFixes, inView);
  }, [scoped, resolvedFixes, tab, allDifficulties, activeDiffId]);

  const ownPrefix = `[${activeDiffName}] `;
  const label = (issue: Pick<AiModIssue, "message">) =>
    !allDifficulties && issue.message.startsWith(ownPrefix)
      ? issue.message.slice(ownPrefix.length)
      : issue.message;

  // Every issue the same fix settles, captured for its rows after it is
  // applied, and the row below the last of them, which they will stay above.
  const resolveSnapshot = (key: string) => {
    const fixes = (row: Row) => row.kind === "open" && !!row.issue.fix && aiModFixKey(row.issue.fix) === key;
    let last = -1;
    shown.forEach((row, i) => {
      if (fixes(row)) last = i;
    });
    const next = shown.slice(last + 1).find((row) => !fixes(row));
    return {
      issues: (report?.issues ?? [])
        .filter((issue) => issue.fix && aiModFixKey(issue.fix) === key)
        .map(({ message, severity, category, diffId }) => ({ message, severity, category, diffId })),
      anchor: next ? aiModRowId(next.issue) : null,
    };
  };

  const resolveHint = (issue: AiModIssue) =>
    !canEdit
      ? t("aimodUi.resolveViewOnly")
      : issue.fix?.kind === "audio"
        ? t("aimodUi.resolveAudioHint", { kbps: AIMOD_MAX_BITRATE_KBPS })
        : t("aimodUi.resolveImageHint", {
            width: String(AIMOD_BG_MAX.width),
            height: String(AIMOD_BG_MAX.height),
            mb: AIMOD_BG_MAX_MB,
          });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AiMod"
      width="max-w-2xl"
      footer={
        <>
          {unsnappedCount > 0 && (
            <Button
              variant="primary"
              onClick={onResnap}
              title={t("aimodUi.resnapHint")}
            >
              {t("aimodUi.resnap", { count: unsnappedCount })}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {t("common.close")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button variant="accent" onClick={onRefresh}>
              {t("aimodUi.refresh")}
            </Button>
            <span className="mx-1 h-4 w-px bg-white/[0.08]" />
            <Toggle
              id="aimod-all-difficulties"
              size="sm"
              checked={allDifficulties}
              onChange={setAllDifficulties}
              aria-label={t("aimodUi.allDiffsLabel")}
            />
            <label htmlFor="aimod-all-difficulties" className="cursor-pointer text-xs text-slate-400">
              {t("aimodUi.allDiffs")}
            </label>
          </div>
          <div className="flex gap-6 text-sm">
            <Summary
              label={t("aimodUi.scope")}
              value={allDifficulties ? t("bgScope.mapset") : activeDiffName}
            />
            <Summary
              label={t("aimodUi.warnings")}
              value={String(report ? counts.warnings : 0)}
              tone="warning"
            />
            <Summary
              label={t("aimodUi.errors")}
              value={String(report ? counts.errors : 0)}
              tone="error"
            />
          </div>
        </div>

        {report && <section className="border-y border-white/[0.06] py-4">
          <div className="flex items-start justify-between gap-4"><div><h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">{t("aimodUi.readiness")} <InfoTip content={<>
            <p className="m-0">{t("aimodUi.info1")}</p>
            <p className="mt-2">{t("aimodUi.info2")}</p>
            <p className="mt-2">{t("aimodUi.info3", { difficulties: patternCorpus.source.difficulties, mapsets: patternCorpus.source.mapsets, from: patternCorpus.source.rankedFrom, to: patternCorpus.source.rankedTo })}</p>
            <p className="mt-2">{t("aimodUi.info4")}</p>
          </>} /></h3>
            <p className={`mt-1 text-xs ${report.errors ? "text-amber-200" : "text-teal-200"}`}>{report.errors ? t("aimodUi.structural", { count: report.errors }) : t("aimodUi.noBlockers")}</p></div>
            <div className="text-right"><strong className="font-display text-3xl font-bold tabular-nums text-teal-200">{report.quality.score ?? "—"}{report.quality.score !== null && <span className="text-sm font-medium text-slate-500"> / 100</span>}</strong><p className="text-xs text-slate-400">{t("aimodUi.score")}</p></div>
          </div>
          <ul className="mt-3 flex flex-col divide-y divide-white/[0.05]">{report.quality.difficulties.map(d => <li key={d.id} className="py-2 text-xs">
            <div className="flex justify-between gap-3"><span className="text-slate-200">{d.name} <span className="whitespace-nowrap text-2xs text-slate-500">{t("aimodUi.judgedAs", { tier: d.tier })}</span></span><span className="font-medium tabular-nums text-teal-200">{d.score === null ? t("aimodUi.tooFew") : `${d.score}/100`}</span></div>
            <p className="mt-0.5 text-2xs text-slate-500">
              {d.comparison.bucket === null ? t("aimodUi.noComparable") : d.comparison.outliers.length ? t("aimodUi.aboveRange", { list: d.comparison.outliers.map(o => o.label).join(", ") }) : t("aimodUi.withinRange")}
            </p>
          </li>)}</ul>
        </section>}
        <div role="tablist" className="relative flex flex-wrap gap-x-1 border-b border-white/[0.07]">
          <SlidingHitLine edge="bottom" />
          {TABS.map((entry) => {
            const count = entry === "All" ? scoped.length : byCategory.get(entry) ?? 0;
            const activeTab = entry === tab;
            return (
              <button
                key={entry}
                type="button"
                role="tab"
                aria-selected={activeTab}
                onClick={() => setTab(entry)}
                className={`hit-line-bottom px-2 pb-2 pt-1 text-xs font-medium transition ${
                  activeTab
                    ? "text-slate-50"
                    : count
                      ? "text-slate-300 hover:text-slate-50"
                      : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {t(TAB_LABELS[entry])} <span className="tabular-nums text-slate-500">{count}</span>
              </button>
            );
          })}
        </div>

        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-emerald-300">
            {report && report.issues.length === 0
              ? t("aimodUi.noIssues")
              : !allDifficulties && scoped.length === 0
                ? t("aimodUi.nothingHere")
                : t("aimodUi.noIssuesCategory")}
          </p>
        ) : (
          <ul className="-mx-2 flex flex-col divide-y divide-white/[0.05]">
            {shown.map((row) => {
              if (row.kind === "resolved") {
                return (
                  <li key={`${row.fix.key}|${aiModRowId(row.issue)}`} className="rounded-md">
                    <div className="flex items-start gap-3 px-3 py-2 text-sm">
                      <span className="mt-0.5 shrink-0 text-emerald-300" aria-hidden>
                        <CheckIcon className="h-4 w-4" />
                      </span>
                      <span className="flex-1 text-slate-400">
                        <span className="sr-only">{t("aimodUi.resolved")}: </span>
                        {label(row.issue)}
                      </span>
                      <Button
                        size="sm"
                        variant="primary"
                        className="shrink-0 gap-1.5 opacity-60 hover:opacity-100 focus-visible:opacity-100"
                        disabled={!canEdit}
                        title={canEdit ? t("aimodUi.undoHint") : t("aimodUi.resolveViewOnly")}
                        onClick={() => onUndo(row.fix.key)}
                      >
                        <UndoIcon className="h-3.5 w-3.5" />
                        {t("aimodUi.undo")}
                      </Button>
                    </div>
                  </li>
                );
              }
              const issue = row.issue;
              const fixKey = issue.fix ? aiModFixKey(issue.fix) : null;
              const fixState = fixKey ? fixProgress[fixKey] : undefined;
              const fixing = fixState?.status === "working";
              const details = issue.details ?? [];
              const visible = expanded[issue.id] ?? 0;
              const isOpen = visible > 0;
              const listed = details.slice(0, visible);
              const hidden = details.length - listed.length;
              const untracked = (issue.count ?? details.length) - details.length;
              return (
                <li key={issue.id} className="rounded-md transition hover:bg-white/[0.025]">
                  <div className="flex items-start gap-3 px-3 py-2 text-sm">
                    <span
                      className={`mt-0.5 shrink-0 ${
                        issue.severity === "error"
                          ? "text-red-400"
                          : "text-amber-300"
                      }`}
                      aria-hidden
                    >
                      {issue.severity === "error" ? (
                        <ErrorIcon className="h-4 w-4" />
                      ) : (
                        <WarningIcon className="h-4 w-4" />
                      )}
                    </span>
                    {details.length > 0 ? (
                      <button
                        onClick={() =>
                          setExpanded((prev) => ({
                            ...prev,
                            [issue.id]: isOpen ? 0 : PREVIEW_DETAILS,
                          }))
                        }
                        className="flex flex-1 items-start gap-2 text-left"
                        aria-expanded={isOpen}
                      >
                        <ChevronDownIcon
                          className={`mt-0.5 h-3 w-3 shrink-0 text-slate-400 transition-transform duration-200 ${
                            isOpen ? "" : "-rotate-90"
                          }`}
                        />
                        <span className="flex-1 text-slate-200 transition duration-150 hover:text-white">
                          {label(issue)}
                        </span>
                        <span className="shrink-0 rounded-sm bg-white/[0.07] px-1.5 py-px text-[11px] font-medium tabular-nums text-slate-300">
                          {issue.count ?? details.length}
                        </span>
                      </button>
                    ) : (
                      <span className="flex-1 text-slate-200">{label(issue)}</span>
                    )}
                    {issue.time !== undefined && (
                      <button
                        onClick={() => onJump(issue)}
                        className="shrink-0 font-mono text-xs text-accent hover:underline"
                        title={t("aimodUi.jump")}
                      >
                        {formatAiModTime(issue.time)}
                      </button>
                    )}
                    {fixKey && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="shrink-0 tabular-nums"
                        disabled={!canEdit || fixing}
                        title={resolveHint(issue)}
                        onClick={() => {
                          const snapshot = resolveSnapshot(fixKey);
                          onResolve(issue, fixKey, snapshot.issues, snapshot.anchor);
                        }}
                      >
                        {!fixing
                          ? t("aimodUi.resolve")
                          : fixState.progress === null
                            ? t("aimodUi.resolving")
                            : t("aimodUi.resolvingProgress", {
                                percent: Math.round(fixState.progress * 100),
                              })}
                      </Button>
                    )}
                  </div>
                  {fixState?.status === "failed" && (
                    <p role="alert" className="px-3 pb-2 pl-10 text-xs text-red-300">
                      {t(FAILURE_LABELS[fixState.reason], { mb: AIMOD_BG_MAX_MB })}
                    </p>
                  )}
                  {isOpen && (
                    <ul className="flex flex-col px-3 pb-2 pl-9">
                      {listed.map((d, i) => (
                        <li
                          key={`${issue.id}_${i}`}
                          className="flex flex-wrap items-baseline gap-x-2 py-0.5 text-xs"
                        >
                          <button
                            onClick={() => onJump(issue, d.time)}
                            className="font-mono text-accent hover:underline"
                            title={d.endTime === undefined ? t("aimodUi.jump") : t("aimodUi.jumpPassage")}
                          >
                            {formatAiModTime(d.time)}
                            {d.endTime !== undefined && ` → ${formatAiModTime(d.endTime)}`}{" "}
                            {formatAiModObjects(d.objects)}
                          </button>
                          <span className="text-slate-400">- {d.label}</span>
                        </li>
                      ))}
                      {hidden > 0 && (
                        <li className="py-1">
                          <button
                            onClick={() =>
                              setExpanded((prev) => ({
                                ...prev,
                                [issue.id]: details.length,
                              }))
                            }
                            className="text-xs font-medium text-accent hover:underline"
                          >
                            {t("aimodUi.showMore", { count: hidden })}
                          </button>
                        </li>
                      )}
                      {hidden === 0 && untracked > 0 && (
                        <li className="py-1 text-xs text-slate-500">
                          {t("aimodUi.notListed", { count: untracked })}
                        </li>
                      )}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}

      </div>
    </Modal>
  );
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "warning" | "error";
}) {
  const color =
    tone === "error"
      ? "text-red-300"
      : tone === "warning"
        ? "text-amber-300"
        : "text-slate-200";
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-2xs text-slate-500">
        {label}
      </span>
      <span className={`font-semibold tabular-nums ${color}`}>{value}</span>
    </div>
  );
}
