import { useEffect, useRef, useState } from "react";

type SplashScreenProps = {
  hold?: boolean;
};

export function SplashScreen({ hold = false }: SplashScreenProps) {
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);
  const wasHeldRef = useRef(hold);

  useEffect(() => {
    if (hold) {
      wasHeldRef.current = true;
      setDone(false);
      setGone(false);
      return;
    }

    if (wasHeldRef.current) {
      wasHeldRef.current = false;
      let frameA = 0;
      let frameB = 0;
      let finishTimer: ReturnType<typeof setTimeout> | undefined;
      frameA = window.requestAnimationFrame(() => {
        frameB = window.requestAnimationFrame(() => {
          setDone(true);
          finishTimer = setTimeout(() => {
            setGone(true);
            try {
              sessionStorage.setItem("koka:booted", "1");
            } catch {
              void 0;
            }
          }, 520);
        });
      });
      return () => {
        window.cancelAnimationFrame(frameA);
        window.cancelAnimationFrame(frameB);
        if (finishTimer) clearTimeout(finishTimer);
      };
    }

    let seen = false;
    try {
      seen = sessionStorage.getItem("koka:booted") === "1";
    } catch {
      void 0;
    }
    if (seen) {
      setDone(true);
      setGone(true);
      return;
    }
    const a = setTimeout(() => setDone(true), 550);
    const b = setTimeout(() => {
      setGone(true);
      try {
        sessionStorage.setItem("koka:booted", "1");
      } catch {
        void 0;
      }
    }, 850);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [hold]);

  if (gone && !hold) return null;

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-[100] flex items-center justify-center transition-opacity duration-500"
      style={{
        background: "#141414",
        opacity: done && !hold ? 0 : 1,
        pointerEvents: hold ? "auto" : "none",
      }}
    >
      <div className="flex flex-col items-center gap-4">
        <span
          className="splash-shine text-5xl font-semibold tracking-[0.2em]"
          style={{ fontFamily: '"Sora", ui-sans-serif, system-ui, sans-serif' }}
        >
          KOKA
        </span>
        <span className="h-px w-24 origin-left animate-pulse bg-white/15" />
      </div>
    </div>
  );
}
