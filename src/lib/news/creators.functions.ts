import { createServerFn } from "@tanstack/react-start";

export type CreatorWorkItem = {
  id: string;
  provider: "anilist" | "mangadex" | "mangaupdates";
  creatorName: string;
  title: string;
  url: string;
  year: number | null;
  status: string | null;
  mediaType: string | null;
  cover: string | null;
  updatedAt: string | null;
};

export type CreatorProviderStatus = {
  provider: "anilist" | "mangadex" | "mangaupdates";
  ok: boolean;
  count: number;
  error: string | null;
};

export type CreatorLookupResponse = {
  items: CreatorWorkItem[];
  statuses: CreatorProviderStatus[];
};

export type RelationUpdateItem = {
  sourceMediaId: number;
  sourceTitle: string;
  relationType: string;
  id: number;
  title: string;
  type: "ANIME" | "MANGA";
  format: string | null;
  status: string | null;
  cover: string | null;
  seasonYear: number | null;
  startDate: string | null;
  url: string;
};

type CreatorInput = {
  id: number;
  name: string;
  native?: string | null;
};

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function pickTitle(obj: Record<string, string> | undefined): string {
  if (!obj) return "Untitled";
  return (
    obj["en"] ||
    obj["ja-ro"] ||
    obj["ja"] ||
    Object.values(obj)[0] ||
    "Untitled"
  );
}

async function fetchJsonWithFallback(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Response> {
  const firstHeaders: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "KokaApp/1.0",
    ...(init.headers as Record<string, string> | undefined),
  };
  const first = await fetch(url, {
    ...init,
    headers: firstHeaders,
    signal: AbortSignal.timeout(9000),
  });
  if (first.ok) return first;
  if (first.status === 403 || first.status === 406) {
    const secondHeaders: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": BROWSER_UA,
      ...(init.headers as Record<string, string> | undefined),
    };
    const second = await fetch(url, {
      ...init,
      headers: secondHeaders,
      signal: AbortSignal.timeout(9000),
    });
    if (second.ok) return second;
    throw new Error(`${label} HTTP ${second.status}`);
  }
  throw new Error(`${label} HTTP ${first.status}`);
}

async function queryMangaDex(creators: CreatorInput[]): Promise<CreatorWorkItem[]> {
  const items: CreatorWorkItem[] = [];
  const seen = new Set<string>();
  const subset = creators.slice(0, 4);

  for (const creator of subset) {
    const searchUrl = new URL("https://api.mangadex.org/author");
    searchUrl.searchParams.set("name", creator.name);
    searchUrl.searchParams.set("limit", "3");
    const authorRes = await fetchJsonWithFallback(
      searchUrl.toString(),
      { method: "GET" },
      "MangaDex",
    );
    const authorJson = (await authorRes.json()) as {
      data?: Array<{ id: string; attributes?: { name?: string } }>;
    };
    const matchedAuthor = authorJson.data?.[0];
    if (!matchedAuthor) continue;

    const mangaUrl = new URL("https://api.mangadex.org/manga");
    mangaUrl.searchParams.append("authors[]", matchedAuthor.id);
    mangaUrl.searchParams.append("artists[]", matchedAuthor.id);
    mangaUrl.searchParams.set("limit", "25");
    mangaUrl.searchParams.set("order[createdAt]", "desc");
    const mangaRes = await fetchJsonWithFallback(
      mangaUrl.toString(),
      { method: "GET" },
      "MangaDex",
    );
    const mangaJson = (await mangaRes.json()) as {
      data?: Array<{
        id: string;
        attributes?: {
          title?: Record<string, string>;
          year?: number | null;
          status?: string | null;
          createdAt?: string | null;
        };
      }>;
    };
    for (const manga of mangaJson.data ?? []) {
      const key = `${creator.name}:${manga.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        id: `mangadex:${manga.id}`,
        provider: "mangadex",
        creatorName: creator.name,
        title: pickTitle(manga.attributes?.title),
        url: `https://mangadex.org/title/${manga.id}`,
        year: manga.attributes?.year ?? null,
        status: manga.attributes?.status ?? null,
        mediaType: "MANGA",
        cover: null,
        updatedAt: manga.attributes?.createdAt ?? null,
      });
    }
  }
  return items;
}

