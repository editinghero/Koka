type EnhancedSelectRecord = {
  select: HTMLSelectElement;
  trigger: HTMLButtonElement;
  labelEl: HTMLSpanElement;
  popup: HTMLDivElement;
  observer: MutationObserver;
  prevTabIndex: string | null;
  prevAriaHidden: string | null;
  sync: () => void;
  close: (restoreFocus?: boolean) => void;
  destroy: () => void;
};

type SegmentedTrackRecord = {
  container: HTMLElement;
  glider: HTMLSpanElement;
  observer: MutationObserver;
  resizeObserver: ResizeObserver | null;
  sync: (instant?: boolean) => void;
  destroy: () => void;
};

let uid = 0;

function createChevronSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("ec-picker-chevron");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "m6 9 6 6 6-6");
  svg.appendChild(path);
  return svg;
}

function createCheckSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.1");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("ec-option-check");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M20 6 9 17l-5-5");
  svg.appendChild(path);
  return svg;
}

function setNativeSelectValue(select: HTMLSelectElement, option: HTMLOptionElement): void {
  const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  if (proto?.set) {
    proto.set.call(select, option.value);
  } else {
    select.selectedIndex = option.index;
  }
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function isEclipseManagedNode(node: Node): boolean {
  if (!(node instanceof HTMLElement)) return false;
  return (
    node.classList.contains("ec-seg-glider") ||
    node.classList.contains("ec-picker-trigger") ||
    node.classList.contains("ec-popup")
  );
}

function getDirectButtons(el: HTMLElement): HTMLButtonElement[] {
  const buttons: HTMLButtonElement[] = [];
  for (let i = 0; i < el.children.length; i++) {
    const child = el.children[i];
    if (!child) continue;
    if (child instanceof HTMLElement && (child.classList.contains("ec-seg-glider") || child.dataset["segLabel"])) {
      continue;
    }
    if (child.tagName !== "BUTTON") {
      return [];
    }
    buttons.push(child as HTMLButtonElement);
  }
  return buttons;
}

function isActiveSegmentedButton(btn: HTMLButtonElement): boolean {
  if (
    btn.getAttribute("aria-selected") === "true" ||
    btn.getAttribute("aria-checked") === "true" ||
    btn.getAttribute("data-state") === "active"
  ) {
    return true;
  }
  return btn.classList.contains("bg-primary") || btn.classList.contains("bg-destructive");
}

function isSegmentedTrack(el: HTMLElement): boolean {
  if (
    el.classList.contains("koka-mode-switch") ||
    el.classList.contains("panel") ||
    el.classList.contains("ec-popup") ||
    el.classList.contains("ec-options")
  ) {
    return false;
  }
  const tag = el.tagName;
  if (
    tag === "NAV" ||
    tag === "ASIDE" ||
    tag === "HEADER" ||
    tag === "FOOTER" ||
    tag === "FORM" ||
    tag === "MAIN" ||
    tag === "SECTION" ||
    tag === "BODY"
  ) {
    return false;
  }
  if (el.querySelector(".koka-mode-glider")) {
    return false;
  }

  const buttons = getDirectButtons(el);
  if (buttons.length < 2 || buttons.length > 24) {
    return false;
  }

  for (const btn of buttons) {
    // Skip option cards and rows of shadcn action buttons (dialog footers etc.)
    if (
      btn.classList.contains("p-3") ||
      btn.classList.contains("text-left") ||
      btn.classList.contains("focus-visible:ring-1")
    ) {
      return false;
    }
  }

  // Exactly one selected: leaves multi-select chip groups alone
  return buttons.filter((b) => isActiveSegmentedButton(b)).length === 1;
}

export function mountEclipseEnhancements(options?: {
  selects?: boolean;
  segmented?: boolean;
}): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return () => undefined;
  }

  const enableSelects = options?.selects ?? true;
  const enableSegmented = options?.segmented ?? true;
  const records = new Map<HTMLSelectElement, EnhancedSelectRecord>();
  const segRecords = new Map<HTMLElement, SegmentedTrackRecord>();
  let openRecord: EnhancedSelectRecord | null = null;

  function getEffectiveZoom(el: HTMLElement, rect: DOMRect): number {
    if (el.offsetWidth > 0 && rect.width > 0) {
      const ratio = rect.width / el.offsetWidth;
      if (Number.isFinite(ratio) && ratio > 0.25 && ratio < 4) {
        return ratio;
      }
    }
    const raw =
      getComputedStyle(document.documentElement).zoom ||
      getComputedStyle(document.body).zoom;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 1;
    return parsed;
  }

  function positionPopup(trigger: HTMLButtonElement, popup: HTMLDivElement): void {
    const rect = trigger.getBoundingClientRect();
    const zoom = getEffectiveZoom(trigger, rect);
    const left = rect.left / zoom;
    const top = rect.top / zoom;
    const bottom = rect.bottom / zoom;
    const width = rect.width / zoom;
    const vw = window.innerWidth / zoom;
    const vh = window.innerHeight / zoom;
    const gap = 8;
    const edge = 12;
    const minWidth = Math.max(width, 180);
    const maxWidth = Math.max(180, vw - edge * 2);
    const finalWidth = Math.min(minWidth, maxWidth);

    popup.style.minWidth = `${finalWidth}px`;
    popup.style.maxWidth = `${maxWidth}px`;

    const below = vh - bottom - gap - edge;
    const above = top - gap - edge;
    const placeAbove = below < 200 && above > below;
    const available = Math.max(120, Math.min(320, placeAbove ? above : below));
    popup.style.maxHeight = `${available}px`;

    const measuredWidth = Math.max(finalWidth, popup.offsetWidth || finalWidth);
    const clampedLeft = Math.max(edge, Math.min(left, vw - measuredWidth - edge));
    popup.style.left = `${clampedLeft}px`;

    if (placeAbove) {
      popup.dataset["placement"] = "top";
      popup.style.top = "";
      popup.style.bottom = `${vh - top + gap}px`;
    } else {
      popup.dataset["placement"] = "bottom";
      popup.style.bottom = "";
      popup.style.top = `${bottom + gap}px`;
    }
  }

  function enhanceSelect(select: HTMLSelectElement): void {
    if (records.has(select)) return;
    if (select.multiple || select.size > 1 || select.dataset["ecNative"] === "true") return;
    if (select.closest(".ec-popup")) return;

    const id = `ec-picker-${++uid}`;
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "ec-picker-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", `${id}-list`);

    const labelEl = document.createElement("span");
    labelEl.className = "ec-picker-label";
    trigger.appendChild(labelEl);
    trigger.appendChild(createChevronSvg());

    const popup = document.createElement("div");
    popup.className = "ec-popup";
    popup.id = `${id}-popup`;
    popup.dataset["state"] = "closed";
    popup.hidden = true;

    const list = document.createElement("div");
    list.className = "ec-options";
    list.id = `${id}-list`;
    list.setAttribute("role", "listbox");
    popup.appendChild(list);

    const prevTabIndex = select.getAttribute("tabindex");
    const prevAriaHidden = select.getAttribute("aria-hidden");

    let activeIndex = -1;
    let optionButtons: HTMLButtonElement[] = [];
    let closeTimer: number | null = null;
    let lastTriggerClasses = "";
    let lastAriaLabel: string | null = null;
    let lastLabelText = "";
    let lastDisabled: boolean | null = null;

    function syncTriggerClasses(): void {
      const cls = select.className;
      const isFull = /\bw-full\b/.test(cls);
      const isCompact = /\b(h-7|h-8|py-1|text-xs|text-\[11px\])\b/.test(cls);
      const nextClasses = [
        "ec-picker-trigger",
        isFull ? "ec-picker-full" : "",
        isCompact ? "ec-picker-compact" : "",
      ]
        .filter(Boolean)
        .join(" ");
      if (nextClasses !== lastTriggerClasses) {
        trigger.className = nextClasses;
        lastTriggerClasses = nextClasses;
      }

      const ariaLabel = select.getAttribute("aria-label");
      if (ariaLabel !== lastAriaLabel) {
        if (ariaLabel) {
          trigger.setAttribute("aria-label", ariaLabel);
        } else {
          trigger.removeAttribute("aria-label");
        }
        lastAriaLabel = ariaLabel;
      }
    }

    function syncLabel(): void {
      const selected =
        select.selectedOptions[0] ?? select.options[select.selectedIndex] ?? select.options[0];
      const nextText = selected?.textContent?.trim() ?? "";
      if (nextText !== lastLabelText) {
        labelEl.textContent = nextText;
        lastLabelText = nextText;
      }
      if (select.disabled !== lastDisabled) {
        trigger.disabled = select.disabled;
        lastDisabled = select.disabled;
      }
      syncTriggerClasses();
    }

    function setActive(index: number): void {
      if (!optionButtons.length) return;
      const bounded = Math.max(0, Math.min(optionButtons.length - 1, index));
      let next = bounded;
      if (optionButtons[next]?.getAttribute("aria-disabled") === "true") {
        for (let step = 1; step < optionButtons.length; step++) {
          const forward = (bounded + step) % optionButtons.length;
          if (optionButtons[forward]?.getAttribute("aria-disabled") !== "true") {
            next = forward;
            break;
          }
        }
      }
      activeIndex = next;
      optionButtons.forEach((btn, i) => {
        if (i === activeIndex) {
          btn.dataset["active"] = "true";
          btn.scrollIntoView({ block: "nearest" });
        } else {
          delete btn.dataset["active"];
        }
      });
    }

    function rebuildOptions(): void {
      list.innerHTML = "";
      optionButtons = [];
      let optIndex = 0;

      const appendOption = (opt: HTMLOptionElement) => {
        const idx = optIndex++;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "option");
        const isSelected = opt.index === select.selectedIndex;
        btn.setAttribute("aria-selected", isSelected ? "true" : "false");
        if (opt.disabled) {
          btn.setAttribute("aria-disabled", "true");
        }

        const text = document.createElement("span");
        text.className = "ec-option-text";
        text.textContent = opt.textContent?.trim() ?? "";
        btn.appendChild(text);

        if (isSelected) {
          btn.appendChild(createCheckSvg());
        }

        btn.addEventListener("pointerenter", () => {
          if (!opt.disabled) setActive(idx);
        });

        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (opt.disabled) return;
          setNativeSelectValue(select, opt);
          syncLabel();
          close(true);
        });

        optionButtons.push(btn);
        list.appendChild(btn);
      };

      for (const child of Array.from(select.children)) {
        if (child.tagName === "OPTGROUP") {
          const group = child as HTMLOptGroupElement;
          const heading = document.createElement("div");
          heading.className = "ec-options-heading";
          heading.textContent = group.label;
          list.appendChild(heading);
          for (const opt of Array.from(group.children)) {
            if (opt.tagName === "OPTION") {
              appendOption(opt as HTMLOptionElement);
            }
          }
        } else if (child.tagName === "OPTION") {
          appendOption(child as HTMLOptionElement);
        }
      }

      const selectedIdx = optionButtons.findIndex(
        (btn) => btn.getAttribute("aria-selected") === "true",
      );
      setActive(selectedIdx >= 0 ? selectedIdx : 0);
    }

    function open(): void {
      if (select.disabled) return;
      if (openRecord && openRecord !== record) {
        openRecord.close(false);
      }
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      rebuildOptions();
      if (!popup.isConnected) {
        document.body.appendChild(popup);
      }
      popup.hidden = false;
      popup.dataset["state"] = "closed";
      positionPopup(trigger, popup);
      requestAnimationFrame(() => {
        positionPopup(trigger, popup);
        popup.dataset["state"] = "open";
        const selected = optionButtons.find(
          (b) => b.getAttribute("aria-selected") === "true",
        );
        selected?.scrollIntoView({ block: "nearest" });
      });
      trigger.setAttribute("aria-expanded", "true");
      openRecord = record;
    }

    function close(restoreFocus = false): void {
      if (openRecord === record) {
        openRecord = null;
      }
      trigger.setAttribute("aria-expanded", "false");
      popup.dataset["state"] = "closed";
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer);
      }
      closeTimer = window.setTimeout(() => {
        popup.hidden = true;
        closeTimer = null;
      }, 190);
      if (restoreFocus) {
        trigger.focus({ preventScroll: true });
      }
    }

    const onTriggerClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (openRecord === record) {
        close(false);
      } else {
        open();
      }
    };

    const onTriggerKeyDown = (e: KeyboardEvent) => {
      if (select.disabled) return;
      if (openRecord !== record) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
        return;
      }

      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        close(true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((activeIndex + 1) % Math.max(1, optionButtons.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive(
          (activeIndex - 1 + Math.max(1, optionButtons.length)) %
            Math.max(1, optionButtons.length),
        );
      } else if (e.key === "Home") {
        e.preventDefault();
        setActive(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setActive(optionButtons.length - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        optionButtons[activeIndex]?.click();
      }
    };

    const onSelectChange = () => {
      syncLabel();
      if (openRecord === record) {
        rebuildOptions();
      }
    };

    const observer = new MutationObserver(() => {
      syncLabel();
      if (openRecord === record) {
        rebuildOptions();
      }
    });
    observer.observe(select, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "class", "aria-label"],
    });

    select.classList.add("ec-sr-select");
    select.setAttribute("tabindex", "-1");
    select.setAttribute("aria-hidden", "true");
    select.insertAdjacentElement("afterend", trigger);
    select.addEventListener("change", onSelectChange);
    select.addEventListener("input", onSelectChange);
    trigger.addEventListener("click", onTriggerClick);
    trigger.addEventListener("keydown", onTriggerKeyDown);
    syncLabel();

    const record: EnhancedSelectRecord = {
      select,
      trigger,
      labelEl,
      popup,
      observer,
      prevTabIndex,
      prevAriaHidden,
      sync: syncLabel,
      close,
      destroy: () => {
        if (openRecord === record) {
          openRecord = null;
        }
        if (closeTimer !== null) {
          window.clearTimeout(closeTimer);
          closeTimer = null;
        }
        observer.disconnect();
        select.removeEventListener("change", onSelectChange);
        select.removeEventListener("input", onSelectChange);
        trigger.removeEventListener("click", onTriggerClick);
        trigger.removeEventListener("keydown", onTriggerKeyDown);
        select.classList.remove("ec-sr-select");
        if (prevTabIndex === null) {
          select.removeAttribute("tabindex");
        } else {
          select.setAttribute("tabindex", prevTabIndex);
        }
        if (prevAriaHidden === null) {
          select.removeAttribute("aria-hidden");
        } else {
          select.setAttribute("aria-hidden", prevAriaHidden);
        }
        trigger.remove();
        popup.remove();
      },
    };

    records.set(select, record);
  }

  function enhanceSegmentedTrack(container: HTMLElement): void {
    if (segRecords.has(container)) return;

    const glider = document.createElement("span");
    glider.className = "ec-seg-glider";
    glider.setAttribute("aria-hidden", "true");

    let positioned = false;
    let lastKey = "";
    let rafId: number | null = null;

    function sync(instant = false): void {
      if (!container.isConnected) return;
      const buttons = getDirectButtons(container);
      if (buttons.length < 2) {
        glider.style.opacity = "0";
        return;
      }

      let activeBtn: HTMLButtonElement | null = null;
      for (const btn of buttons) {
        const active = isActiveSegmentedButton(btn);
        if (active && !activeBtn) {
          activeBtn = btn;
        }
        const prev = btn.getAttribute("data-ec-seg-active") === "true";
        if (active !== prev) {
          if (active) {
            btn.setAttribute("data-ec-seg-active", "true");
          } else {
            btn.removeAttribute("data-ec-seg-active");
          }
        }
      }

      if (!activeBtn) {
        glider.style.opacity = "0";
        return;
      }

      const x = activeBtn.offsetLeft;
      const y = activeBtn.offsetTop;
      const w = activeBtn.offsetWidth;
      const h = activeBtn.offsetHeight;
      if (w <= 0 || h <= 0) {
        glider.style.opacity = "0";
        return;
      }

      const firstTop = buttons[0]?.offsetTop ?? 0;
      const stacked = buttons.some((b) => Math.abs(b.offsetTop - firstTop) > 4);
      const nextStacked = stacked ? "true" : "false";
      if (container.getAttribute("data-ec-seg-stacked") !== nextStacked) {
        container.setAttribute("data-ec-seg-stacked", nextStacked);
      }

      const key = `${x}:${y}:${w}:${h}:${nextStacked}`;
      if (key === lastKey && positioned) {
        return;
      }
      lastKey = key;

      const skipAnim = !positioned || instant;
      if (skipAnim) {
        glider.style.transition = "none";
      }
      glider.style.borderRadius = getComputedStyle(activeBtn).borderRadius;
      glider.dataset["danger"] = String(activeBtn.classList.contains("bg-destructive"));
      glider.style.width = `${w}px`;
      glider.style.height = `${h}px`;
      glider.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      glider.style.opacity = "1";

      if (skipAnim) {
        void glider.offsetWidth;
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          glider.style.transition = "";
        });
      }
      positioned = true;
    }

    container.setAttribute("data-ec-segmented", "true");
    container.appendChild(glider);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.target === glider) continue;
        if (m.type === "attributes" && m.attributeName === "data-ec-seg-active") continue;
        sync(false);
        return;
      }
    });
    observer.observe(container, {
      attributes: true,
      attributeFilter: ["class", "aria-selected", "aria-checked", "data-state"],
      subtree: true,
      childList: true,
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            sync(true);
          })
        : null;
    resizeObserver?.observe(container);

    sync(true);

    segRecords.set(container, {
      container,
      glider,
      observer,
      resizeObserver,
      sync,
      destroy: () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        observer.disconnect();
        resizeObserver?.disconnect();
        container.removeAttribute("data-ec-segmented");
        container.removeAttribute("data-ec-seg-stacked");
        for (const btn of getDirectButtons(container)) {
          btn.removeAttribute("data-ec-seg-active");
        }
        glider.remove();
      },
    });
  }

  function scan(): void {
    if (enableSelects) {
      for (const [sel, rec] of Array.from(records.entries())) {
        if (!sel.isConnected) {
          rec.destroy();
          records.delete(sel);
        }
      }
      const selects = document.querySelectorAll<HTMLSelectElement>("select");
      selects.forEach((sel) => enhanceSelect(sel));
    }

    if (enableSegmented) {
      for (const [el, rec] of Array.from(segRecords.entries())) {
        if (!el.isConnected || !isSegmentedTrack(el)) {
          rec.destroy();
          segRecords.delete(el);
        } else {
          rec.sync(false);
        }
      }

      const candidates = new Set<HTMLElement>();
      document.querySelectorAll("button").forEach((btn) => {
        if (btn.parentElement) candidates.add(btn.parentElement);
      });
      candidates.forEach((el) => {
        if (!segRecords.has(el) && isSegmentedTrack(el)) {
          enhanceSegmentedTrack(el);
        }
      });
    }
  }

  function hasRelevantNode(nodes: NodeList): boolean {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!(node instanceof HTMLElement) || isEclipseManagedNode(node)) {
        continue;
      }
      if (enableSelects && (node.tagName === "SELECT" || node.querySelector("select"))) {
        return true;
      }
      if (enableSegmented && (node.tagName === "BUTTON" || node.querySelector("button"))) {
        return true;
      }
    }
    return false;
  }

  const onDocPointerDown = (e: PointerEvent) => {
    if (!openRecord) return;
    const target = e.target as Node | null;
    if (
      target &&
      (openRecord.trigger.contains(target) || openRecord.popup.contains(target))
    ) {
      return;
    }
    openRecord.close(false);
  };

  const onWindowScrollOrResize = (e: Event) => {
    if (e.type === "resize") {
      for (const rec of segRecords.values()) {
        rec.sync(true);
      }
    }
    if (!openRecord) return;
    if (e.target instanceof Node && openRecord.popup.contains(e.target)) {
      return;
    }
    if (e.type === "resize") {
      positionPopup(openRecord.trigger, openRecord.popup);
    } else {
      openRecord.close(false);
    }
  };

  let scanQueued = false;
  const scheduleScan = () => {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      scan();
    });
  };

  const bodyObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (hasRelevantNode(m.addedNodes) || hasRelevantNode(m.removedNodes)) {
        scheduleScan();
        return;
      }
    }
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });
  document.addEventListener("pointerdown", onDocPointerDown, true);
  window.addEventListener("resize", onWindowScrollOrResize, true);
  window.addEventListener("scroll", onWindowScrollOrResize, true);

  scan();

  return () => {
    bodyObserver.disconnect();
    document.removeEventListener("pointerdown", onDocPointerDown, true);
    window.removeEventListener("resize", onWindowScrollOrResize, true);
    window.removeEventListener("scroll", onWindowScrollOrResize, true);
    for (const rec of Array.from(records.values())) {
      rec.destroy();
    }
    records.clear();
    for (const rec of Array.from(segRecords.values())) {
      rec.destroy();
    }
    segRecords.clear();
  };
}
