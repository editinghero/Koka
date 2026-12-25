import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Loader2,
  Newspaper,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/AppShell";
import { ChatPanel } from "@/components/ChatPanel";
import { LiveNewsFeed, NewsArticleCard } from "@/components/LiveNewsFeed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  ADULT_SOURCE_IDS,
  NEWS_SOURCES,
} from "@/lib/news/sources";
import { useLiveNews } from "@/lib/news/useLiveNews";
import { fetchNewsFeed } from "@/lib/news/news.functions";
import { fetchLibraryRelationsClient } from "@/lib/news/anilist-client";
import {
  buildMediaMatchTarget,
  matchArticlesByTargets,
  type MatchedArticle,
} from "@/lib/news/match";
import type { RelationUpdateItem } from "@/lib/news/creators.functions";
import { useLibrary } from "@/lib/store";

export const Route = createFileRoute("/news")({
  head: () => ({
    meta: [
      { title: "Anime News Radar — Koka" },
      {
        name: "description",
        content:
          "Matched RSS news, AniList sequel and adaptation tracking, and live feeds for the titles you watch.",
      },
      { property: "og:title", content: "Anime News Radar — Koka" },
      {
        property: "og:description",
        content:
          "Track news and new related releases for your currently watching list without AI.",
      },
    ],
  }),
  component: NewsPage,
});

