import { flushSync } from "react-dom";

export type ThemeMode = "dark" | "light";

export type FontId = "default" | "outfit" | "bricolage" | "fraunces" | "playfair";

export type ThemePreset = {
  id: string;
  label: string;
  hint: string;
  mode: ThemeMode;
  swatch: [string, string, string];
  barColor: string;
};

export type CustomThemeDraft = {
  name: string;
  mode: ThemeMode;
  bg: string;
  surface: string;
  text: string;
  primary: string;
  radius: number;
};

export type FontPreset = {
  id: FontId;
  label: string;
  description: string;
  fontStack: string;
  url?: string;
};

export const ECLIPSE_THEME_ID = "eclipse";
export const FONT_CSS_CACHE_PREFIX = "koka:landing:font-css:";

export const RADIUS_CHOICES: { label: string; value: number }[] = [
  { label: "Sharp", value: 0.375 },
  { label: "Soft", value: 0.625 },
  { label: "Round", value: 1.0 },
  { label: "Pill", value: 1.5 },
];

export const ECLIPSE_PALETTES: Record<ThemeMode, ThemePreset> = {
  dark: {
    id: ECLIPSE_THEME_ID,
    label: "Eclipse Graphite",
    hint: "Dark graphite & warm gold",
    mode: "dark",
    swatch: ["#0e0e0f", "#1b1a1b", "#ecc99c"],
    barColor: "#0e0e0f",
  },
  light: {
    id: ECLIPSE_THEME_ID,
    label: "Eclipse Pearl",
    hint: "Warm pearl & bronze",
    mode: "light",
    swatch: ["#f4f1ec", "#fcfaf7", "#80531e"],
    barColor: "#f4f1ec",
  },
};

export const DARK_THEMES: ThemePreset[] = [
  {
    id: "umi",
    label: "Ume",
    hint: "Warm coral rose",
    mode: "dark",
    swatch: ["#191213", "#22191a", "#f0788a"],
    barColor: "#191213",
  },
  {
    id: "budou",
    label: "Budou",
    hint: "Muted plum violet",
    mode: "dark",
    swatch: ["#141019", "#1c1723", "#b58ce0"],
    barColor: "#141019",
  },
  {
    id: "koka",
    label: "Coral",
    hint: "Neutral dark & cyan",
    mode: "dark",
    swatch: ["#141414", "#1c1c1c", "#6fd6dc"],
    barColor: "#141414",
  },
  {
    id: "midnight",
    label: "Kintsugi",
    hint: "Ivory gold",
    mode: "dark",
    swatch: ["#141414", "#1e1e1e", "#d6c3a5"],
    barColor: "#141414",
  },
  {
    id: "sumi",
    label: "Mocha",
    hint: "Rich dark coffee mocha",
    mode: "dark",
    swatch: ["#1f150c", "#3e3232", "#a88864"],
    barColor: "#1f150c",
  },
  {
    id: "kurai",
    label: "Kurai",
    hint: "Deep purple-slate",
    mode: "dark",
    swatch: ["#393646", "#4f4557", "#9b8aa0"],
    barColor: "#393646",
  },
  {
    id: "tsuki",
    label: "Tsuki",
    hint: "Charcoal slate & teal",
    mode: "dark",
    swatch: ["#141c2b", "#1a2438", "#4ac8d8"],
    barColor: "#141c2b",
  },
  {
    id: "mono",
    label: "Mono",
    hint: "Pure black & white",
    mode: "dark",
    swatch: ["#121212", "#1a1a1a", "#eeeeee"],
    barColor: "#121212",
  },
  {
    id: "mori",
    label: "Mori",
    hint: "Forest green shadow",
    mode: "dark",
    swatch: ["#101613", "#18201c", "#68c99a"],
    barColor: "#101613",
  },
  {
    id: "noir",
    label: "Noir",
    hint: "Cinema black & rose",
    mode: "dark",
    swatch: ["#0e0c0d", "#161415", "#ff507b"],
    barColor: "#0e0c0d",
  },
  {
    id: "wisteria",
    label: "Wisteria",
    hint: "Indigo & golden cream",
    mode: "dark",
    swatch: ["#121128", "#1a1936", "#ebd9b4"],
    barColor: "#121128",
  },
  {
    id: "abyss",
    label: "Abyss Coral",
    hint: "Deep teal & coral",
    mode: "dark",
    swatch: ["#0a1a1f", "#10252b", "#ff8a6b"],
    barColor: "#0a1a1f",
  },
  {
    id: "vice",
    label: "Vice City",
    hint: "Indigo night & pink",
    mode: "dark",
    swatch: ["#1c1c34", "#29294a", "#ffb2c6"],
    barColor: "#1c1c34",
  },
  {
    id: "cybermatcha",
    label: "Cyber Matcha",
    hint: "Obsidian & matcha",
    mode: "dark",
    swatch: ["#0b0e0c", "#131916", "#3ce68a"],
    barColor: "#0b0e0c",
  },
  {
    id: "espresso",
    label: "Espresso",
    hint: "Dark roast & copper",
    mode: "dark",
    swatch: ["#13100e", "#1c1714", "#e58553"],
    barColor: "#13100e",
  },
  {
    id: "velvet",
    label: "Velvet",
    hint: "Charcoal & warm amber",
    mode: "dark",
    swatch: ["#212121", "#2b2b2b", "#e3bd85"],
    barColor: "#212121",
  },
];

