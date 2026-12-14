(() => {
  function mountEclipse(scene, toggle, {theme, onChange, rate = 1}) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const { rays, orb, shadow, sun, crescent, rim, snow, occluder, glint, glow, tips } =
    Object.fromEntries([...toggle.querySelectorAll('.orbit [id]')].map(el => [el.id, el]));

  const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
  function ease(start, end, value) {
    const x = clamp((value - start) / (end - start));
    return x * x * (3 - 2 * x);
  }

  const duration = 4.45;
  const midpoint = 2.32;
  const travel = 271.5 / 1136;
  const lensWidth = 530 / 1136;

  function position(t) {
    if (t <= midpoint) return 1 - ease(.1, 2.08, t);
    return -ease(2.51, 4.39, t);
  }

  function timeAtPosition(x) {
    const u = .5 - Math.sin(Math.asin(1 - 2 * Math.abs(x)) / 3);
    if (x === 0) return midpoint;
    return x > 0 ? 2.08 - u * 1.98 : 2.51 + u * 1.88;
  }

  const darkRays = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const goldRays = darkRays.cloneNode();
  goldRays.setAttribute('stroke', 'url(#corona)');
  rays.append(darkRays, goldRays);

  function spokes(inner, outer) {
    let d = '';
    for (let i = 0; i < 8; i++) {
      const x = Math.cos(i * Math.PI / 4);
      const y = Math.sin(i * Math.PI / 4);
      d += `M${inner * x} ${inner * y} L${outer * x} ${outer * y}`;
    }
    return d;
  }

  function render(t) {
    const ramp = (start, end) => ease(start, end, t);
    const x = position(t);
    const totality = ramp(.92, 2.12);
    const daylight = ramp(2.87, 3.9);
    const light = ramp(2.78, 3.72);
    const bloom = ramp(2.65, 3.17) * ramp(3.76, 3.17);
    const swell = ramp(.06, .52) * ramp(4.44, 4.02);
    const sunOption = ramp(1.35, .37);
    const moonOption = ramp(3.47, 4.39);
    const reflection = ramp(1.85, .27);

    const set = (key, value) => scene.style.setProperty('--' + key, value);
    set('offset', (x * travel / lensWidth * 100) + '%');
    set('sx', 1 + .029 * swell + .012 * totality * (1 - light));
    set('sy', 1 + .024 * ramp(1.35, 2.1) * ramp(3.3, 2.61));
    set('day', daylight);
    set('dusk', ramp(.22, 2.37));
    set('light', light);
    set('totality', totality);
    set('bloom', bloom * .66);
    set('reveal', ramp(2.89, 3.55) * ramp(4.24, 3.56) * .63);
    set('sun', sunOption);
    set('sun-size', .72 + .28 * sunOption);
    set('moon', moonOption);
    set('moon-size', .72 + .28 * moonOption);
    set('shine', reflection);
    set('shine-x', (1 - reflection) * 32 + '%');
    set('shine-y', (1 - reflection) * 40 + '%');
    set('streak', ramp(2.54, 3.2) * .05 + .019 * swell * (1 - totality + light));

    const covered = ramp(1.3, 2.04);
    const radius = 68.5 + 4.1 * ramp(1.62, 2.12) - 10 * ramp(2.78, 3.17);
    const ring = ramp(3.14, 2.86);
    const sunrise = ramp(2.91, 3.53);
    const offset = 4.5 * (1 - covered);
    orb.setAttribute('transform', `translate(${offset} ${-offset})`);
    for (const circle of [rim, snow]) circle.setAttribute('r', radius);
    occluder.setAttribute('r', 57 + (radius - 61) * covered);
    occluder.setAttribute('cx', 37 * (1 - covered));
    occluder.setAttribute('cy', -38 * (1 - covered));
    const trim = ramp(1.3, 1.54) * 22;
    tips.setAttribute('transform', `translate(${trim} ${-trim})`);
    snow.setAttribute('opacity', 1 - covered);
    crescent.setAttribute('opacity', ring);
    shadow.setAttribute('opacity', ramp(1.38, 1.91) * ramp(3.55, 3.48));
    sun.setAttribute('opacity', sunrise);
    const disc = radius - 25.1 * ramp(3.13, 3.96);
    shadow.setAttribute('r', disc);
    sun.setAttribute('r', disc);
    glow.setAttribute('opacity', ramp(1.3, 2.38) * ramp(3.37, 2.71));

    const angle = -.91 + .6 * ramp(1.69, 2.93);
    const flash = ramp(1.77, 2.57) * ramp(2.96, 2.57);
    const size = .48 + flash * .55;
    glint.setAttribute('opacity', flash);
    glint.setAttribute('transform',
      `translate(${70 * Math.cos(angle)} ${70 * Math.sin(angle)}) scale(${size})`);

    const rise = ramp(2.74, 3.1);
    rays.setAttribute('opacity', ramp(2.74, 2.94));
    if (rise > 0) {
      const settle = ramp(3.08, 3.87);
      const edge = 67 + rise * 15 - settle * 10;
      darkRays.setAttribute('stroke-width', 6.5 + 4 * sunrise);
      darkRays.setAttribute('d', spokes(61 - 5.5 * settle, edge));
      goldRays.setAttribute('stroke-width', 6.5);
      goldRays.setAttribute('opacity', 1 - ramp(3.01, 3.22));
      goldRays.setAttribute('d', spokes(67 + 13 * ramp(2.96, 3.19), edge));
    }
  }

  let target = theme === 'light' ? duration : 0;
  let time = target;
  let animation = 0;
  let drag = null;

  function reflectMode() {
    const dark = target === 0;
    toggle.setAttribute('aria-checked', String(dark));
  }

  function moveTo(destination, notify = true) {
    cancelAnimationFrame(animation);
    target = destination;
    reflectMode();
    if (notify) onChange(target === 0 ? 'dark' : 'light');

    let previous = performance.now();
    function frame(now) {
      const dt = Math.max(0, now - previous) / 1000;
      previous = now;
      const speed = target === 0 ? 1 + 1.5 * ease(.56, 0, Math.abs(time - midpoint)) : 1;
      const step = reduceMotion.matches ? duration : dt * speed * rate;
      time += clamp(target - time, -step, step);
      render(time);
      if (time !== target) animation = requestAnimationFrame(frame);
    }
    animation = requestAnimationFrame(frame);
  }

  toggle.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    toggle.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, start: event.clientX, moved: false };
  });

  toggle.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const delta = event.clientX - drag.start;
    if (!drag.moved) {
      if (Math.abs(delta) < 4) return;
      cancelAnimationFrame(animation);
      drag.moved = true;
      drag.origin = position(time);
      drag.range = toggle.getBoundingClientRect().width * travel;
      toggle.classList.add('dragging');
    }
    const x = clamp(drag.origin + delta / drag.range, -1, 1);
    time = timeAtPosition(x);
    render(time);
  });

  let dragged = false;
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    dragged = drag.moved;
    if (drag.moved) {
      const nearest = time > midpoint ? duration : 0;
      moveTo(event.type === 'pointerup' ? nearest : target);
    }
    drag = null;
    toggle.classList.remove('dragging');
  }

  toggle.addEventListener('pointerup', release);
  toggle.addEventListener('pointercancel', release);
  toggle.addEventListener('lostpointercapture', release);
  toggle.addEventListener('click', event => {
    if (event.detail === 0 || !dragged) moveTo(duration - target);
    dragged = false;
  });

  toggle.addEventListener('keydown', event => {
    if (drag || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    moveTo(event.key === 'ArrowRight' ? 0 : duration);
  });

  reflectMode();
  render(time);

  return {
    sync(nextTheme, immediate = false) {
      const next = nextTheme === 'light' ? duration : 0;
      if (immediate) {
        cancelAnimationFrame(animation);
        target = time = next;
        reflectMode();
        render(time);
      } else if (target !== next) moveTo(next, false);
    }
  };
}

  const template = document.createElement('template');
  template.innerHTML = "<style>\n:host { display:inline-block; width:min(100%, 22rem); vertical-align:middle; }\n* { box-sizing:border-box; }\n.control {\n  position: relative;\n  container-type: inline-size;\n  width: 59.166667%;\n  aspect-ratio: 1136 / 490;\n}\n\nbutton {\n  \n  --u: calc(100cqw / 1136);\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  padding: 0;\n  border: 0;\n  border-radius: 9999px;\n  appearance: none;\n  background: none;\n  cursor: pointer;\n  touch-action: none;\n  user-select: none;\n  -webkit-tap-highlight-color: transparent;\n  -webkit-user-select: none;\n  outline-offset: max(5px, 1cqw);\n}\n\nbutton:focus-visible { outline: 2px solid #fff9eb }\n[data-theme=\"light\"] button:focus-visible { outline-color: #3a302a }\nbutton.dragging { cursor: grabbing }\nbutton * { pointer-events: none }\n\n.track, .glass, .glass::before, .glass::after, .reflection, .lens, .caustic, .streak {\n  position: absolute;\n  inset: 0;\n  border-radius: 9999px;\n}\n\n.track {\n  \n  filter: blur(calc(.8 * var(--u)));\n  box-shadow: 0 0 calc(3 * var(--u)) #22170f40;\n  background: conic-gradient(from 0deg, #a4a19f, #f8f6f1 36deg, #97928e 54deg,\n    #444041 68deg, #484545 76deg, #f7f1e9 94deg, #a29484 100deg,\n    #fffefa 104deg 119deg, #f4ede7 139deg, #887e76 159deg, #b9b2ad 184deg,\n    #e8e2d9 225deg, #aca398 237deg, #58514d 251deg, #d8d0c8 268deg,\n    #dfd6cb 282deg, #fffcf8 291deg, #fff 308deg, #a29c94 320deg, #85807d 340deg, #a4a19f);\n}\n\n.track::before, .track::after, .shade, .warmth {\n  content: \"\";\n  position: absolute;\n  inset: calc(4.3 * var(--u));\n  border-radius: inherit;\n}\n\n.shade {\n  background: #08080bd6;\n  opacity: calc(.79 * var(--dusk));\n}\n\n.warmth {\n  background: radial-gradient(ellipse 42% 100% at 51% 47%, #ffdaaf, transparent);\n  opacity: var(--bloom);\n}\n\n.track::before {\n  background:\n    radial-gradient(ellipse 24% 22% at 49% 21%, #423d34, #39332ce6 26%, transparent 86%),\n    radial-gradient(ellipse 48% 42% at 58% -4%, #4d4946, #363130 59%, transparent 85%),\n    radial-gradient(ellipse 31% 52% at 113% 78%, #65584b 0%, #574b40 60%, transparent),\n    radial-gradient(ellipse 34% 41% at 21% 15%, #201e1e 16%, transparent 100%),\n    radial-gradient(ellipse 62.6% 103% at 61.7% -5.4%, #100e10 56%, #131112 76%, #1c1918 85%,\n      #322c29 94%, #473f39 100%, #675f57 109%, #6f665e 115%, #554c46 130%);\n  box-shadow:\n    inset 0 calc(4 * var(--u)) calc(8 * var(--u)) #fff7ed2e,\n    inset 0 calc(-5 * var(--u)) calc(9 * var(--u)) #1c1514a6;\n}\n\n.track::after {\n  opacity: var(--light);\n  background:\n    radial-gradient(ellipse 22% 55% at 96% 55%, #f6ede2 0%, #e8dfd69c 45%, transparent 84%),\n    radial-gradient(ellipse 40% 42% at 48% 58%, #b4afac 0%, #beb9b5 38%, transparent 85%),\n    radial-gradient(ellipse 30% 35% at 52% 20%, #f5ebe1 4%, #efe6dc 32%, transparent 99%),\n    radial-gradient(ellipse 49% 53% at 25% 103%, #9a8f84 0%, transparent 74%),\n    linear-gradient(147deg,#c7bcb2 3%,#e0dbd5 35%,#d9d4ce 70%,#e5d9ce 86%,#cdc4ba);\n  box-shadow:\n    inset 0 calc(8 * var(--u)) calc(10 * var(--u)) #5c514b69,\n    inset 0 calc(-6 * var(--u)) calc(10 * var(--u)) #6f5f5447,\n    0 0 0 calc(4.5 * var(--u)) #fffbf688;\n}\n\n.option, .traveler, .orbit {\n  position: absolute;\n  top: 50%;\n  left: 50%;\n  translate: -50% -50%;\n  overflow: visible;\n}\n\n.option { width: 14.08451%; height: auto }\n.sun { left: 26.1%; color: #bfbcb8; opacity: var(--sun, 1); scale: var(--sun-size, 1) }\n.moon { left: 73.9%; color: #5b524b; opacity: var(--moon, 0); scale: var(--moon-size, 1) }\n\n.traveler {\n  width: 46.655%;\n  height: 87.347%;\n  transform: translateX(var(--offset, 51.23%));\n  will-change: transform;\n}\n\n.lens, .reflection {\n  transform: scale(var(--sx, 1), var(--sy, 1));\n  will-change: transform;\n}\n\n.lens {\n  box-shadow:\n    calc(9 * var(--u)) calc(13 * var(--u)) calc(30 * var(--u)) #150d0847,\n    0 calc(4 * var(--u)) calc(9 * var(--u)) #170e0a40,\n    0 0 calc(2 * var(--u)) #241d1880;\n}\n\n.lens::after {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  border-radius: inherit;\n  background:\n    radial-gradient(ellipse 20% 12% at 76% 95%, #fffbf6ba, #ffe2b73b 29%, transparent 58%),\n    radial-gradient(ellipse 34% 15% at 85% 99%, #ffdbaf5c, transparent 82%);\n  box-shadow: inset 0 0 calc(10 * var(--u)) #ffe1c780;\n  mask-image: linear-gradient(136deg, #000 14%, transparent 38% 55%, #000 84%);\n}\n\n.glass {\n  filter: blur(calc(.6 * var(--u)));\n  background: conic-gradient(from 0deg,\n    #eeeae7, #a59c94 21deg, #463f3e 42deg, #34312f 60deg, #67605a 85deg, #ab9b88 97deg,\n    #fffefb 112deg, #fff 153deg, #fffaf3 179deg, #c0b7ad 194deg,\n    #625951 209deg, #38322e 227deg, #322f30 242deg, #494544 268deg,\n    #978f87 283deg, #fffefb 301deg, #fff 335deg, #eeeae7);\n}\n\n.glass::before, .glass::after { content: \"\" }\n.glass::before { inset: calc(3.8 * var(--u)) }\n\n.smoked::before {\n  background:\n    radial-gradient(ellipse 46% 43% at 25% 109%, #807569 5%, transparent 68%),\n    linear-gradient(150deg, transparent 53%, #372e2414 57%, #6b5e50ba 74%, #95897d 88%),\n    radial-gradient(ellipse 25% 60% at 105% 67%, #8f7e69, transparent),\n    radial-gradient(ellipse 76% 44% at 67% -9%, #242225 18%, transparent 58%),\n    radial-gradient(ellipse 77% 54% at 23% 10%, #534f4e, #373332 56%, transparent),\n    linear-gradient(164deg, #403b39 3%, #2b2929 44%, #181819 61%, #1c1917 82%);\n  box-shadow:\n    inset 0 calc(10 * var(--u)) calc(19 * var(--u)) #12101454,\n    inset 0 calc(-10 * var(--u)) calc(10 * var(--u)) #1d17118c,\n    inset 0 calc(-25 * var(--u)) calc(29 * var(--u)) #ffe4c952,\n    inset 0 0 calc(14 * var(--u)) #d8d0cb52;\n}\n\n.smoked::after {\n  background:\n    radial-gradient(ellipse 30% 13% at 43% 96%, #fffdf13b 5%, transparent 80%),\n    radial-gradient(ellipse 77% 40% at 14% 62%, #10101170, transparent),\n    linear-gradient(15deg, #15151700 48%, #ffffff09 49%, #ffffff00 69%),\n    radial-gradient(ellipse 21% 13% at 27% 2%, #fbf4eb60, transparent 70%);\n}\n\n.amber {\n  opacity: var(--totality);\n  background: conic-gradient(#cebcae, #58493a 28deg, #42352b 72deg, #513e2c 99deg,\n    #ffdab7 116deg, #fffbf5 138deg, #c59568 166deg, #88694b 191deg, #524742 221deg,\n    #282526 264deg, #a18b70 289deg, #fffcf4 310deg, #fff9f0 323deg, #cebcae);\n}\n\n.amber::before {\n  background:\n    radial-gradient(ellipse 16% 37% at 14% 82%, #b2aca55c, transparent 52%),\n    radial-gradient(ellipse 30% 34% at 33% 4%, #cba78224, transparent 66%),\n    radial-gradient(ellipse 9% 24% at 56% 4%, #ffffff21, transparent),\n    radial-gradient(ellipse 66% 52% at 53% 10%, #46413b 0%, #312b25 29%, transparent 71%),\n    linear-gradient(165deg, #221e1d 0%, #0c0b0c 46%, #0c0b0c 70%, #251e19);\n  box-shadow:\n    inset 0 calc(6 * var(--u)) calc(22 * var(--u)) #ffe5c12b,\n    inset 0 calc(-18 * var(--u)) calc(30 * var(--u)) #e8d7cb57,\n    inset calc(-10 * var(--u)) calc(-9 * var(--u)) calc(12 * var(--u)) #895e3047;\n}\n\n.clear {\n  opacity: var(--light);\n  background: conic-gradient(#eee5da, #84766c 31deg, #837a72 59deg, #ad9f93 90deg,\n    #fff 114deg 172deg, #f5e4d7 190deg, #9b897b 228deg, #c1afa0 272deg, #fff 304deg 344deg, #eee5da);\n}\n\n.clear::before {\n  background:\n    repeating-linear-gradient(22deg, #fff5ea03, #48392e02 .44%, transparent .8%),\n    radial-gradient(ellipse 74% 75% at 22% 80%, #ebded2 0%, transparent 73%),\n    radial-gradient(ellipse 43% 64% at 2% 55%, #d2c4b8 0%, transparent 100%),\n    radial-gradient(ellipse 54% 46% at 85% 4%, #cdc2b7 0%, transparent 82%),\n    linear-gradient(150deg,#bcb3ab,#b6aea6 48%,#aea8a2 72%,#c9bfb5);\n  box-shadow:\n    inset 0 calc(12 * var(--u)) calc(12 * var(--u)) #3c332c80,\n    inset 0 calc(-10 * var(--u)) calc(9 * var(--u)) #806953a1,\n    inset 0 calc(-24 * var(--u)) calc(20 * var(--u)) #ffefe3b8,\n    inset calc(-12 * var(--u)) 0 calc(15 * var(--u)) #54493c47,\n    inset calc(15 * var(--u)) 0 calc(11 * var(--u)) #4c3b2fb8,\n    inset calc(25 * var(--u)) 0 calc(17 * var(--u)) #fbf4eab3;\n}\n\n.clear::after {\n  background: radial-gradient(ellipse 48% 30% at 77% 6%, #fff9ed, transparent 76%);\n  opacity: var(--reveal);\n}\n\n.caustic {\n  inset: calc(12 * var(--u));\n  box-shadow: inset 0 0 calc(7 * var(--u)) calc(3 * var(--u)) #47332499,\n    0 0 calc(8 * var(--u)) #fff4d8b8;\n  mask-image: linear-gradient(134deg, #0008, transparent 35% 47%, black 91%);\n  filter: blur(calc(3 * var(--u)));\n  opacity: calc(1 - .5 * var(--light));\n}\n\n.orbit { width: 75.4717%; height: auto }\n.reflection { overflow: hidden }\n.reflection::before, .reflection::after {\n  content: \"\";\n  position: absolute;\n}\n\n.reflection::before {\n  inset: calc(3 * var(--u));\n  border-radius: inherit;\n  background:\n    radial-gradient(ellipse 54% 76% at 46% 80%, transparent 91%, #fff7ee40 95%, transparent 99%),\n    radial-gradient(ellipse 16% 11% at 25% 3%, #fffbf55c, transparent 82%);\n  box-shadow: inset 0 0 calc(9 * var(--u)) #ffeddacc,\n    inset 0 0 calc(16 * var(--u)) #ffe9dc40;\n  mask-image: linear-gradient(134deg, #000 14%, transparent 42%);\n}\n\n.reflection::after {\n  width: 74%;\n  height: 29%;\n  top: 67%;\n  left: 31%;\n  border-radius: 17% 19% 73% 10% / 25% 42% 69% 45%;\n  background:\n    radial-gradient(ellipse 67% 72% at 63% 62%, transparent 52%, #fff1e51f 57%, transparent 65%),\n    linear-gradient(171deg, #ffede13b, #fff1e006 85%);\n  transform: translate(var(--shine-x, 0%), var(--shine-y, 0%)) rotate(-29deg);\n  filter: blur(calc(1.3 * var(--u)));\n  opacity: var(--shine, .9);\n}\n\n.streak {\n  background: linear-gradient(149deg, transparent 47.6%, #fff6e6 48%, #fff6e6 51%, transparent 52%);\n  opacity: var(--streak, 0);\n}\n\n.control { width:100%; }\nbutton:focus-visible { outline: 2px solid currentColor; }\nbutton { color:inherit; }\n</style><div class=\"control\">\n        <button type=\"button\" aria-label=\"Dark mode\" role=\"switch\" aria-checked=\"true\">\n          <span class=\"track\" aria-hidden=\"true\">\n            <span class=\"shade\"></span>\n            <span class=\"warmth\"></span>\n          </span>\n\n          <svg class=\"option sun\" aria-hidden=\"true\" viewBox=\"-80 -80 160 160\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"6.4\" stroke-linecap=\"round\">\n            <circle r=\"21.45\"/>\n            <path d=\"M0 -48.4v10.5 M0 48.4v-10.5 M-48.4 0h10.5 M48.4 0h-10.5\n                     M-34.22 -34.22l7.42 7.42 M34.22 34.22l-7.42 -7.42\n                     M-34.22 34.22l7.42 -7.42 M34.22 -34.22l-7.42 7.42\"/>\n          </svg>\n          <svg class=\"option moon\" aria-hidden=\"true\" viewBox=\"-80 -80 160 160\">\n            <path d=\"M6 -54 A50.8 50.8 0 1 0 54 -6 Q54 -11 49 -8 A29.4 29.4 0 1 1 8 -49 Q11 -54 6 -54Z\"\n              fill=\"none\" stroke=\"currentColor\" stroke-width=\"6.4\" stroke-linejoin=\"round\"/>\n          </svg>\n\n          <span class=\"traveler\" aria-hidden=\"true\">\n            <span class=\"lens\">\n              <span class=\"glass smoked\"></span>\n              <span class=\"glass amber\"></span>\n              <span class=\"glass clear\"></span>\n              <span class=\"caustic\"></span>\n            </span>\n            <svg class=\"orbit\" viewBox=\"-200 -200 400 400\">\n              <defs>\n                <linearGradient id=\"moonlight\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">\n                  <stop stop-color=\"#fefcfc\"/>\n                  <stop offset=\"1\" stop-color=\"#f6f1e8\"/>\n                </linearGradient>\n                <linearGradient id=\"corona\" x1=\".2\" y1=\".94\" x2=\".8\" y2=\".06\">\n                  <stop stop-color=\"#d69755\"/>\n                  <stop offset=\".23\" stop-color=\"#ffe2aa\"/>\n                  <stop offset=\".65\" stop-color=\"#fff5da\"/>\n                  <stop offset=\"1\" stop-color=\"#fffdf3\"/>\n                </linearGradient>\n                <radialGradient id=\"umbra\" cx=\".73\" cy=\".29\" r=\".76\">\n                  <stop stop-color=\"#382f25\"/>\n                  <stop offset=\".3\" stop-color=\"#28221d\"/>\n                  <stop offset=\"1\" stop-color=\"#110f0f\"/>\n                </radialGradient>\n                <linearGradient id=\"ink\" x1=\".16\" y1=\".15\" x2=\".82\" y2=\".94\">\n                  <stop stop-color=\"#51463c\"/>\n                  <stop offset=\"1\" stop-color=\"#221e1b\"/>\n                </linearGradient>\n                <radialGradient id=\"aureole\">\n                  <stop stop-color=\"#ffd488\" stop-opacity=\".05\"/>\n                  <stop offset=\".28\" stop-color=\"#ffce80\" stop-opacity=\".15\"/>\n                  <stop offset=\".35\" stop-color=\"#ffda94\" stop-opacity=\".34\"/>\n                  <stop offset=\".39\" stop-color=\"#ffdb9c\" stop-opacity=\".2\"/>\n                  <stop offset=\".49\" stop-color=\"#ffd688\" stop-opacity=\".09\"/>\n                  <stop offset=\"1\" stop-color=\"#f0bd74\" stop-opacity=\"0\"/>\n                </radialGradient>\n                <radialGradient id=\"flare\">\n                  <stop stop-color=\"white\"/>\n                  <stop offset=\".055\" stop-color=\"#fffef3\"/>\n                  <stop offset=\".17\" stop-color=\"#ffe8be\" stop-opacity=\".62\"/>\n                  <stop offset=\".39\" stop-color=\"#ffdc96\" stop-opacity=\".21\"/>\n                  <stop offset=\"1\" stop-color=\"#ffd081\" stop-opacity=\"0\"/>\n                </radialGradient>\n                <mask id=\"phase\" maskUnits=\"userSpaceOnUse\" x=\"-100\" y=\"-100\" width=\"200\" height=\"200\">\n                  <rect x=\"-100\" y=\"-100\" width=\"200\" height=\"200\" fill=\"white\"/>\n                  <circle id=\"occluder\" cx=\"37\" cy=\"-38\" r=\"57\" fill=\"black\"/>\n                  <path id=\"tips\" fill=\"black\" d=\"M-18 -66.1 Q-12.6 -67.6 -15 -61.4 L-6 -54 L0 -75 H-20 Z\n                    M66.6 16 Q68 10.4 62.7 12.9 L54 2 L74 0 V18 Z\"/>\n                </mask>\n              </defs>\n              <circle id=\"glow\" r=\"200\" fill=\"url(#aureole)\" opacity=\"0\"/>\n              <g id=\"rays\" stroke=\"url(#ink)\" stroke-linecap=\"round\" opacity=\"0\"/>\n              <g id=\"orb\" transform=\"translate(4 -4)\">\n                <circle id=\"shadow\" r=\"68.5\" fill=\"url(#umbra)\" opacity=\"0\"/>\n                <circle id=\"sun\" r=\"37.5\" fill=\"url(#ink)\" opacity=\"0\"/>\n                <g id=\"crescent\" mask=\"url(#phase)\">\n                  <circle id=\"rim\" r=\"68.5\" fill=\"url(#corona)\"/>\n                  <circle id=\"snow\" r=\"68.5\" fill=\"url(#moonlight)\"/>\n                </g>\n              </g>\n              <g id=\"glint\" opacity=\"0\">\n                <circle r=\"68\" fill=\"url(#flare)\"/>\n                <circle r=\"12\" fill=\"url(#flare)\"/>\n                <ellipse rx=\"21\" ry=\"2.6\" transform=\"rotate(58)\" fill=\"url(#flare)\"/>\n              </g>\n            </svg>\n            <span class=\"reflection\"><span class=\"streak\"></span></span>\n          </span>\n        </button>\n      </div>";
  class EclipseThemeSwitch extends HTMLElement {
    connectedCallback() {
      const theme = document.documentElement.dataset.ecTheme || 'dark';
      if (!this.shadowRoot) {
        this.attachShadow({mode: 'open'}).append(template.content.cloneNode(true));
        const button = this.shadowRoot.querySelector('button');
        this.controller = mountEclipse(this.shadowRoot.querySelector('.control'), button, {
          theme, rate: 3.8, onChange: next => EclipseUI.setTheme(next, true, this)
        });
      }
      this.controller.sync(theme, true);
      document.addEventListener('ec-theme', this);
    }
    handleEvent(event) { this.controller.sync(event.detail.theme); }
    disconnectedCallback() { document.removeEventListener('ec-theme', this); }
  }
  if (!customElements.get('ec-theme-switch')) customElements.define('ec-theme-switch', EclipseThemeSwitch);
})();
