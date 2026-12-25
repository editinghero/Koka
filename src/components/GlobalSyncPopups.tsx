import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { AniListOAuthSyncDialog } from "@/components/AniListOAuthSyncDialog";
import { CreatorUpdatesDialog } from "@/components/CreatorUpdatesDialog";
import { SyncReviewDialog } from "@/components/SyncReviewDialog";
import {
  setAniListSyncDialogOpen,
  useAniListSync,
} from "@/lib/anilist-sync-manager";
import { dismissChatJob, useChatJobs } from "@/lib/chat-job-manager";
import {
  cancelImportReview,
  confirmImportReview,
  setImportReviewOpen,
  useImportManager,
} from "@/lib/import-manager";
import { cn } from "@/lib/utils";

export function GlobalSyncPopups() {
  const imp = useImportManager();
  const sync = useAniListSync();
  const chatJobs = useChatJobs();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const showImportPill =
    imp.busy !== null || (imp.reviewDiff !== null && !imp.reviewOpen);
  const showOAuthPill =
    !sync.dialogOpen &&
    (sync.phase === "planning" ||
      sync.phase === "running" ||
      sync.phase === "rate_limited" ||
      sync.phase === "paused" ||
      sync.phase === "review");
  const visibleChatJobs = chatJobs.filter((job) => {
    const isSameRoute = job.route === pathname;
    if (isSameRoute && job.status === "done") return false;
    return job.status === "running" || (!isSameRoute && (job.status === "done" || job.status === "error"));
  });

  return (
    <>
      {imp.reviewDiff ? (
        <SyncReviewDialog
          open={imp.reviewOpen}
          onOpenChange={(isOpen) => setImportReviewOpen(isOpen)}
          diffResult={imp.reviewDiff}
          onCancel={cancelImportReview}
          onConfirm={confirmImportReview}
          isApplying={imp.isApplyingReview}
        />
      ) : null}
      <AniListOAuthSyncDialog />
      <CreatorUpdatesDialog />
      {showImportPill || showOAuthPill || visibleChatJobs.length > 0 ? (
        <div className="fixed right-4 bottom-20 z-40 flex flex-col items-end gap-2 md:bottom-5">
          {visibleChatJobs.map((job) => (
            <button
              key={job.key}
              type="button"
              onClick={() => {
                if (job.status !== "running") {
                  dismissChatJob(job.key);
                }
                const animeMatch = /^\/anime\/(\d+)$/.exec(job.route);
                if (animeMatch && animeMatch[1]) {
                  void navigate({
                    to: "/anime/$id",
                    params: { id: animeMatch[1] },
                  });
                } else {
                  void navigate({ to: job.route as "/" });
                }
              }}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-full border glass-bottom-bar px-3.5 py-2 text-xs font-medium text-foreground shadow-[var(--shadow-lift)] transition-all hover:border-primary/50",
                job.status === "error"
                  ? "border-destructive/50"
                  : job.status === "done"
                    ? "border-emerald-500/50"
                    : "border-border/80",
              )}
            >
              {job.status === "running" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : job.status === "done" ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 text-destructive" />
              )}
              <span className="max-w-[200px] truncate">
                {job.status === "running"
                  ? `AI: ${job.label}`
                  : job.status === "done"
                    ? `Reply ready: ${job.label}`
                    : `AI error: ${job.label}`}
              </span>
            </button>
          ))}
          {showImportPill ? (
            <button
              type="button"
              onClick={() => {
                if (imp.reviewDiff) setImportReviewOpen(true);
              }}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-border/80 glass-bottom-bar px-3.5 py-2 text-xs font-medium text-foreground shadow-[var(--shadow-lift)] transition-all hover:border-primary/50"
            >
              {imp.busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-primary" />
              )}
              <span>
                {imp.busy
                  ? imp.busyLabel || "Importing in background..."
                  : `Import review ready (${imp.reviewDiff?.summary.totalVisible ?? 0})`}
              </span>
            </button>
          ) : null}
          {showOAuthPill ? (
            <button
              type="button"
              onClick={() => setAniListSyncDialogOpen(true)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-full border glass-bottom-bar px-3.5 py-2 text-xs font-medium text-foreground shadow-[var(--shadow-lift)] transition-all hover:border-primary/50",
                sync.phase === "rate_limited"
                  ? "border-warning/50"
                  : "border-border/80",
              )}
            >
              {sync.phase === "rate_limited" ? (
                <Clock className="h-3.5 w-3.5 animate-pulse text-warning" />
              ) : sync.phase === "running" || sync.phase === "planning" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <ArrowLeftRight className="h-3.5 w-3.5 text-primary" />
              )}
              <span>
                {sync.phase === "rate_limited"
                  ? `AniList cooldown ${sync.retryCountdownSec}s (${sync.processed}/${sync.total})`
                  : sync.phase === "running"
                    ? `Syncing AniList ${sync.processed}/${sync.total}`
                    : sync.phase === "paused"
                      ? `Sync paused (${sync.processed}/${sync.total})`
                      : sync.phase === "planning"
                        ? "Checking AniList lists..."
                        : `AniList sync ready (${sync.plan?.items.length ?? 0})`}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
