import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Library,
  Compass,
  Newspaper,
  Sparkles,
  NotebookPen,
  Settings as SettingsIcon,
  Moon,
  Sun,
  Import,
  Search as SearchIcon,
  MoreHorizontal,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  useCommunityPopup,
  useMediaMode,
  useSettings,
} from "@/lib/store";
import { CommunityPopup } from "@/components/CommunityPopup";
import { GlobalSyncPopups } from "@/components/GlobalSyncPopups";
import { GlobalSearch, SearchTrigger } from "@/components/GlobalSearch";
import { KokaMark } from "@/components/KokaMark";
import { ThemePopup } from "@/components/ThemePopup";
import { applyThemeColor } from "@/lib/themes";
import { applyActiveCustomTheme, useCustomThemes } from "@/lib/custom-theme";
import {
  isEclipseActive,
  isEclipsePreset,
  runEclipseRevealTransition,
  syncEclipseDocumentAttributes,
} from "@/lib/eclipse-theme";
import { mountDragSwitcher } from "@/lib/drag-switcher";
import { mountEclipseEnhancements } from "@/lib/eclipse-enhance";
import {
  NotificationsDropdown,
  useUnreadNotifications,
} from "@/components/NotificationsDropdown";
import { useAiringNotifier } from "@/lib/use-airing-notifier";
import { SplashScreen } from "@/components/SplashScreen";
import type { MediaType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLaunchShuffle } from "@/lib/use-launch-shuffle";

const TOPBAR_COLLAPSED_KEY = "koka:topbar-collapsed";
const TOPBAR_DOCK_KEY = "koka:topbar-dock";
const LONG_PRESS_MS = 450;

type TopBarDock = "center" | "left";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/library", label: "Library", icon: Library },
  { to: "/seasons", label: "Discover", icon: Compass },
  { to: "/news", label: "News", icon: Newspaper },
  { to: "/insights", label: "Insights", icon: Sparkles },
  { to: "/notes", label: "Notes", icon: NotebookPen },
  { to: "/import", label: "Import", icon: Import },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

const BOTTOM_NAV = [
  { to: "/", label: "Home", icon: LayoutDashboard },
  { to: "/library", label: "Library", icon: Library },
  { to: "/seasons", label: "Discover", icon: Compass },
  { to: "/news", label: "News", icon: Newspaper },
] as const;

/** Pages that already live in the floating bar are dropped from the sheet. */
const SECONDARY_NAV = NAV.filter(
  (item) => !BOTTOM_NAV.some((b) => b.to === item.to),
);

