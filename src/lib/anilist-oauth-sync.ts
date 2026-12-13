import {
  computeNoteDiff,
  keyOf,
  type FieldDiff,
  type NoteDiff,
  type SyncChangeType,
} from "./import-diff";
import type { LibraryEntry, MediaType, Note, WatchStatus } from "./types";

export const ANILIST_RATE_LIMIT_PER_MIN = 30;
export const ANILIST_NOTES_MAX_CHARS = 6000;
export const ANILIST_PROGRESS_MAX = 32767;
export const ANILIST_REPEAT_MAX = 32767;
export const ANILIST_SCORE_MAX = 10;

export type SyncDirection = "push" | "pull" | "bidirectional";
export type ItemSyncDirection = "koka_to_anilist" | "anilist_to_koka";
export type SyncScope = "ALL" | "ANIME" | "MANGA";

export type AniListViewer = {
  id: number;
  name: string;
  avatar: string | null;
  displayAdultContent: boolean;
  scoreFormat: string;
};

export type AniListRemoteEntry = {
  listEntryId: number;
  entry: LibraryEntry;
  note?: Note | undefined;
};

export type AniListRateLimitInfo = {
  limit: number | null;
  remaining: number | null;
  resetAt: number | null;
  retryAfter: number | null;
};

export type ValidationSeverity = "error" | "warning";

export type EntryValidationCode =
  | "INVALID_MEDIA_ID"
  | "ACCOUNT_MISMATCH"
  | "SCORE_OUT_OF_RANGE"
  | "SCORE_FORMAT_ROUNDING"
  | "PROGRESS_NEGATIVE"
  | "PROGRESS_EXCEEDS_MAX"
  | "PROGRESS_OVER_INT_LIMIT"
  | "REPEAT_OUT_OF_RANGE"
  | "NOTES_TOO_LONG"
  | "INVALID_DATE"
  | "COMPLETED_BEFORE_STARTED"
  | "ADULT_CONTENT_DISABLED"
  | "MISSING_LIST_ENTRY_ID";

export type EntryValidationIssue = {
  code: EntryValidationCode;
  severity: ValidationSeverity;
  message: string;
  field?: string | undefined;
  autoFixable?: boolean | undefined;
};

export type AniListSyncPlanItem = {
  key: string;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  cover: string | null;
  changeType: SyncChangeType;
  direction: ItemSyncDirection;
  canFlipDirection: boolean;
  localEntry?: LibraryEntry | undefined;
  remoteEntry?: LibraryEntry | undefined;
  remoteListEntryId?: number | undefined;
  localNote?: Note | undefined;
  remoteNote?: Note | undefined;
  fieldChanges: FieldDiff[];
  noteDiff?: NoteDiff | undefined;
  isShortenedNote?: boolean | undefined;
  issues: EntryValidationIssue[];
  hasBlockingError: boolean;
  defaultIncluded: boolean;
};

export type AniListSyncPlanSummary = {
  totalItems: number;
  pushCount: number;
  pullCount: number;
  addedCount: number;
  updatedCount: number;
  deletedCount: number;
  unchangedCount: number;
  notesChangedCount: number;
  notesShortenedCount: number;
  errorCount: number;
  warningCount: number;
  blockingItemCount: number;
  animeCount: number;
  mangaCount: number;
  estimatedRequests: number;
  estimatedSeconds: number;
  exceedsRateWindow: boolean;
};

export type AniListSyncPlan = {
  targetUsername: string;
  viewerName: string | null;
  direction: SyncDirection;
  scope: SyncScope;
  accountMismatch: boolean;
  items: AniListSyncPlanItem[];
  summary: AniListSyncPlanSummary;
  globalWarnings: string[];
  globalErrors: string[];
};

export type SyncExecutionItemResult = {
  key: string;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  direction: ItemSyncDirection;
  changeType: SyncChangeType;
  status: "success" | "failed" | "skipped";
  message?: string | undefined;
  rateLimited?: boolean | undefined;
  timestamp: number;
};

export type FuzzyDateInput = {
  year: number | null;
  month: number | null;
  day: number | null;
};

export function parseIsoToFuzzyDate(
  iso: string | null | undefined,
): FuzzyDateInput | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidIsoDate(iso: string | null | undefined): boolean {
  if (!iso) return true;
  return parseIsoToFuzzyDate(iso) !== null;
}

