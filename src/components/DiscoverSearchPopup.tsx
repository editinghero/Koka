import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bookmark,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AnimeCard } from "@/components/AnimeCard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  fetchAniListTags,
  searchAniListStudios,
  searchDiscoverAdvanced,
} from "@/lib/anilist";
import {
  ADVANCED_SORTS,
  ANIME_FORMATS,
  DISCOVER_GENRES,
  MANGA_FORMATS,
  MEDIA_COUNTRIES,
  MEDIA_SEASONS,
  MEDIA_SOURCES,
  MEDIA_STATUSES,
  MIN_SCORE_OPTIONS,
  QUICK_DISCOVER_TAGS,
  countActiveDiscoverFilters,
  createDefaultDiscoverFilters,
  searchLibraryEntries,
  type AdultMode,
  type AdvancedDiscoverFilters,
  type StudioOption,
} from "@/lib/discover-search";
import { useLibrary } from "@/lib/store";
import type { AnimeMedia, MediaType } from "@/lib/types";
import { cn } from "@/lib/utils";

function useDebouncedValue(value: string, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

export type SearchPopupScope = "discover" | "library";

export function DiscoverSearchPopup({
  open,
  onOpenChange,
  mode,
  initialScope = "discover",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: MediaType;
  initialScope?: SearchPopupScope;
}) {
  const { library, upsert } = useLibrary(mode);
  const [scope, setScope] = useState<SearchPopupScope>(initialScope);
  const wasOpenRef = useRef(false);
  const scopeRef = useRef<SearchPopupScope>(initialScope);
  const isMyList = scope === "library";
  scopeRef.current = scope;
  const [filters, setFilters] = useState<AdvancedDiscoverFilters>(() =>
    createDefaultDiscoverFilters(mode),
  );
  const [submitted, setSubmitted] = useState<AdvancedDiscoverFilters | null>(
    null,
  );
  const [searchRunId, setSearchRunId] = useState(0);
  const [filtersExpanded, setFiltersExpanded] = useState(true);
  const [tagQuery, setTagQuery] = useState("");
  const [studioQuery, setStudioQuery] = useState("");
  const [studioOpen, setStudioOpen] = useState(false);
  const [results, setResults] = useState<AnimeMedia[]>([]);
  const [nextPage, setNextPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const studioBoxRef = useRef<HTMLDivElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const reqSeqRef = useRef(0);

  const isManga = mode === "MANGA";
  const currentYear = new Date().getFullYear();
  const years = useMemo(
    () => Array.from({ length: currentYear + 2 - 1960 + 1 }, (_, i) => currentYear + 2 - i),
    [currentYear],
  );

  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  useEffect(() => {
    const nextFilters = createDefaultDiscoverFilters(mode);
    setFilters((prev) => {
      if (prev.type === mode) return prev;
      return nextFilters;
    });
    setSubmitted(scopeRef.current === "library" ? nextFilters : null);
    setResults([]);
    setTotalCount(null);
    setHasNextPage(false);
    setErrorMsg(null);
    setStudioQuery("");
    setTagQuery("");
  }, [mode]);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setScope(initialScope);
      if (initialScope === "library") {
        setSubmitted({ ...filtersRef.current });
        setErrorMsg(null);
        setResults([]);
        setHasNextPage(false);
        setTotalCount(null);
        setLoading(false);
        setLoadingMore(false);
      } else if (scopeRef.current === "library") {
        setSubmitted(null);
        setResults([]);
        setTotalCount(null);
        setHasNextPage(false);
        setErrorMsg(null);
      }
    }
    wasOpenRef.current = open;
  }, [open, initialScope]);

  useEffect(() => {
    if (!studioOpen) return;
    function onDocDown(e: MouseEvent) {
      if (!studioBoxRef.current?.contains(e.target as Node)) {
        setStudioOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [studioOpen]);

  const debouncedStudio = useDebouncedValue(studioQuery, 260);

  const { data: tagCollection = [] } = useQuery({
    queryKey: ["anilist-tags-collection"],
    queryFn: fetchAniListTags,
    enabled: open && !isMyList,
    staleTime: 1000 * 60 * 60 * 24,
  });

  const { data: remoteStudioOptions = [], isFetching: remoteStudioFetching } = useQuery({
    queryKey: ["anilist-studios", debouncedStudio],
    queryFn: () => searchAniListStudios(debouncedStudio),
    enabled:
      open &&
      !isMyList &&
      !isManga &&
      (studioOpen || debouncedStudio.trim().length > 0),
    staleTime: 1000 * 60 * 10,
  });

  const libraryTags = useMemo(() => {
    const set = new Set<string>();
    for (const entry of library) {
      for (const t of entry.tags ?? []) {
        const clean = t.trim();
        if (clean) set.add(clean);
      }
      for (const t of entry.media.tags ?? []) {
        const clean = t.trim();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [library]);

  const libraryStudioOptions = useMemo<StudioOption[]>(() => {
    const q = studioQuery.trim().toLowerCase();
    const map = new Map<string, StudioOption>();
    let id = 1;
    for (const entry of library) {
      const names = [
        ...(entry.media.studios ?? []),
        ...(entry.media.allStudios?.map((st) => st.name) ?? []),
      ];
      for (const raw of names) {
        const name = raw.trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (map.has(key)) continue;
        if (q && !key.includes(q)) continue;
        map.set(key, { id: id++, name });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 24);
  }, [library, studioQuery]);

  const studioOptions = isMyList ? libraryStudioOptions : remoteStudioOptions;
  const studioFetching = isMyList ? false : remoteStudioFetching;

  const visibleTags = useMemo(() => {
    const q = tagQuery.trim().toLowerCase();
    const allowAdult = filters.adultMode !== "HIDE";
    if (isMyList) {
      if (!q) {
        return libraryTags.length > 0
          ? libraryTags.slice(0, 24)
          : [...QUICK_DISCOVER_TAGS];
      }
      const matches = libraryTags.filter((t) => t.toLowerCase().includes(q));
      if (matches.length > 0) return matches.slice(0, 18);
      return QUICK_DISCOVER_TAGS.filter((t) => t.toLowerCase().includes(q));
    }
    if (!q) {
      return [...QUICK_DISCOVER_TAGS];
    }
    if (tagCollection.length > 0) {
      return tagCollection
        .filter((t) => (allowAdult || !t.isAdult) && t.name.toLowerCase().includes(q))
        .slice(0, 18)
        .map((t) => t.name);
    }
    return QUICK_DISCOVER_TAGS.filter((t) => t.toLowerCase().includes(q));
  }, [tagQuery, tagCollection, filters.adultMode, isMyList, libraryTags]);

  const sortOptions = useMemo(() => {
    const base = ADVANCED_SORTS.filter(
      (s) => !s.mediaType || s.mediaType === mode,
    );
    if (filters.search.trim()) {
      return [{ value: "SEARCH_MATCH", label: "Relevance" }, ...base];
    }
    return base;
  }, [mode, filters.search]);

  const formatOptions = isManga ? MANGA_FORMATS : ANIME_FORMATS;
  const activeFilterCount = useMemo(
    () => countActiveDiscoverFilters(filters),
    [filters],
  );
  const inLibrary = useMemo(
    () => new Set(library.map((e) => e.media.id)),
    [library],
  );
  const libraryResults = useMemo(() => {
    if (!isMyList || !submitted) return [];
    return searchLibraryEntries(library, submitted);
  }, [isMyList, submitted, library]);

  async function executeSearch(
    targetFilters: AdvancedDiscoverFilters,
    page: number,
    append: boolean,
  ) {
    const seq = ++reqSeqRef.current;
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const res = await searchDiscoverAdvanced(targetFilters, page, 24);
      if (seq !== reqSeqRef.current) return;
      setResults((prev) => {
        if (!append) return res.items;
        const map = new Map(prev.map((m) => [m.id, m]));
        for (const item of res.items) map.set(item.id, item);
        return Array.from(map.values());
      });
      setHasNextPage(res.hasNextPage);
      setTotalCount(res.total);
      setNextPage(res.nextPage);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load search results.",
      );
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  function runSearch(
    override?: AdvancedDiscoverFilters,
    overrideScope?: SearchPopupScope,
  ) {
    const targetScope = overrideScope ?? scope;
    const snapshot = override ? { ...override } : { ...filters };
    setSubmitted(snapshot);
    setSearchRunId((n) => n + 1);
    if (targetScope === "library") {
      reqSeqRef.current += 1;
      setLoading(false);
      setLoadingMore(false);
      setErrorMsg(null);
      setHasNextPage(false);
      setTotalCount(null);
    } else {
      void executeSearch(snapshot, 1, false);
    }
    setTimeout(() => {
      resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  }

  function toggleScope() {
    const nextScope: SearchPopupScope = isMyList ? "discover" : "library";
    reqSeqRef.current += 1;
    setLoading(false);
    setLoadingMore(false);
    setErrorMsg(null);
    setScope(nextScope);
    if (nextScope === "library") {
      setResults([]);
      setHasNextPage(false);
      setTotalCount(null);
      setSubmitted({ ...filters });
      setSearchRunId((n) => n + 1);
    } else {
      setSubmitted(null);
      setResults([]);
      setTotalCount(null);
      setHasNextPage(false);
    }
  }

  function toggleGenre(g: string) {
    setFilters((prev) => ({
      ...prev,
      genres: prev.genres.includes(g)
        ? prev.genres.filter((x) => x !== g)
        : [...prev.genres, g],
    }));
  }

  function toggleTag(t: string) {
    setFilters((prev) => ({
      ...prev,
      tags: prev.tags.includes(t)
        ? prev.tags.filter((x) => x !== t)
        : [...prev.tags, t],
    }));
  }

  function selectStudio(studio: StudioOption) {
    setFilters((prev) => ({ ...prev, studio }));
    setStudioQuery("");
    setStudioOpen(false);
  }

  function resetAll() {
    const fresh = createDefaultDiscoverFilters(mode);
    setFilters(fresh);
    setTagQuery("");
    setStudioQuery("");
    setStudioOpen(false);
    setSubmitted(isMyList ? fresh : null);
    setResults([]);
    setTotalCount(null);
    setHasNextPage(false);
    setErrorMsg(null);
  }

  function ignoreSelectPopupOutside(e: Event) {
    const target = e.target as HTMLElement | null;
    if (target?.closest(".ec-popup")) {
      e.preventDefault();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="discover-search-popup"
        onPointerDownOutside={ignoreSelectPopupOutside}
        onInteractOutside={ignoreSelectPopupOutside}
        onFocusOutside={ignoreSelectPopupOutside}
        className="flex max-h-[86dvh] w-[calc(100vw-1.25rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl p-0 md:max-h-[75vh]"
      >
        <div className="shrink-0 border-b border-border/80 px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="font-display text-base font-semibold">
              {isMyList
                ? `Search My ${isManga ? "Manga" : "Anime"} List`
                : `Search ${isManga ? "Manga" : "Anime"}`}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Filter by genres, tags, year, season, studio, format, status and sort order.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch();
            }}
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            <div className="relative min-w-[11rem] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                data-testid="discover-popup-input"
                value={filters.search}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder={
                  isMyList
                    ? "Search your library (title, tag, genre…)…"
                    : "Search title (optional)…"
                }
                className="h-9 w-full rounded-lg border border-border bg-surface pr-8 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              {filters.search ? (
                <button
                  type="button"
                  aria-label="Clear search text"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, search: "" }))
                  }
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <Button
              type="submit"
              size="sm"
              data-testid="discover-popup-submit"
              disabled={loading}
              className="h-9 gap-1.5 px-4"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Search
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setFiltersExpanded((v) => !v)}
              className="h-9 gap-1.5"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                  {activeFilterCount}
                </span>
              ) : null}
              {filtersExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </Button>

            {activeFilterCount > 0 ||
            filters.search.trim() ||
            (!isMyList && submitted) ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={resetAll}
                className="h-9 gap-1 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            ) : null}

            <Button
              type="button"
              size="sm"
              variant={isMyList ? "default" : "outline"}
              data-testid="discover-mylist-toggle"
              aria-pressed={isMyList}
              onClick={toggleScope}
              className="h-9 gap-1.5"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>My List</span>
            </Button>
          </form>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {filtersExpanded ? (
            <div
              data-testid="discover-popup-filters"
              className="mb-5 space-y-4 rounded-xl border border-border/80 bg-surface/60 p-3.5 sm:p-4"
            >
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Sort
                  </span>
                  <select
                    aria-label="Sort order"
                    value={filters.sort}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, sort: e.target.value }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    {sortOptions.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Year
                  </span>
                  <select
                    aria-label="Release year"
                    value={filters.year}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, year: e.target.value }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    <option value="ALL">Any Year</option>
                    {years.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>

                {!isManga ? (
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Season
                    </span>
                    <select
                      aria-label="Season"
                      value={filters.season}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          season: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                    >
                      {MEDIA_SEASONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Format
                  </span>
                  <select
                    aria-label="Format"
                    value={filters.format}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, format: e.target.value }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    {formatOptions.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Status
                  </span>
                  <select
                    aria-label="Airing status"
                    value={filters.status}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, status: e.target.value }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    {MEDIA_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Min Score
                  </span>
                  <select
                    aria-label="Minimum score"
                    value={filters.minScore}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        minScore: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    {MIN_SCORE_OPTIONS.map((sc) => (
                      <option key={sc.value} value={sc.value}>
                        {sc.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Source
                  </span>
                  <select
                    aria-label="Source material"
                    value={filters.source}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, source: e.target.value }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    {MEDIA_SOURCES.map((src) => (
                      <option key={src.value} value={src.value}>
                        {src.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Country
                  </span>
                  <select
                    aria-label="Country of origin"
                    value={filters.country}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        country: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    {MEDIA_COUNTRIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Adult (18+)
                  </span>
                  <select
                    aria-label="Adult filter"
                    value={filters.adultMode}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        adultMode: e.target.value as AdultMode,
                      }))
                    }
                    className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                  >
                    <option value="HIDE">Hide 18+</option>
                    <option value="INCLUDE">Include 18+</option>
                    <option value="ONLY">Only 18+</option>
                  </select>
                </label>

                {!isManga ? (
                  <div
                    ref={studioBoxRef}
                    className="col-span-2 space-y-1 sm:col-span-2 lg:col-span-3"
                  >
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Studio
                    </span>
                    <div className="relative">
                      {filters.studio ? (
                        <div className="flex h-[38px] items-center justify-between gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-foreground">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                            {filters.studio.name}
                          </span>
                          <button
                            type="button"
                            aria-label="Clear studio"
                            onClick={() =>
                              setFilters((prev) => ({ ...prev, studio: null }))
                            }
                            className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <Building2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                          <input
                            type="text"
                            data-testid="discover-studio-input"
                            value={studioQuery}
                            onFocus={() => setStudioOpen(true)}
                            onChange={(e) => {
                              setStudioQuery(e.target.value);
                              setStudioOpen(true);
                            }}
                            placeholder="Search studio (MAPPA, Madhouse, Kyoto Animation…)"
                            className="h-[38px] w-full rounded-lg border border-border bg-surface pr-8 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                          />
                          {studioFetching ? (
                            <Loader2 className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
                          ) : null}
                          {studioOpen ? (
                            <div className="absolute right-0 left-0 z-30 mt-1 max-h-48 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-[var(--shadow-lift)]">
                              {studioOptions.length > 0 ? (
                                studioOptions.map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => selectStudio(st)}
                                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-popover-foreground hover:bg-secondary"
                                  >
                                    <span className="truncate font-medium">
                                      {st.name}
                                    </span>
                                    {st.isAnimationStudio ? (
                                      <span className="text-[10px] text-muted-foreground">
                                        Animation
                                      </span>
                                    ) : null}
                                  </button>
                                ))
                              ) : (
                                <p className="px-2.5 py-2 text-xs text-muted-foreground">
                                  {studioFetching
                                    ? "Searching studios…"
                                    : "No studios found."}
                                </p>
                              )}
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Genres
                  </span>
                  {filters.genres.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({ ...prev, genres: [] }))
                      }
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Clear ({filters.genres.length})
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DISCOVER_GENRES.map((g) => {
                    const active = filters.genres.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleGenre(g)}
                        data-genre-chip={g}
                        aria-pressed={active}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] transition-all active:scale-95",
                          active
                            ? "border-primary bg-primary font-medium text-primary-foreground"
                            : "border-border bg-surface text-muted-foreground hover:border-primary/60 hover:text-foreground",
                        )}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Tags
                  </span>
                  {filters.tags.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({ ...prev, tags: [] }))
                      }
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Clear ({filters.tags.length})
                    </button>
                  ) : null}
                </div>

                {filters.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {filters.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTag(t)}
                        className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground"
                      >
                        <Tag className="h-2.5 w-2.5" />
                        <span>{t}</span>
                        <X className="h-2.5 w-2.5" />
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="relative">
                  <Tag className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    data-testid="discover-tag-input"
                    value={tagQuery}
                    onChange={(e) => setTagQuery(e.target.value)}
                    placeholder={
                      isMyList
                        ? "Filter library or AniList tags…"
                        : "Filter AniList tags (Isekai, Seinen, Time Manipulation…)"
                    }
                    className="h-8 w-full rounded-lg border border-border bg-surface pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                  {tagQuery ? (
                    <button
                      type="button"
                      aria-label="Clear tag filter"
                      onClick={() => setTagQuery("")}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {visibleTags
                    .filter((t) => !filters.tags.includes(t))
                    .map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTag(t)}
                        data-tag-chip={t}
                        className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] text-muted-foreground transition-all hover:border-primary/60 hover:text-foreground active:scale-95"
                      >
                        {t}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          ) : null}

          <div ref={resultsTopRef} data-testid="discover-popup-results">
            {submitted ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {loading
                    ? "Searching…"
                    : isMyList
                      ? libraryResults.length > 0
                        ? `${libraryResults.length} in your list`
                        : "No matching titles in your library."
                      : results.length > 0
                        ? totalCount && totalCount > results.length
                          ? `Showing ${results.length} of ${totalCount.toLocaleString()} results`
                          : `${results.length} result${results.length === 1 ? "" : "s"}`
                        : "No matching titles found."}
                </span>
                {filtersExpanded &&
                (isMyList ? libraryResults.length > 0 : results.length > 0) ? (
                  <button
                    type="button"
                    onClick={() => setFiltersExpanded(false)}
                    className="text-primary hover:underline"
                  >
                    Hide filters
                  </button>
                ) : null}
              </div>
            ) : null}

            {errorMsg ? (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
                {errorMsg}
              </div>
            ) : null}

            {loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="panel overflow-hidden">
                    <div className="aspect-[3/4] animate-pulse bg-secondary" />
                    <div className="space-y-2 p-2.5">
                      <div className="h-3 w-4/5 animate-pulse rounded bg-secondary" />
                      <div className="h-2.5 w-1/2 animate-pulse rounded bg-secondary" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isMyList ? (
              libraryResults.length > 0 ? (
                <div
                  key={searchRunId}
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
                  onClickCapture={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest("a[href]")) {
                      onOpenChange(false);
                    }
                  }}
                >
                  {libraryResults.map((entry) => (
                    <AnimeCard
                      key={entry.media.id}
                      media={entry.media}
                      entry={entry}
                    />
                  ))}
                </div>
              ) : null
            ) : results.length > 0 ? (
              <>
                <div
                  key={searchRunId}
                  className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
                  onClickCapture={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest("a[href]")) {
                      onOpenChange(false);
                    }
                  }}
                >
                  {results.map((media) => (
                    <AnimeCard
                      key={media.id}
                      media={media}
                      footer={
                        <Button
                          size="sm"
                          variant={
                            inLibrary.has(media.id) ? "secondary" : "outline"
                          }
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

                {hasNextPage && submitted ? (
                  <div className="mt-4 flex justify-center">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={loadingMore}
                      onClick={() =>
                        void executeSearch(submitted, nextPage, true)
                      }
                      className="gap-1.5"
                    >
                      {loadingMore ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : null}
                      Load more
                    </Button>
                  </div>
                ) : null}
              </>
            ) : !submitted ? (
              <div className="rounded-xl border border-dashed border-border/80 px-4 py-8 text-center text-xs text-muted-foreground">
                Pick any filters or enter a title, then press Search.
              </div>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