export const LIGHT_THEMES: ThemePreset[] = [
  {
    id: "paper",
    label: "Paper",
    hint: "Warm neutral default",
    mode: "light",
    swatch: ["#faf9f6", "#fefefe", "#2b7f8e"],
    barColor: "#faf9f6",
  },
  {
    id: "sakura",
    label: "Sakura",
    hint: "Soft blossom pink",
    mode: "light",
    swatch: ["#fdf5f6", "#fef8f9", "#c85b6d"],
    barColor: "#fdf5f6",
  },
  {
    id: "natsu",
    label: "Natsu",
    hint: "Sun-warmed amber gold",
    mode: "light",
    swatch: ["#fdf8ee", "#fdfaf2", "#c08a45"],
    barColor: "#fdf8ee",
  },
  {
    id: "momiji",
    label: "Momiji",
    hint: "Amber maple leaves",
    mode: "light",
    swatch: ["#f7ece0", "#fdf8f2", "#a66228"],
    barColor: "#f7ece0",
  },
  {
    id: "yuki",
    label: "Yuki",
    hint: "Cool pale frost",
    mode: "light",
    swatch: ["#f5f7fa", "#f9fafe", "#4060a0"],
    barColor: "#f5f7fa",
  },
  {
    id: "matcha",
    label: "Matcha",
    hint: "Soft green tea",
    mode: "light",
    swatch: ["#f4f8f2", "#f9fdf8", "#3a7a52"],
    barColor: "#f4f8f2",
  },
  {
    id: "haze",
    label: "Haze",
    hint: "Lavender & slate mist",
    mode: "light",
    swatch: ["#f2eae0", "#f2edf8", "#7d88a8"],
    barColor: "#f2eae0",
  },
  {
    id: "bara",
    label: "Bara",
    hint: "Coral rose blush",
    mode: "light",
    swatch: ["#f9eceb", "#fef6f6", "#a86b92"],
    barColor: "#f9eceb",
  },
  {
    id: "kyoto",
    label: "Kyoto Paper",
    hint: "Washi & persimmon",
    mode: "light",
    swatch: ["#f8f7f4", "#fdfcfa", "#b83b24"],
    barColor: "#f8f7f4",
  },
  {
    id: "suna",
    label: "Suna",
    hint: "Warm sand & biscuit",
    mode: "light",
    swatch: ["#f9f8f6", "#f3ede6", "#8d5c33"],
    barColor: "#f9f8f6",
  },
];

export const ALL_THEMES: ThemePreset[] = [...DARK_THEMES, ...LIGHT_THEMES];

export const DEFAULT_CUSTOM_THEME: CustomThemeDraft = {
  name: "Midnight Harbor",
  mode: "dark",
  bg: "#101824",
  surface: "#182334",
  text: "#f1f5f9",
  primary: "#58b8c9",
  radius: 1.0,
};

