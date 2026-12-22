import { mediaTypeOf, type AnimeMedia, type LibraryEntry, type MediaType } from "./types";

export type StudioOption = {
  id: number;
  name: string;
  isAnimationStudio?: boolean | undefined;
};

export type AdultMode = "HIDE" | "INCLUDE" | "ONLY";

export type AdvancedDiscoverFilters = {
  type: MediaType;
  search: string;
  sort: string;
  genres: string[];
  tags: string[];
  year: string;
  season: string;
  format: string;
  status: string;
  source: string;
  country: string;
  minScore: number;
  adultMode: AdultMode;
  studio: StudioOption | null;
};

export const DISCOVER_GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Ecchi",
  "Fantasy",
  "Horror",
  "Mahou Shoujo",
  "Mecha",
  "Music",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
] as const;

export const QUICK_DISCOVER_TAGS = [
  "Isekai",
  "Shounen",
  "Seinen",
  "Shoujo",
  "Josei",
  "School",
  "Magic",
  "Time Manipulation",
  "Dark Fantasy",
  "Anti-Hero",
  "Demons",
  "Cyberpunk",
  "Post-Apocalyptic",
  "Revenge",
  "Military",
  "Found Family",
  "Coming of Age",
  "Parody",
] as const;

export const ADVANCED_SORTS: { value: string; label: string; mediaType?: MediaType }[] = [
  { value: "POPULARITY_DESC", label: "Most Popular" },
  { value: "TRENDING_DESC", label: "Trending" },
  { value: "SCORE_DESC", label: "Highest Rated" },
  { value: "FAVOURITES_DESC", label: "Most Favourited" },
  { value: "START_DATE_DESC", label: "Newest First" },
  { value: "START_DATE", label: "Oldest First" },
  { value: "TITLE_ROMAJI", label: "Title A–Z" },
  { value: "TITLE_ROMAJI_DESC", label: "Title Z–A" },
  { value: "EPISODES_DESC", label: "Most Episodes", mediaType: "ANIME" },
  { value: "CHAPTERS_DESC", label: "Most Chapters", mediaType: "MANGA" },
  { value: "UPDATED_AT_DESC", label: "Recently Updated" },
];

export const ANIME_FORMATS = [
  { value: "ALL", label: "All Formats" },
  { value: "TV", label: "TV" },
  { value: "TV_SHORT", label: "TV Short" },
  { value: "MOVIE", label: "Movie" },
  { value: "SPECIAL", label: "Special" },
  { value: "OVA", label: "OVA" },
  { value: "ONA", label: "ONA" },
  { value: "MUSIC", label: "Music" },
] as const;

export const MANGA_FORMATS = [
  { value: "ALL", label: "All Formats" },
  { value: "MANGA", label: "Manga" },
  { value: "NOVEL", label: "Light Novel" },
  { value: "ONE_SHOT", label: "One Shot" },
] as const;

export const MEDIA_STATUSES = [
  { value: "ALL", label: "All Statuses" },
  { value: "RELEASING", label: "Releasing" },
  { value: "FINISHED", label: "Finished" },
  { value: "NOT_YET_RELEASED", label: "Upcoming" },
  { value: "HIATUS", label: "Hiatus" },
  { value: "CANCELLED", label: "Cancelled" },
] as const;

export const MEDIA_SOURCES = [
  { value: "ALL", label: "All Sources" },
  { value: "ORIGINAL", label: "Original" },
  { value: "MANGA", label: "Manga" },
  { value: "LIGHT_NOVEL", label: "Light Novel" },
  { value: "VISUAL_NOVEL", label: "Visual Novel" },
  { value: "VIDEO_GAME", label: "Video Game" },
  { value: "WEB_NOVEL", label: "Web Novel" },
  { value: "NOVEL", label: "Novel" },
  { value: "COMIC", label: "Comic" },
  { value: "OTHER", label: "Other" },
] as const;

export const MEDIA_COUNTRIES = [
  { value: "ALL", label: "All Countries" },
  { value: "JP", label: "Japan" },
  { value: "KR", label: "South Korea" },
  { value: "CN", label: "China" },
  { value: "TW", label: "Taiwan" },
] as const;

export const MEDIA_SEASONS = [
  { value: "ALL", label: "Any Season" },
  { value: "WINTER", label: "Winter" },
  { value: "SPRING", label: "Spring" },
  { value: "SUMMER", label: "Summer" },
  { value: "FALL", label: "Fall" },
] as const;

export const MIN_SCORE_OPTIONS = [
  { value: 0, label: "Any Score" },
  { value: 60, label: "60%+" },
  { value: 70, label: "70%+" },
  { value: 75, label: "75%+" },
  { value: 80, label: "80%+" },
  { value: 85, label: "85%+" },
  { value: 90, label: "90%+" },
] as const;