export function normalizeIsoDate(iso: string | null | undefined): string | null {
  const parsed = parseIsoToFuzzyDate(iso);
  if (!parsed || !parsed.year) return null;
  const pad = (n: number | null) => String(n ?? 1).padStart(2, "0");
  return `${parsed.year}-${pad(parsed.month)}-${pad(parsed.day)}`;
}

export function normalizeComparableScore(
  score: number | null | undefined,
): number | null {
  if (score === null || score === undefined || !Number.isFinite(score) || score <= 0) {
    return null;
  }
  return Math.round(score * 10) / 10;
}

export function normalizeComparableRepeat(repeat: number | null | undefined): number {
  if (repeat === null || repeat === undefined || !Number.isFinite(repeat) || repeat <= 0) {
    return 0;
  }
  return Math.floor(repeat);
}

export function normalizeNoteText(body: string | null | undefined): string {
  return (body ?? "").replace(/\r\n/g, "\n").trim();
}

export function effectiveAniListStatus(entry: LibraryEntry): WatchStatus {
  if (entry.isRewatching) return "REPEATING";
  return entry.status;
}

export function validateEntryForAniList(
  entry: LibraryEntry,
  noteBody: string | undefined,
  viewer: AniListViewer | null,
  options?: { isDelete?: boolean; remoteListEntryId?: number },
): EntryValidationIssue[] {
  const issues: EntryValidationIssue[] = [];

  if (!Number.isInteger(entry.media.id) || entry.media.id <= 0) {
    issues.push({
      code: "INVALID_MEDIA_ID",
      severity: "error",
      field: "mediaId",
      message: "Missing valid AniList media ID",
    });
  }

  if (options?.isDelete) {
    if (!options.remoteListEntryId) {
      issues.push({
        code: "MISSING_LIST_ENTRY_ID",
        severity: "error",
        field: "listEntryId",
        message: "Missing AniList list entry ID for deletion",
      });
    }
    return issues;
  }

  const score = entry.score ?? null;
  if (score !== null) {
    if (!Number.isFinite(score) || score < 0 || score > ANILIST_SCORE_MAX) {
      issues.push({
        code: "SCORE_OUT_OF_RANGE",
        severity: "error",
        field: "score",
        message: `Score ${score} exceeds AniList 0-${ANILIST_SCORE_MAX} range`,
      });
    } else if (
      viewer &&
      score % 1 !== 0 &&
      viewer.scoreFormat !== "POINT_10_DECIMAL" &&
      viewer.scoreFormat !== "POINT_100"
    ) {
      issues.push({
        code: "SCORE_FORMAT_ROUNDING",
        severity: "warning",
        field: "score",
        message: `Decimal score ${score} will be rounded by AniList ${viewer.scoreFormat} setting`,
        autoFixable: true,
      });
    }
  }

  const progress = entry.progress ?? 0;
  if (!Number.isFinite(progress) || progress < 0) {
    issues.push({
      code: "PROGRESS_NEGATIVE",
      severity: "error",
      field: "progress",
      message: `Progress ${progress} cannot be negative`,
    });
  } else if (progress > ANILIST_PROGRESS_MAX) {
    issues.push({
      code: "PROGRESS_OVER_INT_LIMIT",
      severity: "error",
      field: "progress",
      message: `Progress ${progress} exceeds AniList max (${ANILIST_PROGRESS_MAX})`,
    });
  } else {
    const knownMax =
      entry.media.type === "MANGA"
        ? entry.media.chapters ?? null
        : entry.media.episodes ?? null;
    if (knownMax && knownMax > 0 && progress > knownMax) {
      const unit = entry.media.type === "MANGA" ? "chapters" : "episodes";
      issues.push({
        code: "PROGRESS_EXCEEDS_MAX",
        severity: "warning",
        field: "progress",
        message: `Progress ${progress} exceeds total ${knownMax} ${unit} (will be clamped to ${knownMax})`,
        autoFixable: true,
      });
    }
  }

  const repeat = entry.repeat ?? null;
  if (repeat !== null && (repeat < 0 || repeat > ANILIST_REPEAT_MAX)) {
    issues.push({
      code: "REPEAT_OUT_OF_RANGE",
      severity: "error",
      field: "repeat",
      message: `Repeat count ${repeat} is outside AniList 0-${ANILIST_REPEAT_MAX} limit`,
    });
  }

  const body = noteBody?.trim() ?? "";
  if (body.length > ANILIST_NOTES_MAX_CHARS) {
    issues.push({
      code: "NOTES_TOO_LONG",
      severity: "warning",
      field: "notes",
      message: `Note is ${body.length.toLocaleString()} chars (AniList limit is ${ANILIST_NOTES_MAX_CHARS.toLocaleString()}; will be truncated if enabled)`,
      autoFixable: true,
    });
  }

  if (entry.startedAt && !isValidIsoDate(entry.startedAt)) {
    issues.push({
      code: "INVALID_DATE",
      severity: "warning",
      field: "startedAt",
      message: `Invalid start date "${entry.startedAt}" (will be skipped)`,
      autoFixable: true,
    });
  }

  if (entry.completedAt && !isValidIsoDate(entry.completedAt)) {
    issues.push({
      code: "INVALID_DATE",
      severity: "warning",
      field: "completedAt",
      message: `Invalid finish date "${entry.completedAt}" (will be skipped)`,
      autoFixable: true,
    });
  }

  if (
    entry.startedAt &&
    entry.completedAt &&
    isValidIsoDate(entry.startedAt) &&
    isValidIsoDate(entry.completedAt) &&
    entry.completedAt < entry.startedAt
  ) {
    issues.push({
      code: "COMPLETED_BEFORE_STARTED",
      severity: "warning",
      field: "completedAt",
      message: `Finish date (${entry.completedAt}) is earlier than start date (${entry.startedAt})`,
    });
  }

  if (entry.media.isAdult && viewer && !viewer.displayAdultContent) {
    issues.push({
      code: "ADULT_CONTENT_DISABLED",
      severity: "warning",
      field: "media",
      message: "18+ entry while AniList adult content setting is turned off",
    });
  }

  return issues;
}

