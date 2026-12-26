import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Plus, Check, Search } from "lucide-react";
import { AnimeCard, GridSkeleton } from "@/components/AnimeCard";
import { PageHeader } from "@/components/AppShell";
import { AiPanel } from "@/components/AiPanel";
import { DiscoverSearchPopup } from "@/components/DiscoverSearchPopup";
import { PickForMePanel } from "@/components/PickForMePanel";
import {
  currentSeason,
  fetchDiscover,
  nextSeason,
  prevSeason,
} from "@/lib/anilist";
import { useLibrary, useMediaMode, useUserProfile } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/seasons")({
  head: () => ({
    meta: [
      { title: "Discover Anime & Manga — Koka" },
      {
        name: "description",
        content:
          "Browse seasonal anime charts, upcoming shows, trending titles, popular manga and top-rated series.",
      },
      { property: "og:title", content: "Discover — Koka" },
      {
        property: "og:description",
        content:
          "Season charts with countdowns, category filters, plus trending and top-rated anime & manga.",
      },
    ],
  }),
  component: SeasonsPage,
});

const SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;

const CATEGORIES = [
  "ALL",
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
  "Adult (18+)",
] as const;

const DISCOVER_SORTS = [
  { value: "POPULARITY_DESC", label: "Popular" },
  { value: "TRENDING_DESC", label: "Trending" },
  { value: "SCORE_DESC", label: "Top rated" },
  { value: "START_DATE_DESC", label: "Release date" },
  { value: "TITLE_ROMAJI", label: "Title A–Z" },
] as const;

type DiscoverSort = (typeof DISCOVER_SORTS)[number]["value"];

