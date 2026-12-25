import { anilist } from "@/lib/anilist";
import type { CreatorWorkItem, RelationUpdateItem } from "./creators.functions";

type CreatorInput = {
  id: number;
  name: string;
  native?: string | null;
};

const IMPORTANT_RELATIONS = new Set([
  "SEQUEL",
  "PREQUEL",
  "ADAPTATION",
  "SIDE_STORY",
  "PARENT",
  "SPIN_OFF",
]);

export async function fetchStaffWorksClient(
  creators: CreatorInput[],
): Promise<CreatorWorkItem[]> {
  const valid = creators.filter((c) => c.id > 0).slice(0, 6);
  if (!valid.length) return [];

  const query = `
    query ($id: Int) {
      Staff(id: $id) {
        id
        name { full native }
        staffMedia(sort: [START_DATE_DESC], perPage: 25) {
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

  const items: CreatorWorkItem[] = [];
  const seen = new Set<string>();

  for (const creator of valid) {
    const data = await anilist<{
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
              startDate?: {
                year?: number | null;
                month?: number | null;
                day?: number | null;
              } | null;
              title?: {
                userPreferred?: string;
                english?: string;
                romaji?: string;
              };
              coverImage?: { medium?: string | null; large?: string | null };
            };
          }>;
        };
      };
    }>(query, { id: creator.id });

    for (const edge of data.Staff?.staffMedia?.edges ?? []) {
      const node = edge.node;
      if (!node) continue;
      const key = `${creator.id}:${node.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const d = node.startDate;
      const startIso = d?.year
        ? `${d.year}-${String(d.month ?? 1).padStart(2, "0")}-${String(d.day ?? 1).padStart(2, "0")}`
        : null;
      items.push({
        id: `anilist:${creator.id}:${node.id}`,
        provider: "anilist",
        mediaId: node.id,
        creatorName: creator.name,
        title:
          node.title?.userPreferred ||
          node.title?.english ||
          node.title?.romaji ||
          "Untitled",
        url:
          node.siteUrl ||
          `https://anilist.co/${(node.type ?? "ANIME").toLowerCase()}/${node.id}`,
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

export async function fetchLibraryRelationsClient(
  mediaIds: number[],
): Promise<RelationUpdateItem[]> {
  const ids = [...new Set(mediaIds.filter((id) => id > 0))].slice(0, 50);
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

  const data = await anilist<{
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
              startDate?: {
                year?: number | null;
                month?: number | null;
                day?: number | null;
              } | null;
              title?: {
                userPreferred?: string;
                english?: string;
                romaji?: string;
              };
              coverImage?: { medium?: string | null; large?: string | null };
            };
          }>;
        };
      }>;
    };
  }>(query, { ids });

  const out: RelationUpdateItem[] = [];
  const seen = new Set<string>();
  const currentYear = new Date().getFullYear();

  for (const media of data.Page?.media ?? []) {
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
        url:
          node.siteUrl ||
          `https://anilist.co/${(node.type ?? "ANIME").toLowerCase()}/${node.id}`,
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
}
