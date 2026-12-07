import { useState } from "react";
import { Braces, Download, FileCode2, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadFile } from "@/lib/exporters";
import {
  buildMalXml,
  fetchAniListExport,
  malImportable,
  toCsv,
  type ExportData,
} from "@/lib/anilist-export";
import { useSettings } from "@/lib/store";
import { cn } from "@/lib/utils";

type Status = { text: string; tone: "idle" | "ok" | "error" };

/** Download an AniList profile as MyAnimeList XML, CSV or JSON (separate from the library). */
export function AniListExporter() {
  const { settings } = useSettings();
  // Starts from the AniList username in Settings, but edits here stay local.
  const [username, setUsername] = useState(settings.anilistUser ?? "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ text: "", tone: "idle" });
  const [data, setData] = useState<ExportData | null>(null);
  const [fetchedUser, setFetchedUser] = useState("");
  const [rounded, setRounded] = useState(false);

  async function fetchLists() {
    const user = username.trim();
    if (!user) {
      setStatus({ text: "Enter a username first.", tone: "error" });
      return;
    }
    setBusy(true);
    setData(null);
    try {
      setStatus({ text: "Fetching anime list…", tone: "idle" });
      const ANIME = await fetchAniListExport(user, "ANIME");
      setStatus({ text: "Fetching manga list…", tone: "idle" });
      const MANGA = await fetchAniListExport(user, "MANGA");
      setData({ ANIME, MANGA });
      setFetchedUser(user);
      setStatus({ text: "Done. Pick a score format and download.", tone: "ok" });
    } catch (e) {
      const offline = e instanceof TypeError;
      setStatus({
        text: offline
          ? "Couldn't reach AniList. Check your connection and try again."
          : `Error: ${e instanceof Error ? e.message : "export failed"}`,
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  const user = fetchedUser || username.trim();
  const save = (name: string, content: string, mime: string, label: string) => {
    downloadFile(name, content, mime);
    toast.success(`${label} downloaded`);
  };

  return (
    <section className="panel p-5 lg:col-span-2">
      <h2 className="font-display text-sm font-semibold">AniList export</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Download any public AniList profile with decimal scores as MyAnimeList
        XML, CSV or raw JSON. This only creates files; nothing in your Koka
        library changes.
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="export-user">AniList username</Label>
          <Input
            id="export-user"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !busy) void fetchLists();
            }}
            placeholder="e.g. kokaneko"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
        <Button
          className="cursor-pointer sm:w-auto"
          onClick={() => void fetchLists()}
          disabled={busy}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Fetch lists
        </Button>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={cn(
          "mt-3 min-h-4 text-xs",
          status.tone === "error"
            ? "text-destructive"
            : status.tone === "ok"
              ? "text-primary"
              : "text-muted-foreground",
        )}
      >
        {status.text}
      </p>

      {data ? (
        <div className="animate-in fade-in-0 slide-in-from-top-1">
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ["Anime entries", data.ANIME.length],
                ["Manga entries", data.MANGA.length],
              ] as const
            ).map(([label, n]) => (
              <div
                key={label}
                className="rounded-xl border border-border bg-secondary/40 px-4 py-3"
              >
                <p className="font-display text-xl font-semibold tabular-nums">
                  {n.toLocaleString()}
                </p>
                <p className="text-[11px] text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">MyAnimeList XML</p>
              <p className="text-xs text-muted-foreground">
                {rounded
                  ? "Whole-number scores, the only kind MAL accepts."
                  : "Keeps decimals such as 8.5 (MAL will not accept these)."}
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="XML score format"
              className="flex rounded-full border border-border p-0.5"
            >
              {(
                [
                  [false, "Unrounded", "8.5"],
                  [true, "Rounded", "9"],
                ] as const
              ).map(([value, label, example]) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={rounded === value}
                  onClick={() => setRounded(value)}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs transition-all duration-200 active:scale-95",
                    rounded === value
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                  <span className="font-mono text-[10px] opacity-70">{example}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["ANIME", "MANGA"] as const).map((type) => {
              const rows = data[type];
              const word = type === "ANIME" ? "anime" : "manga";
              return (
                <Button
                  key={type}
                  size="sm"
                  variant="outline"
                  disabled={!rows.length}
                  onClick={() =>
                    save(
                      `${user}-${word}${rounded ? "-rounded" : ""}.xml`,
                      buildMalXml(rows, type, user, rounded),
                      "application/xml",
                      `MAL ${word}.xml`,
                    )
                  }
                >
                  <FileCode2 className="h-3.5 w-3.5" /> MAL {word}.xml
                  {type === "MANGA" && rows.length > malImportable(rows) ? (
                    <span className="text-[10px] text-muted-foreground">
                      ({malImportable(rows)} importable)
                    </span>
                  ) : null}
                </Button>
              );
            })}
          </div>

          <p className="mt-5 text-sm font-medium">Raw data</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                ["Anime CSV", "anime", data.ANIME],
                ["Manga CSV", "manga", data.MANGA],
                ["Combined CSV", "all", [...data.ANIME, ...data.MANGA]],
              ] as const
            ).map(([label, key, rows]) => (
              <Button
                key={key}
                size="sm"
                variant="outline"
                disabled={!rows.length}
                onClick={() =>
                  save(`${user}-${key}.csv`, toCsv([...rows]), "text/csv", label)
                }
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> {label}
              </Button>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                save(
                  `${user}-anilist-export.json`,
                  JSON.stringify(data, null, 2),
                  "application/json",
                  "Raw JSON",
                )
              }
            >
              <Braces className="h-3.5 w-3.5" /> Raw JSON
            </Button>
          </div>

          <p className="mt-5 border-t border-border pt-3 text-xs text-muted-foreground">
            MAL only accepts whole-number scores, so choose Rounded for MAL. The
            exact score is also saved in the entry's notes as{" "}
            <code className="rounded bg-secondary px-1 py-0.5 text-[11px]">
              Fractional Score
            </code>
            . CSV and JSON always keep the decimals. Manga without a MAL id are
            left out of the XML (listed as comments), since MAL cannot match
            them.
          </p>
        </div>
      ) : null}
    </section>
  );
}