function ThemeToggle({ onLongPress }: { onLongPress: () => void }) {
  const { settings, update } = useSettings();
  const custom = useCustomThemes();
  const dark = settings.theme === "dark";
  const eclipseOn = isEclipseActive(
    settings,
    Boolean(custom.active[settings.theme]),
  );
  const [pressing, setPressing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggeredRef = useRef(false);
  const originRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function clearPress() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    originRef.current = null;
    setPressing(false);
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    triggeredRef.current = false;
    originRef.current = { x: e.clientX, y: e.clientY };
    setPressing(true);
    if (timerRef.current) clearTimeout(timerRef.current);

    const onEnd = () => {
      clearPress();
      if (triggeredRef.current) {
        setTimeout(() => {
          triggeredRef.current = false;
        }, 60);
      }
    };
    window.addEventListener("pointerup", onEnd, { once: true });
    window.addEventListener("pointercancel", onEnd, { once: true });

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      triggeredRef.current = true;
      setPressing(false);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate(12);
        } catch {
          void 0;
        }
      }
      onLongPress();
    }, LONG_PRESS_MS);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const origin = originRef.current;
    if (!origin) return;
    if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 12) {
      clearPress();
    }
  }

  function handleClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return;
    }
    const btn = e.currentTarget;
    const next = dark ? "light" : "dark";
    runEclipseRevealTransition(() => update({ theme: next }), btn);
  }

  if (eclipseOn) {
    return (
      <button
        type="button"
        data-ec-theme-toggle=""
        data-testid="toolbar-theme-toggle"
        data-pressing={pressing ? "true" : "false"}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Toggle theme"
        title="Click to switch theme · Hold for appearance"
        className={cn(
          "ec-theme-btn flex h-8 w-8 md:h-9 md:w-9 touch-none select-none items-center justify-center rounded-full border border-border text-foreground transition-all duration-200 active:scale-95",
          pressing ? "scale-90 opacity-85" : "",
        )}
      >
        <span key={dark ? "sun" : "moon"} className="ec-theme-icon inline-flex">
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="toolbar-theme-toggle"
      data-pressing={pressing ? "true" : "false"}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Toggle theme"
      title="Click to switch theme · Hold for appearance"
      className={cn(
        "flex h-8 w-8 md:h-9 md:w-9 touch-none select-none items-center justify-center rounded-full md:rounded-lg border border-border text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground active:scale-95",
        pressing ? "scale-90 opacity-85" : "",
      )}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

function ModeSwitch({ className }: { className?: string }) {
  const { mode, setMode } = useMediaMode();
  const options: { value: MediaType; label: string }[] = [
    { value: "ANIME", label: "Anime" },
    { value: "MANGA", label: "Manga" },
  ];
  return (
    <div
      role="tablist"
      aria-label="Media type"
      data-mode={mode}
      className={cn(
        "koka-mode-switch relative grid grid-cols-2 items-center rounded-full border border-border bg-surface p-0.5",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "koka-mode-glider pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-primary shadow-[var(--shadow-soft)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]",
          mode === "MANGA" ? "translate-x-full" : "translate-x-0",
        )}
      />
      {options.map((o) => {
        const active = mode === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setMode(o.value)}
            className={cn(
              "relative z-10 flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium transition-colors duration-200 active:scale-95",
              active
                ? "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Keeps children mounted through the closing animation. */
function useAnimatedPresence(open: boolean, ms = 220) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(t);
  }, [open, ms]);
  return mounted;
}

function NavGrid({
  items,
  pathname,
  onNavigate,
}: {
  items: readonly {
    to: string;
    label: string;
    icon: ComponentType<{ className?: string }>;
  }[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1">
      {items.map((item) => {
        const active =
          item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2 rounded-2xl px-3 py-2.5 text-sm transition-all duration-200 active:scale-[0.97]",
              active
                ? "bg-secondary font-medium text-foreground"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const { openPopup } = useCommunityPopup();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [searchOpen, setSearchOpen] = useState(false);
  const [themePopupOpen, setThemePopupOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [topBarCollapsed, setTopBarCollapsed] = useState(false);
  const [topBarDock, setTopBarDock] = useState<TopBarDock>("center");
  const [topBarAnimating, setTopBarAnimating] = useState(false);
  const [logoPressing, setLogoPressing] = useState(false);
  const unreadNotifs = useUnreadNotifications();
  const topBarTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const sheetMounted = useAnimatedPresence(sheetOpen, 260);

  const dark = settings.theme === "dark";
  const preset = dark ? settings.darkTheme : settings.lightTheme;

  useAiringNotifier();
  useLaunchShuffle();

  useEffect(() => {
    try {
      if (localStorage.getItem(TOPBAR_COLLAPSED_KEY) === "1") {
        setTopBarCollapsed(true);
      }
      if (localStorage.getItem(TOPBAR_DOCK_KEY) === "left") {
        setTopBarDock("left");
      }
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (topBarTimerRef.current) clearTimeout(topBarTimerRef.current);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  function toggleTopBarDock() {
    setTopBarDock((prev) => {
      const next: TopBarDock = prev === "center" ? "left" : "center";
      try {
        localStorage.setItem(TOPBAR_DOCK_KEY, next);
      } catch {
        return next;
      }
      return next;
    });

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(12);
      } catch {
        return;
      }
    }
  }

  function clearLongPressTimer() {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
    setLogoPressing(false);
  }

  function handleLogoPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    longPressTriggeredRef.current = false;
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    setLogoPressing(true);
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);

    const onWindowPointerEnd = () => {
      clearLongPressTimer();
      if (longPressTriggeredRef.current) {
        setTimeout(() => {
          longPressTriggeredRef.current = false;
        }, 50);
      }
    };
    window.addEventListener("pointerup", onWindowPointerEnd, { once: true });
    window.addEventListener("pointercancel", onWindowPointerEnd, { once: true });

    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      setLogoPressing(false);
      toggleTopBarDock();
    }, LONG_PRESS_MS);
  }

  function handleLogoPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const origin = pressOriginRef.current;
    if (!origin) return;
    const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
    if (dist > 12) {
      clearLongPressTimer();
    }
  }

  function handleLogoClick() {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    toggleTopBar();
  }

  function toggleTopBar() {
    const next = !topBarCollapsed;
    setTopBarCollapsed(next);
    try {
      localStorage.setItem(TOPBAR_COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      void 0;
    }
    setTopBarAnimating(true);
    if (topBarTimerRef.current) clearTimeout(topBarTimerRef.current);
    topBarTimerRef.current = setTimeout(() => {
      setTopBarAnimating(false);
    }, 460);
  }

  const customThemes = useCustomThemes();
  const eclipseActive = isEclipseActive(
    settings,
    Boolean(customThemes.active[settings.theme]),
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.dataset["theme"] = preset;
    applyThemeColor(preset, dark);
    const customApplied = applyActiveCustomTheme(dark);
    syncEclipseDocumentAttributes(!customApplied && isEclipsePreset(preset), dark);
  }, [dark, preset]);

  useEffect(() => {
    return mountEclipseEnhancements({ selects: true, segmented: false });
  }, []);

  useEffect(() => mountDragSwitcher(), []);

  // Sliding pill for every switcher, in all themes
  useEffect(() => {
    return mountEclipseEnhancements({ selects: false, segmented: true });
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && !pathname.startsWith("/anime/")) {
      try {
        sessionStorage.setItem("koka:last_browse_path", pathname);
      } catch {
        void 0;
      }
    }
  }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if (e.key === "Escape") setSheetOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-sidebar-border bg-sidebar px-3 py-5 transition-[width,padding,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <Link
          to="/"
          className={cn(
            "mb-6 flex items-center gap-2",
            collapsed ? "justify-center px-0" : "px-2",
          )}
        >
          {eclipseActive ? (
            <span className="ec-mark shrink-0" aria-hidden="true" />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-display text-sm font-semibold text-primary-foreground">
              K
            </span>
          )}
          {!collapsed ? (
            <div className="leading-tight">
              <p className="font-display text-sm font-semibold">Koka</p>
              <p className="text-[11px] text-muted-foreground">
                Anime & manga workspace
              </p>
            </div>
          ) : null}
        </Link>

        {!collapsed ? (
          <div className="mb-3">
            <SearchTrigger onClick={() => setSearchOpen(true)} />
          </div>
        ) : null}

        <nav className="flex flex-1 flex-col gap-0.5">
          {NAV.map((item) => {
            const active =
              item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg py-2 text-sm transition-all duration-200",
                  collapsed ? "justify-center px-0" : "px-2.5",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {!collapsed ? item.label : null}
              </Link>
            );
          })}
        </nav>

        <div
          className={cn(
            "flex items-center pt-3",
            collapsed ? "justify-center" : "justify-between px-1",
          )}
        >
          {!collapsed ? (
            <span className="text-[11px] text-muted-foreground">
              Synced to your account
            </span>
          ) : null}
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground active:scale-95"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>
      </aside>

      <div className={cn(collapsed ? "md:pl-16" : "md:pl-60")}>
        <div className="pointer-events-none sticky top-3 z-20 hidden h-[3.125rem] items-center justify-center px-6 md:flex">
          <div className="relative h-full w-full max-w-6xl">
            <header
              data-dock={topBarDock}
              data-collapsed={topBarCollapsed ? "true" : "false"}
              data-animating={topBarAnimating ? "true" : "false"}
              data-testid="desktop-topbar-island"
              className="koka-island pointer-events-auto border border-border/80 glass-bottom-bar shadow-[var(--shadow-soft)]"
            >
              <div className="koka-island-logo">
                <button
                  type="button"
                  onClick={handleLogoClick}
                  onPointerDown={handleLogoPointerDown}
                  onPointerMove={handleLogoPointerMove}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-expanded={!topBarCollapsed}
                  aria-label={topBarCollapsed ? "Expand top bar" : "Collapse top bar"}
                  title="Click to collapse or expand · Hold to switch center/left layout"
                  data-testid="desktop-topbar-toggle"
                  data-pressing={logoPressing ? "true" : "false"}
                  className={cn(
                    "koka-island-logo-btn relative flex h-9 w-9 shrink-0 touch-none select-none items-center justify-center rounded-full bg-transparent text-primary transition-transform duration-200 hover:opacity-85",
                    logoPressing ? "scale-90 opacity-85" : "",
                  )}
                >
                  <KokaMark size={25} />
                  {topBarCollapsed && unreadNotifs.unreadCount > 0 ? (
                    <span
                      data-testid="desktop-collapsed-notif-dot"
                      className={cn(
                        "pointer-events-none absolute top-1 right-1 z-30 h-2 w-2 rounded-full ring-2 ring-background",
                        unreadNotifs.hasUrgent
                          ? "animate-pulse bg-destructive"
                          : "bg-primary",
                      )}
                    />
                  ) : null}
                </button>
              </div>

              <div
                aria-hidden={topBarCollapsed}
                className="koka-island-wing koka-island-wing-left flex items-center justify-start"
              >
                <div className="shrink-0 whitespace-nowrap">
                  <ModeSwitch />
                </div>
              </div>

              <div
                aria-hidden={topBarCollapsed}
                className="koka-island-wing koka-island-wing-right flex items-center justify-end"
              >
                <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <div className="w-36 lg:w-48 xl:w-56">
                    <SearchTrigger onClick={() => setSearchOpen(true)} />
                  </div>
                  <button
                    type="button"
                    onClick={() => openPopup({ view: "opener", media: null })}
                    aria-label="Community"
                    title="Community"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground active:scale-95"
                  >
                    <MessagesSquare className="h-4 w-4" />
                  </button>
                  <NotificationsDropdown />
                  <div className="hidden lg:block">
                    <ThemeToggle onLongPress={() => setThemePopupOpen(true)} />
                  </div>
                </div>
              </div>
            </header>
          </div>
        </div>

        <div className="pointer-events-none sticky top-3 z-30 flex h-12 items-center px-3 md:hidden">
          <div className="relative h-full w-full">
            <header
              data-dock={topBarDock}
              data-collapsed={topBarCollapsed ? "true" : "false"}
              data-animating={topBarAnimating ? "true" : "false"}
              data-testid="mobile-topbar-island"
              className="koka-island pointer-events-auto border border-border/80 glass-bottom-bar shadow-[var(--shadow-soft)]"
            >
              <div className="koka-island-logo">
                <button
                  type="button"
                  onClick={handleLogoClick}
                  onPointerDown={handleLogoPointerDown}
                  onPointerMove={handleLogoPointerMove}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-expanded={!topBarCollapsed}
                  aria-label={topBarCollapsed ? "Expand top bar" : "Collapse top bar"}
                  title="Click to collapse or expand · Hold to switch center/left layout"
                  data-testid="mobile-topbar-toggle"
                  data-pressing={logoPressing ? "true" : "false"}
                  className={cn(
                    "koka-island-logo-btn relative flex h-9 w-9 shrink-0 touch-none select-none items-center justify-center rounded-full bg-transparent text-primary transition-transform duration-200 hover:opacity-85",
                    logoPressing ? "scale-90 opacity-85" : "",
                  )}
                >
                  <KokaMark size={23} />
                  {topBarCollapsed && unreadNotifs.unreadCount > 0 ? (
                    <span
                      data-testid="mobile-collapsed-notif-dot"
                      className={cn(
                        "pointer-events-none absolute top-1 right-1 z-30 h-2 w-2 rounded-full ring-2 ring-background",
                        unreadNotifs.hasUrgent
                          ? "animate-pulse bg-destructive"
                          : "bg-primary",
                      )}
                    />
                  ) : null}
                </button>
              </div>

              <div
                aria-hidden={topBarCollapsed}
                className="koka-island-wing koka-island-wing-left flex items-center justify-start"
              >
                <div className="shrink-0 whitespace-nowrap">
                  <ModeSwitch className={topBarDock === "left" ? "scale-90 origin-left" : "scale-95 origin-left"} />
                </div>
              </div>

              <div
                aria-hidden={topBarCollapsed}
                className="koka-island-wing koka-island-wing-right flex items-center justify-end"
              >
                <div className="flex shrink-0 items-center gap-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openPopup({ view: "opener", media: null })}
                    aria-label="Community"
                    title="Community"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-muted-foreground transition-all duration-200 hover:text-foreground active:scale-95"
                  >
                    <MessagesSquare className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    aria-label="Search"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-muted-foreground transition-all duration-200 hover:text-foreground active:scale-95"
                  >
                    <SearchIcon className="h-4 w-4" />
                  </button>
                  <NotificationsDropdown />
                  <ThemeToggle onLongPress={() => setThemePopupOpen(true)} />
                </div>
              </div>
            </header>
          </div>
        </div>

        <main className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 md:px-8 md:pt-8 md:pb-12">
          <div
            key={pathname}
            className="koka-page-enter"
          >
            {children}
          </div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
        <div data-drag-nav="true" className="relative flex w-full max-w-sm items-center justify-between gap-1 rounded-full border border-border/80 glass-bottom-bar px-2 py-1.5 shadow-[var(--shadow-soft)] will-change-transform">
          {(() => {
            const count = BOTTOM_NAV.length + 1;
            const index = sheetOpen
              ? BOTTOM_NAV.length
              : BOTTOM_NAV.findIndex((item) =>
                  item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
                );
            return (
              <span
                aria-hidden="true"
                className="koka-nav-glider pointer-events-none absolute top-1.5 bottom-1.5 left-2 rounded-full bg-primary transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]"
                style={{
                  width: `calc((100% - 1rem - ${(count - 1) * 0.25}rem) / ${count})`,
                  transform: `translateX(calc(${Math.max(index, 0)} * (100% + 0.25rem)))`,
                  opacity: index < 0 ? 0 : 1,
                }}
              />
            );
          })()}
          {BOTTOM_NAV.map((item) => {
            const active =
              item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                data-haptic="key"
                onClick={() => setSheetOpen(false)}
                className={cn(
                  "relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1 text-[11px] font-medium transition-all duration-200",
                  active
                    ? "text-primary-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground active:scale-95",
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            data-haptic="key"
            onClick={() => setSheetOpen((o) => !o)}
            aria-label={sheetOpen ? "Close menu" : "More"}
            aria-expanded={sheetOpen}
            className={cn(
              "relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1 text-[11px] font-medium transition-all duration-200",
              sheetOpen
                ? "text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground active:scale-95",
            )}
          >
            <span className="relative flex h-4 w-4 items-center justify-center shrink-0">
              <MoreHorizontal
                className={cn(
                  "absolute h-4 w-4 transition-all duration-200",
                  sheetOpen ? "scale-75 opacity-0" : "scale-100 opacity-100",
                )}
              />
              <X
                className={cn(
                  "absolute h-4 w-4 transition-all duration-200",
                  sheetOpen ? "scale-100 opacity-100" : "scale-75 opacity-0",
                )}
              />
            </span>
            <span>{sheetOpen ? "Close" : "More"}</span>
          </button>
        </div>
      </nav>

      {sheetMounted ? (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            aria-label="Close menu"
            onClick={() => setSheetOpen(false)}
            className={cn(
              "absolute inset-0 bg-background/60 backdrop-blur-sm duration-200",
              sheetOpen
                ? "animate-in fade-in-0"
                : "animate-out fade-out-0 fill-mode-forwards",
            )}
          />
          <div
            className={cn(
              "absolute inset-x-0 bottom-0 px-3 pb-[max(4.75rem,calc(env(safe-area-inset-bottom)+4rem))] duration-300",
              sheetOpen
                ? "animate-in fade-in-0 slide-in-from-bottom-8"
                : "animate-out fade-out-0 slide-out-to-bottom-8 fill-mode-forwards",
            )}
          >
            <div className="rounded-3xl border border-border bg-background/95 p-3 shadow-[var(--shadow-soft)] backdrop-blur-md">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
              <NavGrid
                items={SECONDARY_NAV}
                pathname={pathname}
                onNavigate={() => setSheetOpen(false)}
              />
            </div>
          </div>
        </div>
      ) : null}

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <ThemePopup open={themePopupOpen} onOpenChange={setThemePopupOpen} />
      <CommunityPopup />
      <GlobalSyncPopups />
      <SplashScreen />
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl font-semibold md:text-3xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
