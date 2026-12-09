import { createFileRoute } from "@tanstack/react-router";
import { AniListExporter } from "@/components/AniListExporter";
import { restoreBackupExtras } from "@/lib/backup-extras";
import { buildMalXml, libraryToExportEntries } from "@/lib/anilist-export";
import { useEffect, useState } from "react";
import {
  Loader2,
  Upload,
  Download,
  RefreshCw,
  FileSpreadsheet,
  FileCode2,
  Database,
} from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { fetchByIds, fetchByMalIds, fetchUserList } from "@/lib/anilist";
import { parseImport, type ImportItem } from "@/lib/importers";
import {
  exportAll,
  recordImport,
  useCommunities,
  useLibrary,
  useMediaMode,
  useNotes,
  useSettings,
  useUserProfile,
} from "@/lib/store";
import {
  downloadFile,
  libraryFile,
  libraryToCsv,
  notesFile,
  stamp,
} from "@/lib/exporters";
import {
  normalizeTags,
  type AnimeMedia,
  type LibraryEntry,
  type MediaType,
  type Note,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { computeSyncDiff, keyOf, type SyncDiffResult } from "@/lib/import-diff";
import { SyncReviewDialog } from "@/components/SyncReviewDialog";

export const Route = createFileRoute("/import")({
  head: () => ({
    meta: [
      { title: "Import & Export Your Anime and Manga Lists — Koka" },
      {
        name: "description",
        content:
          "Import AniList or MyAnimeList JSON and XML exports with notes and dates, sync live from the AniList GraphQL API, or export your library as JSON and CSV.",
      },
      { property: "og:title", content: "Import & Export — Koka" },
      {
        property: "og:description",
        content:
          "AniList & MyAnimeList JSON/XML import with notes and dates, plus JSON/CSV export.",
      },
    ],
  }),
  component: ImportPage,
});

type Mode = "merge" | "replace";

function ImportPage() {
  const { mode: mediaMode } = useMediaMode();
  const { mergeMany, replaceMany, library, all, removeMany } = useLibrary();
  const { notes, all: allNotes, setNotes, mergeNotes, replaceNotes } = useNotes();
  const { settings, update } = useSettings();
  const [malRounded, setMalRounded] = useState(true);
  const { setProfile } = useUserProfile();
  const { upsertCommunities } = useCommunities();
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("merge");
  const [log, setLog] = useState<string[]>([]);

  // Sync Review Dialog State (for merge mode)
  const [reviewDiff, setReviewDiff] = useState<SyncDiffResult | null>(null);
  const [reviewSource, setReviewSource] = useState<string>("");
  const [isApplyingReview, setIsApplyingReview] = useState(false);

  // Clear stale legacy localStorage diff key on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem("koka:import_diff_review");
      } catch {
        /* ignore */
      }
    }
  }, []);

  const modeNoun = mediaMode === "MANGA" ? "manga" : "anime";

  function say(line: string) {
    setLog((l) => [line, ...l].slice(0, 8));
  }

  /**
   * Applies changes directly in "replace" mode:
   * Replaces the library and notes for the given media types.
   * No popup, no deletion UI, ever.
   */
  function applyReplace(
    entries: LibraryEntry[],
    incomingNotes: Note[],
    types: MediaType[],
    source: string,
  ) {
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

    replaceMany(preservedEntries, types);
    replaceNotes(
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
    say(`${source}: ${summaryLine}`);
    toast.success(summaryLine);
  }

  /**
   * Evaluates incoming import data in "merge" mode:
   * Computes pure change set WITHOUT modifying local library or notes.
   * Opens the Review Dialog.
   */
  function evaluateMerge(
    entries: LibraryEntry[],
    incomingNotes: Note[],
    types: MediaType[],
    source: string,
  ) {
    const diff = computeSyncDiff(all, allNotes, entries, incomingNotes, types);

    if (diff.summary.totalVisible === 0) {
      say(`${source}: All ${entries.length} entries are already up to date`);
      toast.info("No changes found — your library is up to date");
      return;
    }

    setReviewSource(source);
    setReviewDiff(diff);
  }

  /**
   * Confirmation handler called when user clicks confirm inside the SyncReviewDialog.
   */
  async function handleConfirmReview(result: {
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
      setReviewDiff(null);
      say("Sync completed: no changes selected");
      toast("No changes selected");
      return;
    }

    setIsApplyingReview(true);
    try {
      if (entriesToMerge.length > 0) {
        mergeMany(entriesToMerge);
      }
      if (notesToMerge.length > 0) {
        mergeNotes(notesToMerge);
      }
      if (itemsToDelete.length > 0) {
        removeMany(itemsToDelete);
      }

      recordImport({
        source: reviewSource || "sync",
        mode: "merge",
        count: entriesToMerge.length,
      });

      const parts: string[] = [];
      if (entriesToMerge.length > 0) {
        parts.push(`${entriesToMerge.length} entries`);
      }
      if (notesToMerge.length > 0) {
        parts.push(`${notesToMerge.length} notes`);
      }
      if (itemsToDelete.length > 0) {
        parts.push(`deleted ${itemsToDelete.length}`);
      }

      const summaryLine = `Synced ${parts.join(", ")}`;
      say(summaryLine);
      toast.success(summaryLine);
      setReviewDiff(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Sync failed";
      say(`Error: ${msg}`);
      toast.error(msg);
    } finally {
      setIsApplyingReview(false);
    }
  }

  function handleCancelReview() {
    setReviewDiff(null);
    say("Sync cancelled");
    toast("Sync cancelled");
  }

  /** Resolve AniList metadata for parsed items of one media type. */
  async function resolve(items: ImportItem[], type: MediaType) {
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

  async function handleFile(file: File) {
    setBusy("file");
    try {
      const parsed = parseImport(await file.text());

      if (parsed.backup) {
        if (parsed.backup.userProfile) {
          setProfile(parsed.backup.userProfile);
        }
        // Communities, custom themes, preferences and AI chats (added, never deleted).
        const restored = restoreBackupExtras(
          parsed.backup.extras,
          upsertCommunities,
        );
        const extraParts = [
          restored.communities && `${restored.communities} communities`,
          restored.themes && `${restored.themes} custom themes`,
          restored.chats && `${restored.chats} chats`,
        ].filter(Boolean);
        if (extraParts.length) say(`Also restored ${extraParts.join(", ")}`);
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

      say(`${parsed.source}: ${parsed.items.length} entries found`);

      const types = [
        ...new Set(parsed.items.map((i) => i.mediaType)),
      ] as MediaType[];
      const media: AnimeMedia[] = [];
      for (const type of types) {
        media.push(
          ...(await resolve(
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
      say(`Error: ${msg}`);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  }

  async function syncAniList() {
    if (!settings.anilistUser.trim()) {
      toast.error("Enter your AniList username first");
      return;
    }
    setBusy("api");
    try {
      const user = settings.anilistUser.trim();
      const anime = await fetchUserList(user, "ANIME");
      let manga: { entries: LibraryEntry[]; notes: Note[] } = {
        entries: [],
        notes: [],
      };
      try {
        manga = await fetchUserList(user, "MANGA");
      } catch {
        /* user might not have a manga list */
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
      say(`Error: ${msg}`);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  }

  async function refreshMetadata() {
    setBusy("refresh");
    try {
      const media = await fetchByIds(
        library.map((e) => e.media.id),
        mediaMode,
      );
      const map = new Map(media.map((m) => [m.id, m]));
      mergeMany(
        library.map((e) => ({ ...e, media: map.get(e.media.id) ?? e.media })),
      );
      say(`Refreshed ${modeNoun} metadata`);
      toast.success("Metadata refreshed");
    } catch {
      toast.error("Refresh failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Import & export"
        subtitle="AniList and MyAnimeList data — JSON or XML, notes and dates included."
      />

      <section className="panel mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-medium">Import behaviour</p>
          <p className="text-xs text-muted-foreground">
            {mode === "merge"
              ? "Merge reviews incoming additions and changes in a dialog before saving."
              : "Replace wipes the lists and notes for the media types in the file first."}
          </p>
        </div>
        <div className="flex rounded-full border border-border p-0.5">
          {(["merge", "replace"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cn(
                "rounded-full px-3 py-1 text-xs capitalize transition-all duration-200 active:scale-95 cursor-pointer",
                mode === m
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-sm font-semibold">
            AniList GraphQL sync
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Pull your public anime and manga lists live from the AniList API —
            notes, decimal scores, dates and rewatches included. No login
            needed.
          </p>
          <div className="mt-4 space-y-2">
            <Label htmlFor="user">AniList username</Label>
            <Input
              id="user"
              value={settings.anilistUser}
              onChange={(e) => update({ anilistUser: e.target.value })}
              placeholder="e.g. kokaneko"
            />
            <Button
              className="w-full cursor-pointer"
              onClick={syncAniList}
              disabled={busy !== null}
            >
              {busy === "api" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {mode === "replace"
                ? "Replace list from AniList"
                : "Sync from AniList"}
            </Button>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-sm font-semibold">
            File import (JSON or XML)
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            AniList exports, MyAnimeList JSON, MAL/AniList XML exports
            (including mal-exporter output), a Koka library file or a full Koka
            backup. Anime and manga entries are detected automatically; list
            notes, start/finish dates, decimal scores and rewatch counts come
            along.
          </p>
          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-8 transition-all duration-200 hover:border-primary hover:bg-secondary/40">
            {busy === "file" ? (
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            ) : (
              <Upload className="h-5 w-5 text-muted-foreground" />
            )}
            <span className="text-xs text-muted-foreground">
              {busy === "file" ? "Importing…" : "Choose a .json or .xml file"}
            </span>
            <input
              type="file"
              accept=".json,.xml,application/json,application/xml,text/xml"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = "";
              }}
            />
          </label>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-sm font-semibold">
            Export your data
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Library and CSV exports cover the {modeNoun} side you're viewing;
            the full backup contains everything.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!library.length}
              onClick={() => {
                downloadFile(
                  `koka-${modeNoun}-${stamp()}.json`,
                  JSON.stringify(libraryFile(library), null, 2),
                  "application/json",
                );
                toast.success("Library exported");
              }}
            >
              <Download className="h-3.5 w-3.5" /> Library JSON
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!library.length}
              onClick={() => {
                downloadFile(
                  `koka-${modeNoun}-${stamp()}.csv`,
                  libraryToCsv(library),
                  "text/csv",
                );
                toast.success("CSV exported");
              }}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Library CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!notes.length}
              onClick={() => {
                downloadFile(
                  `koka-notes-${stamp()}.json`,
                  JSON.stringify(notesFile(notes), null, 2),
                  "application/json",
                );
                toast.success("Notes exported");
              }}
            >
              <Download className="h-3.5 w-3.5" /> Notes JSON
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadFile(
                  `koka-backup-${stamp()}.json`,
                  JSON.stringify(exportAll(), null, 2),
                  "application/json",
                );
                toast.success("Backup exported");
              }}
            >
              <Database className="h-3.5 w-3.5" /> Full backup
            </Button>
          </div>

          <div className="mt-5 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">MyAnimeList XML</p>
                <p className="text-xs text-muted-foreground">
                  Your whole Koka library in MAL's own import format.
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label="XML score format"
                className="flex rounded-full border border-border p-0.5"
              >
                {(
                  [
                    [true, "Rounded"],
                    [false, "Decimals"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={label}
                    type="button"
                    role="radio"
                    aria-checked={malRounded === value}
                    onClick={() => setMalRounded(value)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-all duration-200 active:scale-95 ${
                      malRounded === value
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["ANIME", "MANGA"] as const).map((type) => {
                const word = type === "ANIME" ? "anime" : "manga";
                const rows = libraryToExportEntries(all, allNotes, type);
                return (
                  <Button
                    key={type}
                    variant="outline"
                    size="sm"
                    disabled={!rows.length}
                    onClick={() => {
                      downloadFile(
                        `koka-mal-${word}-${stamp()}.xml`,
                        buildMalXml(
                          rows,
                          type,
                          settings.anilistUser.trim() || "koka",
                          malRounded,
                        ),
                        "application/xml",
                      );
                      toast.success(`MAL ${word} exported`);
                    }}
                  >
                    <FileCode2 className="h-3.5 w-3.5" /> MAL {word}
                    <span className="text-[10px] text-muted-foreground">
                      {rows.length.toLocaleString()}
                    </span>
                  </Button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              MAL only accepts whole-number scores, so Rounded is the one to
              import; the exact score is kept in the entry's notes. Entries
              without a MAL id (mostly manga added by hand) are listed as
              comments instead.
            </p>
          </div>

          <dl className="mt-5 space-y-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
            <div>
              <dt className="inline font-medium text-foreground">Library JSON</dt>
              <dd className="inline"> · the {modeNoun} list you're viewing, to move it or import it back into Koka.</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Library CSV</dt>
              <dd className="inline"> · the same list as a spreadsheet (read-only, can't be imported).</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Notes JSON</dt>
              <dd className="inline"> · only the {modeNoun} notes.</dd>
            </div>
            <div>
              <dt className="inline font-medium text-foreground">Full backup</dt>
              <dd className="inline"> · everything, anime and manga: lists, all notes, profile, communities, custom themes and chats. Use it to restore Koka.</dd>
            </div>
          </dl>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-sm font-semibold">Maintenance</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Refresh schedules and public scores for the {modeNoun} list, or
            clear notes.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshMetadata}
              disabled={busy !== null || library.length === 0}
            >
              {busy === "refresh" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Refresh metadata
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!notes.length}
              onClick={() => {
                if (!confirm("Delete all notes? Export them first.")) return;
                setNotes([]);
                toast.success("Notes cleared");
              }}
            >
              Clear notes
            </Button>
          </div>
        </section>

        <section className="panel p-5 lg:col-span-2">
          <h2 className="font-display text-sm font-semibold">Activity</h2>
          {log.length ? (
            <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
              {log.map((l, i) => (
                <li
                  key={i}
                  className="animate-in fade-in-0 slide-in-from-top-1"
                >
                  · {l}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              Import results will appear here.
            </p>
          )}
        </section>

        <AniListExporter />
      </div>

      {/* Sync Review Dialog (Merge mode only) */}
      {reviewDiff && (
        <SyncReviewDialog
          open={reviewDiff !== null}
          onOpenChange={(isOpen) => {
            if (!isOpen) handleCancelReview();
          }}
          diffResult={reviewDiff}
          onCancel={handleCancelReview}
          onConfirm={handleConfirmReview}
          isApplying={isApplyingReview}
        />
      )}
    </>
  );
}
