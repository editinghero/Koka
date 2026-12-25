import { useMemo, useState } from "react";
import {
  AlertCircle,
  Database,
  ExternalLink,
  Loader2,
  Newspaper,
  Search,
  Sparkles,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChatPanel } from "@/components/ChatPanel";
import { NewsArticleCard } from "@/components/LiveNewsFeed";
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
import type { MediaStaff } from "@/lib/types";
import { cn } from "@/lib/utils";

const PROVIDER_LABELS: Record<CreatorWorkItem["provider"], string> = {
  anilist: "AniList",
  mangadex: "MangaDex",
  mangaupdates: "MangaUpdates",
};

export function CreatorUpdatesDialog({
  open,
  onOpenChange,
  mediaId,
  mediaTitle,
  mediaYear,
  creator,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mediaId: number;
  mediaTitle: string;
  mediaYear?: number | null;
  creator: MediaStaff | null;
}) {
  const [tab, setTab] = useState<"news" | "providers" | "ai">("news");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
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
      const [alResult, srvResult] = await Promise.allSettled([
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

      if (srvResult.status === "fulfilled") {
        mergedItems.push(...srvResult.value.items);
        mergedStatuses.push(...srvResult.value.statuses);
      } else {
        const msg =
          srvResult.reason instanceof Error
            ? srvResult.reason.message
            : "Failed";
        mergedStatuses.push(
          { provider: "mangadex", ok: false, count: 0, error: msg },
          { provider: "mangaupdates", ok: false, count: 0, error: msg },
        );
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-3xl overflow-x-hidden overflow-y-auto p-4 sm:p-6 scrollbar-thin">
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="truncate text-base sm:text-lg">
            {creator ? creator.name : "Creator Content"}
          </DialogTitle>
          <DialogDescription className="truncate text-xs">
            {creator
              ? `${creator.role}${creator.native ? ` · ${creator.native}` : ""}`
              : "Check news, provider listings, or ask AI."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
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
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                tab === key
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tab === "news" ? (
          <div className="min-w-0 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="creator-from">From</Label>
                <Input
                  id="creator-from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="creator-to">To</Label>
                <Input
                  id="creator-to"
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-foreground">
                Sources
              </span>
              <div className="flex flex-wrap gap-1.5">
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
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                className="w-full gap-1.5 sm:w-auto"
                onClick={() => void runNewsSearch()}
                disabled={newsLoading || !creator}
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

            {newsLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Scanning selected RSS feeds...</span>
              </div>
            ) : newsError ? (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{newsError}</span>
              </div>
            ) : !newsSearched ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                Select a date range and sources, then click Search.
              </p>
            ) : matchedNews.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No matching news posts found for English or native names.
              </p>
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
                disabled={providersLoading || !creator}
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
                <span>Checking AniList, MangaDex, and MangaUpdates...</span>
              </div>
            ) : providersError ? (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{providersError}</span>
              </div>
            ) : !providersSearched ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                Click Search to load all works from AniList, MangaDex, and MangaUpdates.
              </p>
            ) : works.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No works found across AniList, MangaDex, or MangaUpdates.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {works.map((work) => (
                  <a
                    key={work.id}
                    href={work.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-w-0 gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/50"
                  >
                    {work.cover ? (
                      <img
                        src={work.cover}
                        alt=""
                        loading="lazy"
                        className="h-16 w-12 shrink-0 rounded bg-secondary object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                          {PROVIDER_LABELS[work.provider]}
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
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === "ai" && creator ? (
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
      </DialogContent>
    </Dialog>
  );
}
