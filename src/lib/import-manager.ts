import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { fetchByIds, fetchByMalIds, fetchUserList } from "./anilist";
import { restoreBackupExtras } from "./backup-extras";
import { computeSyncDiff, keyOf, type SyncDiffResult } from "./import-diff";
import { parseImport, type ImportItem } from "./importers";
import {
  getStoreLibrary,
  getStoreNotes,
  mergeLibraryMany,
  mergeNotesMany,
  recordImport,
  removeLibraryMany,
  replaceLibraryMany,
  replaceNotesMany,
  setProfileDirect,
  upsertCommunitiesDirect,
} from "./store";
import {
  normalizeTags,
  type AnimeMedia,
  type LibraryEntry,
  type MediaType,
  type Note,
} from "./types";

export type ImportMode = "merge" | "replace";
export type ImportBusyKind = "api" | "file" | "refresh" | null;

type ImportManagerState = {
  busy: ImportBusyKind;
  busyLabel: string;
  log: string[];
  reviewDiff: SyncDiffResult | null;
  reviewSource: string;
  reviewOpen: boolean;
  isApplyingReview: boolean;
};

let managerState: ImportManagerState = {
  busy: null,
  busyLabel: "",
  log: [],
  reviewDiff: null,
  reviewSource: "",
  reviewOpen: false,
  isApplyingReview: false,
};

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const emit = () => listeners.forEach((l) => l());

function setManagerState(patch: Partial<ImportManagerState>) {
  managerState = { ...managerState, ...patch };
  emit();
}

export function appendImportLog(line: string) {
  setManagerState({ log: [line, ...managerState.log].slice(0, 12) });
}

function applyReplace(
  entries: LibraryEntry[],
  incomingNotes: Note[],
  types: MediaType[],
  source: string,
) {
  const all = getStoreLibrary();
  const existingMap = new Map<string, LibraryEntry>();
  for (const e of all) {
    const t = e.media.type === "MANGA" ? "MANGA" : "ANIME";
    existingMap.set(keyOf(t, e.media.id), e);
  }

  const preservedEntries = entries.map((entry) => {
    const t = entry.media.type === "MANGA" ? "MANGA" : "ANIME";
    const existing = existingMap.get(keyOf(t, entry.media.id));
    const existingTags = existing?.tags ?? [];
    const incomingTags = entry.tags ?? [];
    const finalTags =
      existingTags.length > 0
        ? normalizeTags([...existingTags, ...incomingTags])
        : normalizeTags(incomingTags);
    const existingLinks = existing?.customLinks ?? [];
    const finalLinks =
      existingLinks.length > 0 ? existingLinks : (entry.customLinks ?? []);
    return {
      ...entry,
      tags: finalTags,
      customLinks: finalLinks,
    };
  });

  replaceLibraryMany(preservedEntries, types);
  replaceNotesMany(
    incomingNotes.map((n) => ({ ...n, tags: normalizeTags(n.tags) })),
    types,
  );

  recordImport({
    source,
    mode: "replace",
    count: preservedEntries.length,
  });

  const summaryLine = `Replaced with ${preservedEntries.length} titles${
    incomingNotes.length ? ` and ${incomingNotes.length} notes` : ""
  }`;
  appendImportLog(`${source}: ${summaryLine}`);
  toast.success(summaryLine);
}

function evaluateMerge(
  entries: LibraryEntry[],
  incomingNotes: Note[],
  types: MediaType[],
  source: string,
) {
  const diff = computeSyncDiff(
    getStoreLibrary(),
    getStoreNotes(),
    entries,
    incomingNotes,
    types,
  );

  if (diff.summary.totalVisible === 0) {
    appendImportLog(`${source}: All ${entries.length} entries are already up to date`);
    toast.info("No changes found — your library is up to date");
    return;
  }

  setManagerState({
    reviewSource: source,
    reviewDiff: diff,
    reviewOpen: true,
  });
}

