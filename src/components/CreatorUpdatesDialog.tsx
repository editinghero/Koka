import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  Loader2,
  Newspaper,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChatPanel } from "@/components/ChatPanel";
import { NewsArticleCard } from "@/components/LiveNewsFeed";
import {
  closeCreatorPopup,
  useCreatorPopup,
} from "@/lib/creator-popup-manager";
import { fetchNewsFeed } from "@/lib/news/news.functions";
import { fetchStaffWorksClient } from "@/lib/news/anilist-client";
import {
  fetchCreatorWorks,
  type CreatorProviderStatus,
  type CreatorWorkItem,
} from "@/lib/news/creators.functions";
import {
  buildCreatorMatchTarget,
  matchArticlesByTargets,
  type MatchedArticle,
} from "@/lib/news/match";
import { DEFAULT_SOURCE_IDS, NEWS_SOURCES } from "@/lib/news/sources";
import { cn } from "@/lib/utils";

const PROVIDER_LABELS: Record<CreatorWorkItem["provider"], string> = {
  anilist: "AniList",
  mangadex: "MangaDex",
};

export function CreatorUpdatesDialog() {
  const { open, mediaId, mediaTitle, mediaYear, creator } = useCreatorPopup();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"news" | "providers" | "ai">("news");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [selectedSources, setSelectedSources] = useState<string[]>(DEFAULT_SOURCE_IDS);
  const [matchedNews, setMatchedNews] = useState<MatchedArticle[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [newsSearched, setNewsSearched] = useState(false);

  const [works, setWorks] = useState<CreatorWorkItem[]>([]);
  const [statuses, setStatuses] = useState<CreatorProviderStatus[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [providersError, setProvidersError] = useState<string | null>(null);
  const [providersSearched, setProvidersSearched] = useState(false);
  const [openedId, setOpenedId] = useState<number | null>(null);

  const creatorKey = creator ? `${creator.id}:${creator.name}` : "";

  useEffect(() => {
    setMatchedNews([]);
    setNewsError(null);
    setNewsSearched(false);
    setWorks([]);
    setStatuses([]);
    setProvidersError(null);
    setProvidersSearched(false);
    setOpenedId(null);
  }, [creatorKey]);

  const creators = useMemo(() => (creator ? [creator] : []), [creator]);

  const creatorTargets = useMemo(
    () => creators.map((c) => buildCreatorMatchTarget(c)),
    [creators],
  );

  const creatorLabel = useMemo(() => {
    if (!creator) return "";
    return creator.native ? `${creator.name} (${creator.native})` : creator.name;
  }, [creator]);

  const aiPrompt = useMemo(() => {
    if (!creator) return "";
    const afterText = mediaYear ? ` (${mediaYear})` : "";
    return `List all anime, manga, light novels, and any new or announced projects by ${creator.name}${creator.native ? ` (${creator.native})` : ""}, including works related to or after "${mediaTitle}"${afterText}. Include release dates and sources.`;
  }, [creator, mediaTitle, mediaYear]);

  function toggleSource(id: string) {
    setSelectedSources((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  }

  async function runNewsSearch() {
    if (!creators.length) return;
    setNewsLoading(true);
    setNewsError(null);
    try {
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
      const res = await fetchNewsFeed({
        data: { sourceIds: selectedSources, maxAgeDays: days },
      });
      const matches = matchArticlesByTargets(res.articles, creatorTargets, {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        sourceIds: selectedSources,
      });
      setMatchedNews(matches);
      setNewsSearched(true);
    } catch (e) {
      setNewsError(e instanceof Error ? e.message : "Failed to load news feeds");
    } finally {
      setNewsLoading(false);
    }
  }

  async function runProvidersSearch() {
    if (!creators.length) return;
    setProvidersLoading(true);
    setProvidersError(null);
    try {
      const payload = creators.map((c) => ({
        id: c.id,
        name: c.name,
        native: c.native ?? null,
      }));
      const [alResult, mdResult] = await Promise.allSettled([
        fetchStaffWorksClient(payload),
        fetchCreatorWorks({ data: { creators: payload } }),
      ]);

      const mergedItems: CreatorWorkItem[] = [];
      const mergedStatuses: CreatorProviderStatus[] = [];

      if (alResult.status === "fulfilled") {
        mergedItems.push(...alResult.value);
        mergedStatuses.push({
          provider: "anilist",
          ok: true,
          count: alResult.value.length,
          error: null,
        });
      } else {
        mergedStatuses.push({
          provider: "anilist",
          ok: false,
          count: 0,
          error:
            alResult.reason instanceof Error
              ? alResult.reason.message
              : "Failed",
        });
      }

      if (mdResult.status === "fulfilled") {
        mergedItems.push(...mdResult.value.items);
        mergedStatuses.push(...mdResult.value.statuses);
      } else {
        mergedStatuses.push({
          provider: "mangadex",
          ok: false,
          count: 0,
          error:
            mdResult.reason instanceof Error
              ? mdResult.reason.message
              : "Failed",
        });
      }

      mergedItems.sort((a, b) => {
        const ya = a.year ?? 0;
        const yb = b.year ?? 0;
        if (yb !== ya) return yb - ya;
        const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return tb - ta;
      });

      setWorks(mergedItems);
      setStatuses(mergedStatuses);
      setProvidersSearched(true);
    } catch (e) {
      setProvidersError(
        e instanceof Error ? e.message : "Failed to query providers",
      );
    } finally {
      setProvidersLoading(false);
    }
  }

  if (!open || !creator) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={creator.name}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={closeCreatorPopup}
        className="fixed inset-0 bg-background/80 backdrop-blur-sm animate-in fade-in-0 duration-150"
      />

      <div className="relative z-10 flex max-h-[85vh] w-[calc(100vw-1rem)] max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-background/60 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-base font-semibold text-foreground sm:text-lg">
              {creator.name}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {creator.role}
              {creator.native ? ` · ${creator.native}` : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={closeCreatorPopup}
            aria-label="Close"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-background/40 px-4 py-2.5 sm:px-6">
          <div className="flex w-full items-center gap-1 rounded-xl border border-border bg-surface p-1 sm:w-auto">
            {(
              [
                ["news", "News", Newspaper],
                ["providers", "Providers", Database],
                ["ai", "AI", Sparkles],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:flex-initial sm:px-4",
                  tab === key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-6 scrollbar-thin">
          {tab === "news" ? (
            <div className="min-w-0 space-y-4">
              <div className="rounded-xl border border-border bg-background/50 p-3.5 sm:p-4 space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="creator-from" className="text-xs">
                      From
                    </Label>
                    <Input
                      id="creator-from"
                      type="date"
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="creator-to" className="text-xs">
                      To
                    </Label>
                    <Input
                      id="creator-to"
                      type="date"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-border/80 bg-surface/60">
                  <button
                    type="button"
                    onClick={() => setSourcesOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-foreground"
                  >
                    <span>Sources ({selectedSources.length})</span>
                    {sourcesOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                  {sourcesOpen ? (
                    <div className="flex flex-wrap gap-1.5 border-t border-border/60 p-3">
                      {[...NEWS_SOURCES]
                        .sort(
                          (a, b) =>
                            Number(!!a.adult) - Number(!!b.adult) ||
                            a.priority - b.priority,
                        )
                        .map((source) => {
                          const selected = selectedSources.includes(source.id);
                          const isAdult = source.adult === true;
                          return (
                            <button
                              key={source.id}
                              type="button"
                              onClick={() => toggleSource(source.id)}
                              className={cn(
                                "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                                selected
                                  ? isAdult
                                    ? "border-destructive bg-destructive text-destructive-foreground"
                                    : "border-primary bg-primary text-primary-foreground"
                                  : isAdult
                                    ? "border-destructive/40 text-destructive/90 hover:border-destructive"
                                    : "border-border text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {source.name}
                              {isAdult ? " (18+)" : ""}
                            </button>
                          );
                        })}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="w-full gap-1.5 sm:w-auto"
                    onClick={() => void runNewsSearch()}
                    disabled={newsLoading}
                  >
                    {newsLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>{newsLoading ? "Searching..." : "Search"}</span>
                  </Button>
                  {from || to ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-xs"
                      onClick={() => {
                        setFrom("");
                        setTo("");
                      }}
                    >
                      Clear dates
                    </Button>
                  ) : null}
                </div>
              </div>

              {newsLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>Scanning selected RSS feeds...</span>
                </div>
              ) : newsError ? (
                <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{newsError}</span>
                </div>
              ) : !newsSearched ? (
                <div className="rounded-xl border border-dashed border-border bg-background/40 p-6 text-center text-xs text-muted-foreground">
                  Select a date range and sources, then click Search.
                </div>
              ) : matchedNews.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-background/40 p-6 text-center text-xs text-muted-foreground">
                  No matching news posts found for English or native name.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {matchedNews.map((item) => (
                    <NewsArticleCard
                      key={item.article.id}
                      article={item.article}
                      matchedLabels={item.matchedLabels}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === "providers" ? (
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {statuses.map((st) => (
                    <span
                      key={st.provider}
                      title={st.error ?? undefined}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px]",
                        st.ok
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "border-destructive/40 bg-destructive/10 text-destructive",
                      )}
                    >
                      {PROVIDER_LABELS[st.provider]}:{" "}
                      {st.ok ? st.count : st.error || "error"}
                    </span>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="w-full gap-1.5 sm:w-auto"
                  onClick={() => void runProvidersSearch()}
                  disabled={providersLoading}
                >
                  {providersLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>{providersLoading ? "Searching..." : "Search"}</span>
                </Button>
              </div>

              {providersLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>Checking AniList and MangaDex...</span>
                </div>
              ) : providersError ? (
                <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{providersError}</span>
                </div>
              ) : !providersSearched ? (
                <div className="rounded-xl border border-dashed border-border bg-background/40 p-6 text-center text-xs text-muted-foreground">
                  Click Search to load all works from AniList and MangaDex.
                </div>
              ) : works.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-background/40 p-6 text-center text-xs text-muted-foreground">
                  No works found across AniList or MangaDex.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {works.map((work) => {
                    if (work.provider === "anilist" && work.mediaId) {
                      const isOpened = openedId === work.mediaId;
                      return (
                        <button
                          key={work.id}
                          type="button"
                          onClick={() => {
                            setOpenedId(work.mediaId ?? null);
                            void navigate({
                              to: "/anime/$id",
                              params: { id: String(work.mediaId) },
                            });
                          }}
                          className={cn(
                            "flex min-w-0 gap-3 rounded-xl border bg-background/60 p-3 text-left transition-colors hover:border-primary/50",
                            isOpened ? "border-primary/60 bg-primary/5" : "border-border",
                          )}
                        >
                          {work.cover ? (
                            <img
                              src={work.cover}
                              alt=""
                              loading="lazy"
                              className="h-16 w-12 shrink-0 rounded-lg bg-secondary object-cover"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1 text-[10px]">
                              <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                                AniList
                              </span>
                              {work.year ? (
                                <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                                  {work.year}
                                </span>
                              ) : null}
                              {work.status ? (
                                <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                                  {work.status.replace(/_/g, " ").toLowerCase()}
                                </span>
                              ) : null}
                              {isOpened ? (
                                <span className="rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                                  Opened
                                </span>
                              ) : null}
                            </div>
                            <p className="line-clamp-2 text-xs font-semibold text-foreground">
                              {work.title}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              Open in app
                            </p>
                          </div>
                        </button>
                      );
                    }

                    return (
                      <a
                        key={work.id}
                        href={work.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-w-0 gap-3 rounded-xl border border-border bg-background/60 p-3 transition-colors hover:border-primary/50"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                              MangaDex
                            </span>
                            {work.year ? (
                              <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                                {work.year}
                              </span>
                            ) : null}
                            {work.status ? (
                              <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                                {work.status.replace(/_/g, " ").toLowerCase()}
                              </span>
                            ) : null}
                          </div>
                          <p className="line-clamp-2 text-xs font-semibold text-foreground">
                            {work.title}
                          </p>
                          <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                            <span className="truncate">{work.creatorName}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {tab === "ai" ? (
            <ChatPanel
              storageKey={`creator:${mediaId}:${creator.id}`}
              routePath={`/anime/${mediaId}`}
              jobLabel={creator.name}
              title={`Ask AI about ${creator.name}`}
              description="Review or edit the prompt below and click Send."
              initialInput={aiPrompt}
              compact
              context={`Current title: "${mediaTitle}"${mediaYear ? ` (${mediaYear})` : ""}. Creator: ${creatorLabel} (${creator.role}).`}
              suggestions={[
                {
                  label: "All works & announcements",
                  prompt: aiPrompt,
                },
                {
                  label: "Upcoming projects",
                  prompt: `Are there any upcoming or announced projects by ${creator.name}?`,
                },
              ]}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
