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

const ANILIST_URL = "https://graphql.anilist.co";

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

function normalizeCmp(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

async function queryAniListStaff(
  creators: CreatorInput[],
  excludeMediaId?: number,
): Promise<CreatorWorkItem[]> {
  const items: CreatorWorkItem[] = [];
  const valid = creators.filter((c) => c.id > 0).slice(0, 6);
  const query = `
    query ($id: Int) {
      Staff(id: $id) {
        id
        name { full native }
        staffMedia(sort: [START_DATE_DESC], perPage: 10) {
          edges {
            staffRole
            node {
              id
              type
              format
              status
              seasonYear
              siteUrl
              startDate { year month day }
              title { userPreferred english romaji }
              coverImage { medium large }
            }
          }
        }
      }
    }
  `;

  for (const creator of valid) {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables: { id: creator.id } }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const json = (await res.json()) as {
      data?: {
        Staff?: {
          staffMedia?: {
            edges?: Array<{
              node?: {
                id: number;
                type?: string;
                format?: string | null;
                status?: string | null;
                seasonYear?: number | null;
                siteUrl?: string | null;
                startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
                title?: { userPreferred?: string; english?: string; romaji?: string };
                coverImage?: { medium?: string | null; large?: string | null };
              };
            }>;
          };
        };
      };
    };
    const edges = json.data?.Staff?.staffMedia?.edges ?? [];
    for (const edge of edges) {
      const node = edge.node;
      if (!node || (excludeMediaId && node.id === excludeMediaId)) continue;
      const d = node.startDate;
      const startIso = d?.year
        ? `${d.year}-${String(d.month ?? 1).padStart(2, "0")}-${String(d.day ?? 1).padStart(2, "0")}`
        : null;
      items.push({
        id: `anilist:${node.id}`,
        provider: "anilist",
        creatorName: creator.name,
        title:
          node.title?.userPreferred ||
          node.title?.english ||
          node.title?.romaji ||
          "Untitled",
        url: node.siteUrl || `https://anilist.co/${(node.type ?? "ANIME").toLowerCase()}/${node.id}`,
        year: d?.year ?? node.seasonYear ?? null,
        status: node.status ?? null,
        mediaType: node.format || node.type || null,
        cover: node.coverImage?.large || node.coverImage?.medium || null,
        updatedAt: startIso,
      });
    }
  }
  return items;
}