function resolveKnownTotal(
  source: LibraryEntry,
  target?: LibraryEntry,
): number | null {
  const isManga =
    source.media.type === "MANGA" || target?.media.type === "MANGA";
  const total = isManga
    ? (source.media.chapters ?? target?.media.chapters ?? null)
    : (source.media.episodes ?? target?.media.episodes ?? null);
  return total && total > 0 ? total : null;
}

function compareEntries(
  source: LibraryEntry,
  target: LibraryEntry,
  options?: { forAniListTarget?: boolean },
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  const srcStatus = effectiveAniListStatus(source);
  const tgtStatus = effectiveAniListStatus(target);

  if (tgtStatus !== srcStatus) {
    diffs.push({
      field: "status",
      label: "Status",
      oldVal: tgtStatus,
      newVal: srcStatus,
    });
  }

  const knownTotal = resolveKnownTotal(source, target);
  const rawSrcProgress = Math.max(0, Math.floor(source.progress ?? 0));
  const rawTgtProgress = Math.max(0, Math.floor(target.progress ?? 0));
  const srcProgress =
    options?.forAniListTarget && srcStatus === "COMPLETED" && knownTotal
      ? knownTotal
      : rawSrcProgress;

  if (rawTgtProgress !== srcProgress) {
    diffs.push({
      field: "progress",
      label: "Progress",
      oldVal: rawTgtProgress,
      newVal: srcProgress,
    });
  }
  const oldScore = normalizeComparableScore(target.score);
  const newScore = normalizeComparableScore(source.score);
  if (oldScore !== newScore) {
    diffs.push({
      field: "score",
      label: "Score",
      oldVal: oldScore,
      newVal: newScore,
    });
  }
  const oldStarted = normalizeIsoDate(target.startedAt);
  const newStarted = normalizeIsoDate(source.startedAt);
  if (oldStarted !== newStarted) {
    diffs.push({
      field: "startedAt",
      label: "Started",
      oldVal: oldStarted,
      newVal: newStarted,
      isDate: true,
    });
  }
  const oldCompleted = normalizeIsoDate(target.completedAt);
  const newCompleted = normalizeIsoDate(source.completedAt);
  if (oldCompleted !== newCompleted) {
    diffs.push({
      field: "completedAt",
      label: "Completed",
      oldVal: oldCompleted,
      newVal: newCompleted,
      isDate: true,
    });
  }
  const oldRepeat = normalizeComparableRepeat(target.repeat);
  const newRepeat = normalizeComparableRepeat(source.repeat);
  if (oldRepeat !== newRepeat) {
    diffs.push({
      field: "repeat",
      label: "Repeat",
      oldVal: oldRepeat,
      newVal: newRepeat,
    });
  }
  return diffs;
}

