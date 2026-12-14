import { useEffect, useRef } from "react";
import { runEclipseRevealTransition } from "@/lib/eclipse-theme";

declare global {
  interface Window {
    EclipseUI?: {
      setTheme: (
        theme: "light" | "dark",
        save?: boolean,
        trigger?: HTMLElement,
      ) => void;
    };
  }
}

type EclipseBridgeHandler = (
  theme: "light" | "dark",
  trigger?: HTMLElement,
) => void;

const handlers = new Map<HTMLElement, EclipseBridgeHandler>();
let fallbackHandler: EclipseBridgeHandler | null = null;
let scriptPromise: Promise<void> | null = null;

function ensureEclipseUI(): void {
  if (typeof window === "undefined") return;
  window.EclipseUI = {
    setTheme(theme, _save, trigger) {
      if (theme !== "light" && theme !== "dark") return;
      const direct = trigger ? handlers.get(trigger) : undefined;
      const fn = direct ?? fallbackHandler;
      if (fn) {
        fn(theme, trigger);
        return;
      }
      runEclipseRevealTransition(() => {
        document.documentElement.dataset["ecTheme"] = theme;
        document.dispatchEvent(
          new CustomEvent("ec-theme", { detail: { theme } }),
        );
      }, trigger);
    },
  };
}

function loadThemeSwitchScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  ensureEclipseUI();
  if (customElements.get("ec-theme-switch")) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[data-eclipse-switch="true"]',
      );
      if (existing) {
        if (customElements.get("ec-theme-switch")) {
          resolve();
          return;
        }
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => resolve(), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "/eclipse/theme-switch.js";
      script.async = true;
      script.dataset["eclipseSwitch"] = "true";
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export function EclipseThemeSwitch({
  theme,
  onChange,
  width = "100%",
  className,
}: {
  theme: "light" | "dark";
  onChange: (next: "light" | "dark", trigger?: HTMLElement) => void;
  width?: string;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const elRef = useRef<HTMLElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    ensureEclipseUI();
    document.documentElement.dataset["ecTheme"] = theme;
    let active = true;

    void loadThemeSwitchScript().then(() => {
      if (!active || !hostRef.current) return;
      let el = elRef.current;
      if (!el) {
        el = document.createElement("ec-theme-switch");
        el.style.display = "block";
        el.style.width = "100%";
        hostRef.current.innerHTML = "";
        hostRef.current.appendChild(el);
        elRef.current = el;
      }
      const handle: EclipseBridgeHandler = (next, trigger) => {
        onChangeRef.current(next, trigger);
      };
      handlers.set(el, handle);
      fallbackHandler = handle;
      document.dispatchEvent(
        new CustomEvent("ec-theme", { detail: { theme } }),
      );
    });

    return () => {
      active = false;
      if (elRef.current) {
        handlers.delete(elRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset["ecTheme"] = theme;
    document.dispatchEvent(
      new CustomEvent("ec-theme", { detail: { theme } }),
    );
  }, [theme]);

  return (
    <div
      ref={hostRef}
      className={className}
      style={width ? { width } : undefined}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}
