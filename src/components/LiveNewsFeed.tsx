import { useMemo, useState } from "react";
import {
  AlertCircle,
  Clock,
  ExternalLink,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ADULT_SOURCE_IDS,
  NEWS_SOURCES,
  getSourceById,
} from "@/lib/news/sources";
import { INITIAL_NEWS_COUNT, PAGE_SIZE, useLiveNews } from "@/lib/news/useLiveNews";
import { filterArticlesByDateAndSources } from "@/lib/news/match";
import type { NewsArticle } from "@/lib/news/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function formatNewsRelativeTime(dateStr: string): string {
  try {
    const timestamp = new Date(dateStr).getTime();
    if (Number.isNaN(timestamp)) return "";
    const diffSec = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSec < 60) return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "yesterday";
    if (diffDays < 14) return `${diffDays}d ago`;
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export function NewsArticleCard({
  article,
  matchedLabels,
}: {
  article: NewsArticle;
  matchedLabels?: string[];
}) {
  const [imageError, setImageError] = useState(false);
  const timeAgo = formatNewsRelativeTime(article.publishedAt);
  const isAdult = getSourceById(article.sourceId)?.adult === true;
  const hasImage = Boolean(article.imageUrl) && !imageError;

  return (
    <article className="panel group koka-cv-card flex flex-col justify-between overflow-hidden p-4 transition-[transform,opacity,border-color,box-shadow] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-primary/50 hover:shadow-[var(--shadow-lift)] active:scale-[0.98]">
      <div className="space-y-3">
        {hasImage ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-secondary/50">
            <img
              src={article.imageUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
            />
          </div>
        ) : null}

        {matchedLabels && matchedLabels.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {matchedLabels.map((label) => (
              <span
                key={label}
                className="rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
              >
                {label}
              </span>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span
            className={cn(
              "font-semibold",
              isAdult ? "text-destructive" : "text-foreground/90",
            )}
          >
            {article.sourceName}
            {isAdult ? (
              <span className="ml-1 rounded border border-destructive/50 px-1 text-[9px] font-bold">
                18+
              </span>
            ) : null}
          </span>
          {timeAgo ? (
            <>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {timeAgo}
              </span>
            </>
          ) : null}
          {article.category ? (
            <>
              <span>·</span>
              <span className="rounded bg-secondary/80 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                {article.category}
              </span>
            </>
          ) : null}
        </div>

        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group/link block"
        >
          <h3 className="line-clamp-2 font-display text-base font-semibold leading-snug transition-colors group-hover/link:text-primary">
            {article.title}
          </h3>
        </a>

        {article.description ? (
          <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
            {article.description}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <span>Read original</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </article>
  );
}

function NewsSkeleton() {
  return (
    <div className="panel animate-pulse space-y-3 p-4">
      <div className="aspect-video w-full rounded-lg bg-secondary/70" />
      <div className="h-3 w-1/3 rounded bg-secondary/70" />
      <div className="h-5 w-4/5 rounded bg-secondary/70" />
      <div className="h-3 w-full rounded bg-secondary/70" />
      <div className="h-3 w-2/3 rounded bg-secondary/70" />
    </div>
  );
}

export function LiveNewsFeed({
  newsState,
  searchQuery,
  onSearchQueryChange,
  fromDate,
  toDate,
  hideSourceSelector = false,
}: {
  newsState?: ReturnType<typeof useLiveNews>;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  fromDate?: string;
  toDate?: string;
  hideSourceSelector?: boolean;
}) {
  const internalState = useLiveNews();
  const state = newsState ?? internalState;
  const {
    selectedSources,
    articles,
    isLoading,
    isRefreshing,
    error,
    lastUpdated,
    failedSources,
    toggleSource,
    selectAllSources,
    refreshNews,
  } = state;

  const [showSourceSelector, setShowSourceSelector] = useState(false);
  const [internalQuery, setInternalQuery] = useState("");
  const [limit, setLimit] = useState(INITIAL_NEWS_COUNT);

  const query = searchQuery ?? internalQuery;
  const setQuery = onSearchQueryChange ?? setInternalQuery;

  const filteredArticles = useMemo(
    () =>
      filterArticlesByDateAndSources(articles, {
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
        sourceIds: selectedSources,
        ...(query.trim() ? { query } : {}),
      }),
    [articles, fromDate, toDate, selectedSources, query],
  );

  const visibleArticles = filteredArticles.slice(0, limit);
  const hasMore = limit < filteredArticles.length;
  const updatedTimeStr = lastUpdated
    ? formatNewsRelativeTime(new Date(lastUpdated).toISOString())
    : null;

  return (
    <section className="mt-8 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-semibold">
              Latest Anime News
            </h2>
            {filteredArticles.length > 0 ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                {filteredArticles.length}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            Live updates from selected anime news networks
            {updatedTimeStr ? ` · Updated ${updatedTimeStr}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!hideSourceSelector ? (
            <button
              type="button"
              onClick={() => setShowSourceSelector((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-primary"
              title="Filter news sources"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Sources ({selectedSources.length})</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void refreshNews()}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-primary disabled:opacity-50"
            title="Refresh news from selected sources"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                isRefreshing ? "animate-spin text-primary" : "",
              )}
            />
            <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {onSearchQueryChange === undefined ? (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(INITIAL_NEWS_COUNT);
            }}
            placeholder="Search posts..."
            className="pl-9 pr-8"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}

      {!hideSourceSelector ? (
        <div
          className={cn(
            "transition-all duration-200",
            showSourceSelector ? "block" : "hidden sm:block",
          )}
        >
          <div className="panel space-y-2 p-3">
            <div className="flex items-center justify-between pb-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Select Networks:</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    selectAllSources([
                      ...NEWS_SOURCES.filter((s) => !s.adult).map((s) => s.id),
                      ...selectedSources.filter((id) =>
                        ADULT_SOURCE_IDS.includes(id),
                      ),
                    ])
                  }
                  className="text-[11px] text-muted-foreground transition-colors hover:text-primary"
                >
                  Select all
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() =>
                    selectAllSources(
                      NEWS_SOURCES.filter((s) => s.defaultEnabled).map(
                        (s) => s.id,
                      ),
                    )
                  }
                  className="text-[11px] text-muted-foreground transition-colors hover:text-primary"
                >
                  Reset default
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {[...NEWS_SOURCES]
                .sort(
                  (a, b) =>
                    Number(!!a.adult) - Number(!!b.adult) ||
                    a.priority - b.priority,
                )
                .map((source) => {
                  const isSelected = selectedSources.includes(source.id);
                  const isFailed = failedSources.includes(source.id);
                  const isAdult = source.adult === true;

                  return (
                    <button
                      key={source.id}
                      type="button"
                      onClick={() => toggleSource(source.id)}
                      title={source.description}
                      className={cn(
                        "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition-colors",
                        isSelected
                          ? isAdult
                            ? "border-destructive bg-destructive font-medium text-destructive-foreground shadow-xs"
                            : "border-primary bg-primary font-medium text-primary-foreground shadow-xs"
                          : isAdult
                            ? "border-destructive/40 text-destructive/90 hover:border-destructive hover:bg-destructive/10"
                            : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground",
                      )}
                    >
                      <span>{source.name}</span>
                      {isAdult ? (
                        <span className="text-[9px] font-bold opacity-90">
                          18+
                        </span>
                      ) : null}
                      {isFailed ? (
                        <span
                          title="Source temporarily unavailable"
                          className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400"
                        />
                      ) : null}
                    </button>
                  );
                })}
            </div>

            {failedSources.length > 0 ? (
              <p className="flex items-center gap-1 pt-1 text-[11px] text-amber-500/90">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>
                  {failedSources.length} source
                  {failedSources.length > 1 ? "s" : ""} unavailable on last check (
                  {failedSources.join(", ")}).
                </span>
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <NewsSkeleton key={i} />
          ))}
        </div>
      ) : error && visibleArticles.length === 0 ? (
        <div className="panel space-y-3 p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
          <h3 className="font-display text-base font-semibold">
            Unable to load news right now
          </h3>
          <p className="mx-auto max-w-md text-xs text-muted-foreground">
            {error}
          </p>
          <div className="pt-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refreshNews()}
              disabled={isRefreshing}
            >
              <RefreshCw
                className={cn(
                  "mr-1.5 h-3.5 w-3.5",
                  isRefreshing && "animate-spin",
                )}
              />
              Retry
            </Button>
          </div>
        </div>
      ) : visibleArticles.length === 0 ? (
        <div className="panel space-y-3 p-8 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-muted-foreground" />
          <h3 className="font-display text-base font-semibold">
            No matching articles found
          </h3>
          <p className="mx-auto max-w-md text-xs text-muted-foreground">
            Try clearing the search, expanding the date range, or enabling more sources.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleArticles.map((article) => (
              <NewsArticleCard key={article.id} article={article} />
            ))}
          </div>

          {hasMore ? (
            <div className="pt-4 text-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                className="px-6 text-xs hover:border-primary/60"
              >
                Show more ({filteredArticles.length - visibleArticles.length} remaining)
              </Button>
            </div>
          ) : (
            <p className="pt-2 text-center text-xs text-muted-foreground">
              All {filteredArticles.length} stories loaded
            </p>
          )}
        </>
      )}
    </section>
  );
}