export function buildAniListSyncPlan(input: {
  localEntries: LibraryEntry[];
  localNotes: Note[];
  remoteEntries: AniListRemoteEntry[];
  direction: SyncDirection;
  scope: SyncScope;
  targetUsername: string;
  viewer: AniListViewer | null;
}): AniListSyncPlan {
  const {
    localEntries,
    localNotes,
    remoteEntries,
    direction,
    scope,
    targetUsername,
    viewer,
  } = input;

  const allowedTypes: MediaType[] =
    scope === "ALL" ? ["ANIME", "MANGA"] : [scope];

  const localMap = new Map<string, LibraryEntry>();
  for (const e of localEntries) {
    const t: MediaType = e.media.type === "MANGA" ? "MANGA" : "ANIME";
    if (!allowedTypes.includes(t)) continue;
    localMap.set(keyOf(t, e.media.id), e);
  }

  const localNoteMap = new Map<string, Note>();
  for (const n of localNotes) {
    const t: MediaType = n.mediaType === "MANGA" ? "MANGA" : "ANIME";
    if (!allowedTypes.includes(t)) continue;
    if (n.body.trim()) localNoteMap.set(keyOf(t, n.animeId), n);
  }

  const remoteMap = new Map<string, AniListRemoteEntry>();
  for (const r of remoteEntries) {
    const t: MediaType = r.entry.media.type === "MANGA" ? "MANGA" : "ANIME";
    if (!allowedTypes.includes(t)) continue;
    remoteMap.set(keyOf(t, r.entry.media.id), r);
  }

  const allKeys = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);
  const trimmedTarget = targetUsername.trim();
  const accountMismatch =
    Boolean(viewer && trimmedTarget) &&
    viewer!.name.toLowerCase() !== trimmedTarget.toLowerCase();

  const items: AniListSyncPlanItem[] = [];
  let unchangedCount = 0;

  for (const k of allKeys) {
    const local = localMap.get(k);
    const remote = remoteMap.get(k);
    const localNote = localNoteMap.get(k);
    const remoteNote = remote?.note;

    if (direction === "push") {
      if (local && !remote) {
        const issues = validateEntryForAniList(local, localNote?.body, viewer);
        if (accountMismatch) {
          issues.unshift({
            code: "ACCOUNT_MISMATCH",
            severity: "error",
            message: `OAuth account @${viewer?.name} cannot write to @${trimmedTarget}`,
          });
        }
        const hasBlockingError = issues.some((i) => i.severity === "error");
        const t: MediaType = local.media.type === "MANGA" ? "MANGA" : "ANIME";
        items.push({
          key: k,
          mediaId: local.media.id,
          mediaType: t,
          title: local.media.title,
          cover: local.media.cover ?? null,
          changeType: "added",
          direction: "koka_to_anilist",
          canFlipDirection: false,
          localEntry: local,
          localNote,
          fieldChanges: [],
          noteDiff: localNote?.body.trim()
            ? computeNoteDiff("", localNote.body)
            : undefined,
          issues,
          hasBlockingError,
          defaultIncluded: !hasBlockingError,
        });
      } else if (local && remote) {
        const fieldChanges = compareEntries(local, remote.entry, {
          forAniListTarget: true,
        });
        const oldBody = normalizeNoteText(remoteNote?.body);
        const newBody = normalizeNoteText(localNote?.body);
        const noteDiff =
          oldBody !== newBody ? computeNoteDiff(oldBody, newBody) : undefined;
        if (fieldChanges.length === 0 && !noteDiff?.hasDiff) {
          unchangedCount++;
          continue;
        }
        const issues = validateEntryForAniList(local, localNote?.body, viewer);
        if (accountMismatch) {
          issues.unshift({
            code: "ACCOUNT_MISMATCH",
            severity: "error",
            message: `OAuth account @${viewer?.name} cannot write to @${trimmedTarget}`,
          });
        }
        const hasBlockingError = issues.some((i) => i.severity === "error");
        const t: MediaType = local.media.type === "MANGA" ? "MANGA" : "ANIME";
        items.push({
          key: k,
          mediaId: local.media.id,
          mediaType: t,
          title: local.media.title,
          cover: local.media.cover ?? remote.entry.media.cover ?? null,
          changeType: "updated",
          direction: "koka_to_anilist",
          canFlipDirection: false,
          localEntry: local,
          remoteEntry: remote.entry,
          remoteListEntryId: remote.listEntryId,
          localNote,
          remoteNote,
          fieldChanges,
          noteDiff: noteDiff?.hasDiff ? noteDiff : undefined,
          issues,
          hasBlockingError,
          defaultIncluded: !hasBlockingError,
        });
      } else if (!local && remote) {
        const issues = validateEntryForAniList(remote.entry, undefined, viewer, {
          isDelete: true,
          remoteListEntryId: remote.listEntryId,
        });
        if (accountMismatch) {
          issues.unshift({
            code: "ACCOUNT_MISMATCH",
            severity: "error",
            message: `OAuth account @${viewer?.name} cannot delete from @${trimmedTarget}`,
          });
        }
        const hasBlockingError = issues.some((i) => i.severity === "error");
        const t: MediaType =
          remote.entry.media.type === "MANGA" ? "MANGA" : "ANIME";
        items.push({
          key: k,
          mediaId: remote.entry.media.id,
          mediaType: t,
          title: remote.entry.media.title,
          cover: remote.entry.media.cover ?? null,
          changeType: "deleted",
          direction: "koka_to_anilist",
          canFlipDirection: false,
          remoteEntry: remote.entry,
          remoteListEntryId: remote.listEntryId,
          remoteNote,
          fieldChanges: [],
          issues,
          hasBlockingError,
          defaultIncluded: false,
        });
      }
      continue;
    }

    if (direction === "pull") {
      if (remote && !local) {
        const t: MediaType =
          remote.entry.media.type === "MANGA" ? "MANGA" : "ANIME";
        items.push({
          key: k,
          mediaId: remote.entry.media.id,
          mediaType: t,
          title: remote.entry.media.title,
          cover: remote.entry.media.cover ?? null,
          changeType: "added",
          direction: "anilist_to_koka",
          canFlipDirection: false,
          remoteEntry: remote.entry,
          remoteListEntryId: remote.listEntryId,
          remoteNote,
          fieldChanges: [],
          noteDiff: remoteNote?.body.trim()
            ? computeNoteDiff("", remoteNote.body)
            : undefined,
          issues: [],
          hasBlockingError: false,
          defaultIncluded: true,
        });
      } else if (remote && local) {
        const fieldChanges = compareEntries(remote.entry, local);
        const oldBody = normalizeNoteText(localNote?.body);
        const newBody = normalizeNoteText(remoteNote?.body);
        const noteDiff =
          oldBody !== newBody ? computeNoteDiff(oldBody, newBody) : undefined;
        if (fieldChanges.length === 0 && !noteDiff?.hasDiff) {
          unchangedCount++;
          continue;
        }
        const t: MediaType =
          remote.entry.media.type === "MANGA" ? "MANGA" : "ANIME";
        items.push({
          key: k,
          mediaId: remote.entry.media.id,
          mediaType: t,
          title: remote.entry.media.title,
          cover: remote.entry.media.cover ?? local.media.cover ?? null,
          changeType: "updated",
          direction: "anilist_to_koka",
          canFlipDirection: false,
          localEntry: local,
          remoteEntry: remote.entry,
          remoteListEntryId: remote.listEntryId,
          localNote,
          remoteNote,
          fieldChanges,
          noteDiff: noteDiff?.hasDiff ? noteDiff : undefined,
          issues: [],
          hasBlockingError: false,
          defaultIncluded: true,
        });
      } else if (local && !remote) {
        const t: MediaType = local.media.type === "MANGA" ? "MANGA" : "ANIME";
        items.push({
          key: k,
          mediaId: local.media.id,
          mediaType: t,
          title: local.media.title,
          cover: local.media.cover ?? null,
          changeType: "deleted",
          direction: "anilist_to_koka",
          canFlipDirection: false,
          localEntry: local,
          localNote,
          fieldChanges: [],
          issues: [],
          hasBlockingError: false,
          defaultIncluded: false,
        });
      }
      continue;
    }

    if (local && !remote) {
      const issues = validateEntryForAniList(local, localNote?.body, viewer);
      if (accountMismatch) {
        issues.unshift({
          code: "ACCOUNT_MISMATCH",
          severity: "error",
          message: `OAuth account @${viewer?.name} cannot write to @${trimmedTarget}`,
        });
      }
      const hasBlockingError = issues.some((i) => i.severity === "error");
      const t: MediaType = local.media.type === "MANGA" ? "MANGA" : "ANIME";
      items.push({
        key: k,
        mediaId: local.media.id,
        mediaType: t,
        title: local.media.title,
        cover: local.media.cover ?? null,
        changeType: "added",
        direction: "koka_to_anilist",
        canFlipDirection: false,
        localEntry: local,
        localNote,
        fieldChanges: [],
        noteDiff: localNote?.body.trim()
          ? computeNoteDiff("", localNote.body)
          : undefined,
        issues,
        hasBlockingError,
        defaultIncluded: !hasBlockingError,
      });
    } else if (remote && !local) {
      const t: MediaType =
        remote.entry.media.type === "MANGA" ? "MANGA" : "ANIME";
      items.push({
        key: k,
        mediaId: remote.entry.media.id,
        mediaType: t,
        title: remote.entry.media.title,
        cover: remote.entry.media.cover ?? null,
        changeType: "added",
        direction: "anilist_to_koka",
        canFlipDirection: false,
        remoteEntry: remote.entry,
        remoteListEntryId: remote.listEntryId,
        remoteNote,
        fieldChanges: [],
        noteDiff: remoteNote?.body.trim()
          ? computeNoteDiff("", remoteNote.body)
          : undefined,
        issues: [],
        hasBlockingError: false,
        defaultIncluded: true,
      });
    } else if (local && remote) {
      const localNewer = (local.updatedAt ?? 0) >= (remote.entry.updatedAt ?? 0);
      const chosenDir: ItemSyncDirection = localNewer
        ? "koka_to_anilist"
        : "anilist_to_koka";
      const fieldChanges =
        chosenDir === "koka_to_anilist"
          ? compareEntries(local, remote.entry, { forAniListTarget: true })
          : compareEntries(remote.entry, local);
      const oldBody =
        chosenDir === "koka_to_anilist"
          ? normalizeNoteText(remoteNote?.body)
          : normalizeNoteText(localNote?.body);
      const newBody =
        chosenDir === "koka_to_anilist"
          ? normalizeNoteText(localNote?.body)
          : normalizeNoteText(remoteNote?.body);
      const noteDiff =
        oldBody !== newBody ? computeNoteDiff(oldBody, newBody) : undefined;

      if (fieldChanges.length === 0 && !noteDiff?.hasDiff) {
        unchangedCount++;
        continue;
      }

      const issues =
        chosenDir === "koka_to_anilist"
          ? validateEntryForAniList(local, localNote?.body, viewer)
          : [];
      if (chosenDir === "koka_to_anilist" && accountMismatch) {
        issues.unshift({
          code: "ACCOUNT_MISMATCH",
          severity: "error",
          message: `OAuth account @${viewer?.name} cannot write to @${trimmedTarget}`,
        });
      }
      const hasBlockingError = issues.some((i) => i.severity === "error");
      const t: MediaType = local.media.type === "MANGA" ? "MANGA" : "ANIME";
      items.push({
        key: k,
        mediaId: local.media.id,
        mediaType: t,
        title: local.media.title,
        cover: local.media.cover ?? remote.entry.media.cover ?? null,
        changeType: "updated",
        direction: chosenDir,
        canFlipDirection: true,
        localEntry: local,
        remoteEntry: remote.entry,
        remoteListEntryId: remote.listEntryId,
        localNote,
        remoteNote,
        fieldChanges,
        noteDiff: noteDiff?.hasDiff ? noteDiff : undefined,
        issues,
        hasBlockingError,
        defaultIncluded: !hasBlockingError,
      });
    }
  }

  const orderWeight = (item: AniListSyncPlanItem) => {
    if (item.hasBlockingError) return 0;
    if (item.issues.length > 0) return 1;
    if (item.changeType === "updated") return 2;
    if (item.changeType === "added") return 3;
    return 4;
  };

  items.sort((a, b) => {
    const w = orderWeight(a) - orderWeight(b);
    if (w !== 0) return w;
    return a.title.localeCompare(b.title);
  });

  return finalizePlan({
    targetUsername: trimmedTarget,
    viewerName: viewer?.name ?? null,
    direction,
    scope,
    accountMismatch,
    items,
    unchangedCount,
    viewer,
  });
}

