import { useEffect, useState } from "react";
import { ArrowRight, Shuffle } from "lucide-react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { KokaMark } from "@/components/KokaMark";
import { LandingScreenshotGallery, type AppScreenId } from "@/components/landing/LandingScreenshotGallery";
import { LandingAppShowcase, type ShowcaseId } from "@/components/landing/LandingAppShowcase";
import { LandingFeaturesBento } from "@/components/landing/LandingFeaturesBento";
import { LandingThemeStudio } from "@/components/landing/LandingThemeStudio";
import { LandingInstallSection } from "@/components/landing/LandingInstallSection";
import { LandingFaqSection } from "@/components/landing/LandingFaqSection";
import { AuthScreen } from "@/components/AuthScreen";
import { applyThemeFromSettings, useSession } from "@/lib/store";
import {
  ALL_THEMES,
  ECLIPSE_THEME_ID,
  applyThemeAttributes,
  findThemeById,
  loadFontWithCache,
  pickNextTheme,
  runThemeRevealTransition,
  type CustomThemeDraft,
  type FontId,
  type ThemeMode,
  type ThemePreset,
} from "@/lib/landing-themes";
const discoverShot = "/landing/discover.jpg";
const dashboardShot = "/landing/dashboard.jpg";
const detailShot = "/landing/detail.jpg";

const THEME_STORAGE_KEY = "koka:landing:theme";
const MODE_STORAGE_KEY = "koka:landing:mode";
const FONT_STORAGE_KEY = "koka:landing:font";
const CUSTOM_THEME_STORAGE_KEY = "koka:landing:custom-theme";

function readInitialMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    void 0;
  }
  return "dark";
}

function readInitialTheme(mode: ThemeMode): string {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved) return findThemeById(saved, mode).id;
  } catch {
    void 0;
  }
  return ECLIPSE_THEME_ID;
}

function readInitialFont(): FontId {
  try {
    const saved = window.localStorage.getItem(FONT_STORAGE_KEY) as FontId | null;
    if (
      saved === "default" ||
      saved === "outfit" ||
      saved === "bricolage" ||
      saved === "fraunces" ||
      saved === "playfair"
    ) {
      return saved;
    }
  } catch {
    void 0;
  }
  return "default";
}

