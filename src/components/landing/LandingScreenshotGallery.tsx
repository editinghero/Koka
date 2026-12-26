import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useReveal } from "@/lib/use-reveal";
import { SlidingTabs } from "./SlidingTabs";
const dashboardImg = "/landing/dashboard.jpg";
const libraryImg = "/landing/library.jpg";
const discoverImg = "/landing/discover.jpg";
const searchImg = "/landing/search.jpg";
const detailImg = "/landing/detail.jpg";
const newsImg = "/landing/news.jpg";
const settingsImg = "/landing/settings.jpg";
const lockImg = "/landing/lock.jpg";

export type AppScreenId =
  | "dashboard"
  | "library"
  | "discover"
  | "search"
  | "detail"
  | "news"
  | "settings"
  | "lock";

type AppScreen = {
  id: AppScreenId;
  label: string;
  themeLabel: string;
  title: string;
  description: string;
  points: string[];
  image: string;
  alt: string;
};

export const APP_SCREENS: AppScreen[] = [
  {
    id: "dashboard",
    label: "Home",
    themeLabel: "Ume dark theme",
    title: "Your library stats and upcoming schedule at a glance",
    description:
      "Track total titles, active watching count, logged episodes, and mean score alongside upcoming episode release timings and one-tap AniList sync.",
    points: [
      "Live counts for Titles, Watching, Episodes, and Mean Score",
      "Upcoming airing list with Sync AniList right beside the heading",
      "Clear episode indicators for recently aired and upcoming releases",
    ],
    image: dashboardImg,
    alt: "Koka Home screen showing library totals and upcoming airing schedule",
  },
  {
    id: "library",
    label: "Library",
    themeLabel: "Matcha light theme",
    title: "Filter your full anime and manga list effortlessly",
    description:
      "Switch between grid and list views, search by title, genre, or custom #tags, and slice your library by status, custom lists, ratings, and sort order.",
    points: [
      "Instant search across titles, genres, and custom #tags",
      "Status tabs with genre, custom list, rating, and score filters",
      "Progress bars, personal scores, and grid or list toggle",
    ],
    image: libraryImg,
    alt: "Koka Anime library screen with tag search, filters, and cover grid",
  },
  {
    id: "discover",
    label: "Discover",
    themeLabel: "Eclipse Graphite",
    title: "Seasonal anime charts with instant filters",
    description:
      "Browse upcoming and airing seasons by year, format, status, rating, and category in one clean grid.",
    points: [
      "Switch between Season Charts, Categories & Sort, or Search",
      "Filter by format, status, rating, and genre in one row",
      "One-tap Plan buttons straight on seasonal cover cards",
    ],
    image: discoverImg,
    alt: "Koka Discover screen showing Fall 2026 seasonal anime charts",
  },
  {
    id: "search",
    label: "Search",
    themeLabel: "Budou theme",
    title: "Deep search across your library and MyAnimeList",
    description:
      "Combine title search with sort order, year, season, format, status, minimum score, source material, country, studio search, and multi-genre filters inside one fast sheet.",
    points: [
      "Toggle between My List and full catalog search seamlessly",
      "Filter by Studio name, Source, Country, Year, and Min Score",
      "Combine multiple genre buttons inside a clean scrollable drawer",
    ],
    image: searchImg,
    alt: "Koka Search My Anime List sheet displaying sort, year, format, status, studio, and genre filters",
  },
  {
    id: "detail",
    label: "Details",
    themeLabel: "Kintsugi theme",
    title: "Series detail with Save HTML, Share, and community links",
    description:
      "Every anime and manga page puts Save (themed HTML export with notes), Share, Edit, episode progress, personal score, AniList reference, and pinned community links right within reach.",
    points: [
      "Save exports a standalone themed HTML file with your notes",
      "Quick progress stepper, status selector, and decimal score",
      "Direct community links like r/mushokutensei pinned on the card",
    ],
    image: detailImg,
    alt: "Koka series detail screen showing banner, cover art, Save and Share buttons, score, and Reddit community link",
  },
  {
    id: "news",
    label: "News",
    themeLabel: "Espresso theme",
    title: "RSS matching, Library Digest, and Ask AI in one feed",
    description:
      "Follow anime news networks matched to your watchlist alongside Ask AI for release questions and Library Digest for relation tracking across sequels and spin-offs.",
    points: [
      "Ask AI panel for questions about announcements and upcoming seasons",
      "Library Digest matches RSS stories to your currently watching list",
      "Multi-source feed counter with instant source filtering and refresh",
    ],
    image: newsImg,
    alt: "Koka News radar screen showing Ask AI, Library Digest, search bar, and Latest Anime News feed",
  },
  {
    id: "settings",
    label: "Settings",
    themeLabel: "Sakura light theme",
    title: "Configure themes, AI providers, and web search in one place",
    description:
      "Switch typography and palette presets, choose Gemini, Groq, or any OpenAI-compatible API with encrypted keys, pick your model, and select web search grounding.",
    points: [
      "Appearance drawer for all dark, light, and custom themes",
      "Gemini, Groq, and custom endpoint selector with encrypted keys",
      "Built-in search grounding toggle or Firecrawl integration",
    ],
    image: settingsImg,
    alt: "Koka Settings screen showing Appearance and AI Provider controls for Gemini, Groq, and Custom",
  },
  {
    id: "lock",
    label: "PIN Lock",
    themeLabel: "Device Security",
    title: "Protect your workspace and notes with a 4-digit PIN",
    description:
      "Lock access to your personal anime library, ratings, and private markdown notes behind a built-in PIN keypad on both web and the Android companion app.",
    points: [
      "Clean numeric keypad built for quick thumb unlocking",
      "Keeps personal notes and private lists hidden on shared devices",
      "Extra native security layer when installed as the Android app",
    ],
    image: lockImg,
    alt: "Koka PIN lock screen prompting for a 4-digit device security PIN",
  },
];

