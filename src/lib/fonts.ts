import type { FontOption } from "./types";

export type FontPreset = {
  id: FontOption;
  label: string;
  description: string;
  fontStack: string;
};

type FontSheet = {
  key: string;
  url: string;
  fallbackUrl?: string;
};

export const FONT_CSS_CACHE_PREFIX = "koka:font-css:";

export const DEFAULT_FONT_STYLESHEET_URL =
  "https://fonts.googleapis.com/css2?family=Manrope:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&family=Sora:ital,wght@0,500;0,600;0,700;1,500;1,600;1,700&display=swap";

export const FONT_OPTIONS: FontPreset[] = [
  {
    id: "default",
    label: "Default",
    description: "Sora / Manrope",
    fontStack: '"Sora", "Manrope", sans-serif',
  },
  {
    id: "satoshi",
    label: "Satoshi",
    description: "Satoshi + Inter",
    fontStack: '"Satoshi", "Inter", sans-serif',
  },
  {
    id: "baloo2",
    label: "Baloo 2",
    description: "Baloo 2",
    fontStack: '"Baloo 2", cursive, sans-serif',
  },
  {
    id: "outfit",
    label: "Outfit",
    description: "Outfit",
    fontStack: '"Outfit", sans-serif',
  },
  {
    id: "spacegrotesk",
    label: "Space Grotesk",
    description: "Techy geometric",
    fontStack: '"Space Grotesk", "Inter", sans-serif',
  },
  {
    id: "nunito",
    label: "Nunito",
    description: "Soft & rounded",
    fontStack: '"Nunito", "Inter", sans-serif',
  },
  {
    id: "agravepro",
    label: "Agrave Pro",
    description: "Hand-drawn & condensed",
    fontStack: '"Agrave Pro", "Inter", sans-serif',
  },
  {
    id: "playfair",
    label: "Playfair Display",
    description: "Elegant serif",
    fontStack: '"Playfair Display", Georgia, serif',
  },
];

const FONT_SHEETS: Record<Exclude<FontOption, "default">, FontSheet[]> = {
  satoshi: [
    {
      key: "satoshi",
      url: "https://api.fontshare.com/v2/css?f[]=satoshi@500,700&display=swap",
    },
    {
      key: "inter",
      url: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
    },
  ],
  baloo2: [
    {
      key: "baloo2",
      url: "https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700&display=swap",
    },
  ],
  outfit: [
    {
      key: "outfit",
      url: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap",
    },
  ],
  spacegrotesk: [
    {
      key: "spacegrotesk",
      url: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap",
    },
  ],
  nunito: [
    {
      key: "nunito",
      url: "https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800&display=swap",
    },
  ],
  agravepro: [
    {
      key: "agravepro",
      url: "https://fonts.googleapis.com/css2?family=Agrave+Pro:wght@300;400;700&display=swap",
      fallbackUrl: "https://fonts.googleapis.com/css2?family=Agrave+Pro&display=swap",
    },
  ],
  playfair: [
    {
      key: "playfair",
      url: "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700;800&display=swap",
    },
  ],
};

const THEME_FONT_SHEETS: Record<string, FontSheet[]> = {
  velvet: [
    {
      key: "theme-velvet",
      url: "https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Cormorant+Garamond:wght@600;700&display=swap",
    },
  ],
  noir: [
    {
      key: "theme-noir",
      url: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;500;700;800&display=swap",
    },
  ],
  wisteria: [
    {
      key: "theme-wisteria",
      url: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500..700&display=swap",
    },
  ],
  abyss: [
    {
      key: "theme-abyss",
      url: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Instrument+Serif&display=swap",
    },
  ],
  vice: [
    {
      key: "theme-vice",
      url: "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap",
    },
  ],
  pastel: [
    {
      key: "theme-pastel",
      url: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
    },
  ],
  kyoto: [
    {
      key: "theme-kyoto",
      url: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Newsreader:ital,opsz,wght@0,6..72,500..700;1,6..72,400..600&display=swap",
    },
  ],
  cybermatcha: [
    {
      key: "theme-cybermatcha",
      url: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Syne:wght@700;800&display=swap",
    },
  ],
  espresso: [
    {
      key: "theme-espresso",
      url: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500..700&display=swap",
    },
  ],
};

