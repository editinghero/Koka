/**
 * AniList → file export (MyAnimeList XML, CSV, raw JSON).
 *
 * Separate from the library: it reads a public AniList profile and produces
 * downloads, nothing in Koka is changed. Scores keep their decimals
 * (POINT_10_DECIMAL); MAL only accepts whole numbers, so the XML can round
 * them and keeps the exact value in the note as "Fractional Score".
 */
import { anilist } from "./anilist";
import type { LibraryEntry, MediaType, Note } from "./types";

export type ExportEntry = {
  type: MediaType;
  status: string;
  score: number | null;
  progress: number | null;
  progressVolumes: number | null;
  repeat: number | null;
  priority: number | null;
  notes: string;
  startedAt: string;
  completedAt: string;
  title: string;
  episodes: number | null;
  chapters: number | null;
  volumes: number | null;
  idMal: number | null;
  siteUrl: string | null;
};

export type ExportData = { ANIME: ExportEntry[]; MANGA: ExportEntry[] };

type FuzzyDate = { year?: number | null; month?: number | null; day?: number | null };

type RawEntry = {
  status: string;
  score: number | null;
  progress: number | null;
  progressVolumes: number | null;
  repeat: number | null;
  priority: number | null;
  notes: string | null;
  startedAt: FuzzyDate | null;
  completedAt: FuzzyDate | null;
  media: {
    id: number;
    idMal: number | null;
    title: { romaji: string | null };
    episodes: number | null;
    chapters: number | null;
    volumes: number | null;
    siteUrl: string | null;
  };
};

type Page = {
  MediaListCollection: {
    hasNextChunk?: boolean | null;
    lists: { entries: RawEntry[] }[] | null;
  };
};

const QUERY = `
query ($username: String, $type: MediaType, $chunk: Int) {
  MediaListCollection(userName: $username, type: $type, chunk: $chunk, perChunk: 500) {
    hasNextChunk
    lists {
      entries {
        status
        score(format: POINT_10_DECIMAL)
        progress
        progressVolumes
        repeat
        priority
        notes
        startedAt { year month day }
        completedAt { year month day }
        media {
          id
          idMal
          title { romaji }
          episodes
          chapters
          volumes
          siteUrl
        }
      }
    }
  }
}`;

/** 2024-05-?? style date; unknown parts become "??". */
export function fmtDate(d: FuzzyDate | null | undefined): string {
  if (!d || !d.year) return "";
  return [d.year, d.month, d.day]
    .map((x) => (x ? String(x).padStart(2, "0") : "??"))
    .join("-");
}

type Request = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

/** One media type of a user's list. `request` is injectable for tests. */
export async function fetchAniListExport(
  username: string,
  type: MediaType,
  request: Request = anilist,
): Promise<ExportEntry[]> {
  const entries: ExportEntry[] = [];
  // AniList returns an entry once per list it belongs to (status list plus any
  // custom lists), so de-duplicate by media id.
  const seen = new Set<number>();
  for (let chunk = 1; chunk <= 50; chunk++) {
    const page = await request<Page>(QUERY, { username, type, chunk });
    const collection = page.MediaListCollection;
    for (const list of collection.lists ?? []) {
      for (const e of list.entries) {
        if (seen.has(e.media.id)) continue;
        seen.add(e.media.id);
        entries.push({
          type,
          status: e.status,
          score: e.score,
          progress: e.progress,
          progressVolumes: e.progressVolumes,
          repeat: e.repeat,
          priority: e.priority,
          notes: e.notes || "",
          startedAt: fmtDate(e.startedAt),
          completedAt: fmtDate(e.completedAt),
          title: e.media.title.romaji ?? "",
          episodes: e.media.episodes,
          chapters: e.media.chapters,
          volumes: e.media.volumes,
          idMal: e.media.idMal,
          siteUrl: e.media.siteUrl,
        });
      }
    }
    if (!collection.hasNextChunk) break;
  }
  return entries;
}

/* ---------------------------------------------------------------- CSV */

export function toCsv(rows: ExportEntry[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0] as ExportEntry) as (keyof ExportEntry)[];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.join(",")];
  for (const r of rows) lines.push(headers.map((h) => esc(r[h])).join(","));
  return lines.join("\n");
}

/* ------------------------------------------------------------ MAL XML */

const STATUS_ANIME: Record<string, string> = {
  CURRENT: "Watching",
  PLANNING: "Plan to Watch",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
  PAUSED: "On-Hold",
  REPEATING: "Watching",
};
const STATUS_MANGA: Record<string, string> = {
  CURRENT: "Reading",
  PLANNING: "Plan to Read",
  COMPLETED: "Completed",
  DROPPED: "Dropped",
  PAUSED: "On-Hold",
  REPEATING: "Reading",
};

const xmlEsc = (s: unknown) =>
  String(s ?? "").replace(/[<>&]/g, (c) =>
    c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&amp;",
  );