type LandingScreenshotGalleryProps = {
  selected: AppScreenId;
  onSelect: (id: AppScreenId) => void;
};

export function LandingScreenshotGallery({ selected, onSelect }: LandingScreenshotGalleryProps) {
  const { ref, visible } = useReveal<HTMLElement>();
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [slideDir, setSlideDir] = useState<"right" | "left">("right");

  const activeIndex = APP_SCREENS.findIndex((s) => s.id === selected);
  const current = APP_SCREENS[activeIndex >= 0 ? activeIndex : 0]!;

  function selectScreen(id: AppScreenId) {
    if (id === selected) return;
    const nextIndex = APP_SCREENS.findIndex((s) => s.id === id);
    setSlideDir(nextIndex >= activeIndex ? "right" : "left");
    onSelect(id);
  }

  function prev() {
    setSlideDir("left");
    onSelect(APP_SCREENS[(activeIndex - 1 + APP_SCREENS.length) % APP_SCREENS.length]!.id);
  }

  function next() {
    setSlideDir("right");
    onSelect(APP_SCREENS[(activeIndex + 1) % APP_SCREENS.length]!.id);
  }

  return (
    <section
      id="screens"
      ref={ref}
      className={`scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24 koka-reveal ${
        visible ? "koka-reveal-in" : ""
      }`}
    >
      <div className="max-w-xl">
        <p className="text-xs font-medium text-muted-foreground">Inside the app</p>
        <h2
          className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          style={{ textWrap: "balance" }}
        >
          A look across every screen and theme
        </h2>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Explore Home, Library, Discover, Search, Details, News, Settings, and PIN Lock.
        </p>
      </div>

      <SlidingTabs
        items={APP_SCREENS.map((s) => ({ id: s.id, label: s.label }))}
        activeId={current.id}
        onSelect={selectScreen}
        ariaLabel="Koka app screenshots"
        className="mt-8"
      />

      <div className="glass-card koka-surface-radius mt-6 grid grid-cols-1 items-center gap-8 border border-border p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_408px] lg:gap-10">
        <div
          key={`copy-${current.id}`}
          className={`${
            slideDir === "right" ? "koka-tab-slide-right" : "koka-tab-slide-left"
          } flex flex-col justify-center`}
        >
          <p className="text-xs font-medium text-primary">{current.themeLabel}</p>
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
                className="flex items-start gap-3 text-sm leading-relaxed text-foreground/95"
              >
                <span className="mt-0.5 shrink-0 font-display text-xs font-semibold tabular-nums text-primary">
                  0{idx + 1}.
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-border lg:hidden" />
        </div>

        <div className="flex flex-col items-center">
          <div className="relative flex w-full items-center justify-center sm:gap-3">
            <button
              type="button"
              onClick={prev}
              aria-label="Previous screenshot"
              className="glass-floating absolute left-0 top-1/2 z-20 inline-flex h-10 w-10 -translate-y-1/2 shrink-0 items-center justify-center rounded-full border border-border text-foreground shadow-[var(--shadow-soft)] transition-[transform,border-color,background-color] duration-150 hover:border-primary/60 hover:bg-secondary active:scale-95 sm:static sm:translate-y-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="w-full max-w-[262px] overflow-hidden rounded-[2rem] border border-border bg-background p-1.5 shadow-[var(--shadow-lift)] sm:max-w-[292px]">
              <div className="relative aspect-[1080/2236] overflow-hidden rounded-[1.6rem] bg-surface">
                {APP_SCREENS.map((screen, idx) => {
                  const isActive = screen.id === current.id;
                  const offset = idx - activeIndex;
                  const xShift = isActive ? "0%" : offset < 0 ? "-7%" : "7%";
                  return (
                    <div
                      key={screen.id}
                      aria-hidden={!isActive}
                      className="koka-photo-slide absolute inset-0"
                      style={{
                        opacity: isActive ? 1 : 0,
                        transform: `translate3d(${xShift}, 0, 0) scale(${isActive ? 1 : 0.96})`,
                        zIndex: isActive ? 2 : 1,
                        pointerEvents: isActive ? "auto" : "none",
                      }}
                    >
                      {failed[screen.id] ? (
                        <div className="flex h-full w-full items-center justify-center bg-surface-2 text-xs text-muted-foreground">
                          {screen.label}
                        </div>
                      ) : (
                        <img
                          src={screen.image}
                          alt={screen.alt}
                          referrerPolicy="no-referrer"
                          onError={() => setFailed((prev) => ({ ...prev, [screen.id]: true }))}
                          className="h-full w-full object-cover object-top"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={next}
              aria-label="Next screenshot"
              className="glass-floating absolute right-0 top-1/2 z-20 inline-flex h-10 w-10 -translate-y-1/2 shrink-0 items-center justify-center rounded-full border border-border text-foreground shadow-[var(--shadow-soft)] transition-[transform,border-color,background-color] duration-150 hover:border-primary/60 hover:bg-secondary active:scale-95 sm:static sm:translate-y-0"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <span className="mt-3 text-xs font-medium tabular-nums text-muted-foreground">
            {activeIndex + 1} / {APP_SCREENS.length}
          </span>
        </div>
      </div>
    </section>
  );
}
