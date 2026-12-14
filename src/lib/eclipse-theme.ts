import { flushSync } from "react-dom";
import type { Settings } from "./types";

export const ECLIPSE_THEME_ID = "eclipse";
export const ECLIPSE_DARK_BG = "#0e0e0f";
export const ECLIPSE_LIGHT_BG = "#f4f1ec";

const PREV_REGULAR_KEY = "koka:prev-regular-themes";

export type EclipsePalette = {
  id: typeof ECLIPSE_THEME_ID;
  mode: "dark" | "light";
  label: string;
  bg: string;
  panel: string;
  raised: string;
  accent: string;
  swatch: [string, string, string];
};

export const ECLIPSE_PALETTES: Record<"dark" | "light", EclipsePalette> = {
  dark: {
    id: ECLIPSE_THEME_ID,
    mode: "dark",
    label: "Eclipse Graphite",
    bg: ECLIPSE_DARK_BG,
    panel: "#1b1a1b",
    raised: "#2b2929",
    accent: "#ecc99c",
    swatch: [ECLIPSE_DARK_BG, "#1b1a1b", "#ecc99c"],
  },
  light: {
    id: ECLIPSE_THEME_ID,
    mode: "light",
    label: "Eclipse Pearl",
    bg: ECLIPSE_LIGHT_BG,
    panel: "#faf8f5",
    raised: "#e6e1d9",
    accent: "#80531e",
    swatch: [ECLIPSE_LIGHT_BG, "#faf8f5", "#80531e"],
  },
};

export function isEclipsePreset(preset: string | undefined): boolean {
  return preset === ECLIPSE_THEME_ID;
}

export function isEclipseActive(
  settings: Pick<Settings, "theme" | "darkTheme" | "lightTheme">,
  customThemeActive = false,
): boolean {
  if (customThemeActive) return false;
  const activePreset =
    settings.theme === "dark" ? settings.darkTheme : settings.lightTheme;
  return isEclipsePreset(activePreset);
}

export function getEclipseThemeColor(dark: boolean): string {
  return dark ? ECLIPSE_DARK_BG : ECLIPSE_LIGHT_BG;
}

export function buildEclipseActivationPatch(
  settings: Pick<Settings, "theme" | "darkTheme" | "lightTheme">,
  targetMode?: "dark" | "light",
): Partial<Settings> {
  rememberRegularThemes(settings);
  const mode = targetMode ?? settings.theme;
  return {
    theme: mode,
    darkTheme: ECLIPSE_THEME_ID,
    lightTheme: ECLIPSE_THEME_ID,
  };
}

export function buildRegularThemePatch(
  mode: "dark" | "light",
  presetId: string,
  current: Pick<Settings, "darkTheme" | "lightTheme">,
  fallbackRegular?: { lightTheme?: string; darkTheme?: string },
): Partial<Settings> {
  const saved = fallbackRegular ?? readRegularThemes();
  const patch: Partial<Settings> = { theme: mode };
  if (mode === "light") {
    patch.lightTheme = presetId;
    if (isEclipsePreset(current.darkTheme)) {
      patch.darkTheme =
        saved.darkTheme && !isEclipsePreset(saved.darkTheme)
          ? saved.darkTheme
          : "umi";
    }
  } else {
    patch.darkTheme = presetId;
    if (isEclipsePreset(current.lightTheme)) {
      patch.lightTheme =
        saved.lightTheme && !isEclipsePreset(saved.lightTheme)
          ? saved.lightTheme
          : "paper";
    }
  }
  return patch;
}

export function rememberRegularThemes(
  settings: Pick<Settings, "darkTheme" | "lightTheme">,
): void {
  if (typeof window === "undefined") return;
  try {
    const prev = readRegularThemes();
    const next = {
      lightTheme: !isEclipsePreset(settings.lightTheme)
        ? settings.lightTheme
        : prev.lightTheme ?? "paper",
      darkTheme: !isEclipsePreset(settings.darkTheme)
        ? settings.darkTheme
        : prev.darkTheme ?? "umi",
    };
    window.localStorage.setItem(PREV_REGULAR_KEY, JSON.stringify(next));
  } catch {
    return;
  }
}

export function readRegularThemes(): {
  lightTheme?: string;
  darkTheme?: string;
} {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PREV_REGULAR_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      lightTheme?: unknown;
      darkTheme?: unknown;
    };
    return {
      ...(typeof parsed.lightTheme === "string"
        ? { lightTheme: parsed.lightTheme }
        : {}),
      ...(typeof parsed.darkTheme === "string"
        ? { darkTheme: parsed.darkTheme }
        : {}),
    };
  } catch {
    return {};
  }
}

export function syncEclipseDocumentAttributes(
  active: boolean,
  dark: boolean,
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const mode = dark ? "dark" : "light";
  root.dataset["ecTheme"] = mode;
  if (active) {
    root.dataset["eclipse"] = "true";
  } else {
    delete root.dataset["eclipse"];
  }
  document.dispatchEvent(
    new CustomEvent("ec-theme", { detail: { theme: mode } }),
  );
}

let activeTransition: { skipTransition: () => void; finished: Promise<void> } | null =
  null;

export function runEclipseRevealTransition(
  commit: () => void,
  trigger?: HTMLElement | null,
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
  activeTransition?.skipTransition();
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
  root.dataset["ecShifting"] = trigger?.matches("ec-theme-switch")
    ? "glass"
    : "quick";
  const prev = document.querySelector("[data-ec-origin]");
  prev?.removeAttribute("data-ec-origin");
  trigger?.setAttribute("data-ec-origin", "");
  const current = doc.startViewTransition(() => {
    try {
      flushSync(() => {
        commit();
      });
    } catch {
      commit();
    }
  });
  activeTransition = current;
  current.ready.catch(() => undefined);
  current.finished.finally(() => {
    if (activeTransition !== current) return;
    activeTransition = null;
    trigger?.removeAttribute("data-ec-origin");
    delete root.dataset["ecShifting"];
    root.style.removeProperty("--ec-origin");
    root.style.removeProperty("--ec-reach");
  });
}