export function createDefaultDiscoverFilters(type: MediaType): AdvancedDiscoverFilters {
  return {
    type,
    search: "",
    sort: "POPULARITY_DESC",
    genres: [],
    tags: [],
    year: "ALL",
    season: "ALL",
    format: "ALL",
    status: "ALL",
    source: "ALL",
    country: "ALL",
    minScore: 0,
    adultMode: "HIDE",
    studio: null,
  };
}

export function buildDiscoverQueryVariables(
  filters: AdvancedDiscoverFilters,
  page = 1,
  perPage = 24,
): Record<string, unknown> {
  const trimmedSearch = filters.search.trim();
  const sortValue =
    filters.sort === "SEARCH_MATCH" && !trimmedSearch
      ? "POPULARITY_DESC"
      : filters.sort || "POPULARITY_DESC";

  const variables: Record<string, unknown> = {
    type: filters.type,
    sort: [sortValue],
    page,
    perPage,
  };

  if (trimmedSearch) {
    variables["search"] = trimmedSearch;
  }

  if (filters.genres.length > 0) {
    variables["genres"] = filters.genres;
  }

  if (filters.tags.length > 0) {
    variables["tags"] = filters.tags;
  }

  const hasYear = filters.year !== "ALL" && /^\d{4}$/.test(filters.year);
  const yearNum = hasYear ? Number(filters.year) : null;
  const hasSeason = filters.type === "ANIME" && filters.season !== "ALL";

  if (hasSeason && yearNum) {
    variables["season"] = filters.season;
    variables["seasonYear"] = yearNum;
  } else if (yearNum) {
    variables["startDateGreater"] = yearNum * 10000;
    variables["startDateLesser"] = (yearNum + 1) * 10000;
  } else if (hasSeason) {
    variables["season"] = filters.season;
  }

  if (filters.format !== "ALL") {
    variables["format"] = filters.format;
  }

  if (filters.status !== "ALL") {
    variables["status"] = filters.status;
  }

  if (filters.source !== "ALL") {
    variables["source"] = filters.source;
  }

  if (filters.country !== "ALL") {
    variables["countryOfOrigin"] = filters.country;
  }

  if (filters.minScore > 0) {
    variables["averageScoreGreater"] = Math.max(0, filters.minScore - 1);
  }

  if (filters.adultMode === "ONLY" || filters.genres.includes("Hentai")) {
    variables["isAdult"] = true;
  } else if (filters.adultMode === "HIDE") {
    variables["isAdult"] = false;
  }

  return variables;
}

