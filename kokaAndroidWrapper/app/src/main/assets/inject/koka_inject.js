(function () {
  try {
    sessionStorage.setItem('koka:booted', '1');
  } catch (_) {}

  if (window.__kokaNativeInitialized) {
    if (typeof window.__kokaSyncTheme === 'function') {
      window.__kokaSyncTheme();
    }
    if (typeof window.__kokaSyncAiringStorage === 'function') {
      window.__kokaSyncAiringStorage();
    }
    return;
  }
  window.__kokaNativeInitialized = true;

  var bridge = window.KokaBridge;
  var canvas = null;
  var ctx = null;

  function resolveCssColorToHex(cssColor, fallbackHex) {
    if (!cssColor || cssColor === 'transparent' || cssColor === 'rgba(0, 0, 0, 0)') {
      return fallbackHex;
    }
    try {
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      }
      if (!ctx) return fallbackHex;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      var d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[3] === 0) return fallbackHex;
      var toHex = function (n) {
        return ('0' + n.toString(16)).slice(-2);
      };
      return '#' + toHex(d[0]) + toHex(d[1]) + toHex(d[2]);
    } catch (_) {
      return fallbackHex;
    }
  }

  function resolveTokenHex(varName, fallbackHex) {
    try {
      var probe = document.createElement('div');
      probe.style.position = 'fixed';
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      probe.style.backgroundColor = 'var(' + varName + ')';
      document.body.appendChild(probe);
      var computed = window.getComputedStyle(probe).backgroundColor;
      probe.remove();
      return resolveCssColorToHex(computed, fallbackHex);
    } catch (_) {
      return fallbackHex;
    }
  }

  function isDarkHex(hex) {
    try {
      var clean = hex.replace('#', '');
      if (clean.length !== 6) return true;
      var r = parseInt(clean.substring(0, 2), 16);
      var g = parseInt(clean.substring(2, 4), 16);
      var b = parseInt(clean.substring(4, 6), 16);
      var luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminance < 0.5;
    } catch (_) {
      return true;
    }
  }

  var lastThemeSig = '';
  function syncTheme() {
    if (!bridge || typeof bridge.onThemeChanged !== 'function') return;
    if (!document.body) return;

    var root = document.documentElement;
    var hasDarkClass = root.classList.contains('dark');
    var defaultBg = hasDarkClass ? '#191213' : '#faf9f6';
    var defaultSurface = hasDarkClass ? '#22191a' : '#fefefe';
    var defaultPrimary = hasDarkClass ? '#d66879' : '#3d90a0';

    var bodyBg = window.getComputedStyle(document.body).backgroundColor;
    var bgHex = resolveCssColorToHex(bodyBg, resolveTokenHex('--background', defaultBg));
    var surfaceHex = resolveTokenHex('--card', resolveTokenHex('--surface', defaultSurface));
    var primaryHex = resolveTokenHex('--primary', defaultPrimary);
    var isDark = hasDarkClass || isDarkHex(bgHex);

    var sig = bgHex + '|' + surfaceHex + '|' + primaryHex + '|' + isDark;
    if (sig !== lastThemeSig) {
      lastThemeSig = sig;
      bridge.onThemeChanged(bgHex, surfaceHex, primaryHex, isDark);
    }
  }
  window.__kokaSyncTheme = syncTheme;

  function hasOpenOverlay() {
    try {
      var selectors = [
        '[role="dialog"]',
        '[role="alertdialog"]',
        '[aria-modal="true"]',
        '[data-state="open"][role="menu"]',
        '[data-state="open"][data-radix-popper-content-wrapper]',
        '.fixed.inset-0'
      ];
      for (var i = 0; i < selectors.length; i++) {
        var nodes = document.querySelectorAll(selectors[i]);
        for (var j = 0; j < nodes.length; j++) {
          var el = nodes[j];
          if (el.getAttribute('aria-hidden') === 'true') continue;
          if (el.tagName && el.tagName.toLowerCase() === 'nav') continue;
          var style = window.getComputedStyle(el);
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            style.pointerEvents === 'none' ||
            parseFloat(style.opacity || '1') <= 0.05
          ) {
            continue;
          }
          if (selectors[i] === '.fixed.inset-0') {
            var z = parseInt(style.zIndex || '0', 10);
            if (isNaN(z) || z < 40) continue;
          }
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  var lastCanPull = null;
  function updatePullGate() {
    if (!bridge || typeof bridge.onPullToRefreshGateChanged !== 'function') return;
    var scrollTop = Math.max(
      window.scrollY || 0,
      document.documentElement ? document.documentElement.scrollTop : 0,
      document.body ? document.body.scrollTop : 0
    );
    var canPull = scrollTop <= 2 && !hasOpenOverlay();
    if (canPull !== lastCanPull) {
      lastCanPull = canPull;
      bridge.onPullToRefreshGateChanged(canPull);
    }
  }

  window.__kokaHandleBack = function () {
    if (!hasOpenOverlay()) {
      return 'NO_OVERLAY';
    }
    try {
      var escEvent = new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true
      });
      document.dispatchEvent(escEvent);
      window.dispatchEvent(escEvent);

      setTimeout(function () {
        if (!hasOpenOverlay()) {
          updatePullGate();
          return;
        }
        var closeBtn = document.querySelector(
          '[role="dialog"] button[aria-label*="Close" i], [aria-modal="true"] button[aria-label*="Close" i], .fixed.inset-0 button[aria-label*="Close" i]'
        );
        if (closeBtn) {
          closeBtn.click();
        } else {
          var backdrop = document.querySelector('.fixed.inset-0[aria-hidden="true"], .fixed.inset-0.bg-black\\/40, .fixed.inset-0.bg-black\\/50, .fixed.inset-0.bg-black\\/60');
          if (backdrop) backdrop.click();
        }
        setTimeout(updatePullGate, 120);
      }, 60);
      return 'DISMISSED_OVERLAY';
    } catch (_) {
      return 'NO_OVERLAY';
    }
  };

  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var href = this.getAttribute('href') || this.href || '';
    var downloadName = this.getAttribute('download') || '';
    if (bridge && typeof bridge.onBlobDownload === 'function' && (href.indexOf('blob:') === 0 || (href.indexOf('data:') === 0 && downloadName))) {
      var fileName = downloadName || ('koka-export-' + Date.now());
      if (href.indexOf('data:') === 0) {
        var commaIdx = href.indexOf(',');
        var meta = commaIdx > 0 ? href.substring(5, commaIdx) : 'application/octet-stream';
        var mime = meta.split(';')[0] || 'application/octet-stream';
        var payload = commaIdx > 0 ? href.substring(commaIdx + 1) : '';
        var isBase64 = meta.indexOf(';base64') !== -1;
        bridge.onBlobDownload(fileName, mime, isBase64 ? payload : btoa(unescape(encodeURIComponent(decodeURIComponent(payload)))));
        return;
      }
      fetch(href)
        .then(function (res) { return res.blob(); })
        .then(function (blob) {
          var reader = new FileReader();
          reader.onloadend = function () {
            var result = typeof reader.result === 'string' ? reader.result : '';
            var idx = result.indexOf(',');
            if (idx > 0) {
              var b64 = result.substring(idx + 1);
              bridge.onBlobDownload(fileName, blob.type || 'application/octet-stream', b64);
            }
          };
          reader.readAsDataURL(blob);
        })
        .catch(function () {
          origClick.apply(this, arguments);
        });
      return;
    }
    return origClick.apply(this, arguments);
  };

  var themeRaf = null;
  function scheduleSync() {
    if (themeRaf) cancelAnimationFrame(themeRaf);
    themeRaf = requestAnimationFrame(function () {
      syncTheme();
      updatePullGate();
    });
  }

  var touchStartX = 0;
  var touchStartY = 0;
  var touchMoved = false;
  var lastHapticAt = 0;

  function triggerHaptic(kind) {
    if (!bridge || typeof bridge.haptic !== 'function') return;
    var now = Date.now();
    if (now - lastHapticAt < 35) return;
    lastHapticAt = now;
    try {
      bridge.haptic(kind);
    } catch (_) {}
  }

  var INTERACTIVE_SELECTOR = [
    'button',
    'a',
    'summary',
    '[role="button"]',
    '[role="tab"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="menuitem"]',
    '[data-haptic]',
    '[data-card-press]',
    '.card-pressable',
    '.anime-card-press',
    '.panel.group',
    '[data-pill-press]',
    '.pill-pressable',
    '.btn-pressable',
    '[class*="active:scale"]',
    'input[type="checkbox"]',
    'input[type="radio"]'
  ].join(', ');

  function isMangaReaderPageArea(target) {
    if (!target || typeof target.closest !== 'function') return false;
    if (target.closest('button, [role="button"], [role="menuitem"], [role="tab"], [role="switch"]')) {
      return false;
    }
    if (target.closest('.webtoon-manga-page, [data-page-index], .novel-content')) {
      return true;
    }
    var titleAttr = (target.getAttribute && target.getAttribute('title')) || '';
    if (/previous page|next page|toggle controls/i.test(titleAttr)) {
      return true;
    }
    return false;
  }

  function hasPressEffect(el) {
    if (!el) return false;
    if (el.hasAttribute('data-card-press') || el.hasAttribute('data-pill-press')) return true;
    var cls = typeof el.className === 'string' ? el.className : '';
    return (
      cls.indexOf('card-pressable') !== -1 ||
      cls.indexOf('anime-card-press') !== -1 ||
      cls.indexOf('pill-pressable') !== -1 ||
      cls.indexOf('btn-pressable') !== -1 ||
      cls.indexOf('active:scale') !== -1 ||
      (el.classList && el.classList.contains('panel') && el.classList.contains('group'))
    );
  }

  function classifyHapticElement(el) {
    if (!el) return null;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return null;

    var explicit = el.getAttribute('data-haptic');
    if (explicit) {
      return explicit === 'none' ? null : explicit;
    }

    var tag = (el.tagName || '').toLowerCase();
    var role = (el.getAttribute('role') || '').toLowerCase();
    var cls = typeof el.className === 'string' ? el.className.toLowerCase() : '';
    var label = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).trim().toLowerCase();

    if (role === 'tab' || role === 'switch' || role === 'checkbox' || role === 'radio' || tag === 'summary') {
      return 'tick';
    }
    if (tag === 'input') {
      var inputType = (el.getAttribute('type') || '').toLowerCase();
      if (inputType === 'checkbox' || inputType === 'radio') return 'tick';
      return null;
    }
    if (tag === 'a') {
      if (el.closest('.novel-content')) return null;
      if (
        el.closest('nav') ||
        el.closest('header') ||
        el.closest('[role="dialog"]') ||
        hasPressEffect(el) ||
        el.closest('[data-card-press], .card-pressable, .anime-card-press, .panel.group, [data-pill-press], .pill-pressable, .btn-pressable')
      ) {
        return 'tick';
      }
      var href = el.getAttribute('href') || '';
      if (/^\/(anime|manga|library|discover|calendar|settings|stats|community|profile|watch|read)\b/.test(href) || href === '/') {
        return 'tick';
      }
      return null;
    }
    if (tag === 'button' || role === 'button' || role === 'menuitem') {
      if (
        cls.indexOf('destructive') !== -1 ||
        /(^|\s)(delete|remove|clear|sign out|logout|drop|reset)(\s|$)/.test(label)
      ) {
        return 'reject';
      }
      if (
        el.getAttribute('type') === 'submit' ||
        label === '+' ||
        label === '+1' ||
        /(^|\s)(save|add|sync|import|export|confirm|sign in|create account|unlock|apply)(\s|$)/.test(label)
      ) {
        return 'confirm';
      }
      if (
        el.closest('nav') ||
        el.closest('header') ||
        label === '-' ||
        label === '−' ||
        label === '-1' ||
        el.hasAttribute('data-pill-press') ||
        cls.indexOf('pill-pressable') !== -1 ||
        /toggle|theme|search|notif|more|close|back|filter|community|episode|chapter|fullscreen|subtitle|speed/.test(label)
      ) {
        return 'tick';
      }
      return 'key';
    }
    if (hasPressEffect(el)) {
      return 'tick';
    }
    return null;
  }

  // Catch clickable things the selector list misses (custom divs, spans with onClick, etc.):
  // anything showing a pointer cursor, with an inline onclick, or focusable via tabindex.
  function classifyFallbackClickable(target) {
    if (target.closest('.novel-content, .webtoon-manga-page, [data-page-index]')) return null;
    var el = target;
    var depth = 0;
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement && depth < 6) {
      var tag = (el.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') return null;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
      var tabindex = el.getAttribute('tabindex');
      if (el.hasAttribute('onclick') || tag === 'label' || (tabindex !== null && tabindex !== '-1')) {
        return 'tick';
      }
      var cursor = '';
      try {
        cursor = window.getComputedStyle(el).cursor;
      } catch (_) {}
      if (cursor === 'pointer') return 'tick';
      el = el.parentElement;
      depth++;
    }
    return null;
  }

  document.addEventListener('click', function (e) {
    if (touchMoved) return;
    var target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    if (isMangaReaderPageArea(target)) return;
    var interactive = target.closest(INTERACTIVE_SELECTOR);
    var kind = classifyHapticElement(interactive);
    if (!kind && !interactive) {
      kind = classifyFallbackClickable(target);
    }
    if (kind) triggerHaptic(kind);
  }, true);

  window.addEventListener('scroll', updatePullGate, { passive: true });
  window.addEventListener('touchstart', function (e) {
    updatePullGate();
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchMoved = false;
    }
  }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    if (touchMoved || !e.touches || e.touches.length !== 1) return;
    var dx = Math.abs(e.touches[0].clientX - touchStartX);
    var dy = Math.abs(e.touches[0].clientY - touchStartY);
    if (dx > 12 || dy > 12) {
      touchMoved = true;
    }
  }, { passive: true });
  window.addEventListener('popstate', scheduleSync, { passive: true });

  var rootObserver = new MutationObserver(scheduleSync);
  rootObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'style', 'data-theme']
  });

  if (document.body) {
    var bodyObserver = new MutationObserver(updatePullGate);
    bodyObserver.observe(document.body, { childList: true, subtree: true });
  }

  scheduleSync();
  setTimeout(scheduleSync, 350);
  setTimeout(function () {
    scheduleSync();
    if (typeof window.__kokaSyncAiringStorage === 'function') {
      window.__kokaSyncAiringStorage();
    }
  }, 1500);
})();