export function flipPlanItemDirection(
  plan: AniListSyncPlan,
  itemKey: string,
  viewer: AniListViewer | null,
): AniListSyncPlan {
  const nextItems = plan.items.map((item) => {
    if (item.key !== itemKey || !item.canFlipDirection) return item;
    if (!item.localEntry || !item.remoteEntry) return item;
    const nextDir: ItemSyncDirection =
      item.direction === "koka_to_anilist"
        ? "anilist_to_koka"
        : "koka_to_anilist";
    const fieldChanges =
      nextDir === "koka_to_anilist"
        ? compareEntries(item.localEntry, item.remoteEntry, {
            forAniListTarget: true,
          })
        : compareEntries(item.remoteEntry, item.localEntry);
    const oldBody =
      nextDir === "koka_to_anilist"
        ? normalizeNoteText(item.remoteNote?.body)
        : normalizeNoteText(item.localNote?.body);
    const newBody =
      nextDir === "koka_to_anilist"
        ? normalizeNoteText(item.localNote?.body)
        : normalizeNoteText(item.remoteNote?.body);
    const noteDiff =
      oldBody !== newBody ? computeNoteDiff(oldBody, newBody) : undefined;
    const issues =
      nextDir === "koka_to_anilist"
        ? validateEntryForAniList(item.localEntry, item.localNote?.body, viewer)
        : [];
    if (nextDir === "koka_to_anilist" && plan.accountMismatch) {
      issues.unshift({
        code: "ACCOUNT_MISMATCH",
        severity: "error",
        message: `OAuth account @${viewer?.name} cannot write to @${plan.targetUsername}`,
      });
    }
    const hasBlockingError = issues.some((i) => i.severity === "error");
    return {
      ...item,
      direction: nextDir,
      fieldChanges,
      noteDiff: noteDiff?.hasDiff ? noteDiff : undefined,
      issues,
      hasBlockingError,
    };
  });

  return finalizePlan({
    targetUsername: plan.targetUsername,
    viewerName: plan.viewerName,
    direction: plan.direction,
    scope: plan.scope,
    accountMismatch: plan.accountMismatch,
    items: nextItems,
    unchangedCount: plan.summary.unchangedCount,
    viewer,
  });
}