const cdata = (s: unknown) =>
  `<![CDATA[${String(s ?? "").replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;

/** MyAnimeList import file for one media type. */
export function buildMalXml(
  rows: ExportEntry[],
  type: MediaType,
  username: string,
  rounded: boolean,
): string {
  const isAnime = type === "ANIME";
  const statusMap = isAnime ? STATUS_ANIME : STATUS_MANGA;
  let body = "";
  for (const r of rows) {
    const hasScore = r.score !== null && r.score !== undefined && Number(r.score) > 0;
    const score = !hasScore ? 0 : rounded ? Math.round(Number(r.score)) : Number(r.score);
    const fractionalScore = hasScore ? String(r.score) : "";
    const existingNotes = String(r.notes ?? "");
    const notes = fractionalScore
      ? /^(##Score:|# Fractional Score:)/.test(existingNotes.trimStart())
        ? existingNotes
        : `##Score: ${fractionalScore}${existingNotes ? "\n\n" + existingNotes : ""}`
      : existingNotes;
    const rewatching = r.status === "REPEATING" ? 1 : 0;
    if (isAnime) {
      body += `  <anime>
    <series_animedb_id>${r.idMal ?? 0}</series_animedb_id>
    <series_title>${cdata(r.title)}</series_title>
    <series_episodes>${r.episodes ?? 0}</series_episodes>
    <my_id>0</my_id>
    <my_watched_episodes>${r.progress ?? 0}</my_watched_episodes>
    <my_start_date>${r.startedAt || "0000-00-00"}</my_start_date>
    <my_finish_date>${r.completedAt || "0000-00-00"}</my_finish_date>
    <my_score>${score}</my_score>
    <my_status>${statusMap[r.status] || "Plan to Watch"}</my_status>
    <my_rewatching>${rewatching}</my_rewatching>
    <my_rewatching_ep>${rewatching ? (r.progress ?? 0) : 0}</my_rewatching_ep>
    <my_comments>${cdata(notes)}</my_comments>
    <my_tags><![CDATA[]]></my_tags>
    <update_on_import>1</update_on_import>
  </anime>
`;
    } else if (r.idMal == null) {
      // No MAL id: MAL's importer has nothing to match, so comment the entry out
      // instead of writing an invalid id of 0.
      body += `  <!--\n    MAL entry not found for "${r.title}" ${r.siteUrl || ""}\n  -->\n`;
    } else {
      body += `  <manga>
    <manga_mangadb_id>${r.idMal}</manga_mangadb_id>
    <manga_title>${cdata(r.title)}</manga_title>
    <manga_volumes>${r.volumes ?? 0}</manga_volumes>
    <manga_chapters>${r.chapters ?? 0}</manga_chapters>
    <my_id></my_id>
    <my_read_volumes>${r.progressVolumes ?? 0}</my_read_volumes>
    <my_read_chapters>${r.progress ?? 0}</my_read_chapters>
    <my_start_date>${r.startedAt || "0000-00-00"}</my_start_date>
    <my_finish_date>${r.completedAt || "0000-00-00"}</my_finish_date>
    <my_scanalation_group><![CDATA[]]></my_scanalation_group>
    <my_score>${score}</my_score>
    <my_storage></my_storage>
    <my_status>${statusMap[r.status] || "Plan to Read"}</my_status>
    <my_comments>${cdata(notes)}</my_comments>
    <my_times_read>0</my_times_read>
    <my_tags><![CDATA[]]></my_tags>
    <my_reread_value></my_reread_value>
    <update_on_import>1</update_on_import>
  </manga>
`;
    }
  }
  const countTag = isAnime ? "user_total_anime" : "user_total_manga";
  const importable = rows.filter((r) => r.idMal != null).length;
  return `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist>
  <myinfo>
    <user_name>${xmlEsc(username)}</user_name>
    <user_export_type>${isAnime ? 1 : 2}</user_export_type>
    <${countTag}>${importable}</${countTag}>
  </myinfo>
${body}</myanimelist>`;
}

/** Number of entries MAL can actually import (they have a MAL id). */
export const malImportable = (rows: ExportEntry[]) =>
  rows.filter((r) => r.idMal != null).length;

/* ------------------------------------------------ Koka library -> rows */

/** "2024-03-07" (or a full ISO date) -> "2024-03-07"; anything else -> "". */
function isoDay(d: string | null | undefined): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(d ?? "");
  return m ? (m[1] as string) : "";
}

/**
 * Koka library entries of one type as export rows, so they can go through the
 * same MyAnimeList XML writer as an AniList export. Notes are matched by title id.
 */
export function libraryToExportEntries(
  library: LibraryEntry[],
  notes: Note[],
  type: MediaType,
): ExportEntry[] {
  const noteFor = new Map<number, string>();
  for (const n of notes) {
    if ((n.mediaType ?? "ANIME") === type && n.body.trim()) {
      noteFor.set(n.animeId, n.body);
    }
  }
  const slug = type === "ANIME" ? "anime" : "manga";
  return library
    .filter((e) => (e.media.type ?? "ANIME") === type)
    .map((e) => ({
      type,
      status: e.isRewatching ? "REPEATING" : e.status,
      score: e.score ?? null,
      progress: e.progress ?? 0,
      progressVolumes: null,
      repeat: e.repeat ?? null,
      priority: null,
      notes: noteFor.get(e.media.id) ?? "",
      startedAt: isoDay(e.startedAt),
      completedAt: isoDay(e.completedAt),
      title: e.media.title,
      episodes: e.media.episodes ?? null,
      chapters: e.media.chapters ?? null,
      volumes: e.media.volumes ?? null,
      idMal: e.media.malId ?? null,
      siteUrl: `https://anilist.co/${slug}/${e.media.id}`,
    }));
}