function readInitialCustomTheme(): CustomThemeDraft | null {
  try {
    const raw = window.localStorage.getItem(CUSTOM_THEME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomThemeDraft>;
    if (
      typeof parsed.bg === "string" &&
      typeof parsed.surface === "string" &&
      typeof parsed.text === "string" &&
      typeof parsed.primary === "string" &&
      (parsed.mode === "dark" || parsed.mode === "light") &&
      typeof parsed.radius === "number"
    ) {
      return {
        name: typeof parsed.name === "string" ? parsed.name : "Custom Theme",
        mode: parsed.mode,
        bg: parsed.bg,
        surface: parsed.surface,
        text: parsed.text,
        primary: parsed.primary,
        radius: parsed.radius,
      };
    }
  } catch {
    void 0;
  }
  return null;
}

export const Route = createFileRoute("/landing")({
  component: LandingPage,
});

function LandingPage() {
  const { user } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (user) applyThemeFromSettings();
    };
  }, [user]);
  const [themeMode, setThemeMode] = useState<ThemeMode>(readInitialMode);
  const [themeId, setThemeId] = useState<string>(() => readInitialTheme(readInitialMode()));
  const [fontId, setFontId] = useState<FontId>(readInitialFont);
  const [customTheme, setCustomTheme] = useState<CustomThemeDraft | null>(readInitialCustomTheme);
  const [authMode, setAuthMode] = useState<"signin" | "signup" | null>(null);
  const [selectedScreen, setSelectedScreen] = useState<AppScreenId>("discover");
  const [selectedShowcase, setSelectedShowcase] = useState<ShowcaseId>("ai");
  const [heroImgFailed, setHeroImgFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    applyThemeAttributes(themeId, themeMode, fontId, customTheme);
    loadFontWithCache(fontId);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
      window.localStorage.setItem(MODE_STORAGE_KEY, themeMode);
      window.localStorage.setItem(FONT_STORAGE_KEY, fontId);
      if (customTheme) {
        window.localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(customTheme));
      } else {
        window.localStorage.removeItem(CUSTOM_THEME_STORAGE_KEY);
      }
    } catch {
      void 0;
    }
  }, [themeId, themeMode, fontId, customTheme]);

  function openScreenInGallery(id: AppScreenId) {
    setSelectedScreen(id);
    const el = document.getElementById("screens");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleSelectPreset(
    nextId: string,
    nextMode: ThemeMode,
    trigger?: HTMLElement | null,
  ) {
    const isEclipseSwitch = nextId === ECLIPSE_THEME_ID;
    runThemeRevealTransition(
      () => {
        applyThemeAttributes(nextId, nextMode, fontId, null);
        applyThemeAttributes(nextId, nextMode, fontId, null);
        setCustomTheme(null);
        setThemeId(nextId);
        setThemeMode(nextMode);
      },
      trigger,
      isEclipseSwitch ? "glass" : "quick",
    );
  }

  function handleApplyCustom(draft: CustomThemeDraft, trigger?: HTMLElement | null) {
    if (trigger) {
      runThemeRevealTransition(
        () => {
          applyThemeAttributes(themeId, draft.mode, fontId, draft);
          applyThemeAttributes(themeId, draft.mode, fontId, draft);
          setCustomTheme(draft);
          setThemeMode(draft.mode);
        },
        trigger,
        "quick",
      );
      return;
    }
    applyThemeAttributes(themeId, draft.mode, fontId, draft);
    applyThemeAttributes(themeId, draft.mode, fontId, draft);
    setCustomTheme(draft);
    setThemeMode(draft.mode);
  }

  function handleClearCustom(trigger?: HTMLElement | null) {
    runThemeRevealTransition(
      () => {
        applyThemeAttributes(themeId, themeMode, fontId, null);
        applyThemeAttributes(themeId, themeMode, fontId, null);
        setCustomTheme(null);
      },
      trigger,
      "quick",
    );
  }

  function handleCycleTheme(trigger?: HTMLElement | null) {
    const next = pickNextTheme(themeId, themeMode);
    runThemeRevealTransition(
      () => {
        applyThemeAttributes(next.id, next.mode, fontId, null);
        applyThemeAttributes(next.id, next.mode, fontId, null);
        setCustomTheme(null);
        setThemeId(next.id);
        setThemeMode(next.mode);
      },
      trigger,
      next.id === ECLIPSE_THEME_ID ? "glass" : "quick",
    );
  }

  if (authMode) {
    return (
      <AuthScreen
        initialTab={authMode}
        onBack={() => setAuthMode(null)}
        onSuccess={() => {
          void navigate({ to: "/", replace: true });
        }}
      />
    );
  }

  const activeThemePreset: ThemePreset = customTheme
    ? {
        id: "custom",
        label: customTheme.name,
        hint: "Custom palette",
        mode: customTheme.mode,
        swatch: [customTheme.bg, customTheme.surface, customTheme.primary],
        barColor: customTheme.bg,
      }
    : findThemeById(themeId, themeMode);

  return (
    <div id="top" className="relative min-h-dvh overflow-x-clip bg-background text-foreground">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="koka-orb absolute -top-32 left-1/4 h-[28rem] w-[28rem] rounded-full bg-primary/14 blur-3xl" />
        <div className="koka-orb-alt absolute top-1/2 -right-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <LandingNavbar
        onOpenAuth={setAuthMode}
        signedIn={Boolean(user)}
        onOpenApp={() => void navigate({ to: "/" })}
      />

      <main className="relative z-10 pt-24 sm:pt-28">
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8 lg:pt-6 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-10">
            <div className="koka-enter flex flex-col justify-center">
              <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                Anime &amp; manga workspace
              </p>

              <h1
                className="font-display mt-3 font-semibold tracking-tight text-foreground"
                style={{
                  fontSize: "clamp(2.35rem, 4.4vw, 3.85rem)",
                  lineHeight: 1.07,
                  textWrap: "balance",
                }}
              >
                Your anime and manga, in one calm workspace.
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
                Keep your watchlist, reading progress, personal notes, and upcoming episodes together in one quiet place built to feel yours.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => (user ? void navigate({ to: "/" }) : setAuthMode("signup"))}
                  className="koka-primary-btn inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-92 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span>{user ? "Open app" : "Create account"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={(e) => handleCycleTheme(e.currentTarget)}
                  className="glass-card inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border px-5 text-sm font-semibold text-foreground transition-[transform,opacity,border-color,background-color] duration-150 hover:border-primary/50 hover:opacity-92 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Shuffle className="h-4 w-4 text-primary" />
                  <span>Try next theme</span>
                </button>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-border pt-6">
                <div>
                  <p className="font-display text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
                    {ALL_THEMES.length + 2}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Built-in themes</p>
                </div>
                <div>
                  <p className="font-display text-xl font-semibold text-foreground sm:text-2xl">
                    AniList
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Sync &amp; export</p>
                </div>
                <div>
                  <p className="font-display text-xl font-semibold text-foreground sm:text-2xl">
                    Optional AI
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Integrated AI features</p>
                </div>
              </div>
            </div>

            <div className="koka-enter-delay-1 flex items-center justify-center lg:justify-end">
              <div className="relative flex w-full max-w-[490px] items-center justify-center py-4">
                <button
                  type="button"
                  onClick={() => openScreenInGallery("detail")}
                  aria-label="Inspect series detail screenshot"
                  className="koka-float-delayed group relative z-0 -mr-14 hidden w-44 -rotate-6 overflow-hidden rounded-[1.85rem] border border-border bg-surface p-1 shadow-[var(--shadow-soft)] transition-[transform,border-color,z-index] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:z-30 hover:-translate-y-2 hover:-rotate-2 hover:border-primary/60 sm:block md:w-48"
                >
                  <div className="overflow-hidden rounded-[1.5rem] bg-background">
                    {heroImgFailed.detail ? (
                      <div className="flex aspect-[1080/2236] items-center justify-center bg-surface-2 text-xs text-muted-foreground">
                        Detail
                      </div>
                    ) : (
                      <img
                        src={detailShot}
                        alt="Koka series detail screen with Save HTML, Share, progress, score, and Reddit community link"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setHeroImgFailed((prev) => ({ ...prev, detail: true }))
                        }
                        className="aspect-[1080/2236] w-full object-cover object-top"
                      />
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => openScreenInGallery("discover")}
                  aria-label="Inspect Discover screenshot"
                  className="koka-float group relative z-20 w-60 overflow-hidden rounded-[2.25rem] border-2 border-primary/45 bg-background p-1.5 shadow-[var(--shadow-lift)] transition-[transform,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-2 hover:border-primary/80 sm:w-64"
                >
                  <div className="overflow-hidden rounded-[1.85rem] bg-surface">
                    {heroImgFailed.discover ? (
                      <div className="flex aspect-[1080/2236] flex-col items-center justify-center gap-2 bg-surface-2">
                        <KokaMark size={36} className="text-primary" />
                        <span className="text-xs text-muted-foreground">Discover</span>
                      </div>
                    ) : (
                      <img
                        src={discoverShot}
                        alt="Koka Discover screen showing Fall 2026 seasonal anime charts"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setHeroImgFailed((prev) => ({ ...prev, discover: true }))
                        }
                        className="aspect-[1080/2236] w-full object-cover object-top"
                      />
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => openScreenInGallery("dashboard")}
                  aria-label="Inspect Dashboard screenshot"
                  className="koka-float-delayed group relative z-0 -ml-14 hidden w-44 rotate-6 overflow-hidden rounded-[1.85rem] border border-border bg-surface p-1 shadow-[var(--shadow-soft)] transition-[transform,border-color,z-index] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:z-30 hover:-translate-y-2 hover:rotate-2 hover:border-primary/60 sm:block md:w-48"
                >
                  <div className="overflow-hidden rounded-[1.5rem] bg-background">
                    {heroImgFailed.dashboard ? (
                      <div className="flex aspect-[1080/2236] items-center justify-center bg-surface-2 text-xs text-muted-foreground">
                        Dashboard
                      </div>
                    ) : (
                      <img
                        src={dashboardShot}
                        alt="Koka Dashboard screen showing library totals and airing schedule"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setHeroImgFailed((prev) => ({ ...prev, dashboard: true }))
                        }
                        className="aspect-[1080/2236] w-full object-cover object-top"
                      />
                    )}
                  </div>
                </button>
              </div>
            </div>
          </div>
        </section>

        <LandingScreenshotGallery selected={selectedScreen} onSelect={setSelectedScreen} />

        <LandingAppShowcase
          selected={selectedShowcase}
          onSelect={setSelectedShowcase}
          activeTheme={activeThemePreset}
        />

        <LandingFeaturesBento />

        <LandingThemeStudio
          themeId={themeId}
          themeMode={themeMode}
          fontId={fontId}
          customTheme={customTheme}
          onSelectPreset={handleSelectPreset}
          onSelectFont={setFontId}
          onApplyCustom={handleApplyCustom}
          onClearCustom={handleClearCustom}
        />

        <LandingInstallSection />

        <LandingFaqSection />

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8 lg:pb-28">
          <div className="glass-card koka-surface-radius flex flex-col items-center border border-border px-6 py-12 text-center sm:px-10 sm:py-16">
            <KokaMark size={40} className="text-primary" />
            <h2
              className="font-display mt-5 max-w-xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
              style={{ textWrap: "balance" }}
            >
              Ready to settle your list into one calm place?
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
              Import your AniList or MyAnimeList library, write notes you can save offline, and pick the theme that fits your mood.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => (user ? void navigate({ to: "/" }) : setAuthMode("signup"))}
                className="koka-primary-btn inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-92 active:scale-[0.98]"
              >
                <span>{user ? "Open app" : "Create account"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => (user ? void navigate({ to: "/" }) : setAuthMode("signin"))}
                className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-full border border-border bg-surface px-6 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                {user ? "Back to dashboard" : "Sign in"}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface/50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2 font-display font-semibold text-foreground"
          >
            <KokaMark size={20} className="text-primary" />
            <span>Koka</span>
          </a>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
            <a href="#screens" className="transition-colors hover:text-foreground">
              Screens
            </a>
            <a href="#preview" className="transition-colors hover:text-foreground">
              Features
            </a>
            <a href="#themes" className="transition-colors hover:text-foreground">
              Themes
            </a>
            <a href="#install" className="transition-colors hover:text-foreground">
              Install
            </a>
            <a href="#faq" className="transition-colors hover:text-foreground">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => setAuthMode("signin")}
              className="transition-colors hover:text-foreground"
            >
              Sign in
            </button>
          </div>

          <p className="text-xs text-muted-foreground">Koka Anime &amp; Manga Workspace</p>
        </div>
      </footer>
    </div>
  );
}