function finalizePlan(input: {
  targetUsername: string;
  viewerName: string | null;
  direction: SyncDirection;
  scope: SyncScope;
  accountMismatch: boolean;
  items: AniListSyncPlanItem[];
  unchangedCount: number;
  viewer: AniListViewer | null;
}): AniListSyncPlan {
  const {
    targetUsername,
    viewerName,
    direction,
    scope,
    accountMismatch,
    items,
    unchangedCount,
  } = input;

  let pushCount = 0;
  let pullCount = 0;
  let addedCount = 0;
  let updatedCount = 0;
  let deletedCount = 0;
  let notesChangedCount = 0;
  let notesShortenedCount = 0;
  let errorCount = 0;
  let warningCount = 0;
  let blockingItemCount = 0;
  let animeCount = 0;
  let mangaCount = 0;

  const enrichedItems = items.map((item) => {
    const isShortenedNote = Boolean(
      item.noteDiff?.hasDiff &&
        item.noteDiff.oldLineCount > 0 &&
        item.noteDiff.newLineCount < item.noteDiff.oldLineCount &&
        item.noteDiff.removedCount > 0,
    );
    return isShortenedNote ? { ...item, isShortenedNote: true } : { ...item, isShortenedNote: false };
  });

  for (const item of enrichedItems) {
    if (item.direction === "koka_to_anilist") pushCount++;
    else pullCount++;

    if (item.changeType === "added") addedCount++;
    else if (item.changeType === "updated") updatedCount++;
    else deletedCount++;

    if (item.noteDiff?.hasDiff) {
      notesChangedCount++;
      if (item.isShortenedNote) notesShortenedCount++;
    }

    if (item.mediaType === "ANIME") animeCount++;
    else mangaCount++;

    if (item.hasBlockingError) blockingItemCount++;
    for (const issue of item.issues) {
      if (issue.severity === "error") errorCount++;
      else warningCount++;
    }
  }

  const estimatedRequests = pushCount;
  const estimatedSeconds = Math.ceil(estimatedRequests * 2.1);
  const exceedsRateWindow = estimatedRequests > ANILIST_RATE_LIMIT_PER_MIN;

  const globalErrors: string[] = [];
  const globalWarnings: string[] = [];

  if (accountMismatch && pushCount > 0) {
    globalErrors.push(
      `Connected AniList account (@${viewerName}) differs from target username (@${targetUsername}). AniList OAuth only allows writing to @${viewerName}.`,
    );
  }
  if (exceedsRateWindow) {
    globalWarnings.push(
      `${estimatedRequests} AniList writes exceed the ${ANILIST_RATE_LIMIT_PER_MIN} req/min burst window. Syncer will automatically pace requests and pause on HTTP 429 cooldowns.`,
    );
  }
  if (warningCount > 0) {
    globalWarnings.push(
      `${warningCount} AniList limit warning${warningCount === 1 ? "" : "s"} detected across entries (e.g. progress cap, note length, or score format rounding).`,
    );
  }

  return {
    targetUsername,
    viewerName,
    direction,
    scope,
    accountMismatch,
    items: enrichedItems,
    summary: {
      totalItems: enrichedItems.length,
      pushCount,
      pullCount,
      addedCount,
      updatedCount,
      deletedCount,
      unchangedCount,
      notesChangedCount,
      notesShortenedCount,
      errorCount,
      warningCount,
      blockingItemCount,
      animeCount,
      mangaCount,
      estimatedRequests,
      estimatedSeconds,
      exceedsRateWindow,
    },
    globalWarnings,
    globalErrors,
  };
}

