/* Hero del Corner Pub: lo scroll monta il burger e schiaccia la parola "SMASH".
   Tre livelli, scelti dal dispositivo: 3D, ritagli 2D (senza WebGL o su hardware lento), immagine ferma. */
import { BUILT, HEIGHT, LAYERS, clamp, landing, lerp, smooth } from './layers.js';
import sprites from './sprites.json';

const ASSET_VERSION = '1';
const DIR = '/images/3d/';

/* Cosa si legge mentre ogni strato scende. Gli ingredienti sono quelli del Truffle smash nel menù. */
const LABELS = {
  tartufo2: ['Maionese al tartufo', 'Sul bun americano'],
  smash1: ['Primo smash', '80 grammi, schiacciati sulla piastra'],
  cheddar1: ['Cheddar', 'Si scioglie sulla carne'],
  smash2: ['Secondo smash', 'Altri 80 grammi'],
  cheddar2: ['Ancora cheddar', 'Uno per ogni smash'],
  bacon: ['Bacon', 'La parte croccante'],
  tartufo1: ['Maionese al tartufo', 'Un altro giro'],
  corona: ['Bun americano', 'E si chiude'],
};

/* Anybody 900: larghezza di "SMASH" in em a ogni ampiezza del carattere. */
const WIDTHS = [[50, 2.106], [75, 3.0615], [100, 4.0165], [125, 4.974], [150, 5.931]];
const CAP = 0.675;

const root = document.querySelector('[data-hero]');
if (root) start();

