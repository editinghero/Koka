import { useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCode2,
  MessagesSquare,
  Pin,
  Radio,
  Sparkles,
  Tags,
} from "lucide-react";
import { downloadSampleHtmlCard } from "@/lib/landing-html-card";
import { useReveal } from "@/lib/use-reveal";
import { SlidingTabs } from "./SlidingTabs";
import type { ThemePreset } from "@/lib/landing-themes";

export type ShowcaseId =
  | "ai"
  | "sync"
  | "html-card"
  | "community"
  | "news"
  | "library";

type ShowcaseSpec = {
  id: ShowcaseId;
  label: string;
  subtitle: string;
  title: string;
  description: string;
  points: string[];
  icon: typeof Bot;
};

const SHOWCASES: ShowcaseSpec[] = [
  {
    id: "ai",
    label: "AI Providers",
    subtitle: "Multi-provider assistant & custom endpoints",
    title: "Chat with Gemini, Groq, or your own custom AI provider",
    description:
      "Bring Google Gemini, Groq, or any OpenAI-compatible custom endpoint and model ID. Chat globally or inside any title detail page with persistent conversation history, optional web search grounding, and Pick For Me recommendations.",
    points: [
      "Switch between Gemini, Groq, and custom OpenAI-compatible providers",
      "Optional web search grounding via Gemini Search, Groq browser search, or Firecrawl",
      "Per-title and global chat history with one-tap clear controls",
    ],
    icon: Bot,
  },
  {
    id: "sync",
    label: "Sync & Export",
    subtitle: "Built-in AniList exporter & OAuth syncer",
    title: "Export any AniList profile or run two-way OAuth sync",
    description:
      "Fetch any public AniList profile with decimal scores and export to MyAnimeList XML, CSV, or JSON right inside Koka. Connect AniList OAuth for push, pull, or bidirectional sync with a full diff review dialog before changes apply.",
    points: [
      "Built-in AniList exporter supporting MAL XML, CSV, and JSON downloads",
      "Two-way AniList OAuth sync covering anime, manga, or both",
      "Visual Sync Review diff preview so you approve every update first",
    ],
    icon: ArrowLeftRight,
  },
  {
    id: "html-card",
    label: "HTML Card",
    subtitle: "Portable anime & manga detail export",
    title: "Save any anime detail as a themed HTML file with your notes",
    description:
      "Export a standalone, styled HTML card for any series in your active theme—complete with synopsis, scores, episode progress, formatted markdown notes, tables, inline code, images, and clickable spoiler blocks you can open offline forever.",
    points: [
      "Matches your active Koka light or dark theme automatically",
      "Includes formatted personal notes, markdown tables, and clickable spoilers",
      "Zero dependencies—opens cleanly in any browser offline or archived",
    ],
    icon: FileCode2,
  },
  {
    id: "community",
    label: "Community",
    subtitle: "Curated Reddit, X & custom links",
    title: "Keep every subreddit, X account, and discussion one tap away",
    description:
      "Attach community links directly to individual anime and manga cards or manage general feeds by category. Pin favorites, filter by platform, and open discussions right from the library corner button or popup.",
    points: [
      "Organize Reddit, X, and custom links by Anime, Manga, News, or General",
      "Pin frequently visited communities and track recently opened spaces",
      "Quick access corner button built directly onto anime and manga cards",
    ],
    icon: MessagesSquare,
  },
  {
    id: "news",
    label: "News",
    subtitle: "Grounded digests, RSS & creator updates",
    title: "Follow announcements and new works tied to your list",
    description:
      "Pair live RSS feeds with grounded news digests grouped by title, release and schedule watch tables, and creator update lookups for authors and artists you follow.",
    points: [
      "Filter by currently watching list, latest titles, or custom selections",
      "Release and schedule watch for confirmed dates, delays, and movies",
      "Creator Updates dialog to discover new works from original authors",
    ],
    icon: Radio,
  },
  {
    id: "library",
    label: "Tags & Insights",
    subtitle: "Custom tags, stats card & markdown notes",
    title: "Filter effortlessly and generate shareable stats cards",
    description:
      "Tag titles with #fav, #must-watch, or #comfort for instant search across titles, genres, and studios. Pair collapsible spoiler notes with watch-time analytics, score curves, and downloadable shareable stats cards.",
    points: [
      "Instant search across titles, genres, studios, and custom #tags",
      "Markdown notes with task checklists and collapsible spoiler cards",
      "Shareable stats card summarizing active hours, top genres, and studios",
    ],
    icon: Tags,
  },
];

