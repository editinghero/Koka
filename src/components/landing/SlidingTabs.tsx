import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";

export type SlidingTabItem<T extends string> = {
  id: T;
  label: string;
  icon?: LucideIcon;
  swatch?: string;
  swatchRingClassName?: string;
};

type SlidingTabsProps<T extends string> = {
  items: SlidingTabItem<T>[];
  activeId: T | "";
  onSelect: (id: T, trigger?: HTMLButtonElement) => void;
  ariaLabel: string;
  compact?: boolean;
  className?: string;
  buttonClassName?: string;
  pillClassName?: string;
};

type PillRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function SlidingTabs<T extends string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
  compact = false,
  className = "",
  buttonClassName = "",
  pillClassName = "",
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<PillRect | null>(null);
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const activeBtn = activeId ? buttonRefs.current[activeId] : null;
    if (!container || !activeBtn) {
      setPill(null);
      return;
    }
    setPill({
      x: activeBtn.offsetLeft,
      y: activeBtn.offsetTop,
      width: activeBtn.offsetWidth,
      height: activeBtn.offsetHeight,
    });
  }, [activeId]);

  useLayoutEffect(() => {
    measure();
    if (!ready) {
      const frame = window.requestAnimationFrame(() => setReady(true));
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [measure, ready]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(container);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const containerStyle = compact
    ? "inline-flex flex-wrap gap-0.5 rounded-full border border-border bg-surface p-1"
    : "flex flex-wrap gap-1 rounded-2xl border border-border bg-surface p-1.5";
  const pillShape = compact ? "rounded-full" : "rounded-xl";
  const buttonStyle = compact
    ? "h-8 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold active:scale-[0.97]"
    : "h-10 min-w-[110px] flex-1 whitespace-nowrap rounded-xl px-3 text-xs font-semibold active:scale-[0.97] sm:text-sm";

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative ${containerStyle} ${className}`}
    >
      {pill ? (
        <span
          aria-hidden="true"
          data-testid="sliding-tab-pill"
          className={`koka-active-toggle pointer-events-none absolute top-0 left-0 shadow-[var(--shadow-soft)] ${pillShape} ${
            ready ? "koka-sliding-pill" : ""
          } ${pillClassName}`}
          style={{
            width: `${pill.width}px`,
            height: `${pill.height}px`,
            transform: `translate3d(${pill.x}px, ${pill.y}px, 0)`,
          }}
        />
      ) : null}

      {items.map((item) => {
        const active = item.id === activeId;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={(e) => onSelect(item.id, e.currentTarget)}
            className={`koka-sliding-tab relative z-10 inline-flex items-center justify-center gap-1.5 ${buttonStyle} ${buttonClassName}`}
          >
            {item.swatch ? (
              <span
                className={`h-3 w-3 shrink-0 rounded-full ring-1 ${item.swatchRingClassName ?? "ring-foreground/25"}`}
                style={{ backgroundColor: item.swatch }}
              />
            ) : null}
            {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
