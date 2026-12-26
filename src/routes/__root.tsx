import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useNavigate,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AppShell } from "@/components/AppShell";
import { AuthScreen } from "@/components/AuthScreen";
import { PinLock } from "@/components/PinLock";
import { SplashScreen } from "@/components/SplashScreen";
import {
  DEFAULT_FONT_STYLESHEET_URL,
  FONT_CACHE_KEYS,
  THEME_FONT_CACHE_KEYS,
} from "@/lib/fonts";
import { ALL_THEMES } from "@/lib/themes";
import {
  applyThemeFromSettings,
  boot,
  clearCache,
  useSession,
} from "@/lib/store";
import { clearPin, isLocked } from "@/lib/pin";
import { signOut } from "@/lib/auth.functions";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { initTapLock } from "@/lib/tap-lock";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          Page not found
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {isOffline ? "You are offline" : "This page didn't load"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isOffline
            ? "Showing cached content. You can continue accessing your library and saved notes."
            : "Something went wrong on our end. You can try refreshing or head back home."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: "Koka — All-in-one Anime Dashboard" },
        {
          name: "description",
          content:
            "A calm, all-in-one anime workspace: AniList & MAL import, seasonal charts, AI news and markdown notes.",
        },
        { name: "author", content: "Koka" },
        { name: "theme-color", content: "#191213" },
        { property: "og:title", content: "Koka — Anime Dashboard" },
        {
          property: "og:description",
          content:
            "Track, plan and analyse anime with AI news digests and markdown notes.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [
        {
          rel: "stylesheet",
          href: appCss,
        },
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
        {
          rel: "icon",
          type: "image/png",
          sizes: "96x96",
          href: "/favicon96.png",
        },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "dns-prefetch", href: "https://s4.anilist.co" },
        {
          rel: "preconnect",
          href: "https://s4.anilist.co",
          crossOrigin: "anonymous",
        },
        { rel: "dns-prefetch", href: "https://graphql.anilist.co" },
        {
          rel: "preconnect",
          href: "https://graphql.anilist.co",
          crossOrigin: "anonymous",
        },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossOrigin: "anonymous",
        },
        {
          rel: "stylesheet",
          href: DEFAULT_FONT_STYLESHEET_URL,
        },
      ],
    }),
    shellComponent: RootShell,
    component: RootComponent,
    notFoundComponent: NotFoundComponent,
    errorComponent: ErrorComponent,
  },
);

