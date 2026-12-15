import test from "node:test";
import assert from "node:assert/strict";
import {
  ANILIST_NOTES_MAX_CHARS,
  buildAniListSyncPlan,
  buildSaveMediaListVariables,
  computeRetryWaitSeconds,
  flipPlanItemDirection,
  parseIsoToFuzzyDate,
  validateEntryForAniList,
  type AniListRemoteEntry,
  type AniListViewer,
} from "./anilist-oauth-sync";
import type { LibraryEntry, Note } from "./types";

function makeEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    media: {
      id: 1,
      type: "ANIME",
      title: "Cowboy Bebop",
      episodes: 26,
      chapters: null,
      cover: null,
      isAdult: false,
      ...(overrides.media ?? {}),
    },
    status: "COMPLETED",
    progress: 26,
    score: 9.5,
    startedAt: "2024-01-02",
    completedAt: "2024-01-20",
    repeat: 1,
    updatedAt: 2000,
    addedAt: 1000,
    ...overrides,
  };
}

const viewer: AniListViewer = {
  id: 42,
  name: "kokaneko",
  avatar: null,
  displayAdultContent: false,
  scoreFormat: "POINT_10",
};

test("parseIsoToFuzzyDate parses valid dates and rejects invalid ones", () => {
  assert.deepEqual(parseIsoToFuzzyDate("2025-03-14"), {
    year: 2025,
    month: 3,
    day: 14,
  });
  assert.equal(parseIsoToFuzzyDate("not-a-date"), null);
  assert.equal(parseIsoToFuzzyDate("2025-13-01"), null);
  assert.equal(parseIsoToFuzzyDate(null), null);
});

test("validateEntryForAniList flags AniList limits and errors", () => {
  const entry = makeEntry({
    media: { id: 10, type: "ANIME", title: "Test", episodes: 12, isAdult: true },
    progress: 15,
    score: 8.5,
    startedAt: "2025-05-10",
    completedAt: "2025-05-01",
    repeat: -1,
  });
  assert.equal(ANILIST_NOTES_MAX_CHARS, 6000);
  const longNote = "x".repeat(ANILIST_NOTES_MAX_CHARS + 50);
  const issues = validateEntryForAniList(entry, longNote, viewer);
  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has("SCORE_FORMAT_ROUNDING"));
  assert.ok(codes.has("PROGRESS_EXCEEDS_MAX"));
  assert.ok(codes.has("REPEAT_OUT_OF_RANGE"));
  assert.ok(codes.has("NOTES_TOO_LONG"));
  assert.ok(codes.has("COMPLETED_BEFORE_STARTED"));
  assert.ok(codes.has("ADULT_CONTENT_DISABLED"));
});

test("buildAniListSyncPlan flags account mismatch on push", () => {
  const local = [makeEntry({ media: { id: 100, type: "ANIME", title: "Frieren", episodes: 28 } })];
  const plan = buildAniListSyncPlan({
    localEntries: local,
    localNotes: [],
    remoteEntries: [],
    direction: "push",
    scope: "ALL",
    targetUsername: "someone_else",
    viewer,
  });
  assert.equal(plan.accountMismatch, true);
  assert.equal(plan.summary.blockingItemCount, 1);
  assert.equal(plan.items[0]?.defaultIncluded, false);
  assert.ok(plan.globalErrors.length > 0);
});

test("buildAniListSyncPlan bidirectional resolves newer timestamp and supports flipping", () => {
  const localEntry = makeEntry({
    media: { id: 5, type: "ANIME", title: "Monster", episodes: 74 },
    progress: 40,
    updatedAt: 5000,
  });
  const remoteEntry: AniListRemoteEntry = {
    listEntryId: 999,
    entry: makeEntry({
      media: { id: 5, type: "ANIME", title: "Monster", episodes: 74 },
      progress: 30,
      updatedAt: 3000,
    }),
  };
  const plan = buildAniListSyncPlan({
    localEntries: [localEntry],
    localNotes: [],
    remoteEntries: [remoteEntry],
    direction: "bidirectional",
    scope: "ALL",
    targetUsername: "kokaneko",
    viewer: { ...viewer, scoreFormat: "POINT_10_DECIMAL" },
  });
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0]?.direction, "koka_to_anilist");
  assert.equal(plan.items[0]?.canFlipDirection, true);

  const flipped = flipPlanItemDirection(plan, plan.items[0]!.key, viewer);
  assert.equal(flipped.items[0]?.direction, "anilist_to_koka");
  assert.equal(flipped.summary.pullCount, 1);
  assert.equal(flipped.summary.pushCount, 0);
});

test("buildSaveMediaListVariables clamps progress and notes when autoClampLimits enabled", () => {
  const entry = makeEntry({
    media: { id: 7, type: "ANIME", title: "Short", episodes: 12 },
    progress: 20,
    score: 8.5,
  });
  const note: Note = {
    animeId: 7,
    mediaType: "ANIME",
    title: "Short",
    body: "a".repeat(ANILIST_NOTES_MAX_CHARS + 200),
    updatedAt: 1000,
  };
  const vars = buildSaveMediaListVariables(entry, note.body, {
    includeNotes: true,
    autoClampLimits: true,
  });
  assert.equal(vars["progress"], 12);
  assert.equal(vars["scoreRaw"], 85);
  assert.equal((vars["notes"] as string).length, ANILIST_NOTES_MAX_CHARS);
});

test("computeRetryWaitSeconds respects Retry-After and fallback", () => {
  assert.equal(
    computeRetryWaitSeconds(
      { limit: 30, remaining: 0, resetAt: null, retryAfter: 42 },
      1,
    ),
    43,
  );
  assert.equal(computeRetryWaitSeconds(null, 2), 30);
});