function start() {
  const $ = name => root.querySelector(`[data-hero-${name}]`);
  const stage = $('stage');
  const word = $('word');
  const canvas = $('canvas');
  const poster = $('poster');
  const spriteBox = $('sprites');
  const intro = $('intro');
  const final = $('final');
  const label = $('label');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const forced = new URLSearchParams(window.location.search).get('burger');

  const portrait = window.matchMedia('(max-width: 639px), (orientation: portrait)');
  const size = { w: 0, h: 0, wide: false, start: null, end: null };
  let mode = 'poster'; // poster | 3d | sprite | still
  let burger = null;
  let layers = null;
  let target = 0;
  let current = 0;
  let spin = 0;
  let spinTarget = 0;
  let raf = 0;
  let visible = true;
  let last = 0;

  /* ---------- geometria ---------- */

  function measure() {
    size.w = stage.clientWidth;
    size.h = stage.clientHeight;
    size.wide = !portrait.matches;
    // In verticale il burger occupa lo spazio che il testo lascia libero, su qualunque telefono.
    const area = box => {
      const top = (document.getElementById('siteHeader')?.offsetHeight || 64) + 6;
      const bottom = Math.max(top + 120, box.offsetTop - 14);
      return { y: 0.5 - (top + bottom) / 2 / size.h, span: (bottom - top) / size.h, floor: 100 - (bottom / size.h) * 100 };
    };
    size.start = area(intro);
    size.end = area(final);
    size.finalBottom = final.offsetTop + final.offsetHeight;
  }

  /* Dove sta il burger dentro lo schermo: al centro durante il montaggio, di lato quando arriva la scheda finale. */
  function frameFor(p) {
    const end = smooth(BUILT - 0.06, 0.97, p);
    if (size.wide) {
      const short = size.h < 520;
      return {
        x: lerp(0, -0.17, end), y: lerp(short ? -0.01 : 0.035, short ? -0.05 : -0.02, end),
        span: lerp(short ? 0.7 : 0.79, 0.68, smooth(0.1, BUILT, p)), spanX: lerp(0.62, 0.5, end),
      };
    }
    const { start: a, end: b } = size;
    return { x: 0, y: lerp(a.y, b.y, end), span: lerp(a.span, b.span, end), spanX: 0.94 };
  }

  /* ---------- parola schiacciata ---------- */

  function squash(p) {
    const t = smooth(0, BUILT, p);
    const wdth = 50 + 100 * t;
    const i = Math.min(WIDTHS.length - 2, Math.floor((wdth - 50) / 25));
    const em = lerp(WIDTHS[i][1], WIDTHS[i + 1][1], (wdth - WIDTHS[i][0]) / 25);
    const font = (size.w * 0.965) / em;
    const tall = size.h * (size.wide ? (size.h < 520 ? 0.5 : 0.62) : size.start.span * 0.66);
    const from = clamp(tall / ((size.w * 0.965 / WIDTHS[0][1]) * CAP), 0.6, 1.75);
    // su schermi larghi, da schiacciata, la parola resta sotto i pulsanti della scheda finale
    const ground = size.h < 520 ? 7 : 14;
    const room = size.h * (1 - ground / 100) - size.finalBottom - 24;
    const flat = (size.w * 0.965 / WIDTHS[WIDTHS.length - 1][1]) * CAP;
    const scale = lerp(from, size.wide ? clamp(room / flat, 0.45, 0.92) : 1.05, t);
    word.style.fontSize = `${font.toFixed(1)}px`;
    word.style.fontVariationSettings = `"wdth" ${wdth.toFixed(1)}`;
    word.style.transform = `translateX(-50%) scaleY(${scale.toFixed(4)})`;
    // la parola scende sul piano insieme al burger
    const end = smooth(BUILT - 0.06, 0.97, p);
    word.style.bottom = `${(size.wide ? lerp(27, ground, t) : lerp(size.start.floor + 4, size.end.floor + 1, end)).toFixed(2)}%`;
  }

  /* ---------- disegno ---------- */

  function placePoster() {
    // stessa inquadratura del primo fotogramma 3D, così lo scambio non si nota
    const f = frameFor(0);
    const h = Math.min(size.h * f.span / 0.94, (size.w * f.spanX / 0.94) * 1.65);
    // solo transform: la pagina non si sposta mentre carica
    poster.style.transform = `translate(-50%, -50%) translate(${f.x * size.w}px, ${-f.y * size.h}px) scale(${h / size.h})`;
    poster.style.visibility = 'visible';
  }

  function drawSprites(p) {
    const f = frameFor(p);
    const states = LAYERS.map(layer => ({ layer, ...landing(layer, p) }));
    const crown = states[states.length - 1];
    const top = crown.layer.y + crown.layer.up * (1 - crown.fall) + 0.77;
    const tall = Math.max(HEIGHT, top);
    const unit = Math.min(size.h * f.span * 0.92 / tall, size.w * f.spanX / 2.75);
    const k = unit / sprites.unit;
    const floor = size.h * (0.5 - f.y) + (tall * unit) / 2;
    spriteBox.style.transform = `translate(${size.w * (0.5 + f.x)}px, ${floor}px) scale(${k})`;
    states.forEach(({ layer, fall }, i) => {
      const away = 1 - fall;
      layers[i].style.transform = `translateY(${-layer.up * away * sprites.unit}px) rotate(${(i % 2 ? 1 : -1) * 3 * away}deg)`;
    });
  }

  function draw() {
    const p = current;
    squash(p);
    if (mode === '3d') {
      burger.layout({ width: size.w, height: size.h, ...frameFor(p), dpr: burger.dpr || undefined });
      burger.set(p, spin);
      burger.render();
    } else if (mode === 'sprite') {
      drawSprites(p);
    }

    const out = smooth(0.05, 0.2, p);
    intro.style.opacity = 1 - out;
    intro.style.transform = `translateY(${-40 * out}px)`;
    intro.style.visibility = out > 0.98 ? 'hidden' : '';
    const done = smooth(BUILT + 0.02, 0.93, p);
    final.style.opacity = done;
    final.style.transform = `translateY(${36 * (1 - done)}px)`;
    final.style.visibility = done < 0.05 ? 'hidden' : 'visible';
    if (mode === 'poster') poster.style.opacity = 1 - smooth(0.04, 0.12, p);
    drawLabel(p);
  }

  /* Etichetta dell'ingrediente che sta scendendo: accanto allo strato su schermi larghi, in basso su telefono. */
  let shown = '';
  function drawLabel(p) {
    let active = null;
    if (mode !== 'poster' && p > 0.09 && p < BUILT + 0.02) {
      LAYERS.forEach(layer => {
        if (LABELS[layer.id] && landing(layer, p).t > 0.42) active = layer;
      });
    }
    const id = active ? active.id : '';
    if (id !== shown) {
      shown = id;
      label.classList.toggle('is-on', Boolean(id));
      if (id) {
        const [name, note] = LABELS[id];
        label.innerHTML = `<strong>${name}</strong><span>${note}</span>`;
        label.classList.remove('is-new');
        void label.offsetWidth;
        label.classList.add('is-new');
      }
    }
    if (!id || !size.wide) {
      label.style.transform = '';
      return;
    }
    const index = LAYERS.indexOf(active);
    const side = index % 2 ? 1 : -1;
    const { fall } = landing(active, p);
    let point;
    if (mode === '3d') point = burger.anchor(id, side);
    else {
      const m = new DOMMatrixReadOnly(spriteBox.style.transform);
      point = { x: m.e + side * 270 * m.a, y: m.f - (active.y + active.up * (1 - fall) + 0.08) * sprites.unit * m.a };
    }
    label.dataset.side = side > 0 ? 'right' : 'left';
    label.style.transform = side > 0
      ? `translate(${point.x + 28}px, ${point.y}px) translateY(-50%)`
      : `translate(${point.x - 28}px, ${point.y}px) translate(-100%, -50%)`;
  }

  /* ---------- ciclo ---------- */

  const slow = { n: 0, sum: 0 };
  function watchSpeed(dt) {
    // salto i primi fotogrammi (compilazione shader) e le pause
    if (mode !== '3d' || forced === '3d' || dt > 400) return;
    slow.n += 1;
    if (slow.n <= 6) return;
    slow.sum += dt;
    if (slow.n < 36) return;
    const mean = slow.sum / (slow.n - 6);
    slow.n = 6;
    slow.sum = 0;
    if (mean < 27) return;
    if (burger.dpr > 1) burger.setDpr(Math.max(1, burger.dpr * 0.72));
    else if (mean > 48) useSprites();
  }

  function tick(now) {
    raf = 0;
    const dt = last ? now - last : 16;
    if (last) watchSpeed(dt);
    last = now;
    const ease = 1 - Math.exp(-Math.min(dt, 64) / 95);
    current += (target - current) * ease;
    spin += (spinTarget - spin) * ease;
    const settled = Math.abs(target - current) < 0.0004 && Math.abs(spinTarget - spin) < 0.001;
    if (settled) { current = target; spin = spinTarget; }
    draw();
    if (settled || !visible) last = 0;
    else raf = requestAnimationFrame(tick);
  }

  function wake() {
    if (!raf && visible) raf = requestAnimationFrame(tick);
  }

  function readScroll() {
    const box = root.getBoundingClientRect();
    const room = box.height - size.h;
    target = room > 0 ? clamp(-box.top / room) : 0;
    wake();
  }

  /* ---------- livelli ---------- */

  function setMode(next) {
    mode = next;
    root.dataset.mode = next;
    wake();
  }

  function useSprites() {
    if (!layers) {
      spriteBox.innerHTML = LAYERS.map(({ id }) => {
        const s = sprites.layers[id];
        return `<img src="${DIR}strato-${id}.webp?v=${ASSET_VERSION}" alt="" width="${s.w}" height="${s.h}" decoding="async"
          style="left:${s.x - sprites.size / 2}px;top:${s.y - sprites.floor}px">`;
      }).join('');
      layers = [...spriteBox.children];
    }
    Promise.all(layers.map(img => img.decode().catch(() => {}))).then(() => {
      const old = burger;
      setMode('sprite');
      burger = null;
      old?.dispose();
    });
  }

  function gpuOk() {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return !/swiftshader|llvmpipe|software|basic render/i.test(name);
    } catch {
      return false;
    }
  }

  async function use3d() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const lite = coarse || size.w < 900 || (navigator.deviceMemory || 8) <= 4;
    const { mountBurger } = await import(`/js/burger3d.js?v=${ASSET_VERSION}`);
    burger = await mountBurger({
      canvas, lite, url: `${DIR}${lite ? 'burger-lite' : 'burger'}.glb?v=${ASSET_VERSION}`, maxDpr: lite ? 1.75 : 2,
    });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); useSprites(); }, { once: true });
    setMode('3d');
  }

  function choose() {
    if (forced === '3d') return use3d();
    if (forced === 'sprite') return useSprites();
    const weak = (navigator.deviceMemory && navigator.deviceMemory < 2) || (navigator.hardwareConcurrency || 4) < 3;
    if (weak || navigator.connection?.saveData || !gpuOk()) return useSprites();
    return use3d();
  }

  function load() {
    Promise.resolve().then(choose).catch(error => {
      console.warn('Burger 3D non disponibile, uso le immagini:', error);
      useSprites();
    });
  }

  /* ---------- interazione: si gira trascinando ---------- */

  function bindDrag() {
    let from = null;
    stage.addEventListener('pointerdown', event => {
      if (mode !== '3d' || event.target.closest('a, button')) return;
      from = { x: event.clientX, spin: spinTarget };
    });
    window.addEventListener('pointermove', event => {
      if (!from) return;
      spinTarget = from.spin + (event.clientX - from.x) * 0.008;
      stage.classList.add('is-dragging');
      wake();
    }, { passive: true });
    ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, () => {
      from = null;
      stage.classList.remove('is-dragging');
    }));
  }

  /* ---------- avvio ---------- */

  function still() {
    // Meno movimento: niente scroll lungo, il burger è già montato.
    root.dataset.mode = 'still';
    mode = 'still';
    word.removeAttribute('style');
    intro.removeAttribute('style');
    final.removeAttribute('style');
    measure();
    squash(BUILT);
    word.style.bottom = `${size.wide ? 28 : size.start.floor + 1}%`;
  }

  measure();
  if (calm.matches && !forced) {
    still();
    window.addEventListener('resize', still);
    return;
  }

  root.dataset.mode = 'poster';
  placePoster();
  readScroll();
  current = target;
  draw();
  window.addEventListener('scroll', readScroll, { passive: true });
  const resized = new ResizeObserver(() => { measure(); placePoster(); readScroll(); });
  // anche i testi: descrizione e prezzo arrivano dal menù e cambiano lo spazio libero
  [stage, intro, final].forEach(box => resized.observe(box));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) readScroll();
  }).observe(root);
  document.fonts?.ready.then(wake);
  bindDrag();

  // Il 3D parte solo a pagina pronta e quando il browser ha un attimo libero.
  const idle = window.requestIdleCallback || (run => setTimeout(run, 200));
  const go = () => idle(load, { timeout: 1500 });
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}