/** Theme id → page background, so the boot script can set the browser bar colour before React loads. */
const THEME_COLORS_JSON = JSON.stringify(
  Object.fromEntries(ALL_THEMES.map((t) => [t.id, t.swatch[0]])),
);
const FONT_CACHE_MAP_JSON = JSON.stringify(FONT_CACHE_KEYS);
const THEME_FONT_CACHE_MAP_JSON = JSON.stringify(THEME_FONT_CACHE_KEYS);

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(localStorage.getItem("koka:font-force")==="1")document.documentElement.setAttribute("data-font-force","true")}catch(e){}',
          }}
        />
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `var THEME_COLORS=${THEME_COLORS_JSON};var FONT_CACHE_MAP=${FONT_CACHE_MAP_JSON};var THEME_FONT_MAP=${THEME_FONT_CACHE_MAP_JSON};function injectCachedFont(k){try{var cs=localStorage.getItem("koka:font-css:"+k);if(cs&&cs.indexOf("@font-face")!==-1&&!document.getElementById("koka-font-css-"+k)){var st=document.createElement("style");st.id="koka-font-css-"+k;st.textContent=cs;document.head.appendChild(st);}}catch(e){}}try{var c=localStorage.getItem("koka:cache");var f=localStorage.getItem("koka:font");var ff=localStorage.getItem("koka:font-force")==="1";if(!f&&c){var p0=JSON.parse(c);if(p0&&p0.settings&&p0.settings.font)f=p0.settings.font;}if(f)document.documentElement.setAttribute("data-font",f);if(f&&f!=="default"&&FONT_CACHE_MAP[f]){FONT_CACHE_MAP[f].forEach(injectCachedFont);}if(c){var p=JSON.parse(c);if(p&&p.settings){var dark=p.settings.theme==="dark";var t=dark?(p.settings.darkTheme||"umi"):(p.settings.lightTheme||"paper");document.documentElement.classList.toggle("dark",dark);document.documentElement.setAttribute("data-theme",t);document.documentElement.setAttribute("data-ec-theme",dark?"dark":"light");if(t==="eclipse")document.documentElement.setAttribute("data-eclipse","true");var m=document.querySelector('meta[name="theme-color"]');var k=t==="coral"?"koka":t;if(m){if(t==="eclipse")m.setAttribute("content",dark?"#0e0e0f":"#f4f1ec");else if(THEME_COLORS[k])m.setAttribute("content",THEME_COLORS[k]);}var cc=localStorage.getItem("koka:custom-css:"+(dark?"dark":"light"));if(cc){document.documentElement.setAttribute("data-theme","custom");document.documentElement.removeAttribute("data-eclipse");var ce=document.getElementById("koka-custom-theme")||document.createElement("style");ce.id="koka-custom-theme";ce.textContent=cc;document.head.appendChild(ce);var cb=localStorage.getItem("koka:custom-bg:"+(dark?"dark":"light"));if(m&&cb)m.setAttribute("content",cb);}else if(THEME_FONT_MAP[t]&&!(ff&&f&&f!=="default")){THEME_FONT_MAP[t].forEach(injectCachedFont);}}}}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function NetworkStatusNotifier() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    let refreshTimeout: ReturnType<typeof setTimeout> | undefined;

    const handleOffline = () => {
      if (refreshTimeout) clearTimeout(refreshTimeout);
      toast.error("You are currently offline. Showing cached content.", {
        id: "network-status",
        duration: Infinity,
      });
    };

    const handleOnline = () => {
      toast.success("Back online! Refreshing in 3 seconds...", {
        id: "network-status",
        duration: 3000,
      });
      if (refreshTimeout) clearTimeout(refreshTimeout);
      refreshTimeout = setTimeout(() => {
        window.location.reload();
      }, 3000);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    if (!navigator.onLine) {
      handleOffline();
    }

    return () => {
      if (refreshTimeout) clearTimeout(refreshTimeout);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <NetworkStatusNotifier />
      <AuthGate>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <AppShell>
          <Outlet />
        </AppShell>
      </AuthGate>
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}

function AuthGate({ children }: { children: ReactNode }) {
  const { user, ready, reload } = useSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const [locked, setLocked] = useState(() => isLocked());
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const isLandingRoute = normalizedPath === "/landing";

  useEffect(() => {
    applyThemeFromSettings();
    initTapLock();
    void boot();
  }, []);

  useEffect(() => {
    if (user && isLocked()) setLocked(true);
    const onLock = () => setLocked(true);
    window.addEventListener("koka:lock", onLock);
    return () => window.removeEventListener("koka:lock", onLock);
  }, [user]);

  useEffect(() => {
    if (ready && !user && !isLandingRoute) {
      void navigate({ to: "/landing", replace: true });
    }
  }, [ready, user, isLandingRoute, navigate]);

  if (isLandingRoute) {
    return (
      <>
        <SplashScreen hold={!ready} />
        {ready ? <Outlet /> : null}
      </>
    );
  }

  if (!ready || !user) {
    return (
      <>
        <SplashScreen hold />
      </>
    );
  }

  if (locked) {
    return (
      <>
        <SplashScreen hold={false} />
        <PinLock
          onUnlocked={() => setLocked(false)}
          onLockout={() => {
            clearPin();
            clearCache();
            void signOut()
              .catch(() => undefined)
              .then(() => {
                setLocked(false);
                void reload();
              });
          }}
        />
      </>
    );
  }

  return <>{children}</>;
}