async function queryMangaDex(creators: CreatorInput[]): Promise<CreatorWorkItem[]> {
  const items: CreatorWorkItem[] = [];
  const subset = creators.slice(0, 4);

  for (const creator of subset) {
    const searchUrl = new URL("https://api.mangadex.org/author");
    searchUrl.searchParams.set("name", creator.name);
    searchUrl.searchParams.set("limit", "3");
    const authorRes = await fetch(searchUrl.toString(), {
      headers: { "User-Agent": "KokaApp/1.0", Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!authorRes.ok) throw new Error(`MangaDex HTTP ${authorRes.status}`);
    const authorJson = (await authorRes.json()) as {
      data?: Array<{ id: string; attributes?: { name?: string } }>;
    };
    const matchedAuthor = authorJson.data?.[0];
    if (!matchedAuthor) continue;

    const mangaUrl = new URL("https://api.mangadex.org/manga");
    mangaUrl.searchParams.append("authors[]", matchedAuthor.id);
    mangaUrl.searchParams.append("artists[]", matchedAuthor.id);
    mangaUrl.searchParams.set("limit", "8");
    mangaUrl.searchParams.set("order[createdAt]", "desc");
    const mangaRes = await fetch(mangaUrl.toString(), {
      headers: { "User-Agent": "KokaApp/1.0", Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!mangaRes.ok) throw new Error(`MangaDex HTTP ${mangaRes.status}`);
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

async function queryMangaUpdates(creators: CreatorInput[]): Promise<CreatorWorkItem[]> {
  const items: CreatorWorkItem[] = [];
  const subset = creators.slice(0, 4);

  for (const creator of subset) {
    const searchRes = await fetch("https://api.mangaupdates.com/v1/authors/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ search: creator.name, page: 1, perpage: 3 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!searchRes.ok) throw new Error(`MangaUpdates HTTP ${searchRes.status}`);
    const searchJson = (await searchRes.json()) as {
      results?: Array<{ record?: { id?: number; name?: string } }>;
    };
    const matched = searchJson.results?.[0]?.record;
    if (!matched?.id) continue;

    const seriesRes = await fetch(
      `https://api.mangaupdates.com/v1/authors/${matched.id}/series`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!seriesRes.ok) throw new Error(`MangaUpdates HTTP ${seriesRes.status}`);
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
    for (const s of sorted.slice(0, 10)) {
      if (!s.series_id || !s.title) continue;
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
  .inputValidator(
    (data: {
      creators: CreatorInput[];
      excludeMediaId?: number;
      excludeTitle?: string;
    }) => data,
  )
  .handler(async ({ data }): Promise<CreatorLookupResponse> => {
    const creators = data?.creators ?? [];
    if (!creators.length) {
      return { items: [], statuses: [] };
    }
    const excludeNorm = data.excludeTitle ? normalizeCmp(data.excludeTitle) : "";

    const [alRes, mdRes, muRes] = await Promise.allSettled([
      queryAniListStaff(creators, data.excludeMediaId),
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
        const filtered = result.value.filter(
          (item) => !excludeNorm || normalizeCmp(item.title) !== excludeNorm,
        );
        statuses.push({
          provider,
          ok: true,
          count: filtered.length,
          error: null,
        });
        allItems.push(...filtered);
      } else {
        statuses.push({
          provider,
          ok: false,
          count: 0,
          error: result.reason instanceof Error ? result.reason.message : "Failed",
        });
      }
    };

    collect("anilist", alRes);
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

const IMPORTANT_RELATIONS = new Set([
  "SEQUEL",
  "PREQUEL",
  "ADAPTATION",
  "SIDE_STORY",
  "PARENT",
  "SPIN_OFF",
]);

export const fetchLibraryRelations = createServerFn({ method: "POST" })
  .inputValidator((data: { mediaIds: number[] }) => data)
  .handler(async ({ data }): Promise<RelationUpdateItem[]> => {
    const ids = [...new Set((data?.mediaIds ?? []).filter((id) => id > 0))].slice(0, 50);
    if (!ids.length) return [];

    const query = `
      query ($ids: [Int]) {
        Page(page: 1, perPage: 50) {
          media(id_in: $ids) {
            id
            title { userPreferred english romaji }
            relations {
              edges {
                relationType(version: 2)
                node {
                  id
                  type
                  format
                  status
                  seasonYear
                  siteUrl
                  startDate { year month day }
                  title { userPreferred english romaji }
                  coverImage { medium large }
                }
              }
            }
          }
        }
      }
    `;

    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables: { ids } }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            id: number;
            title?: { userPreferred?: string; english?: string; romaji?: string };
            relations?: {
              edges?: Array<{
                relationType?: string;
                node?: {
                  id: number;
                  type?: "ANIME" | "MANGA";
                  format?: string | null;
                  status?: string | null;
                  seasonYear?: number | null;
                  siteUrl?: string | null;
                  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
                  title?: { userPreferred?: string; english?: string; romaji?: string };
                  coverImage?: { medium?: string | null; large?: string | null };
                };
              }>;
            };
          }>;
        };
      };
    };

    const out: RelationUpdateItem[] = [];
    const seen = new Set<string>();
    const currentYear = new Date().getFullYear();

    for (const media of json.data?.Page?.media ?? []) {
      const sourceTitle =
        media.title?.userPreferred ||
        media.title?.english ||
        media.title?.romaji ||
        "Untitled";
      for (const edge of media.relations?.edges ?? []) {
        const relType = edge.relationType ?? "";
        const node = edge.node;
        if (!node || !IMPORTANT_RELATIONS.has(relType)) continue;
        const year = node.startDate?.year ?? node.seasonYear ?? null;
        const isUpcomingOrActive =
          node.status === "NOT_YET_RELEASED" ||
          node.status === "RELEASING" ||
          (year !== null && year >= currentYear - 1);
        if (!isUpcomingOrActive) continue;
        const dedupeKey = `${media.id}:${node.id}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const d = node.startDate;
        const startDate = d?.year
          ? `${d.year}-${String(d.month ?? 1).padStart(2, "0")}-${String(d.day ?? 1).padStart(2, "0")}`
          : null;
        out.push({
          sourceMediaId: media.id,
          sourceTitle,
          relationType: relType,
          id: node.id,
          title:
            node.title?.userPreferred ||
            node.title?.english ||
            node.title?.romaji ||
            "Untitled",
          type: node.type === "MANGA" ? "MANGA" : "ANIME",
          format: node.format ?? null,
          status: node.status ?? null,
          cover: node.coverImage?.large || node.coverImage?.medium || null,
          seasonYear: year,
          startDate,
          url: node.siteUrl || `https://anilist.co/${(node.type ?? "ANIME").toLowerCase()}/${node.id}`,
        });
      }
    }

    out.sort((a, b) => {
      const rank = (s: string | null) =>
        s === "NOT_YET_RELEASED" ? 0 : s === "RELEASING" ? 1 : 2;
      const diff = rank(a.status) - rank(b.status);
      if (diff !== 0) return diff;
      return (b.seasonYear ?? 0) - (a.seasonYear ?? 0);
    });

    return out;
  });