export const FONT_CACHE_KEYS: Record<string, string[]> = Object.fromEntries(
  Object.entries(FONT_SHEETS).map(([id, sheets]) => [id, sheets.map((s) => s.key)]),
);

export const THEME_FONT_CACHE_KEYS: Record<string, string[]> = Object.fromEntries(
  Object.entries(THEME_FONT_SHEETS).map(([id, sheets]) => [id, sheets.map((s) => s.key)]),
);

const inflight = new Map<string, Promise<void>>();

function readCachedCss(key: string): string | null {
  try {
    const css = window.localStorage.getItem(FONT_CSS_CACHE_PREFIX + key);
    return css && css.includes("@font-face") ? css : null;
  } catch {
    return null;
  }
}

function writeCachedCss(key: string, css: string) {
  try {
    window.localStorage.setItem(FONT_CSS_CACHE_PREFIX + key, css);
  } catch {
    void 0;
  }
}

function warmFontFaces(css: string) {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const families = new Set<string>();
  const re = /font-family\s*:\s*['"]?([^'";,]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(css)) !== null) {
    const family = match[1]?.trim();
    if (family) families.add(family);
  }
  families.forEach((family) => {
    void document.fonts.load(`400 16px "${family}"`).catch(() => undefined);
    void document.fonts.load(`600 16px "${family}"`).catch(() => undefined);
  });
}

function injectInlineStyle(key: string, css: string) {
  const id = `koka-font-css-${key}`;
  if (document.getElementById(id)) return;
  const style = document.createElement("style");
  style.id = id;
  style.textContent = css;
  document.head.appendChild(style);
  warmFontFaces(css);
}

function injectFontLink(id: string, href: string, fallbackHref?: string) {
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = href;
  if (fallbackHref) {
    link.onerror = () => {
      link.onerror = null;
      link.href = fallbackHref;
    };
  }
  document.head.appendChild(link);
}

function loadCachedSheet(sheet: FontSheet) {
  if (typeof document === "undefined") return;
  const styleId = `koka-font-css-${sheet.key}`;
  const linkId = `font-link-${sheet.key}`;
  if (document.getElementById(styleId) || document.getElementById(linkId)) return;

  const cached = readCachedCss(sheet.key);
  if (cached) {
    injectInlineStyle(sheet.key, cached);
    return;
  }

  if (inflight.has(sheet.key)) return;

  const promise = (async () => {
    try {
      let res = await fetch(sheet.url, { mode: "cors" });
      if (!res.ok && sheet.fallbackUrl) {
        res = await fetch(sheet.fallbackUrl, { mode: "cors" });
      }
      if (!res.ok) {
        injectFontLink(linkId, sheet.url, sheet.fallbackUrl);
        return;
      }
      const css = await res.text();
      if (css && css.includes("@font-face")) {
        writeCachedCss(sheet.key, css);
        injectInlineStyle(sheet.key, css);
      } else {
        injectFontLink(linkId, sheet.url, sheet.fallbackUrl);
      }
    } catch {
      injectFontLink(linkId, sheet.url, sheet.fallbackUrl);
    } finally {
      inflight.delete(sheet.key);
    }
  })();

  inflight.set(sheet.key, promise);
}

export function loadFontAssets(font: FontOption) {
  if (typeof document === "undefined" || font === "default") return;
  const sheets = FONT_SHEETS[font];
  if (!sheets) return;
  sheets.forEach((sheet) => loadCachedSheet(sheet));
}

export function preloadActiveFonts(
  font?: FontOption | null,
  themeId?: string | null,
) {
  if (typeof document === "undefined") return;
  let forceFont = false;
  try {
    forceFont = window.localStorage.getItem("koka:font-force") === "1";
  } catch {
    forceFont = false;
  }
  if (font && font !== "default") {
    loadFontAssets(font);
  }
  if (themeId && !(forceFont && font && font !== "default")) {
    const themeSheets = THEME_FONT_SHEETS[themeId];
    if (themeSheets) {
      themeSheets.forEach((sheet) => loadCachedSheet(sheet));
    }
  }
}