test("buildAniListSyncPlan tracks note diffs and flags shortened notes", () => {
  const localEntry = makeEntry({
    media: { id: 42, type: "ANIME", title: "Mushishi", episodes: 26 },
  });
  const localNote: Note = {
    animeId: 42,
    mediaType: "ANIME",
    title: "Mushishi",
    body: "Line 1\nLine 2\nLine 3",
    updatedAt: 2000,
  };
  const remoteEntry: AniListRemoteEntry = {
    listEntryId: 777,
    entry: makeEntry({
      media: { id: 42, type: "ANIME", title: "Mushishi", episodes: 26 },
    }),
    note: {
      animeId: 42,
      mediaType: "ANIME",
      title: "Mushishi",
      body: "Line 1",
      updatedAt: 3000,
    },
  };
  const plan = buildAniListSyncPlan({
    localEntries: [localEntry],
    localNotes: [localNote],
    remoteEntries: [remoteEntry],
    direction: "pull",
    scope: "ANIME",
    targetUsername: "kokaneko",
    viewer: null,
  });
  assert.equal(plan.summary.notesChangedCount, 1);
  assert.equal(plan.summary.notesShortenedCount, 1);
  assert.equal(plan.items[0]?.isShortenedNote, true);
  assert.equal(plan.items[0]?.noteDiff?.removedCount, 2);
});

test("buildAniListSyncPlan ignores phantom diffs for repeat null vs 0, unpadded dates, score 0 vs null, and respects completed progress 0", () => {
  const localZero: LibraryEntry[] = [
    makeEntry({
      media: { id: 49007, type: "MANGA", title: "B Gata H Kei", chapters: 315, episodes: null },
      status: "COMPLETED",
      progress: 0,
      score: 0,
      repeat: null,
      startedAt: "2024-5-1",
      completedAt: null,
    }),
  ];
  const remoteZero: AniListRemoteEntry[] = [
    {
      listEntryId: 888,
      entry: makeEntry({
        media: { id: 49007, type: "MANGA", title: "B Gata H Kei", chapters: 315, episodes: null },
        status: "COMPLETED",
        progress: 0,
        score: null,
        repeat: 0,
        startedAt: "2024-05-01",
        completedAt: null,
      }),
    },
  ];
  const matchingPushPlan = buildAniListSyncPlan({
    localEntries: localZero,
    localNotes: [],
    remoteEntries: remoteZero,
    direction: "push",
    scope: "ALL",
    targetUsername: "kokaneko",
    viewer: { ...viewer, scoreFormat: "POINT_10_DECIMAL" },
  });
  assert.equal(matchingPushPlan.items.length, 0);
  assert.equal(matchingPushPlan.summary.unchangedCount, 1);

  const remoteFull: AniListRemoteEntry[] = [
    {
      listEntryId: 888,
      entry: makeEntry({
        media: { id: 49007, type: "MANGA", title: "B Gata H Kei", chapters: 315, episodes: null },
        status: "COMPLETED",
        progress: 315,
        score: null,
        repeat: 0,
        startedAt: "2024-05-01",
        completedAt: null,
      }),
    },
  ];
  const pushZeroPlan = buildAniListSyncPlan({
    localEntries: localZero,
    localNotes: [],
    remoteEntries: remoteFull,
    direction: "push",
    scope: "ALL",
    targetUsername: "kokaneko",
    viewer: { ...viewer, scoreFormat: "POINT_10_DECIMAL" },
  });
  assert.equal(pushZeroPlan.items.length, 1);
  assert.equal(pushZeroPlan.items[0]?.fieldChanges[0]?.field, "progress");
  assert.equal(pushZeroPlan.items[0]?.fieldChanges[0]?.oldVal, 315);
  assert.equal(pushZeroPlan.items[0]?.fieldChanges[0]?.newVal, 0);

  const pullFullPlan = buildAniListSyncPlan({
    localEntries: localZero,
    localNotes: [],
    remoteEntries: remoteFull,
    direction: "pull",
    scope: "ALL",
    targetUsername: "kokaneko",
    viewer: { ...viewer, scoreFormat: "POINT_10_DECIMAL" },
  });
  assert.equal(pullFullPlan.items.length, 1);
  assert.equal(pullFullPlan.items[0]?.fieldChanges[0]?.field, "progress");
  assert.equal(pullFullPlan.items[0]?.fieldChanges[0]?.newVal, 315);
});

test("buildSaveMediaListVariables explicitly clears notes and dates and keeps completed progress 0", () => {
  const entry = makeEntry({
    media: { id: 45035, type: "MANGA", title: "Isuca", chapters: null, episodes: null },
    status: "COMPLETED",
    progress: 0,
    score: null,
    repeat: null,
    startedAt: null,
    completedAt: null,
  });

  const vars = buildSaveMediaListVariables(entry, undefined, {
    includeNotes: true,
    autoClampLimits: true,
    knownTotal: 66,
    clearEmptyNotes: true,
    clearEmptyStartedAt: true,
    clearEmptyCompletedAt: true,
  });

  assert.equal(vars["progress"], 0);
  assert.equal(vars["scoreRaw"], 0);
  assert.equal(vars["repeat"], 0);
  assert.equal(vars["notes"], "");
  assert.deepEqual(vars["startedAt"], { year: null, month: null, day: null });
  assert.deepEqual(vars["completedAt"], { year: null, month: null, day: null });

  const nullNoteVars = buildSaveMediaListVariables(entry, undefined, {
    includeNotes: true,
    autoClampLimits: true,
    clearEmptyNotes: true,
    clearNotesAsNull: true,
  });
  assert.equal(nullNoteVars["notes"], null);
});

