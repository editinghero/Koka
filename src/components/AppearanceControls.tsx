import { CustomThemeSection } from "@/components/CustomThemeSection";
import { EclipseThemeCard } from "@/components/EclipseThemeCard";
import { ThemeShuffleControls } from "@/components/ThemeShuffleControls";
import { setActiveCustomTheme, useCustomThemes } from "@/lib/custom-theme";
import {
  buildEclipseActivationPatch,
  buildRegularThemePatch,
  isEclipseActive,
  runEclipseRevealTransition,
} from "@/lib/eclipse-theme";
import { FONT_OPTIONS, loadFontAssets } from "@/lib/fonts";
import { useSettings } from "@/lib/store";
import { DARK_THEMES, LIGHT_THEMES, type ThemePreset } from "@/lib/themes";
import type { FontOption } from "@/lib/types";
import { cn } from "@/lib/utils";

function FontPicker({
  active,
  onPick,
}: {
  active: FontOption;
  onPick: (font: FontOption) => void;
}) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium text-muted-foreground">
        Font family
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {FONT_OPTIONS.map((f) => (
          <button
            key={f.id}
            type="button"
            onMouseEnter={() => loadFontAssets(f.id)}
            onFocus={() => loadFontAssets(f.id)}
            onClick={() => {
              loadFontAssets(f.id);
              onPick(f.id);
            }}
            style={{ fontFamily: f.fontStack }}
            className={cn(
              "rounded-lg border p-3 text-left transition-all duration-150 active:scale-95",
              active === f.id
                ? "border-primary bg-primary/10 text-primary font-medium"
                : "border-border hover:border-muted-foreground/40 text-foreground",
            )}
          >
            <span className="block text-sm font-semibold">{f.label}</span>
            <span className="mt-0.5 block text-[11px] text-muted-foreground">
              {f.description}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ThemeGrid({
  title,
  themes,
  active,
  onPick,
}: {
  title: string;
  themes: ThemePreset[];
  active: string;
  onPick: (id: string, trigger?: HTMLElement) => void;
}) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium text-muted-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {themes.map((t) => (
          <button
            key={t.id}
            type="button"
            data-theme-card={t.id}
            onClick={(e) => onPick(t.id, e.currentTarget)}
            className={cn(
              "rounded-lg border p-2.5 text-left transition-all duration-150 active:scale-95",
              active === t.id
                ? "border-primary"
                : "border-border hover:border-muted-foreground/40",
            )}
          >
            <span className="flex gap-1">
              {t.swatch.map((c) => (
                <span
                  key={c}
                  className="h-4 w-4 rounded-full border border-black/10"
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
            <span className="mt-2 block text-xs font-medium">{t.label}</span>
            <span className="block text-[11px] text-muted-foreground">
              {t.hint}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AppearanceControls() {
  const { settings, update } = useSettings();
  const customThemes = useCustomThemes();
  const eclipseActive = isEclipseActive(
    settings,
    Boolean(customThemes.active[settings.theme]),
  );

  return (
    <>
      <FontPicker
        active={settings.font ?? "default"}
        onPick={(font) => update({ font })}
      />
      <ThemeShuffleControls />

      <div className="mt-6 border-t border-border pt-4">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          Theme mode
        </p>
        <div className="flex gap-2">
          {(["light", "dark"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={(e) => {
                const trigger = e.currentTarget;
                runEclipseRevealTransition(() => update({ theme: t }), trigger);
              }}
              className={cn(
                "flex-1 rounded-lg border p-3 text-sm capitalize transition-all duration-150 active:scale-95",
                settings.theme === t
                  ? "border-primary text-primary font-medium"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Full overhaul
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <EclipseThemeCard
              active={eclipseActive}
              mode={settings.theme}
              onActivate={() => {
                setActiveCustomTheme("dark", null);
                setActiveCustomTheme("light", null);
                update(buildEclipseActivationPatch(settings));
              }}
              onToggleMode={(next, trigger) => {
                runEclipseRevealTransition(() => {
                  setActiveCustomTheme("dark", null);
                  setActiveCustomTheme("light", null);
                  update(buildEclipseActivationPatch(settings, next));
                }, trigger);
              }}
            />
          </div>
        </div>

        <ThemeGrid
          title="Light palettes — seasonal"
          themes={LIGHT_THEMES}
          active={eclipseActive ? "" : settings.lightTheme}
          onPick={(id, trigger) => {
            runEclipseRevealTransition(() => {
              setActiveCustomTheme("light", null);
              update(buildRegularThemePatch("light", id, settings));
            }, trigger);
          }}
        />
        <ThemeGrid
          title="Dark palettes"
          themes={DARK_THEMES}
          active={eclipseActive ? "" : settings.darkTheme}
          onPick={(id, trigger) => {
            runEclipseRevealTransition(() => {
              setActiveCustomTheme("dark", null);
              update(buildRegularThemePatch("dark", id, settings));
            }, trigger);
          }}
        />
        <CustomThemeSection />
      </div>
    </>
  );
}
