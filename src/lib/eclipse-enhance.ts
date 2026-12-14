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

export function mountEclipseEnhancements(): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return () => undefined;
  }

  const records = new Map<HTMLSelectElement, EnhancedSelectRecord>();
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
    return parsed > 10 ? parsed / 100 : parsed;
  }

  function positionPopup(trigger: HTMLButtonElement, popup: HTMLDivElement): void {
    const gap = 8;
    const pad = 8;
    const rect = trigger.getBoundingClientRect();
    const z = getEffectiveZoom(trigger, rect);
    const tLeft = rect.left / z;
    const tTop = rect.top / z;
    const tBottom = rect.bottom / z;
    const tWidth = rect.width / z;
    const vw = window.innerWidth / z;
    const vh = window.innerHeight / z;

    const minW = Math.max(tWidth, 160);
    const maxW = Math.max(160, vw - pad * 2);
    const targetW = Math.min(minW, maxW);
    popup.style.width = `${targetW}px`;
    popup.style.maxWidth = `${maxW}px`;

    const popupHeight = Math.min(popup.scrollHeight || 240, 300);
    const spaceBelow = vh - tBottom - gap - pad;
    const spaceAbove = tTop - gap - pad;
    const openAbove = spaceBelow < Math.min(popupHeight, 180) && spaceAbove > spaceBelow;
    const maxH = Math.max(120, Math.min(300, openAbove ? spaceAbove : spaceBelow));
    popup.style.maxHeight = `${maxH}px`;

    const left = Math.max(pad, Math.min(tLeft, vw - targetW - pad));
    popup.style.left = `${left}px`;

    if (openAbove) {
      popup.style.top = "auto";
      popup.style.bottom = `${vh - tTop + gap}px`;
      popup.dataset["placement"] = "top";
    } else {
      popup.style.bottom = "auto";
      popup.style.top = `${tBottom + gap}px`;
      popup.dataset["placement"] = "bottom";
    }
  }

  function enhanceSelect(select: HTMLSelectElement): void {
    if (records.has(select)) return;
    if (select.multiple || select.size > 1) return;
    if (select.dataset["ecNative"] === "true") return;
    if (!select.parentElement) return;

    const id = `ec-select-${++uid}`;
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.id = id;
    trigger.className = "ec-picker-trigger";
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", `${id}-popup`);

    if (select.classList.contains("w-full")) {
      trigger.classList.add("ec-picker-full");
    } else if (select.classList.contains("text-xs")) {
      trigger.classList.add("ec-picker-compact");
    }

    const labelEl = document.createElement("span");
    labelEl.className = "ec-picker-label";
    const chevron = createChevronSvg();
    trigger.append(labelEl, chevron);

    const popup = document.createElement("div");
    popup.id = `${id}-popup`;
    popup.className = "ec-popup ec-options";
    popup.setAttribute("role", "listbox");
    popup.dataset["state"] = "closed";
    popup.hidden = true;

    let closeTimer: number | null = null;
    let activeIndex = -1;
    let prefix = "";
    let lastKeyAt = 0;

    const visibleOptions = () =>
      Array.from(select.options).filter(
        (o) => !o.hidden && !o.parentElement?.hidden,
      );

    const enabledOptions = () =>
      visibleOptions().filter((o) => !o.disabled);

    function syncLabel(): void {
      const selected = select.selectedOptions[0] ?? select.options[0];
      labelEl.textContent = selected?.textContent?.trim() || "Select";
      trigger.disabled = select.disabled;
      if (select.id) {
        const externalLabel = document.querySelector<HTMLLabelElement>(
          `label[for="${CSS.escape(select.id)}"]`,
        );
        if (externalLabel) {
          if (!externalLabel.id) externalLabel.id = `${id}-label`;
          trigger.setAttribute("aria-labelledby", `${externalLabel.id} ${id}`);
        }
      }
      const ariaLabel = select.getAttribute("aria-label");
      if (ariaLabel) trigger.setAttribute("aria-label", ariaLabel);
    }

    function setActiveOption(index: number): void {
      activeIndex = index;
      popup.querySelector("[data-active]")?.removeAttribute("data-active");
      const row = popup.querySelector<HTMLElement>(`[data-index="${index}"]`);
      if (!row) return;
      row.dataset["active"] = "true";
      trigger.setAttribute("aria-activedescendant", row.id);
      const top = row.offsetTop;
      const bottom = top + row.offsetHeight;
      if (top < popup.scrollTop) {
        popup.scrollTop = top - 4;
      } else if (bottom > popup.scrollTop + popup.clientHeight) {
        popup.scrollTop = bottom - popup.clientHeight + 4;
      }
    }

    function buildOptions(): void {
      popup.replaceChildren();
      let group: Element | null = null;
      const opts = visibleOptions();
      for (const option of opts) {
        if (option.parentElement !== group) {
          group = option.parentElement;
          if (group && group !== select && group instanceof HTMLOptGroupElement) {
            const heading = document.createElement("div");
            heading.className = "ec-options-heading";
            heading.setAttribute("role", "presentation");
            heading.textContent = group.label;
            popup.appendChild(heading);
          }
        }
        const row = document.createElement("button");
        row.type = "button";
        row.setAttribute("role", "option");
        row.id = `${id}-opt-${option.index}`;
        row.dataset["index"] = String(option.index);
        row.setAttribute("aria-selected", String(option.selected));
        row.setAttribute("aria-disabled", String(option.disabled));
        row.disabled = option.disabled;
        const text = document.createElement("span");
        text.className = "ec-option-text";
        text.textContent = option.textContent?.trim() ?? option.label;
        row.appendChild(text);
        if (option.selected) {
          row.appendChild(createCheckSvg());
        }
        popup.appendChild(row);
      }
      const current = enabledOptions().find((o) => o.selected) ?? enabledOptions()[0];
      if (current) setActiveOption(current.index);
    }

    function close(restoreFocus = false): void {
      if (popup.dataset["state"] === "closed" && popup.hidden) return;
      if (openRecord === record) openRecord = null;
      trigger.setAttribute("aria-expanded", "false");
      trigger.removeAttribute("aria-activedescendant");
      popup.dataset["state"] = "closed";
      if (closeTimer) window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(() => {
        if (popup.dataset["state"] === "closed") {
          popup.hidden = true;
          if (popup.parentElement === document.body) {
            popup.remove();
          }
        }
      }, 160);
      if (restoreFocus) {
        trigger.focus({ preventScroll: true });
      }
    }

    function open(): void {
      if (select.disabled) return;
      if (openRecord && openRecord !== record) {
        openRecord.close(false);
      }
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      buildOptions();
      if (popup.parentElement !== document.body) {
        document.body.appendChild(popup);
      }
      popup.hidden = false;
      positionPopup(trigger, popup);
      void popup.offsetWidth;
      popup.dataset["state"] = "open";
      trigger.setAttribute("aria-expanded", "true");
      openRecord = record;
    }

    function commit(index: number): void {
      const option = select.options[index];
      if (!option || option.disabled) return;
      const changed = select.selectedIndex !== index;
      close(true);
      if (changed) {
        setNativeSelectValue(select, option);
      }
      syncLabel();
    }

    const onTriggerClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (popup.dataset["state"] === "open") {
        close(true);
      } else {
        open();
      }
    };

    const onTriggerKeyDown = (e: KeyboardEvent) => {
      const isOpen = popup.dataset["state"] === "open";
      if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        close(true);
        return;
      }
      if (e.key === "Tab") {
        if (isOpen) close(false);
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!isOpen) {
          open();
        } else if (activeIndex >= 0) {
          commit(activeIndex);
        } else {
          close(true);
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const items = enabledOptions();
      if (!items.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) {
          open();
          return;
        }
        const pos = items.findIndex((o) => o.index === activeIndex);
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const next = items[Math.max(0, Math.min(items.length - 1, pos + delta))];
        if (next) setActiveOption(next.index);
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        if (!isOpen) open();
        setActiveOption(items[0]!.index);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        if (!isOpen) open();
        setActiveOption(items[items.length - 1]!.index);
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        if (!isOpen) open();
        const now = performance.now();
        prefix = (now - lastKeyAt < 600 ? prefix : "") + e.key.toLowerCase();
        lastKeyAt = now;
        const pos = items.findIndex((o) => o.index === activeIndex);
        const ordered = [...items.slice(pos + 1), ...items.slice(0, pos + 1)];
        let hit = ordered.find((o) =>
          (o.textContent?.trim() ?? "").toLowerCase().startsWith(prefix),
        );
        if (!hit && prefix.length > 1) {
          prefix = e.key.toLowerCase();
          hit = ordered.find((o) =>
            (o.textContent?.trim() ?? "").toLowerCase().startsWith(prefix),
          );
        }
        if (hit) setActiveOption(hit.index);
      }
    };

    const onPopupMouseDown = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPopupClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const row = target?.closest<HTMLElement>("[role='option']");
      if (!row || row.getAttribute("aria-disabled") === "true") return;
      const idx = Number(row.dataset["index"]);
      if (!Number.isNaN(idx)) commit(idx);
    };

    const onSelectChange = () => syncLabel();
    const onSelectFocus = () => trigger.focus();

    trigger.addEventListener("click", onTriggerClick);
    trigger.addEventListener("keydown", onTriggerKeyDown);
    popup.addEventListener("mousedown", onPopupMouseDown);
    popup.addEventListener("click", onPopupClick);
    select.addEventListener("change", onSelectChange);
    select.addEventListener("input", onSelectChange);
    select.addEventListener("focus", onSelectFocus);

    const prevTabIndex = select.getAttribute("tabindex");
    const prevAriaHidden = select.getAttribute("aria-hidden");
    select.classList.add("ec-sr-select");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    select.insertAdjacentElement("afterend", trigger);

    const observer = new MutationObserver(() => {
      syncLabel();
      if (popup.dataset["state"] === "open") {
        buildOptions();
        positionPopup(trigger, popup);
      }
    });
    observer.observe(select, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });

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
      destroy() {
        if (closeTimer) window.clearTimeout(closeTimer);
        if (openRecord === record) openRecord = null;
        observer.disconnect();
        trigger.removeEventListener("click", onTriggerClick);
        trigger.removeEventListener("keydown", onTriggerKeyDown);
        popup.removeEventListener("mousedown", onPopupMouseDown);
        popup.removeEventListener("click", onPopupClick);
        select.removeEventListener("change", onSelectChange);
        select.removeEventListener("input", onSelectChange);
        select.removeEventListener("focus", onSelectFocus);
        trigger.remove();
        popup.remove();
        select.classList.remove("ec-sr-select");
        if (prevTabIndex === null) select.removeAttribute("tabindex");
        else select.setAttribute("tabindex", prevTabIndex);
        if (prevAriaHidden === null) select.removeAttribute("aria-hidden");
        else select.setAttribute("aria-hidden", prevAriaHidden);
        records.delete(select);
      },
    };

    records.set(select, record);
    syncLabel();
  }

  function scan(): void {
    const selects = document.querySelectorAll<HTMLSelectElement>("select");
    selects.forEach((select) => enhanceSelect(select));
    for (const [select, rec] of records.entries()) {
      if (!select.isConnected) {
        rec.destroy();
      }
    }
  }

  function hasSelectNode(nodes: NodeList): boolean {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!(node instanceof Element)) continue;
      if (
        node.classList.contains("ec-picker-trigger") ||
        node.classList.contains("ec-popup")
      ) {
        continue;
      }
      if (node.tagName === "SELECT" || node.querySelector("select")) {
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
      if (hasSelectNode(m.addedNodes) || hasSelectNode(m.removedNodes)) {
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
  };
}