type LandingAppShowcaseProps = {
  selected: ShowcaseId;
  onSelect: (id: ShowcaseId) => void;
  activeTheme: ThemePreset;
};

export function LandingAppShowcase({ selected, onSelect, activeTheme }: LandingAppShowcaseProps) {
  const { ref, visible } = useReveal<HTMLElement>();
  const [aiTab, setAiTab] = useState<"gemini" | "groq" | "custom">("custom");
  const [syncDir, setSyncDir] = useState<"push" | "pull" | "bidirectional">("bidirectional");
  const [cardSaved, setCardSaved] = useState(false);
  const [slideDir, setSlideDir] = useState<"right" | "left">("right");

  const activeIndex = SHOWCASES.findIndex((s) => s.id === selected);
  const current = SHOWCASES[activeIndex >= 0 ? activeIndex : 0]!;

  function selectShowcase(id: ShowcaseId) {
    if (id === selected) return;
    const nextIndex = SHOWCASES.findIndex((s) => s.id === id);
    setSlideDir(nextIndex >= activeIndex ? "right" : "left");
    onSelect(id);
  }

  function goPrev() {
    setSlideDir("left");
    onSelect(SHOWCASES[(activeIndex - 1 + SHOWCASES.length) % SHOWCASES.length]!.id);
  }

  function goNext() {
    setSlideDir("right");
    onSelect(SHOWCASES[(activeIndex + 1) % SHOWCASES.length]!.id);
  }

  function handleDownloadSample() {
    downloadSampleHtmlCard({
      title: "Frieren: Beyond Journey's End",
      format: "TV · Anime",
      episodes: "28 / 28 eps",
      score: "9.6 / 10",
      status: "Completed",
      genres: "Fantasy · Adventure · Drama",
      synopsis:
        "After a ten-year quest to defeat the Demon King, elven mage Frieren begins a quieter journey to understand the fleeting lives of her companions and the memories they left behind.",
      noteSummary:
        "Quiet pacing lets every flashback land naturally. The soundtrack frames traveling montages like turning pages in an illustrated journal.",
      spoilerTitle: "Spoiler note: first-class mage exam arc",
      spoilerBody:
        "Favorite sequence remains the labyrinth clone fight for how cleanly it ties Serie's philosophy back to Himmel and Frieren's everyday routines.",
      bg: activeTheme.swatch[0],
      surface: activeTheme.swatch[1],
      text: activeTheme.mode === "dark" ? "#f7f5f2" : "#221e1b",
      muted: activeTheme.mode === "dark" ? "#b6b2ae" : "#625b55",
      accent: activeTheme.swatch[2],
      border: activeTheme.mode === "dark" ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.12)",
    });
    setCardSaved(true);
    window.setTimeout(() => setCardSaved(false), 2600);
  }

  return (
    <section
      id="preview"
      ref={ref}
      className={`scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24 koka-reveal ${
        visible ? "koka-reveal-in" : ""
      }`}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-muted-foreground">Features</p>
          <h2
            className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
            style={{ textWrap: "balance" }}
          >
            Built for how you actually track shows
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Explore optional AI chat, AniList sync and export, offline HTML note cards, community links, news, and custom tags.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous showcase"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-[transform,border-color] duration-150 hover:border-primary/50 hover:bg-secondary active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-14 text-center text-xs tabular-nums text-muted-foreground">
            {activeIndex + 1} / {SHOWCASES.length}
          </span>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next showcase"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-[transform,border-color] duration-150 hover:border-primary/50 hover:bg-secondary active:scale-95"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <SlidingTabs
        items={SHOWCASES.map((item) => ({
          id: item.id,
          label: item.label,
          icon: item.icon,
        }))}
        activeId={current.id}
        onSelect={selectShowcase}
        ariaLabel="Koka feature showcase"
        className="mt-8"
      />

      <div className="glass-card koka-surface-radius mt-6 grid grid-cols-1 items-center gap-8 border border-border p-5 sm:p-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12">
        <div
          key={current.id}
          className={`${
            slideDir === "right" ? "koka-tab-slide-right" : "koka-tab-slide-left"
          } flex flex-col justify-center`}
        >
          <p className="text-xs text-muted-foreground">{current.subtitle}</p>
          <h3
            className="font-display mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            style={{ textWrap: "balance" }}
          >
            {current.title}
          </h3>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {current.description}
          </p>

          <ul className="mt-6 space-y-3 border-t border-border pt-6">
            {current.points.map((point, idx) => (
              <li
                key={point}
                className="flex items-start gap-3 text-sm leading-relaxed text-foreground/90"
              >
                <span className="mt-0.5 shrink-0 font-display text-xs font-semibold tabular-nums text-primary">
                  0{idx + 1}.
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          key={`panel-${current.id}`}
          className={`${
            slideDir === "right" ? "koka-tab-slide-right" : "koka-tab-slide-left"
          } rounded-2xl border border-border bg-background/85 p-4 sm:p-5`}
        >
          {current.id === "ai" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-semibold text-foreground">
                  AI Provider Settings
                </p>
                <SlidingTabs
                  compact
                  ariaLabel="AI provider"
                  activeId={aiTab}
                  onSelect={(next) => setAiTab(next)}
                  items={[
                    { id: "gemini", label: "Gemini" },
                    { id: "groq", label: "Groq" },
                    { id: "custom", label: "Custom" },
                  ]}
                  buttonClassName="h-7 px-3"
                />
              </div>

              <div key={aiTab} className="koka-tab-in rounded-xl border border-border bg-surface p-3.5 text-xs">
                <p className="text-muted-foreground">Active endpoint</p>
                <p className="mt-1 font-mono text-foreground">
                  {aiTab === "gemini"
                    ? "Google Gemini · gemini-helium"
                    : aiTab === "groq"
                      ? "api.groq.com · openai/gpt-oss-120b"
                      : "https://your-host/v1/chat/completions"}
                </p>
                <p className="mt-2 text-muted-foreground">
                  {aiTab === "gemini"
                    ? "Google Search grounding toggle · AES-256-GCM encrypted key"
                    : aiTab === "groq"
                      ? "Groq browser search or Firecrawl grounding · Live model list"
                      : "Any OpenAI-compatible model ID, endpoint, and API key"}
                </p>
              </div>

              <div className="space-y-2.5 rounded-xl border border-border bg-surface p-3.5 text-xs">
                <div className="ml-auto max-w-[85%] rounded-2xl bg-primary/15 px-3.5 py-2 text-foreground">
                  What order should I watch the Fate series without spoilers?
                </div>
                <div className="max-w-[92%] rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 leading-relaxed text-muted-foreground">
                  Start with Unlimited Blade Works (TV), continue with the Heaven&apos;s Feel movie trilogy, then finish with Fate/Zero so key reveals land in order.
                </div>
              </div>
            </div>
          ) : null}

          {current.id === "sync" ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-surface p-4">
                <p className="font-display text-sm font-semibold text-foreground">
                  AniList OAuth Syncer
                </p>
                <SlidingTabs
                  compact
                  ariaLabel="Sync direction"
                  activeId={syncDir}
                  onSelect={(next) => setSyncDir(next)}
                  items={[
                    { id: "push", label: "Koka to AniList" },
                    { id: "pull", label: "AniList to Koka" },
                    { id: "bidirectional", label: "Two-way" },
                  ]}
                  className="mt-3 bg-background"
                  buttonClassName="h-8 px-3"
                />
                <div key={syncDir} className="koka-tab-in mt-3 divide-y divide-border/70 rounded-lg border border-border/70 bg-background/60 text-xs">
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-foreground">Dungeon Meshi</span>
                    <span className="tabular-nums text-primary">
                      {syncDir === "pull" ? "EP 18 -> 19" : "EP 19 -> AniList"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-foreground">Vagabond</span>
                    <span className="tabular-nums text-muted-foreground">
                      Score 9.8 · In sync
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface p-4">
                <p className="font-display text-sm font-semibold text-foreground">
                  Built-in AniList Exporter
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Export any public profile with decimal scores intact:
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium">
                  <span className="rounded-lg border border-border bg-background px-3 py-1.5 text-foreground">
                    MAL XML
                  </span>
                  <span className="rounded-lg border border-border bg-background px-3 py-1.5 text-foreground">
                    CSV Spreadsheet
                  </span>
                  <span className="rounded-lg border border-border bg-background px-3 py-1.5 text-foreground">
                    JSON Backup
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          {current.id === "html-card" ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-surface p-5">
                <p className="text-xs text-muted-foreground">
                  TV · Anime · Fantasy · Adventure
                </p>
                <h4 className="mt-1 font-display text-lg font-semibold text-foreground">
                  Frieren: Beyond Journey&apos;s End
                </h4>
                <div className="mt-3 flex flex-wrap gap-4 border-y border-border py-2.5 text-xs tabular-nums text-muted-foreground">
                  <span>
                    Score: <strong className="text-primary">9.6/10</strong>
                  </span>
                  <span>
                    Progress: <strong className="text-foreground">28/28 eps</strong>
                  </span>
                  <span>
                    Status: <strong className="text-foreground">Completed</strong>
                  </span>
                </div>
                <div className="mt-3 rounded-xl border border-border/80 bg-background/70 p-3.5 text-xs leading-relaxed text-muted-foreground">
                  <p className="font-semibold text-foreground">Your Personal Notes</p>
                  <p className="mt-1">
                    Quiet pacing lets every flashback land naturally. Includes formatted tables, inline code, images, and clickable spoiler blocks.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadSample}
                className="koka-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.98]"
              >
                <Download className="h-4 w-4" />
                <span>
                  {cardSaved
                    ? "Sample HTML card downloaded"
                    : `Download sample HTML (${activeTheme.label})`}
                </span>
              </button>
            </div>
          ) : null}

          {current.id === "community" ? (
            <div className="space-y-2.5">
              {[
                {
                  name: "r/Frieren",
                  meta: "Reddit · Anime Series · Pinned",
                  pinned: true,
                },
                {
                  name: "r/DungeonMeshi",
                  meta: "Reddit · Anime Series",
                  pinned: false,
                },
                {
                  name: "Anime News Network",
                  meta: "X · News & Industry",
                  pinned: true,
                },
                {
                  name: "r/manga",
                  meta: "Reddit · Manga Series",
                  pinned: false,
                },
              ].map((comm) => (
                <div
                  key={comm.name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
                >
                  <div>
                    <p className="font-display text-sm font-semibold text-foreground">
                      {comm.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{comm.meta}</p>
                  </div>
                  {comm.pinned ? (
                    <Pin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {current.id === "news" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-surface p-4">
                <p className="text-xs text-muted-foreground">News digest · Watchlist</p>
                <p className="mt-1 font-display text-sm font-semibold text-foreground">
                  Frieren season two broadcast window confirmed
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Grouped alongside release schedule tables, delays, trailer drops, and live RSS feeds from major anime networks.
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">Creator Updates</p>
                  <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                </div>
                <p className="mt-1 font-display text-sm font-semibold text-foreground">
                  Track original authors and artists from your library
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Discover new serializations, one-shots, and adaptation announcements tied to creators you already like.
                </p>
              </div>
            </div>
          ) : null}

          {current.id === "library" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Active watch time", value: "312 hrs" },
                  { label: "Top studio", value: "Madhouse" },
                  { label: "Mean score", value: "8.9 / 10" },
                  { label: "Top genre", value: "Fantasy" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-border bg-surface p-3.5"
                  >
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                    <p className="mt-1 font-display text-lg font-semibold tabular-nums text-foreground">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 text-xs">
                <p className="font-semibold text-foreground">Shareable stats card</p>
                <p className="mt-1 leading-relaxed text-muted-foreground">
                  Generate a clean downloadable summary image showing active hours watched, completed counts, score distribution, and favorite studios.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
