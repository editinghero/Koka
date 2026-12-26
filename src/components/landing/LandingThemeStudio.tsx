import { useEffect, useRef, useState } from "react";
import { Check, Copy, Moon, RotateCcw, Shuffle, Sun, Wand2 } from "lucide-react";
import { useReveal } from "@/lib/use-reveal";
import { SlidingTabs } from "./SlidingTabs";
import {
  ALL_THEMES,
  DARK_THEMES,
  DEFAULT_CUSTOM_THEME,
  ECLIPSE_PALETTES,
  ECLIPSE_THEME_ID,
  FONT_PRESETS,
  LIGHT_THEMES,
  RADIUS_CHOICES,
  exportCustomThemeJson,
  pickNextTheme,
  type CustomThemeDraft,
  type FontId,
  type ThemeMode,
} from "@/lib/landing-themes";

type LandingThemeStudioProps = {
  themeId: string;
  themeMode: ThemeMode;
  fontId: FontId;
  customTheme: CustomThemeDraft | null;
  onSelectPreset: (id: string, mode: ThemeMode, trigger?: HTMLElement | null) => void;
  onSelectFont: (id: FontId) => void;
  onApplyCustom: (custom: CustomThemeDraft, trigger?: HTMLElement | null) => void;
  onClearCustom: (trigger?: HTMLElement | null) => void;
};

