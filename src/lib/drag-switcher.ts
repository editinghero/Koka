// iOS-style drag for the sliding pill (bottom nav, Anime/Manga, segmented switchers)
const FREE = ".koka-mode-switch, [data-drag-nav]";
const TRACK = `${FREE}, [data-ec-segmented="true"]`;
const PILL = ":scope > .koka-mode-glider, :scope > .koka-nav-glider, :scope > .ec-seg-glider";

type Bridge = {
  haptic?: (kind: string) => void;
  onPullToRefreshGateChanged?: (canPull: boolean) => void;
};
const getBridge = () => (window as unknown as { KokaBridge?: Bridge }).KokaBridge;

function buzz() {
  const bridge = getBridge();
  if (bridge?.haptic) bridge.haptic("key");
  else navigator.vibrate?.(10);
}

export function mountDragSwitcher(): () => void {
  let cleanup: (() => void) | null = null;
  let swallowClick = false;

  function onDown(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || cleanup) return;
    const target = e.target as Element;
    const track = target.closest<HTMLElement>(TRACK);
    const start = target.closest<HTMLElement>("button, a");
    const pill = track?.querySelector<HTMLElement>(PILL);
    if (!track || !pill || !start || start.parentElement !== track) return;
    // Scrollable chip rows keep scrolling: drag them only from the selected pill
    if (!track.matches(FREE) && !start.hasAttribute("data-ec-seg-active")) return;

    const items = Array.from(track.children).filter((c): c is HTMLElement =>
      c.matches("button, a"),
    );
    const from = pill.getBoundingClientRect();
    const zoom = from.width / pill.offsetWidth || 1;
    let over: HTMLElement | null = null;
    let dragging = false;

    // Android app: its native pull-to-refresh steals the touch at the top of a page
    getBridge()?.onPullToRefreshGateChanged?.(false);

    const mark = (next: HTMLElement | null) => {
      over?.removeAttribute("data-drag-over");
      over = next;
      over?.setAttribute("data-drag-over", "true");
    };

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!dragging) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
        dragging = true;
        track.setAttribute("data-dragging", "true");
      }
      const box = track.getBoundingClientRect();
      const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
      const x = clamp(ev.clientX, box.left + from.width / 2, box.right - from.width / 2);
      const y = clamp(ev.clientY, box.top + from.height / 2, box.bottom - from.height / 2);
      pill.style.marginLeft = `${(x - (from.left + from.width / 2)) / zoom}px`;
      if (track.dataset["ecSegStacked"] === "true") {
        pill.style.marginTop = `${(y - (from.top + from.height / 2)) / zoom}px`;
      }
      let best: HTMLElement | null = null;
      let bestDistance = Infinity;
      for (const item of items) {
        const r = item.getBoundingClientRect();
        const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (d < bestDistance) [best, bestDistance] = [item, d];
      }
      if (best !== over) {
        if (best !== (over ?? start)) buzz();
        mark(best);
      }
    };

    const end = (ev?: PointerEvent) => {
      if (ev && ev.pointerId !== e.pointerId) return;
      const picked = ev?.type === "pointerup" && dragging ? over : null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      cleanup = null;
      getBridge()?.onPullToRefreshGateChanged?.(
        window.scrollY <= 2 && !track.closest('[role="dialog"], .fixed.inset-0'),
      );
      mark(null);
      track.removeAttribute("data-dragging");
      pill.style.marginLeft = "";
      pill.style.marginTop = "";
      if (dragging) {
        picked?.click();
        // Ignore the browser's own click that may follow a mouse drag
        swallowClick = true;
        window.setTimeout(() => (swallowClick = false), 0);
      }
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    cleanup = () => end();
  }

  const onClick = (e: MouseEvent) => {
    if (swallowClick && e.isTrusted) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const onNativeDrag = (e: DragEvent) => {
    if ((e.target as Element).closest?.(TRACK)) e.preventDefault();
  };

  document.addEventListener("pointerdown", onDown);
  document.addEventListener("click", onClick, true);
  document.addEventListener("dragstart", onNativeDrag);
  return () => {
    cleanup?.();
    document.removeEventListener("pointerdown", onDown);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("dragstart", onNativeDrag);
  };
}