export function filterMediaLocally(
  items: readonly AnimeMedia[],
  filters: AdvancedDiscoverFilters,
): AnimeMedia[] {
  const q = filters.search.trim().toLowerCase();
  const yearNum =
    filters.year !== "ALL" && /^\d{4}$/.test(filters.year)
      ? Number(filters.year)
      : null;

  return items.filter((m) => {
    if (mediaTypeOf(m) !== filters.type) return false;

    if (filters.adultMode === "HIDE" && m.isAdult) return false;
    if (filters.adultMode === "ONLY" && !m.isAdult) return false;

    if (q) {
      const hay = [
        m.title,
        m.englishTitle ?? "",
        m.romajiTitle ?? "",
        m.titleNative ?? "",
        ...(m.synonyms ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.genres.length > 0) {
      const mediaGenres = new Set((m.genres ?? []).map((g) => g.toLowerCase()));
      if (!filters.genres.every((g) => mediaGenres.has(g.toLowerCase()))) {
        return false;
      }
    }

    if (filters.tags.length > 0) {
      const mediaTags = new Set((m.tags ?? []).map((t) => t.toLowerCase()));
      if (!filters.tags.every((t) => mediaTags.has(t.toLowerCase()))) {
        return false;
      }
    }

    if (filters.type === "ANIME" && filters.season !== "ALL") {
      if (m.season !== filters.season) return false;
    }

    if (yearNum) {
      const startYear = m.startDate ? Number(m.startDate.slice(0, 4)) : null;
      const matchesYear = m.seasonYear === yearNum || startYear === yearNum;
      if (!matchesYear) return false;
    }

    if (filters.format !== "ALL" && m.format !== filters.format) {
      return false;
    }

    if (filters.status !== "ALL") {
      const st = m.status ?? m.airingStatus;
      if (st !== filters.status) return false;
    }

    if (filters.country !== "ALL" && m.countryOfOrigin !== filters.country) {
      return false;
    }

    if (filters.minScore > 0) {
      const sc = m.averageScore ?? m.meanScore ?? 0;
      if (sc < filters.minScore) return false;
    }

    return true;
  });
}

export function countActiveDiscoverFilters(filters: AdvancedDiscoverFilters): number {
  let count = 0;
  count += filters.genres.length;
  count += filters.tags.length;
  if (filters.year !== "ALL") count += 1;
  if (filters.type === "ANIME" && filters.season !== "ALL") count += 1;
  if (filters.format !== "ALL") count += 1;
  if (filters.status !== "ALL") count += 1;
  if (filters.source !== "ALL") count += 1;
  if (filters.country !== "ALL") count += 1;
  if (filters.minScore > 0) count += 1;
  if (filters.adultMode !== "HIDE") count += 1;
  if (filters.type === "ANIME" && filters.studio) count += 1;
  return count;
}

export function searchLibraryEntries(
  entries: readonly LibraryEntry[],
  filters: AdvancedDiscoverFilters,
): LibraryEntry[] {
  const rawQuery = filters.search.trim().toLowerCase();
  const isTagQuery = rawQuery.startsWith("#");
  const q = isTagQuery ? rawQuery.slice(1) : rawQuery;
  const yearNum =
    filters.year !== "ALL" && /^\d{4}$/.test(filters.year)
      ? Number(filters.year)
      : null;
  const studioNeedle =
    filters.type === "ANIME" && filters.studio
      ? filters.studio.name.trim().toLowerCase()
      : "";

  const matched = entries.filter((entry) => {
    const m = entry.media;
    if (mediaTypeOf(m) !== filters.type) return false;
    if (filters.adultMode === "HIDE" && m.isAdult) return false;
    if (filters.adultMode === "ONLY" && !m.isAdult) return false;

    if (q) {
      const userTags = entry.tags ?? [];
      const mediaTags = m.tags ?? [];
      if (isTagQuery) {
        const hit =
          userTags.some((t) => t.toLowerCase().includes(q)) ||
          mediaTags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      } else {
        const hay = [
          m.title,
          m.englishTitle ?? "",
          m.romajiTitle ?? "",
          m.titleNative ?? "",
          ...(m.synonyms ?? []),
          ...(m.genres ?? []),
          ...(m.studios ?? []),
          ...(m.allStudios?.map((s) => s.name) ?? []),
          ...mediaTags,
          ...userTags,
          ...(entry.customLists ?? []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
    }

    if (filters.genres.length > 0) {
      const mediaGenres = new Set((m.genres ?? []).map((g) => g.toLowerCase()));
      if (!filters.genres.every((g) => mediaGenres.has(g.toLowerCase()))) {
        return false;
      }
    }

    if (filters.tags.length > 0) {
      const combinedTags = new Set(
        [...(m.tags ?? []), ...(entry.tags ?? [])].map((t) => t.toLowerCase()),
      );
      if (!filters.tags.every((t) => combinedTags.has(t.toLowerCase()))) {
        return false;
      }
    }

    if (filters.type === "ANIME" && filters.season !== "ALL") {
      if (m.season !== filters.season) return false;
    }

    if (yearNum) {
      const startYear = m.startDate ? Number(m.startDate.slice(0, 4)) : null;
      if (m.seasonYear !== yearNum && startYear !== yearNum) return false;
    }

    if (filters.format !== "ALL" && m.format !== filters.format) {
      return false;
    }

    if (filters.status !== "ALL") {
      const st = m.status ?? m.airingStatus;
      if (st !== filters.status) return false;
    }

    if (filters.country !== "ALL" && m.countryOfOrigin !== filters.country) {
      return false;
    }

    if (filters.minScore > 0) {
      const sc = m.averageScore ?? m.meanScore ?? 0;
      if (sc < filters.minScore) return false;
    }

    if (studioNeedle) {
      const studios = [
        ...(m.studios ?? []),
        ...(m.allStudios?.map((s) => s.name) ?? []),
      ].map((s) => s.toLowerCase());
      if (!studios.some((s) => s.includes(studioNeedle))) {
        return false;
      }
    }

    return true;
  });

  return matched.sort((a, b) => {
    switch (filters.sort) {
      case "SCORE_DESC":
        return (
          (b.media.averageScore ?? b.media.meanScore ?? 0) -
          (a.media.averageScore ?? a.media.meanScore ?? 0)
        );
      case "START_DATE_DESC": {
        const at = a.media.startDate ? new Date(a.media.startDate).getTime() : 0;
        const bt = b.media.startDate ? new Date(b.media.startDate).getTime() : 0;
        return bt - at;
      }
      case "START_DATE": {
        const at = a.media.startDate
          ? new Date(a.media.startDate).getTime()
          : Infinity;
        const bt = b.media.startDate
          ? new Date(b.media.startDate).getTime()
          : Infinity;
        return at - bt;
      }
      case "TITLE_ROMAJI":
        return (a.media.romajiTitle ?? a.media.title).localeCompare(
          b.media.romajiTitle ?? b.media.title,
        );
      case "TITLE_ROMAJI_DESC":
        return (b.media.romajiTitle ?? b.media.title).localeCompare(
          a.media.romajiTitle ?? a.media.title,
        );
      case "EPISODES_DESC":
        return (b.media.episodes ?? 0) - (a.media.episodes ?? 0);
      case "CHAPTERS_DESC":
        return (b.media.chapters ?? 0) - (a.media.chapters ?? 0);
      case "POPULARITY_DESC":
        return (b.media.popularity ?? 0) - (a.media.popularity ?? 0);
      case "UPDATED_AT_DESC":
      default:
        return b.updatedAt - a.updatedAt;
    }
  });
}