export const FONT_PRESETS: FontPreset[] = [
  {
    id: "default",
    label: "Default",
    description: "Sora & Manrope",
    fontStack: '"Sora", "Manrope", sans-serif',
  },
  {
    id: "outfit",
    label: "Outfit",
    description: "Clean geometric",
    fontStack: '"Outfit", sans-serif',
    url: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap",
  },
  {
    id: "bricolage",
    label: "Bricolage",
    description: "Warm grotesque",
    fontStack: '"Bricolage Grotesque", sans-serif',
    url: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;500;600;700&display=swap",
  },
  {
    id: "fraunces",
    label: "Fraunces",
    description: "Editorial serif",
    fontStack: '"Fraunces", Georgia, serif',
    url: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500..700&display=swap",
  },
  {
    id: "playfair",
    label: "Playfair",
    description: "Classic serif",
    fontStack: '"Playfair Display", Georgia, serif',
    url: "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&display=swap",
  },
];

const CUSTOM_VARS = [
  "--background",
  "--surface",
  "--surface-2",
  "--card",
  "--foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--border",
  "--radius",
] as const;

export function findThemeById(id: string, mode: ThemeMode = "dark"): ThemePreset {
  if (id === ECLIPSE_THEME_ID) {
    return ECLIPSE_PALETTES[mode];
  }
  const matched = ALL_THEMES.find((t) => t.id === id);
  if (matched) return matched;
  return mode === "dark"
    ? (DARK_THEMES.find((t) => t.id === "umi") ?? DARK_THEMES[0]!)
    : (LIGHT_THEMES.find((t) => t.id === "paper") ?? LIGHT_THEMES[0]!);
}

export function pickNextTheme(
  currentId: string,
  currentMode: ThemeMode,
  poolMode?: ThemeMode,
): { id: string; mode: ThemeMode } {
  const fullDark: { id: string; mode: ThemeMode }[] = [
    { id: ECLIPSE_THEME_ID, mode: "dark" },
    ...DARK_THEMES.map((t) => ({ id: t.id, mode: "dark" as const })),
  ];
  const fullLight: { id: string; mode: ThemeMode }[] = [
    { id: ECLIPSE_THEME_ID, mode: "light" },
    ...LIGHT_THEMES.map((t) => ({ id: t.id, mode: "light" as const })),
  ];
  const pool =
    poolMode === "dark"
      ? fullDark
      : poolMode === "light"
        ? fullLight
        : [...fullDark, ...fullLight];
  const idx = pool.findIndex((p) => p.id === currentId && p.mode === currentMode);
  return pool[(idx + 1) % pool.length]!;
}

function contrastText(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#111111";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.56 ? "#141414" : "#f8fafc";
}

export function clearCustomThemeVars() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const v of CUSTOM_VARS) {
    root.style.removeProperty(v);
  }
}

export function applyCustomThemeVars(custom: CustomThemeDraft) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", custom.mode === "dark");
  root.dataset["theme"] = "custom";
  root.dataset["ecTheme"] = custom.mode;
  delete root.dataset["eclipse"];
  root.style.setProperty("--background", custom.bg);
  root.style.setProperty("--surface", custom.surface);
  root.style.setProperty(
    "--surface-2",
    custom.mode === "dark"
      ? `color-mix(in srgb, ${custom.surface} 82%, #ffffff)`
      : `color-mix(in srgb, ${custom.surface} 88%, #000000)`,
  );
  root.style.setProperty("--card", custom.surface);
  root.style.setProperty("--foreground", custom.text);
  root.style.setProperty("--primary", custom.primary);
  root.style.setProperty("--primary-foreground", contrastText(custom.primary));
  root.style.setProperty(
    "--secondary",
    `color-mix(in srgb, ${custom.surface} 86%, ${custom.text})`,
  );
  root.style.setProperty("--secondary-foreground", custom.text);
  root.style.setProperty(
    "--muted",
    `color-mix(in srgb, ${custom.bg} 88%, ${custom.text})`,
  );
  root.style.setProperty(
    "--muted-foreground",
    `color-mix(in srgb, ${custom.text} 68%, ${custom.bg})`,
  );
  root.style.setProperty(
    "--border",
    `color-mix(in srgb, ${custom.text} 16%, transparent)`,
  );
  root.style.setProperty("--radius", `${custom.radius}rem`);

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = custom.bg;
  }
}