async function resolveItems(items: ImportItem[], type: MediaType) {
  const withAl = items.filter((i) => i.anilistId);
  const onlyMal = items.filter((i) => !i.anilistId && i.malId);
  const media: AnimeMedia[] = [
    ...(withAl.length
      ? await fetchByIds(
          withAl.map((i) => i.anilistId!),
          type,
        )
      : []),
    ...(onlyMal.length
      ? await fetchByMalIds(
          onlyMal.map((i) => i.malId!),
          type,
        )
      : []),
  ];
  return media;
}

export async function startFileImport(file: File, mode: ImportMode) {
  if (managerState.busy) return;
  setManagerState({ busy: "file", busyLabel: `Importing ${file.name}...` });
  try {
    const parsed = parseImport(await file.text());

    if (parsed.backup) {
      if (parsed.backup.userProfile) {
        setProfileDirect(parsed.backup.userProfile);
      }
      const restored = restoreBackupExtras(
        parsed.backup.extras,
        upsertCommunitiesDirect,
      );
      const extraParts = [
        restored.communities && `${restored.communities} communities`,
        restored.themes && `${restored.themes} custom themes`,
        restored.chats && `${restored.chats} chats`,
      ].filter(Boolean);
      if (extraParts.length) {
        appendImportLog(`Also restored ${extraParts.join(", ")}`);
      }
      const types: MediaType[] = ["ANIME", "MANGA"];
      if (mode === "replace") {
        applyReplace(
          parsed.backup.library,
          parsed.backup.notes,
          types,
          parsed.source,
        );
      } else {
        evaluateMerge(
          parsed.backup.library,
          parsed.backup.notes,
          types,
          parsed.source,
        );
      }
      return;
    }

    appendImportLog(`${parsed.source}: ${parsed.items.length} entries found`);
    const types = [
      ...new Set(parsed.items.map((i) => i.mediaType)),
    ] as MediaType[];
    const media: AnimeMedia[] = [];
    for (const type of types) {
      setManagerState({
        busyLabel: `Resolving ${type.toLowerCase()} metadata...`,
      });
      media.push(
        ...(await resolveItems(
          parsed.items.filter((i) => i.mediaType === type),
          type,
        )),
      );
    }

    const byAl = new Map(media.map((m) => [`${m.type}-${m.id}`, m]));
    const byMal = new Map(
      media.filter((m) => m.malId).map((m) => [`${m.type}-${m.malId}`, m]),
    );
    const now = Date.now();
    const entries: LibraryEntry[] = [];
    const imported: Note[] = [];

    for (const item of parsed.items) {
      const m =
        (item.anilistId
          ? byAl.get(`${item.mediaType}-${item.anilistId}`)
          : undefined) ??
        (item.malId
          ? byMal.get(`${item.mediaType}-${item.malId}`)
          : undefined);
      if (!m) continue;
      entries.push({
        media: m,
        status: item.status,
        progress: item.progress,
        score: item.score ?? null,
        startedAt: item.startedAt ?? null,
        completedAt: item.completedAt ?? null,
        repeat: item.repeat ?? null,
        updatedAt: now,
        addedAt: now,
      });
      if (item.notes) {
        imported.push({
          animeId: m.id,
          mediaType: item.mediaType ?? (m.type === "MANGA" ? "MANGA" : "ANIME"),
          title: m.title,
          body: item.notes,
          tags: [],
          updatedAt: item.updatedAt ?? now,
        });
      }
    }

    const effectiveTypes = types.length ? types : (["ANIME"] as MediaType[]);
    if (mode === "replace") {
      applyReplace(entries, imported, effectiveTypes, parsed.source);
    } else {
      evaluateMerge(entries, imported, effectiveTypes, parsed.source);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Import failed";
    appendImportLog(`Error: ${msg}`);
    toast.error(msg);
  } finally {
    setManagerState({ busy: null, busyLabel: "" });
  }
}

export async function startAniListImport(username: string, mode: ImportMode) {
  const user = username.trim();
  if (!user) {
    toast.error("Enter your AniList username first");
    return;
  }
  if (managerState.busy) return;
  setManagerState({
    busy: "api",
    busyLabel: `Fetching @${user} anime list...`,
  });
  try {
    const anime = await fetchUserList(user, "ANIME");
    let manga: { entries: LibraryEntry[]; notes: Note[] } = {
      entries: [],
      notes: [],
    };
    setManagerState({
      busyLabel: `Fetching @${user} manga list...`,
    });
    try {
      manga = await fetchUserList(user, "MANGA");
    } catch {
      manga = { entries: [], notes: [] };
    }

    const entries = [...anime.entries, ...manga.entries];
    const listNotes = [...anime.notes, ...manga.notes];
    const source = `AniList (${anime.entries.length} anime, ${manga.entries.length} manga)`;

    if (mode === "replace") {
      applyReplace(entries, listNotes, ["ANIME", "MANGA"], source);
    } else {
      evaluateMerge(entries, listNotes, ["ANIME", "MANGA"], source);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed";
    appendImportLog(`Error: ${msg}`);
    toast.error(msg);
  } finally {
    setManagerState({ busy: null, busyLabel: "" });
  }
}

export async function startMetadataRefresh(mediaMode: MediaType) {
  if (managerState.busy) return;
  const library = getStoreLibrary().filter(
    (e) => (e.media.type === "MANGA" ? "MANGA" : "ANIME") === mediaMode,
  );
  if (!library.length) return;
  const noun = mediaMode === "MANGA" ? "manga" : "anime";
  setManagerState({
    busy: "refresh",
    busyLabel: `Refreshing ${noun} metadata...`,
  });
  try {
    const media = await fetchByIds(
      library.map((e) => e.media.id),
      mediaMode,
    );
    const map = new Map(media.map((m) => [m.id, m]));
    mergeLibraryMany(
      library.map((e) => ({ ...e, media: map.get(e.media.id) ?? e.media })),
    );
    appendImportLog(`Refreshed ${noun} metadata`);
    toast.success("Metadata refreshed");
  } catch {
    toast.error("Refresh failed");
  } finally {
    setManagerState({ busy: null, busyLabel: "" });
  }
}

export async function confirmImportReview(result: {
  entriesToMerge: LibraryEntry[];
  notesToMerge: Note[];
  itemsToDelete: { id: number; mediaType: MediaType }[];
}) {
  const { entriesToMerge, notesToMerge, itemsToDelete } = result;
  if (
    entriesToMerge.length === 0 &&
    notesToMerge.length === 0 &&
    itemsToDelete.length === 0
  ) {
    setManagerState({ reviewDiff: null, reviewOpen: false });
    appendImportLog("Sync completed: no changes selected");
    toast("No changes selected");
    return;
  }

  setManagerState({ isApplyingReview: true });
  try {
    if (entriesToMerge.length > 0) {
      mergeLibraryMany(entriesToMerge);
    }
    if (notesToMerge.length > 0) {
      mergeNotesMany(notesToMerge);
    }
    if (itemsToDelete.length > 0) {
      removeLibraryMany(itemsToDelete);
    }

    recordImport({
      source: managerState.reviewSource || "sync",
      mode: "merge",
      count: entriesToMerge.length,
    });

    const parts: string[] = [];
    if (entriesToMerge.length > 0) parts.push(`${entriesToMerge.length} entries`);
    if (notesToMerge.length > 0) parts.push(`${notesToMerge.length} notes`);
    if (itemsToDelete.length > 0) parts.push(`deleted ${itemsToDelete.length}`);

    const summaryLine = `Synced ${parts.join(", ")}`;
    appendImportLog(summaryLine);
    toast.success(summaryLine);
    setManagerState({
      reviewDiff: null,
      reviewOpen: false,
      reviewSource: "",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed";
    appendImportLog(`Error: ${msg}`);
    toast.error(msg);
  } finally {
    setManagerState({ isApplyingReview: false });
  }
}

export function cancelImportReview() {
  setManagerState({
    reviewDiff: null,
    reviewOpen: false,
    reviewSource: "",
  });
  appendImportLog("Sync cancelled");
  toast("Sync cancelled");
}

export function setImportReviewOpen(open: boolean) {
  setManagerState({ reviewOpen: open });
}

export function useImportManager() {
  return useSyncExternalStore(
    subscribe,
    () => managerState,
    () => managerState,
  );
}
