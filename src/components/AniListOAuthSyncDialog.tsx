import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Layers,
  Loader2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  cancelAniListSync,
  clearAllPlanDeletions,
  clearPlanSelection,
  flipSyncPlanItem,
  pauseAniListSync,
  prepareAniListSyncPlan,
  resetAniListSyncPlan,
  resumeAniListSync,
  retryFailedAniListItems,
  runAniListSync,
  selectAllPlanDeletions,
  selectAllValidPlanItems,
  setAniListSyncDialogOpen,
  setSyncAutoClampLimits,
  setSyncIncludeNotes,
  toggleSyncPlanNoteApply,
  toggleSyncPlanSelection,
  useAniListSync,
} from "@/lib/anilist-sync-manager";
import {
  ANILIST_RATE_LIMIT_PER_MIN,
  type AniListSyncPlanItem,
  type ItemSyncDirection,
} from "@/lib/anilist-oauth-sync";
import { computeLineDiffHunks, type DiffHunk } from "@/lib/import-diff";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "notes" | "push" | "pull" | "issues" | "deleted";

function DirectionTag({
  direction,
  canFlip,
  onFlip,
}: {
  direction: ItemSyncDirection;
  canFlip: boolean;
  onFlip?: () => void;
}) {
  const isPush = direction === "koka_to_anilist";
  const content = (
    <>
      <span>{isPush ? "Koka" : "AniList"}</span>
      <ArrowRight className="h-3 w-3 shrink-0" />
      <span>{isPush ? "AniList" : "Koka"}</span>
    </>
  );

  if (canFlip && onFlip) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onFlip();
        }}
        title="Click to switch sync direction for this entry"
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors",
          isPush
            ? "border-primary/25 bg-primary/10 text-primary hover:bg-primary/20"
            : "border-border bg-secondary text-secondary-foreground hover:bg-secondary/80",
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
        isPush
          ? "border-primary/25 bg-primary/10 text-primary"
          : "border-border bg-secondary text-secondary-foreground",
      )}
    >
      {content}
    </span>
  );
}