function SeasonsPage() {
  const now = currentSeason();
  const { mode } = useMediaMode();
  const [browseMode, setBrowseMode] = useState<"seasonal" | "category">(
    mode === "MANGA" ? "category" : "seasonal",
  );
  const [season, setSeason] = useState(now.season);
  const [year, setYear] = useState(now.year);
  const [genre, setGenre] = useState<string>("ALL");
  const [format, setFormat] = useState<string>("ALL");
  const [status, setStatus] = useState<string>("ALL");
  const [minScore, setMinScore] = useState<number>(0);
  const [sort, setSort] = useState<DiscoverSort>("POPULARITY_DESC");
  const [searchPopupOpen, setSearchPopupOpen] = useState(false);
  const { library, upsert } = useLibrary();
  const { profile: userProfile } = useUserProfile();

  const tasteContext = useMemo(() => {
    const favoriteTitles: string[] = [];
    if (userProfile?.favorites?.anime?.length) {
      favoriteTitles.push(...userProfile.favorites.anime.map((a) => a.title));
    }
    const highRated = library
      .filter((e) => (e.score ?? 0) >= 8 || e.favorite)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 15)
      .map((e) => `${e.media.title}${e.score ? ` (${e.score}/10)` : ""}`);

    const genreCounts: Record<string, number> = {};
    library.forEach((e) =>
      e.media.genres?.forEach((g) => {
        if (g && typeof g === "string" && g !== "undefined") {
          genreCounts[g] = (genreCounts[g] ?? 0) + 1;
        }
      }),
    );
    if (userProfile?.animeStats?.genres?.length) {
      userProfile.animeStats.genres.slice(0, 5).forEach((g) => {
        const name = g.label;
        if (name && typeof name === "string" && name !== "undefined") {
          genreCounts[name] = (genreCounts[name] ?? 0) + g.count;
        }
      });
    }
    const topGenres = Object.entries(genreCounts)
      .filter(([g]) => g && g !== "undefined" && g !== "null")
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([g]) => g);

    return {
      name: userProfile?.name ?? "User",
      favorites: Array.from(new Set([...favoriteTitles, ...highRated])).slice(0, 15),
      topGenres,
      completedCount: library.filter((e) => e.status === "COMPLETED").length,
    };
  }, [userProfile, library]);

  const isManga = mode === "MANGA";
  const isSeasonalActive = !isManga && browseMode === "seasonal";
  const isAdultSelected = genre === "Adult (18+)";

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "discover",
      mode,
      browseMode,
      isSeasonalActive ? season : null,
      isSeasonalActive ? year : null,
      genre,
      format,
      status,
      minScore,
      sort,
    ],
    queryFn: () =>
      fetchDiscover({
        type: mode,
        season: isSeasonalActive ? season : null,
        seasonYear: isSeasonalActive ? year : null,
        sort,
        genre: genre !== "ALL" ? genre : null,
        format: format !== "ALL" ? format : null,
        status: status !== "ALL" ? status : null,
        minScore: minScore > 0 ? minScore : undefined,
        isAdult: isAdultSelected,
      }),
    staleTime: 1000 * 60 * 30,
  });

  const inLibrary = new Set(library.map((e) => e.media.id));

  return (
    <>
      <PageHeader
        title="Discover"
        subtitle={
          isManga
            ? "Trending, popular and top-rated manga across all categories."
            : isSeasonalActive
              ? `Seasonal anime chart for ${season.toLowerCase()} ${year}.`
              : `Explore ${genre === "ALL" ? "all anime" : genre} sorted by ${
                  DISCOVER_SORTS.find(
                    (s) => s.value === sort,
                  )?.label.toLowerCase() ?? ""
                }.`
        }
        action={
          !isManga ? (
            isSeasonalActive ? (
              <div className="flex gap-1.5 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const p = prevSeason(season, year);
                    setSeason(p.season);
                    setYear(p.year);
                  }}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const n = nextSeason(season, year);
                    setSeason(n.season);
                    setYear(n.year);
                  }}
                >
                  Next
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setBrowseMode("seasonal");
                  if (genre === "Adult (18+)") setGenre("ALL");
                }}
                className="gap-1.5 shrink-0"
              >
                Season Charts
              </Button>
            )
          ) : undefined
        }
      />

      {/* Main Filter Toolbar */}
      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {!isManga ? (
              <div className="flex items-center rounded-lg border border-border bg-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setBrowseMode("seasonal");
                    if (genre === "Adult (18+)") setGenre("ALL");
                  }}
                  className={cn(
                    "pill-pressable rounded-md px-3 py-1 transition-all duration-150 active:scale-95",
                    browseMode === "seasonal"
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Season Charts
                </button>
                <button
                  type="button"
                  onClick={() => setBrowseMode("category")}
                  className={cn(
                    "pill-pressable rounded-md px-3 py-1 transition-all duration-150 active:scale-95",
                    browseMode === "category"
                      ? "bg-primary text-primary-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Categories & Sort
                </button>
              </div>
            ) : null}

            <button
              type="button"
              data-testid="discover-search-btn"
              onClick={() => setSearchPopupOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-all duration-150 hover:border-primary/60 hover:bg-secondary/60 active:scale-95"
            >
              <Search className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Search</span>
            </button>
          </div>

          {/* Filters & Sort selectors */}
          <div className="flex flex-wrap items-center gap-1.5 ml-auto text-xs">
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-medium text-foreground"
            >
              <option value="ALL">Format: All</option>
              {mode !== "MANGA" ? (
                <>
                  <option value="TV">TV</option>
                  <option value="TV_SHORT">TV Short</option>
                  <option value="MOVIE">Movie</option>
                  <option value="SPECIAL">Special</option>
                  <option value="OVA">OVA</option>
                  <option value="ONA">ONA</option>
                </>
              ) : (
                <>
                  <option value="MANGA">Manga</option>
                  <option value="NOVEL">Light Novel</option>
                  <option value="ONE_SHOT">One Shot</option>
                </>
              )}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-medium text-foreground"
            >
              <option value="ALL">Status: All</option>
              <option value="RELEASING">Releasing</option>
              <option value="FINISHED">Finished</option>
              <option value="NOT_YET_RELEASED">Upcoming</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <select
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-medium text-foreground"
            >
              <option value={0}>Rating: Any</option>
              <option value={70}>70%+ (Good)</option>
              <option value={75}>75%+ (Great)</option>
              <option value={80}>80%+ (High)</option>
              <option value={85}>85%+ (Masterpiece)</option>
            </select>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as DiscoverSort)}
              className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-medium text-foreground"
            >
              {DISCOVER_SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  Sort: {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Seasonal controls (if seasonal mode is active) */}
        {isSeasonalActive ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {SEASONS.map((s) => (
                <button
                  key={s}
                  onClick={() => setSeason(s)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs capitalize transition-all duration-200 active:scale-95 whitespace-nowrap",
                    season === s
                      ? "border-primary bg-primary text-primary-foreground font-medium"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s.toLowerCase()}
                </button>
              ))}
            </div>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs"
            >
              {Array.from({ length: 14 }, (_, i) => now.year + 2 - i).map(
                (y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ),
              )}
            </select>
          </div>
        ) : null}

        {/* Category / Genre Pills (with Adult 18+ placed at the very last) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          <span data-seg-label="true" className="shrink-0 font-medium text-foreground text-[11px]">
            Category:
          </span>
          {CATEGORIES.map((c) => {
            const isAdult = c === "Adult (18+)";
            const isActive = genre === c;

            return (
              <button
                key={c}
                onClick={() => {
                  setGenre(c);
                  if (isAdult && browseMode === "seasonal") {
                    setBrowseMode("category");
                  }
                }}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition-all whitespace-nowrap active:scale-95",
                  isActive
                    ? isAdult
                      ? "border-destructive bg-destructive text-destructive-foreground font-medium"
                      : "border-primary bg-primary text-primary-foreground font-medium"
                    : isAdult
                      ? "border-destructive/40 text-destructive/90 hover:border-destructive hover:bg-destructive/10"
                      : "border-border text-muted-foreground hover:border-primary/60 hover:text-foreground",
                )}
              >
                {c === "ALL" ? "All Categories" : c}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? <GridSkeleton /> : null}
      {error ? (
        <p className="panel p-6 text-sm text-destructive">
          {error instanceof Error && error.message
            ? `Could not load that chart: ${error.message}`
            : "Could not load that chart. Try again shortly."}
        </p>
      ) : null}

      {!isLoading && !error && data && data.length === 0 ? (
        <p className="panel p-6 text-sm text-muted-foreground">
          No titles found for the selected filters.
        </p>
      ) : null}

      {data && data.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {data.map((media) => (
            <AnimeCard
              key={media.id}
              media={media}
              footer={
                <Button
                  size="sm"
                  variant={inLibrary.has(media.id) ? "secondary" : "outline"}
                  className="mt-1 h-7 w-full text-[11px]"
                  onClick={() => {
                    upsert({
                      media,
                      status: "PLANNING",
                      progress: 0,
                      score: null,
                      updatedAt: Date.now(),
                      addedAt: Date.now(),
                    });
                    toast.success(`${media.title} added to Planned`);
                  }}
                >
                  {inLibrary.has(media.id) ? (
                    <>
                      <Check className="h-3 w-3" /> In list
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" /> Plan
                    </>
                  )}
                </Button>
              }
            />
          ))}
        </div>
      ) : null}

      {data && data.length > 0 ? (
        <div className="mt-8 space-y-4">
          {!isManga ? (
            <PickForMePanel
              tasteContext={tasteContext}
              currentSeasonData={
                isSeasonalActive && season === now.season && year === now.year
                  ? data
                  : undefined
              }
            />
          ) : null}

          <AiPanel
            title={
              isManga
                ? "Manga briefing"
                : isSeasonalActive
                  ? `${season.toLowerCase()} ${year} season briefing`
                  : `${genre === "ALL" ? "Discover" : genre} briefing`
            }
            description="Spoiler-free overview of standout titles worth checking out, matched to your taste."
            label="Brief me"
            search
            prompt={() =>
              `Write a calm, spoiler-free markdown briefing for this curated list of ${
                isManga ? "manga" : "anime"
              } (${genre === "ALL" ? "all genres" : `genre: ${genre}`}, sorted by ${
                DISCOVER_SORTS.find(
                  (s) => s.value === sort,
                )?.label.toLowerCase() ?? "popularity"
              }).
User's Preferred Genres: ${tasteContext.topGenres.join(", ") || "Diverse genres"}.
User's Top Favorites: ${tasteContext.favorites.slice(0, 5).join(", ") || "None specified"}.
Highlight standout premises, tone, art style, and what kind of audience each is for, noting titles that align with the user's taste. No character spoilers or twists.\n\nTitles: ${data
                .slice(0, 25)
                .map((m) => m.title)
                .join(", ")}`
            }
          />
        </div>
      ) : null}
      <DiscoverSearchPopup
        open={searchPopupOpen}
        onOpenChange={setSearchPopupOpen}
        mode={mode}
      />
    </>
  );
}
