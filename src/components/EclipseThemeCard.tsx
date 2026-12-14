import { EclipseThemeSwitch } from "@/components/EclipseThemeSwitch";
import { ECLIPSE_PALETTES, runEclipseRevealTransition } from "@/lib/eclipse-theme";
import { cn } from "@/lib/utils";

export function EclipseThemeCard({
  active,
  mode,
  onActivate,
  onToggleMode,
}: {
  active: boolean;
  mode: "light" | "dark";
  onActivate: () => void;
  onToggleMode: (next: "light" | "dark", trigger?: HTMLElement) => void;
}) {
  const swatches =
    mode === "dark"
      ? ECLIPSE_PALETTES.dark.swatch
      : ECLIPSE_PALETTES.light.swatch;

  return (
    <div
      data-testid="eclipse-theme-card"
      data-theme-card="eclipse"
      data-active={active ? "true" : "false"}
      className={cn(
        "col-span-2 sm:col-span-3 grid grid-cols-2 sm:grid-cols-3 items-center gap-2 rounded-lg border p-2.5 transition-all duration-150",
        active
          ? "border-primary"
          : "border-border hover:border-muted-foreground/40",
      )}
    >
      <button
        type="button"
        onClick={(e) => {
          const target = e.currentTarget;
          runEclipseRevealTransition(() => onActivate(), target);
        }}
        aria-pressed={active}
        aria-label="Activate Eclipse full UI overhaul theme"
        className="col-span-1 sm:col-span-2 flex min-w-0 cursor-pointer flex-col items-start text-left active:scale-[0.99] focus-visible:outline-none"
      >
        <span className="flex gap-1">
          {swatches.map((c) => (
            <span
              key={c}
              className="h-4 w-4 rounded-full border border-black/10"
              style={{ backgroundColor: c }}
            />
          ))}
        </span>
        <span className="mt-2 block text-xs font-medium">Eclipse</span>
        <span className="block text-[11px] text-muted-foreground">
          Graphite &amp; Pearl
        </span>
      </button>

      <div className="col-span-1 flex items-center justify-end">
        <EclipseThemeSwitch
          theme={mode}
          width="4.25rem"
          className="shrink-0"
          onChange={(next, trigger) => onToggleMode(next, trigger)}
        />
      </div>
    </div>
  );
}