function buildAuthorNameCandidates(creator: CreatorInput): string[] {
  const out = new Set<string>();
  const trimmed = creator.name.trim();
  if (trimmed) out.add(trimmed);
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 2) {
    out.add(`${parts[1]} ${parts[0]}`);
  }
  if (creator.native?.trim()) out.add(creator.native.trim());
  return [...out];
}

async function queryMangaUpdates(creators: CreatorInput[]): Promise<CreatorWorkItem[]> {
  const items: CreatorWorkItem[] = [];
  const seen = new Set<string>();
  const subset = creators.slice(0, 4);

  for (const creator of subset) {
    let matchedId: number | null = null;
    for (const candidate of buildAuthorNameCandidates(creator)) {
      const searchRes = await fetchJsonWithFallback(
        "https://api.mangaupdates.com/v1/authors/search",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://www.mangaupdates.com",
            Referer: "https://www.mangaupdates.com/",
          },
          body: JSON.stringify({ search: candidate, page: 1, perpage: 3 }),
        },
        "MangaUpdates",
      );
      const searchJson = (await searchRes.json()) as {
        results?: Array<{ record?: { id?: number; name?: string } }>;
      };
      const found = searchJson.results?.[0]?.record?.id;
      if (found) {
        matchedId = found;
        break;
      }
    }
    if (!matchedId) continue;

    const seriesRes = await fetchJsonWithFallback(
      `https://api.mangaupdates.com/v1/authors/${matchedId}/series`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://www.mangaupdates.com",
          Referer: "https://www.mangaupdates.com/",
        },
        body: JSON.stringify({}),
      },
      "MangaUpdates",
    );
    const seriesJson = (await seriesRes.json()) as {
      series_list?: Array<{
        series_id?: number;
        title?: string;
        url?: string;
        year?: number | string | null;
        last_updated?: { as_rfc3339?: string | null };
      }>;
    };
    const sorted = [...(seriesJson.series_list ?? [])].sort((a, b) => {
      const ya = Number(a.year ?? 0);
      const yb = Number(b.year ?? 0);
      return yb - ya;
    });
    for (const s of sorted) {
      if (!s.series_id || !s.title) continue;
      const key = `${creator.name}:${s.series_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const yearNum = s.year ? Number(s.year) : null;
      items.push({
        id: `mangaupdates:${s.series_id}`,
        provider: "mangaupdates",
        creatorName: creator.name,
        title: s.title,
        url: s.url || `https://www.mangaupdates.com/series/${s.series_id}`,
        year: yearNum && !Number.isNaN(yearNum) ? yearNum : null,
        status: null,
        mediaType: "MANGA",
        cover: null,
        updatedAt: s.last_updated?.as_rfc3339 ?? null,
      });
    }
  }
  return items;
}

export const fetchCreatorWorks = createServerFn({ method: "POST" })
  .inputValidator((data: { creators: CreatorInput[] }) => data)
  .handler(async ({ data }): Promise<CreatorLookupResponse> => {
    const creators = data?.creators ?? [];
    if (!creators.length) {
      return { items: [], statuses: [] };
    }

    const [mdRes, muRes] = await Promise.allSettled([
      queryMangaDex(creators),
      queryMangaUpdates(creators),
    ]);

    const allItems: CreatorWorkItem[] = [];
    const statuses: CreatorProviderStatus[] = [];

    const collect = (
      provider: CreatorWorkItem["provider"],
      result: PromiseSettledResult<CreatorWorkItem[]>,
    ) => {
      if (result.status === "fulfilled") {
        statuses.push({
          provider,
          ok: true,
          count: result.value.length,
          error: null,
        });
        allItems.push(...result.value);
      } else {
        statuses.push({
          provider,
          ok: false,
          count: 0,
          error:
            result.reason instanceof Error ? result.reason.message : "Failed",
        });
      }
    };

    collect("mangadex", mdRes);
    collect("mangaupdates", muRes);

    allItems.sort((a, b) => {
      const ya = a.year ?? 0;
      const yb = b.year ?? 0;
      if (yb !== ya) return yb - ya;
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return tb - ta;
    });

    return { items: allItems, statuses };
  });