export function AniListOAuthSyncDialog() {
  const sync = useAniListSync();
  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(() => new Set());
  const [hunksCache, setHunksCache] = useState<Record<string, DiffHunk[]>>({});
  const [expandedHunkBlocks, setExpandedHunkBlocks] = useState<Set<string>>(
    () => new Set(),
  );
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({
    updated: false,
    added: false,
    deleted: false,
  });
  const [limits, setLimits] = useState<Record<string, number>>({
    updated: 50,
    added: 50,
    deleted: 50,
  });

  useEffect(() => {
    setExpandedNotes(new Set());
    setHunksCache({});
    setExpandedHunkBlocks(new Set());
    setLimits({ updated: 50, added: 50, deleted: 50 });
  }, [sync.plan]);

  const selectedSet = useMemo(
    () => new Set(sync.selectedKeys),
    [sync.selectedKeys],
  );

  const noteApplySet = useMemo(
    () => new Set(sync.noteApplyKeys),
    [sync.noteApplyKeys],
  );

  const filteredItems = useMemo(() => {
    if (!sync.plan) return [];
    const q = search.trim().toLowerCase();
    return sync.plan.items.filter((item) => {
      if (tab === "notes" && !item.noteDiff?.hasDiff) return false;
      if (tab === "push" && item.direction !== "koka_to_anilist") return false;
      if (tab === "pull" && item.direction !== "anilist_to_koka") return false;
      if (tab === "issues" && item.issues.length === 0) return false;
      if (tab === "deleted" && item.changeType !== "deleted") return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sync.plan, tab, search]);

  const updatedItems = useMemo(
    () => filteredItems.filter((i) => i.changeType === "updated"),
    [filteredItems],
  );
  const addedItems = useMemo(
    () => filteredItems.filter((i) => i.changeType === "added"),
    [filteredItems],
  );
  const deletedItems = useMemo(
    () => filteredItems.filter((i) => i.changeType === "deleted"),
    [filteredItems],
  );

  const selectedStats = useMemo(() => {
    if (!sync.plan) {
      return { total: 0, changes: 0, deletions: 0, push: 0, pull: 0, blocking: 0 };
    }
    let push = 0;
    let pull = 0;
    let changes = 0;
    let deletions = 0;
    let blocking = 0;
    for (const item of sync.plan.items) {
      if (!selectedSet.has(item.key)) continue;
      if (item.direction === "koka_to_anilist") push++;
      else pull++;
      if (item.changeType === "deleted") deletions++;
      else changes++;
      if (item.hasBlockingError) blocking++;
    }
    return { total: push + pull, changes, deletions, push, pull, blocking };
  }, [sync.plan, selectedSet]);

  const toggleExpandNote = (item: AniListSyncPlanItem) => {
    const key = item.key;
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        if (item.noteDiff && !hunksCache[key]) {
          const hunks = computeLineDiffHunks(
            item.noteDiff.oldBody,
            item.noteDiff.newBody,
          );
          setHunksCache((h) => ({ ...h, [key]: hunks }));
        }
      }
      return next;
    });
  };

  const toggleSection = (section: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const showMore = (section: string) => {
    setLimits((prev) => ({
      ...prev,
      [section]: (prev[section] ?? 50) + 50,
    }));
  };

  const showAll = (section: string, count: number) => {
    setLimits((prev) => ({
      ...prev,
      [section]: count,
    }));
  };

  const isRunning =
    sync.phase === "running" ||
    sync.phase === "rate_limited" ||
    sync.phase === "paused";

  const progressPct =
    sync.total > 0
      ? Math.min(100, Math.round((sync.processed / sync.total) * 100))
      : 0;

  if (!sync.dialogOpen) return null;

  const directionHeading =
    sync.direction === "push"
      ? {
          left: "Koka",
          right: `@${sync.targetUsername || sync.viewer?.name || "?"}`,
          icon: ArrowRight,
        }
      : sync.direction === "pull"
        ? {
            left: `@${sync.targetUsername || sync.viewer?.name || "?"}`,
            right: "Koka",
            icon: ArrowRight,
          }
        : {
            left: "Koka",
            right: `@${sync.targetUsername || sync.viewer?.name || "?"}`,
            icon: ArrowLeftRight,
          };

  const HeadingIcon = directionHeading.icon;
  const issuesItemCount =
    sync.plan?.items.filter((i) => i.issues.length > 0).length ?? 0;

  let confirmLabel = "Sync changes";
  if (selectedStats.changes === 0 && selectedStats.deletions === 0) {
    confirmLabel = "Nothing selected";
  } else if (selectedStats.changes > 0 && selectedStats.deletions > 0) {
    confirmLabel = `Sync ${selectedStats.changes} ${selectedStats.changes === 1 ? "change" : "changes"} + delete ${selectedStats.deletions}`;
  } else if (selectedStats.changes > 0) {
    confirmLabel = `Sync ${selectedStats.changes} ${selectedStats.changes === 1 ? "change" : "changes"}`;
  } else {
    confirmLabel = `Delete ${selectedStats.deletions} ${selectedStats.deletions === 1 ? "entry" : "entries"}`;
  }

  return (
    <Dialog
      open={sync.dialogOpen}
      onOpenChange={(open) => {
        setAniListSyncDialogOpen(open);
      }}
    >
      <DialogContent className="flex h-[88vh] max-h-[740px] w-[94vw] max-w-4xl flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-card p-0 shadow-2xl sm:h-[80vh] sm:w-[90vw] md:w-[84vw] lg:w-[80vw]">
        <DialogHeader className="shrink-0 border-b border-border/70 bg-card/95 px-4 py-3.5 text-left backdrop-blur sm:px-6 sm:py-4">
          <div className="flex flex-col gap-2.5 sm:gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-7">
              <div className="min-w-0">
                <DialogTitle className="font-display flex flex-wrap items-center gap-2 text-base font-bold tracking-tight text-foreground sm:text-lg">
                  <span>AniList OAuth sync</span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                    <span>{directionHeading.left}</span>
                    <HeadingIcon className="h-3 w-3 text-primary" />
                    <span>{directionHeading.right}</span>
                  </span>
                  {sync.plan ? (
                    <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-xs font-normal text-muted-foreground">
                      {sync.plan.summary.totalItems} items
                    </span>
                  ) : null}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                  {sync.viewer
                    ? `Signed in as @${sync.viewer.name} · ${sync.viewer.scoreFormat.replace(/_/g, " ")}. Sync keeps running across pages.`
                    : "Review sync direction, notes diffs, AniList limits, and field changes before syncing."}
                </DialogDescription>
              </div>
            </div>

            {sync.phase === "review" && sync.plan ? (
              <div className="flex flex-col gap-2.5 pt-0.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                  {sync.plan.summary.pushCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-primary">
                      <span className="font-bold">
                        {sync.plan.summary.pushCount}
                      </span>{" "}
                      Push
                    </span>
                  ) : null}
                  {sync.plan.summary.pullCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-secondary-foreground">
                      <span className="font-bold">
                        {sync.plan.summary.pullCount}
                      </span>{" "}
                      Pull
                    </span>
                  ) : null}
                  {sync.plan.summary.notesChangedCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTab(tab === "notes" ? "all" : "notes");
                        setLimits({ updated: 50, added: 50, deleted: 50 });
                      }}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 transition-colors",
                        tab === "notes"
                          ? "border-primary/40 bg-primary/15 text-primary"
                          : "border-border bg-secondary text-secondary-foreground hover:border-primary/30",
                      )}
                    >
                      <FileText className="h-3 w-3 text-primary" />
                      <span className="font-bold">
                        {sync.plan.summary.notesChangedCount}
                      </span>{" "}
                      Notes
                      {sync.plan.summary.notesShortenedCount > 0 ? (
                        <span className="ml-0.5 text-[10px] font-semibold text-destructive">
                          ({sync.plan.summary.notesShortenedCount} shortened)
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                  {sync.plan.summary.errorCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-destructive/25 bg-destructive/10 px-2.5 py-0.5 text-destructive">
                      <span className="font-bold">
                        {sync.plan.summary.errorCount}
                      </span>{" "}
                      Errors
                    </span>
                  ) : null}
                  {sync.plan.summary.warningCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/15 px-2.5 py-0.5 text-foreground">
                      <span className="font-bold">
                        {sync.plan.summary.warningCount}
                      </span>{" "}
                      Limits
                    </span>
                  ) : null}
                  {sync.plan.summary.deletedCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-destructive/20 bg-destructive/10 px-2.5 py-0.5 text-destructive">
                      <span className="font-bold">
                        -{sync.plan.summary.deletedCount}
                      </span>{" "}
                      To delete
                    </span>
                  ) : null}
                </div>

                {sync.plan.items.length > 0 ? (
                  <div className="flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-secondary/50 p-0.5 sm:ml-auto">
                    {(
                      [
                        ["all", `All (${sync.plan.items.length})`],
                        ["notes", `Notes (${sync.plan.summary.notesChangedCount})`],
                        ["push", `Push (${sync.plan.summary.pushCount})`],
                        ["pull", `Pull (${sync.plan.summary.pullCount})`],
                        ["issues", `Checks (${issuesItemCount})`],
                        ["deleted", `Delete (${sync.plan.summary.deletedCount})`],
                      ] as [FilterTab, string][]
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          setTab(value);
                          setLimits({ updated: 50, added: 50, deleted: 50 });
                        }}
                        className={cn(
                          "shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium transition-all",
                          tab === value
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
          {sync.phase === "planning" ? (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">
                {sync.statusMessage}
              </p>
              <p className="text-xs text-muted-foreground">
                Comparing entries, notes, and checking AniList limits...
              </p>
            </div>
          ) : null}

          {sync.phase === "error" ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <XCircle className="h-8 w-8 text-destructive" />
              <p className="max-w-md text-sm font-medium text-destructive">
                {sync.statusMessage || "Could not prepare sync plan"}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void prepareAniListSyncPlan()}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Try again
              </Button>
            </div>
          ) : null}

          {sync.phase === "review" && sync.plan ? (
            <>
              {sync.plan.globalErrors.map((err, idx) => (
                <div
                  key={idx}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words">{err}</span>
                </div>
              ))}

              {sync.plan.globalWarnings.map((warn, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning/10 p-3 text-xs text-foreground"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  <span className="min-w-0 break-words">{warn}</span>
                </div>
              ))}

              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface/70 px-3.5 py-2.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-2 text-foreground">
                    <Checkbox
                      checked={sync.includeNotes}
                      onCheckedChange={(v) => setSyncIncludeNotes(Boolean(v))}
                    />
                    <span>Include notes</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-foreground">
                    <Checkbox
                      checked={sync.autoClampLimits}
                      onCheckedChange={(v) =>
                        setSyncAutoClampLimits(Boolean(v))
                      }
                    />
                    <span>Auto-clamp AniList limits</span>
                  </label>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {selectedStats.push} API writes (~
                    {Math.max(1, Math.ceil(selectedStats.push * 2.1))}s at{" "}
                    {ANILIST_RATE_LIMIT_PER_MIN}/min)
                  </span>
                </div>
              </div>

              {sync.plan.summary.unchangedCount > 0 ? (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
                  <span>
                    <strong className="font-medium text-foreground/80">
                      {sync.plan.summary.unchangedCount}
                    </strong>{" "}
                    {sync.plan.summary.unchangedCount === 1
                      ? "entry is"
                      : "entries are"}{" "}
                    identical and will not be changed.
                  </span>
                </div>
              ) : null}

              {sync.plan.items.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                  <CheckCircle2 className="h-8 w-8 text-primary" />
                  <p className="text-sm font-medium text-foreground">
                    Your library and @{sync.plan.targetUsername} are in sync
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter entries..."
                        className="h-9 pl-8 text-xs"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-3 text-xs"
                        onClick={() => selectAllValidPlanItems(false)}
                      >
                        Select valid
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-3 text-xs"
                        onClick={() => clearPlanSelection()}
                      >
                        Clear
                      </Button>
                    </div>
                  </div>

                  {filteredItems.length === 0 ? (
                    <div className="py-10 text-center text-muted-foreground">
                      <Layers className="mx-auto mb-2 h-7 w-7 opacity-40" />
                      <p className="text-sm font-medium">
                        No entries match this filter
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4 divide-y divide-border/60">
                      {updatedItems.length > 0 ? (
                        <div className="space-y-2 pt-2 first:pt-0">
                          <button
                            type="button"
                            onClick={() => toggleSection("updated")}
                            className="group flex w-full cursor-pointer items-center justify-between py-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              {collapsedSections["updated"] ? (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              )}
                              <h3 className="font-display flex items-center gap-2 text-sm font-semibold text-foreground">
                                <span>Updated</span>
                                <Badge
                                  variant="secondary"
                                  className="h-5 px-1.5 text-[11px] font-normal"
                                >
                                  {updatedItems.length}
                                </Badge>
                              </h3>
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {collapsedSections["updated"]
                                ? "Expand"
                                : "Collapse"}
                            </span>
                          </button>

                          {!collapsedSections["updated"] ? (
                            <div className="space-y-2 pt-1">
                              {updatedItems
                                .slice(0, limits["updated"] ?? 50)
                                .map((item) => (
                                  <PlanEntryRow
                                    key={item.key}
                                    item={item}
                                    selected={selectedSet.has(item.key)}
                                    includeNotesGlobal={sync.includeNotes}
                                    isNoteApplied={noteApplySet.has(item.key)}
                                    isNoteExpanded={expandedNotes.has(item.key)}
                                    hunks={
                                      hunksCache[item.key] ??
                                      item.noteDiff?.hunks ??
                                      []
                                    }
                                    expandedHunkBlocks={expandedHunkBlocks}
                                    onExpandHunkBlock={(blockKey) =>
                                      setExpandedHunkBlocks((prev) => {
                                        const next = new Set(prev);
                                        next.add(blockKey);
                                        return next;
                                      })
                                    }
                                    onToggle={() =>
                                      toggleSyncPlanSelection(item.key)
                                    }
                                    onToggleNoteApply={() =>
                                      toggleSyncPlanNoteApply(item.key)
                                    }
                                    onToggleExpandNote={() =>
                                      toggleExpandNote(item)
                                    }
                                    onFlip={() => flipSyncPlanItem(item.key)}
                                  />
                                ))}

                              {updatedItems.length >
                              (limits["updated"] ?? 50) ? (
                                <div className="flex flex-wrap items-center justify-center gap-2 py-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs"
                                    onClick={() => showMore("updated")}
                                  >
                                    Show 50 more (
                                    {updatedItems.length -
                                      (limits["updated"] ?? 50)}{" "}
                                    remaining)
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs text-muted-foreground"
                                    onClick={() =>
                                      showAll("updated", updatedItems.length)
                                    }
                                  >
                                    Show all ({updatedItems.length})
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {addedItems.length > 0 ? (
                        <div className="space-y-2 pt-3 first:pt-0">
                          <button
                            type="button"
                            onClick={() => toggleSection("added")}
                            className="group flex w-full cursor-pointer items-center justify-between py-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              {collapsedSections["added"] ? (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              )}
                              <h3 className="font-display flex items-center gap-2 text-sm font-semibold text-foreground">
                                <span>Added</span>
                                <Badge
                                  variant="secondary"
                                  className="h-5 px-1.5 text-[11px] font-normal"
                                >
                                  {addedItems.length}
                                </Badge>
                              </h3>
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {collapsedSections["added"]
                                ? "Expand"
                                : "Collapse"}
                            </span>
                          </button>

                          {!collapsedSections["added"] ? (
                            <div className="space-y-2 pt-1">
                              {addedItems
                                .slice(0, limits["added"] ?? 50)
                                .map((item) => (
                                  <PlanEntryRow
                                    key={item.key}
                                    item={item}
                                    selected={selectedSet.has(item.key)}
                                    includeNotesGlobal={sync.includeNotes}
                                    isNoteApplied={noteApplySet.has(item.key)}
                                    isNoteExpanded={expandedNotes.has(item.key)}
                                    hunks={
                                      hunksCache[item.key] ??
                                      item.noteDiff?.hunks ??
                                      []
                                    }
                                    expandedHunkBlocks={expandedHunkBlocks}
                                    onExpandHunkBlock={(blockKey) =>
                                      setExpandedHunkBlocks((prev) => {
                                        const next = new Set(prev);
                                        next.add(blockKey);
                                        return next;
                                      })
                                    }
                                    onToggle={() =>
                                      toggleSyncPlanSelection(item.key)
                                    }
                                    onToggleNoteApply={() =>
                                      toggleSyncPlanNoteApply(item.key)
                                    }
                                    onToggleExpandNote={() =>
                                      toggleExpandNote(item)
                                    }
                                    onFlip={() => flipSyncPlanItem(item.key)}
                                  />
                                ))}

                              {addedItems.length > (limits["added"] ?? 50) ? (
                                <div className="flex flex-wrap items-center justify-center gap-2 py-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs"
                                    onClick={() => showMore("added")}
                                  >
                                    Show 50 more (
                                    {addedItems.length -
                                      (limits["added"] ?? 50)}{" "}
                                    remaining)
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs text-muted-foreground"
                                    onClick={() =>
                                      showAll("added", addedItems.length)
                                    }
                                  >
                                    Show all ({addedItems.length})
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {deletedItems.length > 0 ? (
                        <div className="space-y-2 pt-3 first:pt-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 py-1">
                            <button
                              type="button"
                              onClick={() => toggleSection("deleted")}
                              className="flex cursor-pointer items-center gap-2 text-left"
                            >
                              {collapsedSections["deleted"] ? (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              )}
                              <h3 className="font-display flex items-center gap-2 text-sm font-semibold text-foreground">
                                <span>
                                  {sync.direction === "push"
                                    ? "Only on AniList"
                                    : "Not in this sync"}
                                </span>
                                <Badge
                                  variant="secondary"
                                  className="h-5 px-1.5 text-[11px] font-normal text-muted-foreground"
                                >
                                  {deletedItems.length}
                                </Badge>
                              </h3>
                            </button>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => selectAllPlanDeletions()}
                                className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-destructive transition-colors hover:underline"
                              >
                                Select all to delete
                              </button>
                              <span className="text-xs text-muted-foreground">
                                ·
                              </span>
                              <button
                                type="button"
                                onClick={() => clearAllPlanDeletions()}
                                className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                              >
                                Keep all
                              </button>
                            </div>
                          </div>

                          <p className="text-[11px] text-muted-foreground">
                            {sync.direction === "push"
                              ? "These titles exist on AniList but not in your local Koka library. They are kept by default unless ticked for deletion."
                              : "These titles exist in your local library but are missing from AniList. They are kept by default unless ticked for deletion."}
                          </p>

                          {!collapsedSections["deleted"] ? (
                            <div className="space-y-2 pt-1">
                              {deletedItems
                                .slice(0, limits["deleted"] ?? 50)
                                .map((item) => (
                                  <PlanEntryRow
                                    key={item.key}
                                    item={item}
                                    selected={selectedSet.has(item.key)}
                                    includeNotesGlobal={sync.includeNotes}
                                    isNoteApplied={noteApplySet.has(item.key)}
                                    isNoteExpanded={expandedNotes.has(item.key)}
                                    hunks={
                                      hunksCache[item.key] ??
                                      item.noteDiff?.hunks ??
                                      []
                                    }
                                    expandedHunkBlocks={expandedHunkBlocks}
                                    onExpandHunkBlock={(blockKey) =>
                                      setExpandedHunkBlocks((prev) => {
                                        const next = new Set(prev);
                                        next.add(blockKey);
                                        return next;
                                      })
                                    }
                                    onToggle={() =>
                                      toggleSyncPlanSelection(item.key)
                                    }
                                    onToggleNoteApply={() =>
                                      toggleSyncPlanNoteApply(item.key)
                                    }
                                    onToggleExpandNote={() =>
                                      toggleExpandNote(item)
                                    }
                                    onFlip={() => flipSyncPlanItem(item.key)}
                                  />
                                ))}

                              {deletedItems.length >
                              (limits["deleted"] ?? 50) ? (
                                <div className="flex flex-wrap items-center justify-center gap-2 py-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs"
                                    onClick={() => showMore("deleted")}
                                  >
                                    Show 50 more (
                                    {deletedItems.length -
                                      (limits["deleted"] ?? 50)}{" "}
                                    remaining)
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs text-muted-foreground"
                                    onClick={() =>
                                      showAll("deleted", deletedItems.length)
                                    }
                                  >
                                    Show all ({deletedItems.length})
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  )}
                </>
              )}
            </>
          ) : null}

          {isRunning || sync.phase === "completed" ? (
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-border bg-surface/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {sync.phase === "rate_limited" ? (
                      <Clock className="h-4 w-4 shrink-0 animate-pulse text-warning" />
                    ) : sync.phase === "running" ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    ) : sync.phase === "paused" ? (
                      <Pause className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    )}
                    <span className="truncate text-sm font-medium text-foreground">
                      {sync.statusMessage}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-foreground">
                    {progressPct}% ({sync.processed}/{sync.total})
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      sync.phase === "rate_limited"
                        ? "bg-warning"
                        : "bg-primary",
                    )}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Synced: {sync.succeeded}</span>
                    {sync.skipped > 0 ? <span>Skipped: {sync.skipped}</span> : null}
                    <span
                      className={
                        sync.failed > 0 ? "font-medium text-destructive" : ""
                      }
                    >
                      Failed: {sync.failed}
                    </span>
                    {sync.currentTitle ? (
                      <span className="inline-flex max-w-full items-center gap-1 truncate text-foreground">
                        {sync.currentDirection === "koka_to_anilist" ? (
                          <ArrowRight className="h-3 w-3 shrink-0 text-primary" />
                        ) : (
                          <ArrowLeft className="h-3 w-3 shrink-0 text-primary" />
                        )}
                        <span className="truncate">{sync.currentTitle}</span>
                      </span>
                    ) : null}
                  </div>
                  {sync.rateLimit?.remaining !== null &&
                  sync.rateLimit?.remaining !== undefined ? (
                    <span className="font-mono text-[11px]">
                      Quota: {sync.rateLimit.remaining}
                      {sync.rateLimit.limit ? `/${sync.rateLimit.limit}` : ""}
                    </span>
                  ) : null}
                </div>

                {sync.phase === "rate_limited" ? (
                  <div className="flex items-start gap-2 rounded-lg border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-foreground">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <span>
                      AniList HTTP 429 limit reached. Waiting{" "}
                      {sync.retryCountdownSec}s before automatically resuming.
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Sync log ({sync.results.length})
                </p>
                <div className="space-y-1.5">
                  {sync.results.map((r) => (
                    <div
                      key={`${r.key}-${r.timestamp}`}
                      className={cn(
                        "flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs",
                        r.status === "failed"
                          ? "border-destructive/35 bg-destructive/10"
                          : "border-border bg-surface/60",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {r.status === "failed" ? (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                          ) : r.status === "skipped" ? (
                            <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                          )}
                          <span className="truncate font-medium text-foreground">
                            {r.title}
                          </span>
                          <DirectionTag
                            direction={r.direction}
                            canFlip={false}
                          />
                        </div>
                        {r.message ? (
                          <p
                            className={cn(
                              "mt-1 break-words text-[11px]",
                              r.status === "failed"
                                ? "text-destructive"
                                : "text-muted-foreground",
                            )}
                          >
                            {r.message}
                          </p>
                        ) : null}
                      </div>
                      <Badge
                        variant="secondary"
                        className="shrink-0 text-[10px] capitalize"
                      >
                        {r.status === "skipped" ? "skipped" : r.changeType}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-2 space-x-0 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2">
            {isRunning ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-3 text-xs font-medium sm:px-4"
                onClick={() => setAniListSyncDialogOpen(false)}
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Background
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-3 text-xs font-medium sm:px-4"
                onClick={() => resetAniListSyncPlan()}
              >
                <X className="h-3.5 w-3.5" />
                {sync.phase === "review" ? "Cancel" : "Close"}
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sync.phase === "review" &&
            sync.plan &&
            sync.plan.items.length > 0 ? (
              <Button
                type="button"
                size="sm"
                className={cn(
                  "h-9 px-3 text-xs font-semibold shadow-sm sm:px-4",
                  selectedStats.deletions > 0 && selectedStats.changes === 0
                    ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    : "",
                )}
                disabled={
                  selectedStats.total === 0 || selectedStats.blocking > 0
                }
                onClick={() => void runAniListSync()}
              >
                <Check className="h-3.5 w-3.5" />
                {confirmLabel}
              </Button>
            ) : null}

            {sync.phase === "running" || sync.phase === "rate_limited" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 text-xs font-medium sm:px-4"
                  onClick={() => pauseAniListSync()}
                >
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-9 px-3 text-xs font-medium sm:px-4"
                  onClick={() => cancelAniListSync()}
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </Button>
              </>
            ) : null}

            {sync.phase === "paused" ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 px-3 text-xs font-medium sm:px-4"
                  onClick={() => resumeAniListSync()}
                >
                  <Play className="h-3.5 w-3.5" />
                  Resume
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-9 px-3 text-xs font-medium sm:px-4"
                  onClick={() => cancelAniListSync()}
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </Button>
              </>
            ) : null}

            {sync.phase === "completed" && sync.failed > 0 ? (
              <Button
                type="button"
                size="sm"
                className="h-9 px-3 text-xs font-medium sm:px-4"
                onClick={() => void retryFailedAniListItems()}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry failed ({sync.failed})
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PlanEntryRow({
  item,
  selected,
  includeNotesGlobal,
  isNoteApplied,
  isNoteExpanded,
  hunks,
  expandedHunkBlocks,
  onExpandHunkBlock,
  onToggle,
  onToggleNoteApply,
  onToggleExpandNote,
  onFlip,
}: {
  item: AniListSyncPlanItem;
  selected: boolean;
  includeNotesGlobal: boolean;
  isNoteApplied: boolean;
  isNoteExpanded: boolean;
  hunks: DiffHunk[];
  expandedHunkBlocks: Set<string>;
  onExpandHunkBlock: (blockKey: string) => void;
  onToggle: () => void;
  onToggleNoteApply: () => void;
  onToggleExpandNote: () => void;
  onFlip: () => void;
}) {
  const sourceEntry =
    item.direction === "koka_to_anilist" ? item.localEntry : item.remoteEntry;
  const previewEntry = sourceEntry ?? item.localEntry ?? item.remoteEntry;
  const isDeletion = item.changeType === "deleted";
  const isShortened = Boolean(item.isShortenedNote);

  return (
    <div
      onClick={() => {
        if (!item.hasBlockingError) onToggle();
      }}
      className={cn(
        "group select-none rounded-xl border p-3 transition-all duration-150 sm:p-3.5",
        item.hasBlockingError
          ? "border-destructive/35 bg-destructive/5"
          : isDeletion
            ? selected
              ? "cursor-pointer border-destructive/60 bg-destructive/10 shadow-xs"
              : "cursor-pointer border-border/60 bg-card/50 hover:border-border"
            : isShortened
              ? selected
                ? "cursor-pointer border-destructive/40 bg-destructive/5 shadow-xs"
                : "cursor-pointer border-destructive/20 bg-destructive/5 opacity-60"
              : selected
                ? "cursor-pointer border-border bg-card shadow-xs hover:border-border/80"
                : "cursor-pointer border-border/40 bg-muted/15 opacity-60 hover:opacity-90",
      )}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        <div
          className="pt-0.5"
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          <Checkbox
            checked={selected}
            disabled={item.hasBlockingError}
            onCheckedChange={() => onToggle()}
            aria-label={`Select ${item.title}`}
            className={cn(
              "h-4 w-4 rounded transition-all",
              isDeletion && selected
                ? "border-destructive data-[state=checked]:bg-destructive data-[state=checked]:text-destructive-foreground"
                : "",
            )}
          />
        </div>

        <div className="shrink-0">
          {item.cover ? (
            <img
              src={item.cover}
              alt=""
              loading="lazy"
              className={cn(
                "h-14 w-10 rounded-md border border-border/60 object-cover shadow-xs sm:h-16 sm:w-11",
                isDeletion && selected ? "opacity-75 grayscale" : "",
              )}
            />
          ) : (
            <div className="flex h-14 w-10 items-center justify-center rounded-md border border-border/60 bg-secondary/80 text-[10px] text-muted-foreground sm:h-16 sm:w-11">
              No art
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "max-w-[260px] truncate text-xs font-semibold sm:max-w-md sm:text-sm",
                isDeletion && selected
                  ? "font-medium text-destructive line-through"
                  : "text-foreground",
              )}
              title={item.title}
            >
              {item.title}
            </span>
            <Badge
              variant="outline"
              className="h-4.5 px-1.5 text-[10px] font-normal uppercase tracking-wide text-muted-foreground"
            >
              {item.mediaType}
            </Badge>
            {item.changeType === "added" ? (
              <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.2 text-[10px] font-semibold text-primary">
                New
              </span>
            ) : null}
            {isDeletion ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded px-1.5 py-0.2 text-[10px] font-semibold",
                  selected
                    ? "border border-destructive/30 bg-destructive/15 text-destructive"
                    : "border border-border bg-secondary text-muted-foreground",
                )}
              >
                <Trash2 className="h-2.5 w-2.5" />
                {selected ? "Will be deleted" : "Keep"}
              </span>
            ) : null}
            {isShortened ? (
              <span className="inline-flex items-center gap-1 rounded border border-destructive/20 bg-destructive/10 px-1.5 py-0.2 text-[10px] font-semibold text-destructive">
                <AlertTriangle className="h-2.5 w-2.5" />
                Notes shortened −{item.noteDiff?.removedCount} lines
              </span>
            ) : null}
            <DirectionTag
              direction={item.direction}
              canFlip={item.canFlipDirection}
              onFlip={onFlip}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {item.fieldChanges.map((change) => (
              <span
                key={change.field}
                className={cn(
                  "inline-flex max-w-full flex-wrap items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]",
                  change.isDate
                    ? "border-primary/20 bg-primary/5 font-medium text-foreground"
                    : "border-border bg-secondary/60 text-foreground/90",
                )}
              >
                {change.isDate ? (
                  <Calendar className="mr-0.5 h-3 w-3 text-primary" />
                ) : null}
                <span className="text-muted-foreground">{change.label}:</span>
                <span className="text-muted-foreground/80 line-through">
                  {String(change.oldVal ?? "—")}
                </span>
                <ArrowRight className="h-2.5 w-2.5 shrink-0 text-muted-foreground/60" />
                <span
                  className={cn(
                    "font-semibold",
                    change.isDate ? "font-bold text-primary" : "text-foreground",
                  )}
                >
                  {String(change.newVal ?? "—")}
                </span>
              </span>
            ))}

            {item.noteDiff?.hasDiff ? (
              <button
                type="button"
                data-testid={`notes-diff-btn-${item.mediaId}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpandNote();
                }}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition-colors active:scale-95",
                  isNoteExpanded
                    ? "border-primary/40 bg-secondary text-foreground"
                    : "border-border bg-secondary/40 text-foreground/90 hover:bg-secondary",
                )}
              >
                <FileText className="h-3 w-3 text-primary" />
                <span>Notes diff</span>
                <span className="ml-0.5 font-mono text-[10px] font-semibold">
                  <span className="text-destructive">
                    −{item.noteDiff.removedCount}
                  </span>{" "}
                  <span className="font-bold text-primary">
                    +{item.noteDiff.addedCount}
                  </span>
                </span>
                {isNoteExpanded ? (
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-3 w-3 text-muted-foreground" />
                )}
              </button>
            ) : null}

            {item.noteDiff?.hasDiff && (!isNoteApplied || !includeNotesGlobal) ? (
              <span className="text-[10px] italic text-muted-foreground">
                (Note overwrite skipped)
              </span>
            ) : null}

            {item.changeType === "added" &&
            item.fieldChanges.length === 0 &&
            previewEntry ? (
              <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11px] text-foreground/80">
                <span className="font-medium text-foreground">
                  {previewEntry.status}
                </span>
                <span className="text-muted-foreground">·</span>
                <span>
                  Progress: {previewEntry.progress ?? 0}/
                  {previewEntry.media.episodes ??
                    previewEntry.media.chapters ??
                    "?"}
                </span>
                {previewEntry.score !== null &&
                previewEntry.score !== undefined ? (
                  <>
                    <span className="text-muted-foreground">·</span>
                    <span>Score: {previewEntry.score}</span>
                  </>
                ) : null}
              </span>
            ) : null}

            {isDeletion && previewEntry ? (
              <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-0.5 text-[11px] text-muted-foreground">
                <span>{previewEntry.status}</span>
                <span>·</span>
                <span>
                  Progress: {previewEntry.progress ?? 0}/
                  {previewEntry.media.episodes ??
                    previewEntry.media.chapters ??
                    "?"}
                </span>
              </span>
            ) : null}
          </div>

          {item.issues.length > 0 ? (
            <div className="space-y-1 pt-0.5">
              {item.issues.map((issue, idx) => (
                <div
                  key={`${issue.code}-${idx}`}
                  className={cn(
                    "flex items-start gap-1.5 rounded-md px-2 py-1 text-[11px]",
                    issue.severity === "error"
                      ? "bg-destructive/15 text-destructive"
                      : "bg-warning/15 text-foreground",
                  )}
                >
                  {issue.severity === "error" ? (
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  )}
                  <span className="min-w-0 break-words">{issue.message}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {isNoteExpanded && item.noteDiff ? (
        <div
          className="mt-3 space-y-2 border-t border-border/60 pt-3"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <label
              className="flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-foreground"
              onClick={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={isNoteApplied && includeNotesGlobal}
                disabled={!includeNotesGlobal}
                onCheckedChange={() => onToggleNoteApply()}
                className="h-3.5 w-3.5 rounded"
              />
              <span>Apply this note change</span>
              <span className="text-[11px] font-normal text-muted-foreground">
                (uncheck to keep existing note while syncing other fields)
              </span>
            </label>

            <span className="font-mono text-[11px] text-muted-foreground">
              {item.noteDiff.oldLineCount} lines → {item.noteDiff.newLineCount}{" "}
              lines
            </span>
          </div>

          <div
            data-testid={`notes-diff-view-${item.mediaId}`}
            className="select-text overflow-hidden rounded-lg border border-border bg-secondary/20 font-mono text-[11px] leading-relaxed"
          >
            {hunks.length === 0 ? (
              <div className="p-3 text-center text-xs text-muted-foreground">
                Computing line-by-line diff...
              </div>
            ) : (
              <div className="divide-y divide-border/40">
                {hunks.map((hunk) => {
                  const hunkBlockKey = `${item.key}:${hunk.id}`;
                  const isBlockExpanded = expandedHunkBlocks.has(hunkBlockKey);

                  if (hunk.collapsed && !isBlockExpanded) {
                    return (
                      <button
                        key={hunk.id}
                        type="button"
                        onClick={() => onExpandHunkBlock(hunkBlockKey)}
                        className="w-full cursor-pointer bg-secondary/50 px-3 py-1.5 text-center text-[10px] tracking-wide text-muted-foreground transition-colors hover:bg-secondary"
                      >
                        ··· Expand {hunk.collapsedCount ?? hunk.lines.length}{" "}
                        unchanged lines ···
                      </button>
                    );
                  }

                  return (
                    <div key={hunk.id} className="divide-y divide-border/20">
                      {hunk.lines.map((line, lIdx) => (
                        <div
                          key={lIdx}
                          className={cn(
                            "flex items-start px-2 py-0.5 transition-colors",
                            line.type === "add" &&
                              "border-l-2 border-primary bg-primary/10 text-primary",
                            line.type === "remove" &&
                              "border-l-2 border-destructive bg-destructive/10 text-destructive",
                            line.type === "equal" && "text-muted-foreground/90",
                          )}
                        >
                          <span className="w-8 shrink-0 select-none pr-2 text-right text-[10px] text-muted-foreground/40">
                            {line.oldLineNumber ?? ""}
                          </span>
                          <span className="w-8 shrink-0 select-none pr-2 text-right text-[10px] text-muted-foreground/40">
                            {line.newLineNumber ?? ""}
                          </span>
                          <span className="w-4 shrink-0 select-none text-center font-bold">
                            {line.type === "add"
                              ? "+"
                              : line.type === "remove"
                                ? "−"
                                : " "}
                          </span>
                          <span className="min-w-0 flex-1 whitespace-pre-wrap break-all pl-1">
                            {line.text || " "}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
