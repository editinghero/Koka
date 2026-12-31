import { createFileRoute } from "@tanstack/react-router";
import { AniListExporter } from "@/components/AniListExporter";
import { AniListOAuthSyncer } from "@/components/AniListOAuthSyncer";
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
import {
  setImportReviewOpen,
  startAniListImport,
  startFileImport,
  startMetadataRefresh,
  useImportManager,
  type ImportMode,
} from "@/lib/import-manager";
import {
  exportAll,
  typeOf,
  useLibrary,
  useMediaMode,
  useNotes,
  useSettings,
} from "@/lib/store";
import {
  downloadFile,
  libraryFile,
  libraryToCsv,
  notesFile,
  stamp,
} from "@/lib/exporters";
import { clearAnimeChatHistory } from "@/lib/chat-storage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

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

function ImportPage() {
  const { mode: mediaMode } = useMediaMode();
  const { library, all } = useLibrary();
  const { notes, all: allNotes, setNotes, removeNote } = useNotes();
  const { settings, update } = useSettings();
  const [malRounded, setMalRounded] = useState(true);
  const [mode, setMode] = useState<ImportMode>("merge");
  const { busy, busyLabel, log, reviewDiff } = useImportManager();

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem("koka:import_diff_review");
      } catch {
        return;
      }
    }
  }, []);

  const modeNoun = mediaMode === "MANGA" ? "manga" : "anime";

  // Notes whose title is not in the library (id 0 is the standalone note).
  const tracked = new Set(all.map((e) => `${typeOf(e)}:${e.media.id}`));
  const orphanNotes = allNotes.filter(
    (n) =>
      n.animeId !== 0 && !tracked.has(`${n.mediaType ?? "ANIME"}:${n.animeId}`),
  );

  function deleteOrphanNotes() {
    const names = orphanNotes.slice(0, 15).map((n) => `• ${n.title}`);
    if (orphanNotes.length > 15) names.push(`…and ${orphanNotes.length - 15} more`);
    if (
      !confirm(
        `Permanently delete ${orphanNotes.length} note(s) for titles not in your library?\n\n${names.join("\n")}`,
      )
    )
      return;
    for (const n of orphanNotes) {
      removeNote(n.animeId, n.mediaType ?? "ANIME");
      clearAnimeChatHistory(n.animeId);
    }
    toast.success("Leftover notes deleted");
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
        <div className="flex items-center gap-2">
          {reviewDiff ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setImportReviewOpen(true)}
            >
              Open pending review ({reviewDiff.summary.totalVisible})
            </Button>
          ) : null}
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
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-sm font-semibold">
            AniList GraphQL sync
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Pull public anime and manga lists from any username — notes, decimal
            scores, dates and rewatches included. No login needed.
          </p>
          <p className="mt-1.5 text-[11px] text-muted-foreground/85">
            Public profiles and visible entries only — cannot read private
            profiles, hidden entries, or push changes back. Use AniList OAuth
            sync below for those.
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
              onClick={() => void startAniListImport(settings.anilistUser, mode)}
              disabled={busy !== null}
            >
              {busy === "api" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {busy === "api"
                ? busyLabel || "Syncing..."
                : mode === "replace"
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
              {busy === "file"
                ? busyLabel || "Importing..."
                : "Choose a .json or .xml file"}
            </span>
            <input
              type="file"
              accept=".json,.xml,application/json,application/xml,text/xml"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void startFileImport(f, mode);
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
              onClick={() => void startMetadataRefresh(mediaMode)}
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
            <Button
              variant="outline"
              size="sm"
              disabled={!orphanNotes.length}
              onClick={deleteOrphanNotes}
            >
              Delete leftover notes ({orphanNotes.length})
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
        <AniListOAuthSyncer />
      </div>
    </>
  );
}