function formatRelationLabel(value: string): string {
  return value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

function formatStatusLabel(value: string | null): string | null {
  if (!value) return null;
  if (value === "NOT_YET_RELEASED") return "Upcoming";
  if (value === "RELEASING") return "Airing";
  if (value === "FINISHED") return "Released";
  return value.replace(/_/g, " ").toLowerCase();
}

function NewsPage() {
  const { library } = useLibrary();
  const [digestOpen, setDigestOpen] = useState(false);
  const [scope, setScope] = useState<"watching" | "custom">("watching");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [postSearch, setPostSearch] = useState("");
  const [customIds, setCustomIds] = useState<number[]>([]);
  const [titleQuery, setTitleQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSources, setShowSources] = useState(false);

  const [matchedResults, setMatchedResults] = useState<MatchedArticle[]>([]);
  const [relations, setRelations] = useState<RelationUpdateItem[]>([]);
  const [digestSearched, setDigestSearched] = useState(false);
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);
  const [relationsError, setRelationsError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const newsState = useLiveNews({ autoRefresh: false, maxAgeDays: 90 });
  const {
    selectedSources,
    failedSources,
    toggleSource,
    selectAllSources,
  } = newsState;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const watchingEntries = useMemo(
    () =>
      library
        .filter((e) => e.status === "CURRENT")
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [library],
  );

  const customEntries = useMemo(
    () => library.filter((e) => customIds.includes(e.media.id)),
    [library, customIds],
  );

  const activeEntries = scope === "watching" ? watchingEntries : customEntries;

  const menuOptions = useMemo(() => {
    const q = titleQuery.trim().toLowerCase();
    const sorted = [...library].sort((a, b) => b.updatedAt - a.updatedAt);
    const filtered = q
      ? sorted.filter((e) => {
          const hay = [
            e.media.title,
            e.media.englishTitle ?? "",
            e.media.romajiTitle ?? "",
            e.media.titleNative ?? "",
            ...(e.media.synonyms ?? []),
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
      : sorted;
    return filtered.slice(0, 30);
  }, [library, titleQuery]);

  async function runDigestSearch() {
    if (!activeEntries.length) {
      setMatchedResults([]);
      setRelations([]);
      setDigestSearched(true);
      return;
    }
    setDigestLoading(true);
    setDigestError(null);
    setRelationsError(null);

    const targets = activeEntries.map((e) => buildMediaMatchTarget(e.media));
    const days = from
      ? Math.max(
          30,
          Math.min(
            365,
            Math.ceil(
              (Date.now() - new Date(`${from}T00:00:00`).getTime()) /
                86400000,
            ) + 2,
          ),
        )
      : 90;

    const [rssRes, relRes] = await Promise.allSettled([
      fetchNewsFeed({ data: { sourceIds: selectedSources, maxAgeDays: days } }),
      fetchLibraryRelationsClient(activeEntries.map((e) => e.media.id)),
    ]);

    if (rssRes.status === "fulfilled") {
      setMatchedResults(
        matchArticlesByTargets(rssRes.value.articles, targets, {
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          sourceIds: selectedSources,
        }),
      );
    } else {
      setMatchedResults([]);
      setDigestError(
        rssRes.reason instanceof Error
          ? rssRes.reason.message
          : "Failed to load RSS feeds",
      );
    }

    if (relRes.status === "fulfilled") {
      setRelations(relRes.value);
    } else {
      setRelations([]);
      setRelationsError(
        relRes.reason instanceof Error
          ? relRes.reason.message
          : "Failed to load AniList relations",
      );
    }

    setDigestSearched(true);
    setDigestLoading(false);
  }

  const libraryIdSet = useMemo(
    () => new Set(library.map((e) => e.media.id)),
    [library],
  );

  const visibleMatchedPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return matchedResults;
    return matchedResults.filter((item) => {
      const hay = `${item.article.title} ${item.article.description ?? ""} ${item.article.sourceName} ${item.matchedLabels.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [matchedResults, postSearch]);

  const filteredRelations = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return relations;
    return relations.filter((r) =>
      `${r.title} ${r.sourceTitle} ${r.relationType} ${r.format ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [relations, postSearch]);

  function toggleCustomId(id: number) {
    setCustomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  return (
    <>
      <PageHeader
        title="News radar"
        subtitle="RSS matching and AniList relation tracking for your library, plus optional AI chat."
      />

      <div className="mb-5">
        <ChatPanel
          title="Ask AI"
          description="Ask questions about news, announcements, or upcoming seasons."
          storageKey="news"
          routePath="/news"
          jobLabel="News AI"
          collapsible
          defaultCollapsed
          compact
          context={
            watchingEntries.length
              ? `Currently watching: ${watchingEntries
                  .slice(0, 30)
                  .map((e) => e.media.title)
                  .join(", ")}`
              : undefined
          }
          suggestions={[
            "Summarize recent news for my currently watching titles.",
            "Any confirmed sequel dates for shows I am watching?",
            "What major anime announcements happened this week?",
          ]}
        />
      </div>

      <section className="panel mb-5 p-4">
        <button
          type="button"
          onClick={() => setDigestOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-semibold">
                Library Digest
              </h2>
              {digestLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Match RSS news and AniList relations for your currently watching or custom titles.
            </p>
          </div>
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground">
            {digestOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {digestOpen ? (
          <div className="mt-4 space-y-4 border-t border-border/60 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["watching", `Currently watching (${watchingEntries.length})`],
                    ["custom", "Custom titles"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setScope(key)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      scope === key
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowSources((prev) => !prev)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-primary"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Sources ({selectedSources.length})</span>
              </button>
            </div>

            {scope === "custom" ? (
              <div className="space-y-2" ref={menuRef}>
                <Label htmlFor="custom-title-search">Select titles</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="custom-title-search"
                    value={titleQuery}
                    onFocus={() => setMenuOpen(true)}
                    onChange={(e) => {
                      setTitleQuery(e.target.value);
                      setMenuOpen(true);
                    }}
                    placeholder="Search titles in your library..."
                    className="pl-9 pr-8"
                  />
                  {titleQuery ? (
                    <button
                      type="button"
                      onClick={() => setTitleQuery("")}
                      aria-label="Clear title search"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}

                  {menuOpen ? (
                    <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg scrollbar-thin">
                      {menuOptions.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-muted-foreground">
                          No matching titles in your library.
                        </p>
                      ) : (
                        menuOptions.map((entry) => {
                          const selected = customIds.includes(entry.media.id);
                          return (
                            <button
                              key={entry.media.id}
                              type="button"
                              onClick={() => toggleCustomId(entry.media.id)}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-accent",
                                selected && "bg-primary/10 text-primary",
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {entry.media.cover ? (
                                  <img
                                    src={entry.media.cover}
                                    alt=""
                                    className="h-8 w-6 shrink-0 rounded object-cover"
                                  />
                                ) : null}
                                <div className="min-w-0">
                                  <p className="truncate font-medium">
                                    {entry.media.title}
                                  </p>
                                  <p className="truncate text-[10px] text-muted-foreground">
                                    {entry.media.format || entry.media.type || "ANIME"}
                                  </p>
                                </div>
                              </div>
                              {selected ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                              ) : null}
                            </button>
                          );
                        })
                      )}
                    </div>
                  ) : null}
                </div>

                {customEntries.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {customEntries.map((entry) => (
                      <button
                        key={entry.media.id}
                        type="button"
                        onClick={() => toggleCustomId(entry.media.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
                      >
                        <span className="max-w-[180px] truncate">
                          {entry.media.title}
                        </span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCustomIds([])}
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Clear all
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="from">From</Label>
                <Input
                  id="from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="to">To</Label>
                <Input
                  id="to"
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            </div>

            <div
              className={cn(
                "space-y-2 border-t border-border/60 pt-3",
                showSources ? "block" : "hidden sm:block",
              )}
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-medium text-foreground">RSS Sources</span>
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

              <div className="flex flex-wrap gap-1.5">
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
                          "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                          isSelected
                            ? isAdult
                              ? "border-destructive bg-destructive font-medium text-destructive-foreground"
                              : "border-primary bg-primary font-medium text-primary-foreground"
                            : isAdult
                              ? "border-destructive/40 text-destructive/90 hover:border-destructive hover:bg-destructive/10"
                              : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground",
                        )}
                      >
                        <span>{source.name}</span>
                        {isAdult ? (
                          <span className="text-[9px] font-bold">18+</span>
                        ) : null}
                        {isFailed ? (
                          <span
                            title="Source unavailable"
                            className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400"
                          />
                        ) : null}
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void runDigestSearch()}
                  disabled={digestLoading}
                >
                  {digestLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>{digestLoading ? "Searching..." : "Search"}</span>
                </Button>
                {from || to ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs"
                    onClick={() => {
                      setFrom("");
                      setTo("");
                    }}
                  >
                    Clear dates
                  </Button>
                ) : null}
              </div>
              <span className="text-xs text-muted-foreground">
                {activeEntries.length} title
                {activeEntries.length === 1 ? "" : "s"} selected
              </span>
            </div>

            {digestError ? (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{digestError}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="relative mb-6">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={postSearch}
          onChange={(e) => setPostSearch(e.target.value)}
          placeholder="Search posts and related releases..."
          className="pl-9 pr-8"
        />
        {postSearch ? (
          <button
            type="button"
            onClick={() => setPostSearch("")}
            aria-label="Clear post search"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {digestSearched ? (
        <>
          <section className="mb-8 space-y-3">
            <div className="flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-primary" />
              <h2 className="font-display text-lg font-semibold">
                Library Digest Matches
              </h2>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                {visibleMatchedPosts.length}
              </span>
            </div>

            {activeEntries.length === 0 ? (
              <div className="panel p-6 text-center text-xs text-muted-foreground">
                {scope === "watching"
                  ? "No titles in your currently watching list."
                  : "Select one or more titles above to match RSS news."}
              </div>
            ) : visibleMatchedPosts.length === 0 ? (
              <div className="panel p-6 text-center text-xs text-muted-foreground">
                No RSS posts matched your selected titles in the current range and sources.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visibleMatchedPosts.map((item) => (
                  <NewsArticleCard
                    key={item.article.id}
                    article={item.article}
                    matchedLabels={item.matchedLabels}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="mb-8 space-y-3">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-primary" />
              <h2 className="font-display text-lg font-semibold">
                AniList Relations Updates
              </h2>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                {filteredRelations.length}
              </span>
            </div>

            {relationsError ? (
              <div className="panel flex items-center gap-2 p-4 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{relationsError}</span>
              </div>
            ) : filteredRelations.length === 0 ? (
              <div className="panel p-6 text-center text-xs text-muted-foreground">
                No upcoming or recent sequels, spin-offs, or adaptations found.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRelations.map((rel) => {
                  const inLibrary = libraryIdSet.has(rel.id);
                  const statusLabel = formatStatusLabel(rel.status);
                  return (
                    <Link
                      key={`${rel.sourceMediaId}:${rel.id}`}
                      to="/anime/$id"
                      params={{ id: String(rel.id) }}
                      className="panel flex gap-3 p-3 transition-colors hover:border-primary/50"
                    >
                      {rel.cover ? (
                        <img
                          src={rel.cover}
                          alt=""
                          loading="lazy"
                          className="h-20 w-14 shrink-0 rounded-md bg-secondary object-cover"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                            {formatRelationLabel(rel.relationType)}
                          </span>
                          {statusLabel ? (
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                              {statusLabel}
                            </span>
                          ) : null}
                          {!inLibrary ? (
                            <span className="rounded border border-border px-1.5 py-0.5 text-muted-foreground">
                              New
                            </span>
                          ) : null}
                        </div>
                        <h3 className="line-clamp-2 text-xs font-semibold text-foreground">
                          {rel.title}
                        </h3>
                        <p className="truncate text-[11px] text-muted-foreground">
                          From {rel.sourceTitle}
                          {rel.seasonYear ? ` · ${rel.seasonYear}` : ""}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}

      <LiveNewsFeed
        newsState={newsState}
        searchQuery={postSearch}
        onSearchQueryChange={setPostSearch}
        fromDate={from}
        toDate={to}
      />
    </>
  );
}