export function LandingThemeStudio({
  themeId,
  themeMode,
  fontId,
  customTheme,
  onSelectPreset,
  onSelectFont,
  onApplyCustom,
  onClearCustom,
}: LandingThemeStudioProps) {
  const { ref, visible } = useReveal<HTMLElement>();
  const [browseMode, setBrowseMode] = useState<ThemeMode>(themeMode);
  const [eclipseDisplayMode, setEclipseDisplayMode] = useState<ThemeMode>(themeMode);
  const [draft, setDraft] = useState<CustomThemeDraft>(
    customTheme ?? DEFAULT_CUSTOM_THEME,
  );
  const [builderOpen, setBuilderOpen] = useState(Boolean(customTheme));
  const [copiedJson, setCopiedJson] = useState(false);
  const switchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setBrowseMode(themeMode);
    setEclipseDisplayMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
      }
    };
  }, []);

  function scheduleThemeSwitch(run: () => void) {
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
    }
    switchTimerRef.current = window.setTimeout(() => {
      switchTimerRef.current = null;
      run();
    }, 300);
  }

  const eclipseActive = !customTheme && themeId === ECLIPSE_THEME_ID;
  const visibleThemes = browseMode === "dark" ? DARK_THEMES : LIGHT_THEMES;

  function handleModeChange(next: ThemeMode, trigger?: HTMLElement | null) {
    setBrowseMode(next);
    if (customTheme) {
      return;
    }
    if (themeId === ECLIPSE_THEME_ID) {
      setEclipseDisplayMode(next);
      scheduleThemeSwitch(() => onSelectPreset(ECLIPSE_THEME_ID, next, trigger));
      return;
    }
    const pool = next === "dark" ? DARK_THEMES : LIGHT_THEMES;
    const fallback = pool[0];
    if (fallback && !pool.some((t) => t.id === themeId)) {
      scheduleThemeSwitch(() => onSelectPreset(fallback.id, next, trigger));
    }
  }

  function handleEclipseSwitch(next: ThemeMode, trigger?: HTMLElement | null) {
    setEclipseDisplayMode(next);
    setBrowseMode(next);
    scheduleThemeSwitch(() => onSelectPreset(ECLIPSE_THEME_ID, next, trigger));
  }

  function handleShuffle(trigger?: HTMLElement | null) {
    const next = pickNextTheme(themeId, themeMode, browseMode);
    onSelectPreset(next.id, next.mode, trigger);
  }

  function updateDraft(patch: Partial<CustomThemeDraft>) {
    const updated = { ...draft, ...patch };
    setDraft(updated);
    onApplyCustom(updated);
  }

  function handleCopyJson() {
    const json = exportCustomThemeJson(draft);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).then(() => {
        setCopiedJson(true);
        window.setTimeout(() => setCopiedJson(false), 1800);
      });
    }
  }

  return (
    <section
      id="themes"
      ref={ref}
      className={`scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24 koka-reveal ${
        visible ? "koka-reveal-in" : ""
      }`}
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-muted-foreground">Appearance</p>
          <h2
            className="font-display mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
            style={{ textWrap: "balance" }}
          >
            {ALL_THEMES.length + 2} built-in themes and a custom builder
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Switch between dark and light palettes, try Eclipse in Graphite or Pearl, or make your own four-color theme with adjustable corner radius.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SlidingTabs
            compact
            ariaLabel="Theme mode"
            activeId={browseMode}
            onSelect={(next, trigger) => handleModeChange(next, trigger)}
            items={[
              { id: "dark", label: `Dark (${DARK_THEMES.length})`, icon: Moon },
              { id: "light", label: `Light (${LIGHT_THEMES.length})`, icon: Sun },
            ]}
            buttonClassName="h-9 px-4"
          />

          <button
            type="button"
            onClick={(e) => handleShuffle(e.currentTarget)}
            className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-4 text-xs font-semibold text-foreground transition-[transform,border-color,background-color] duration-150 hover:border-primary/60 hover:bg-secondary active:scale-[0.97]"
          >
            <Shuffle className="h-3.5 w-3.5 text-primary" />
            <span>Next theme</span>
          </button>
        </div>
      </div>

      <div
        className={`glass-card koka-surface-radius mt-8 flex flex-col justify-between gap-5 border p-5 sm:flex-row sm:items-center sm:p-6 ${
          eclipseActive ? "border-primary ring-1 ring-primary/50" : "border-border"
        }`}
      >
        <div className="flex items-start gap-4">
          <span className="ec-mark mt-0.5 h-11 w-11 shrink-0" aria-hidden="true" />
          <div>
            <h3 className="font-display text-xl font-semibold text-foreground">
              Eclipse — Graphite &amp; Pearl
            </h3>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Warm graphite for night reading and soft pearl for daylight, with its own smooth reveal animation when you switch.
            </p>
          </div>
        </div>

        <SlidingTabs
          compact
          ariaLabel="Eclipse palette"
          activeId={eclipseActive ? eclipseDisplayMode : ""}
          onSelect={(mode, trigger) => handleEclipseSwitch(mode, trigger)}
          items={[
            {
              id: "dark",
              label: "Graphite",
              swatch: ECLIPSE_PALETTES.dark.swatch[2],
              swatchRingClassName: "ring-black/30",
            },
            {
              id: "light",
              label: "Pearl",
              swatch: ECLIPSE_PALETTES.light.swatch[0],
              swatchRingClassName: "ring-black/25",
            },
          ]}
          className="shrink-0 bg-background"
          buttonClassName="h-9 px-4"
        />
      </div>

      <div key={browseMode} className="koka-tab-in mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {visibleThemes.map((preset) => {
          const active = !customTheme && themeId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={(e) => onSelectPreset(preset.id, preset.mode, e.currentTarget)}
              aria-pressed={active}
              className={`koka-surface-radius koka-card-hover group flex flex-col justify-between border p-4 text-left active:scale-[0.98] ${
                active
                  ? "border-primary bg-surface-2/80 ring-1 ring-primary"
                  : "border-border bg-surface"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  {preset.swatch.map((color) => (
                    <span
                      key={color}
                      className="h-4 w-4 rounded-full ring-1 ring-foreground/20"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
                {active ? (
                  <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                ) : null}
              </div>

              <div className="mt-4">
                <p className="font-display text-sm font-semibold text-foreground">
                  {preset.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{preset.hint}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="glass-card koka-surface-radius mt-6 border border-border p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-foreground sm:text-lg">
                Custom theme builder
              </h3>
            </div>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Pick four colors and a corner radius to restyle the entire app locally, or export as JSON.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                if (!builderOpen) {
                  setBuilderOpen(true);
                  onApplyCustom(draft, e.currentTarget);
                } else {
                  setBuilderOpen(false);
                }
              }}
              className={`h-9 rounded-full border px-4 text-xs font-semibold transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98] ${
                builderOpen || customTheme
                  ? "koka-active-toggle"
                  : "border-border bg-background text-foreground hover:border-primary"
              }`}
            >
              {builderOpen ? "Hide builder" : "Create custom theme"}
            </button>
            {customTheme ? (
              <button
                type="button"
                onClick={(e) => {
                  onClearCustom(e.currentTarget);
                  setBuilderOpen(false);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-secondary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            ) : null}
          </div>
        </div>

        {builderOpen ? (
          <div className="koka-tab-in mt-5 space-y-5 border-t border-border pt-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {(
                [
                  { key: "bg", label: "Background" },
                  { key: "surface", label: "Card surface" },
                  { key: "text", label: "Text" },
                  { key: "primary", label: "Accent" },
                ] as const
              ).map((field) => (
                <label
                  key={field.key}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-background/80 px-3 py-2.5 text-xs transition-colors hover:border-primary/50"
                >
                  <span>
                    <span className="block font-semibold text-foreground">{field.label}</span>
                    <span className="mt-0.5 block font-mono text-[11px] uppercase text-muted-foreground">
                      {draft[field.key]}
                    </span>
                  </span>
                  <input
                    type="color"
                    value={draft[field.key]}
                    onChange={(e) => updateDraft({ [field.key]: e.target.value })}
                    aria-label={`Choose ${field.label} color`}
                    className="h-8 w-8 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <SlidingTabs
                  compact
                  ariaLabel="Custom theme mode"
                  activeId={draft.mode}
                  onSelect={(m, trigger) => {
                    const updated = { ...draft, mode: m };
                    setDraft(updated);
                    scheduleThemeSwitch(() => onApplyCustom(updated, trigger));
                  }}
                  items={[
                    { id: "dark", label: "Dark" },
                    { id: "light", label: "Light" },
                  ]}
                  className="bg-background"
                  buttonClassName="h-7 px-3"
                />

                <SlidingTabs
                  compact
                  ariaLabel="Corner radius"
                  activeId={String(draft.radius)}
                  onSelect={(val) => updateDraft({ radius: Number(val) })}
                  items={RADIUS_CHOICES.map((c) => ({
                    id: String(c.value),
                    label: c.label,
                  }))}
                  className="bg-background"
                  buttonClassName="h-7 px-3"
                />
              </div>

              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedJson ? "Copied JSON" : "Copy theme JSON"}</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-10 border-t border-border pt-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Typography pairing
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Only the selected typeface downloads and stays cached in local storage.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
            {FONT_PRESETS.map((preset) => {
              const active = fontId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectFont(preset.id)}
                  aria-pressed={active}
                  style={{ fontFamily: preset.fontStack }}
                  className={`koka-surface-radius koka-card-hover flex min-h-11 flex-col justify-center border px-4 py-2 text-left active:scale-[0.98] ${
                    active
                      ? "border-primary bg-surface-2/80 text-foreground ring-1 ring-primary"
                      : "border-border bg-surface text-foreground"
                  }`}
                >
                  <span className="whitespace-nowrap text-sm font-semibold">
                    {preset.label}
                  </span>
                  <span className="whitespace-nowrap text-[11px] text-muted-foreground">
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