export function applyThemeAttributes(
  themeId: string,
  mode: ThemeMode,
  fontId: FontId,
  customTheme?: CustomThemeDraft | null,
) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset["font"] = fontId;
  document.getElementById("koka-custom-theme")?.remove();

  if (customTheme) {
    applyCustomThemeVars(customTheme);
    return;
  }

  clearCustomThemeVars();
  const theme = findThemeById(themeId, mode);
  root.classList.toggle("dark", theme.mode === "dark");
  root.dataset["theme"] = theme.id;
  root.dataset["ecTheme"] = theme.mode;
  if (theme.id === ECLIPSE_THEME_ID) {
    root.dataset["eclipse"] = "true";
  } else {
    delete root.dataset["eclipse"];
  }

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme.barColor;
  }
}

export function exportCustomThemeJson(custom: CustomThemeDraft): string {
  return JSON.stringify(custom, null, 2);
}

let activeThemeTransition: { skipTransition: () => void; finished: Promise<void> } | null =
  null;

export function runThemeRevealTransition(
  commit: () => void,
  trigger?: HTMLElement | null,
  variant: "quick" | "glass" = "quick",
): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    commit();
    return;
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      skipTransition: () => void;
      ready: Promise<void>;
      finished: Promise<void>;
    };
  };
  if (reduced || document.hidden || !doc.startViewTransition) {
    commit();
    return;
  }
  activeThemeTransition?.skipTransition();
  const root = document.documentElement;
  const box = trigger?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
  const y = box ? box.top + box.height / 2 : window.innerHeight / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  root.style.setProperty("--ec-origin", `${x}px ${y}px`);
  root.style.setProperty("--ec-reach", `${Math.ceil(radius)}px`);
  root.dataset["ecShifting"] = variant;
  const prev = document.querySelector("[data-ec-origin]");
  prev?.removeAttribute("data-ec-origin");
  const hasOwnVtName = Boolean(trigger?.style.viewTransitionName);
  if (trigger && !hasOwnVtName) {
    trigger.setAttribute("data-ec-origin", "");
  }
  const current = doc.startViewTransition(() => {
    try {
      flushSync(() => {
        commit();
      });
    } catch {
      commit();
    }
  });
  activeThemeTransition = current;
  current.ready.catch(() => undefined);
  current.finished.finally(() => {
    if (activeThemeTransition !== current) return;
    activeThemeTransition = null;
    trigger?.removeAttribute("data-ec-origin");
    delete root.dataset["ecShifting"];
    root.style.removeProperty("--ec-origin");
    root.style.removeProperty("--ec-reach");
  });
}

export function loadFontWithCache(fontId: FontId) {
  if (typeof document === "undefined" || fontId === "default") return;
  const preset = FONT_PRESETS.find((f) => f.id === fontId);
  if (!preset?.url) return;

  const styleId = `koka-font-${fontId}`;
  if (document.getElementById(styleId)) return;

  try {
    const cached = window.localStorage.getItem(FONT_CSS_CACHE_PREFIX + fontId);
    if (cached && cached.includes("@font-face")) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = cached;
      document.head.appendChild(style);
      return;
    }
  } catch {
    void 0;
  }

  void fetch(preset.url, { mode: "cors" })
    .then((res) => (res.ok ? res.text() : ""))
    .then((css) => {
      if (!css || !css.includes("@font-face")) {
        const link = document.createElement("link");
        link.id = styleId;
        link.rel = "stylesheet";
        link.href = preset.url!;
        document.head.appendChild(link);
        return;
      }
      try {
        window.localStorage.setItem(FONT_CSS_CACHE_PREFIX + fontId, css);
      } catch {
        void 0;
      }
      if (!document.getElementById(styleId)) {
        const style = document.createElement("style");
        style.id = styleId;
        style.textContent = css;
        document.head.appendChild(style);
      }
    })
    .catch(() => {
      if (!document.getElementById(styleId)) {
        const link = document.createElement("link");
        link.id = styleId;
        link.rel = "stylesheet";
        link.href = preset.url!;
        document.head.appendChild(link);
      }
    });
}