export function buildSaveMediaListVariables(
  entry: LibraryEntry,
  noteBody: string | undefined,
  options: {
    includeNotes: boolean;
    autoClampLimits: boolean;
    knownTotal?: number | null;
    clearEmptyNotes?: boolean;
    clearEmptyStartedAt?: boolean;
    clearEmptyCompletedAt?: boolean;
    clearNotesAsNull?: boolean;
  },
): Record<string, unknown> {
  const status = effectiveAniListStatus(entry);
  const vars: Record<string, unknown> = {
    mediaId: entry.media.id,
    status,
  };

  const maxKnown =
    (entry.media.type === "MANGA"
      ? entry.media.chapters ?? null
      : entry.media.episodes ?? null) ??
    options.knownTotal ??
    null;

  let progress = Math.max(0, Math.floor(entry.progress ?? 0));
  if (status === "COMPLETED" && maxKnown && maxKnown > 0) {
    progress = maxKnown;
  }
  if (options.autoClampLimits) {
    if (maxKnown && maxKnown > 0 && progress > maxKnown) {
      progress = maxKnown;
    }
    if (progress > ANILIST_PROGRESS_MAX) {
      progress = ANILIST_PROGRESS_MAX;
    }
  }
  vars["progress"] = progress;

  if (entry.score !== null && entry.score !== undefined && entry.score > 0) {
    const clampedScore = options.autoClampLimits
      ? Math.min(ANILIST_SCORE_MAX, Math.max(0, entry.score))
      : entry.score;
    vars["scoreRaw"] = Math.round(clampedScore * 10);
  } else {
    vars["scoreRaw"] = 0;
  }

  const repeatVal = normalizeComparableRepeat(entry.repeat);
  vars["repeat"] = options.autoClampLimits
    ? Math.min(ANILIST_REPEAT_MAX, repeatVal)
    : repeatVal;

  const startedAt = parseIsoToFuzzyDate(entry.startedAt);
  if (startedAt) {
    vars["startedAt"] = startedAt;
  } else if (options.clearEmptyStartedAt) {
    vars["startedAt"] = { year: null, month: null, day: null };
  }

  const completedAt = parseIsoToFuzzyDate(entry.completedAt);
  if (completedAt) {
    vars["completedAt"] = completedAt;
  } else if (options.clearEmptyCompletedAt) {
    vars["completedAt"] = { year: null, month: null, day: null };
  }

  if (options.includeNotes) {
    const clean = normalizeNoteText(noteBody);
    if (clean) {
      vars["notes"] =
        options.autoClampLimits && clean.length > ANILIST_NOTES_MAX_CHARS
          ? clean.slice(0, ANILIST_NOTES_MAX_CHARS)
          : clean;
    } else if (options.clearEmptyNotes || noteBody !== undefined) {
      vars["notes"] = options.clearNotesAsNull ? null : "";
    }
  }

  return vars;
}

export function computeRetryWaitSeconds(
  rateLimit: AniListRateLimitInfo | null | undefined,
  attempt: number,
): number {
  if (rateLimit?.retryAfter && rateLimit.retryAfter > 0) {
    return Math.min(120, Math.max(2, Math.ceil(rateLimit.retryAfter) + 1));
  }
  if (rateLimit?.resetAt && rateLimit.resetAt > 0) {
    const diff = Math.ceil(rateLimit.resetAt - Date.now() / 1000) + 1;
    if (diff > 0) return Math.min(120, Math.max(2, diff));
  }
  return Math.min(65, 15 * Math.max(1, attempt));
}
