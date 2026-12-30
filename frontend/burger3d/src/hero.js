/* Hero del Corner Pub: il logo sta nel mezzo del burger aperto; con lo scroll va nell'intestazione
   e il burger si monta sulla brace. Si parte dai ritagli 2D, il 3D subentra se il dispositivo lo regge; con "riduci
   movimento" resta un'immagine ferma. */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LAYERS, OPEN, framing, landing, lerp } from './layers.js';
import sprites from './sprites.json';

gsap.registerPlugin(ScrollTrigger);

const ASSET_VERSION = '4';
const DIR = '/images/3d/';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const portrait = window.matchMedia('(max-width: 639px), (orientation: portrait)');
const forced = new URLSearchParams(window.location.search).get('burger');

const root = document.querySelector('[data-hero]');
if (root) start();
if (!calm.matches) parallax();

/* Le grandi foto scorrono un po' più lente della pagina. */
function parallax() {
  gsap.utils.toArray('[data-drift]').forEach(media => {
    gsap.fromTo(media, { yPercent: -7 }, {
      yPercent: 7, ease: 'none',
      scrollTrigger: { trigger: media.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });
}

function start() {
  const $ = name => root.querySelector(`[data-hero-${name}]`);
  const stage = $('stage');
  const canvas = $('canvas');
  const logo = $('logo');
  const brand = document.querySelector('.site-header .brand');
  const spriteBox = $('sprites');
  const intro = $('intro');
  const final = $('final');
  const served = $('served');
  const beats = [...root.querySelectorAll('[data-hero-beat]')];

  if (calm.matches && !forced) {
    root.dataset.mode = 'still';
    return;
  }

  let mode = 'sprite';
  let burger = null;
  let layers = null;
  let visible = true;
  let spin = 0;
  let spinTarget = 0;
  let timeline = null;
  const size = { w: 1, h: 1, wide: true };
  const shot = {};

  /* ---------- regia ---------- */

  function measure() {
    size.w = stage.clientWidth;
    size.h = stage.clientHeight;
    size.wide = !portrait.matches;
  }

  /* In verticale il burger sta sopra al testo: quanto spazio resta dipende dal telefono. */
  function above(box) {
    const top = (document.getElementById('siteHeader')?.offsetHeight || 64) + 4;
    const bottom = Math.max(top + 120, box.offsetTop - 12);
    return { y: 0.5 - (top + bottom) / 2 / size.h, span: (bottom - top) / size.h };
  }

  /* Inquadratura di partenza: il burger aperto si allarga quanto serve per lasciare il logo nel mezzo. */
  function opening() {
    const solid = OPEN.above - OPEN.below;
    const full = OPEN.top - solid;
    const pose = (px, hole) => {
      const gap = hole / px - solid;
      return { px, gap, focus: (OPEN.below + OPEN.above + gap) / 2 };
    };
    if (size.wide) {
      const hole = Math.max(logo.offsetWidth, intro.offsetWidth) + size.w * 0.1;
      const px = Math.min((size.w * 1.03 - hole) / full, size.h * 0.31);
      return { ...pose(px, hole), tilt: 1.47, x: 0, y: 0.5 - logo.offsetTop / size.h };
    }
    const top = (document.getElementById('siteHeader')?.offsetHeight || 64) + 8;
    const room = intro.offsetTop - 18 - top;
    const hole = logo.offsetHeight + 56;
    const px = Math.min((room - hole) / (full + 0.12), size.w * 0.41);
    const middle = top + (room - px * full - hole) / 2 + px * (OPEN.top - OPEN.above) + hole / 2;
    logo.style.top = `${middle}px`;
    return { ...pose(px, hole), tilt: 0, x: 0, y: 0.5 - middle / size.h };
  }

  const heightNear = id => LAYERS.find(layer => layer.id === id).y + 0.1;

  function direct() {
    timeline?.scrollTrigger?.kill();
    timeline?.kill();
    gsap.set([logo, intro, final, ...beats], { clearProps: 'all' });
    measure();

    const wide = size.wide;
    const mid = wide ? null : above(beats[0]);
    const last = wide ? null : above(final);
    Object.assign(shot, {
      build: 0, yaw: -0.4, pitch: 0.1, zoom: 1, aim: 1, mood: 0, settle: 0, fix: 1,
      span: wide ? 0.86 : mid.span, spanX: wide ? 0.6 : 0.98, ...opening(),
    });

    const at = (vars, from, to, ease = 'sine.inOut') => timeline.to(shot, { ...vars, duration: to - from, ease }, from);
    const side = value => (wide ? { x: value } : {});
    timeline = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6, onUpdate: wake },
      onUpdate: wake,
    });

    // 1. il logo lascia il centro del burger e diventa quello dell'intestazione
    const to = brand.firstElementChild.getBoundingClientRect();
    timeline.to(intro, { autoAlpha: 0, y: 40, duration: 0.05 }, 0.015);
    timeline.to(logo, {
      x: to.left + to.width / 2 - logo.offsetLeft, y: to.top + to.height / 2 - logo.offsetTop,
      scale: to.width / logo.offsetWidth, duration: 0.07, ease: 'power2.inOut',
    }, 0.015);
    timeline.to(logo, { opacity: 0, duration: 0.004 }, 0.086);
    timeline.fromTo(brand, { opacity: 0 }, { opacity: 1, duration: 0.012 }, 0.066);
    at({ build: 1 }, 0.06, 0.70, 'none');
    at({ yaw: 1.3 }, 0, 0.70, 'none');
    at({ tilt: 0, gap: 0, fix: 0, y: wide ? 0 : mid.y, ...side(0.22) }, 0.02, 0.16);
    // 2. la carne tocca la piastra: la camera ci va addosso
    at({ focus: heightNear('hamburger') }, 0.02, 0.16);
    at({ zoom: wide ? 1.9 : 1.5, pitch: 0.2 }, 0.11, 0.22);
    // 3. il cheddar
    at({ ...side(-0.23), focus: heightNear('hamburger') + 0.2, zoom: wide ? 1.75 : 1.5, pitch: 0.12 }, 0.255, 0.315);
    // 4. bacon, dall'altra parte
    at({ ...side(0.22), focus: heightNear('cheddar'), zoom: wide ? 1.7 : 1.45, pitch: 0.26 }, 0.415, 0.47);
    // 5. si allarga e il pane chiude
    at({ ...side(0.2), aim: 0, zoom: 1, span: wide ? 0.74 : mid.span, pitch: 0.1 }, 0.57, 0.70);
    at({ settle: 1 }, 0.70, 0.82, 'none');
    // 6. servito: il buio diventa rosso Corner
    timeline.fromTo(served, { '--open': 0 }, { '--open': 1, duration: 0.14, ease: 'power2.in' }, 0.72);
    at({ mood: 1 }, 0.72, 0.84);
    at({ yaw: 2.35, pitch: 0.14, ...(wide ? { x: 0.21, y: -0.5 * to.bottom / size.h, span: 0.8, spanX: 0.5 } : last) }, 0.70, 0.90);
    timeline.fromTo(final, { autoAlpha: 0, y: 44 }, { autoAlpha: 1, y: 0, duration: 0.07, ease: 'power2.out' }, 0.84);
    timeline.to({}, { duration: 0.09 }, 0.91);

    const times = [[0.15, 0.265], [0.32, 0.43], [0.475, 0.575], [0.60, 0.71]];
    beats.forEach((beat, i) => {
      const [from, to] = times[i];
      const line = beat.querySelector('strong');
      timeline.fromTo(beat, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.015 }, from);
      timeline.fromTo(line, { yPercent: 60, rotate: 3 }, { yPercent: 0, rotate: 0, duration: 0.035, ease: 'back.out(1.6)' }, from);
      timeline.to(beat, { autoAlpha: 0, y: -26, duration: 0.02 }, to - 0.02);
    });
    ScrollTrigger.refresh();
    wake();
  }

  /* ---------- disegno ---------- */

  function drawSprites() {
    const f = framing({ ...size, ...shot });
    const k = f.unit / sprites.unit;
    const cx = size.w * (0.5 + shot.x) - Math.sin(shot.tilt) * f.shift * f.unit;
    const cy = size.h * (0.5 - shot.y) + Math.cos(shot.tilt) * f.shift * f.unit;
    spriteBox.style.transform = `translate(${cx}px, ${cy}px) rotate(${shot.tilt}rad) scale(${k}) translateY(${(f.tall / 2) * sprites.unit}px)`;
    LAYERS.forEach((layer, i) => {
      const away = 1 - landing(layer, shot.build).fall;
      layers[i].style.transform = `translateY(${-(layer.up * away + (layer.over ? shot.gap : 0)) * sprites.unit}px) rotate(${(i % 2 ? 1 : -1) * 3 * away}deg)${layer.melt ? ` scaleY(${1 - 0.62 * away})` : ''}`;
    });
  }

  function draw(seconds) {
    if (mode === '3d') {
      burger.set({ ...shot, yaw: shot.yaw + spin }, seconds);
      burger.render();
    } else {
      drawSprites();
    }
  }

  /* ---------- ciclo: fumo e braci si muovono anche a pagina ferma ---------- */

  let raf = 0;
  let last = 0;
  let beat = 0;
  let clock = 0;
  const slow = { n: 0, sum: 0 };

  function watchSpeed(dt) {
    if (mode !== '3d' || forced === '3d' || dt > 400) return;
    slow.n += 1;
    if (slow.n <= 6) return; // i primi fotogrammi compilano gli shader
    slow.sum += dt;
    if (slow.n < 36) return;
    const mean = slow.sum / (slow.n - 6);
    slow.n = 6;
    slow.sum = 0;
    if (mean < 27) return;
    if (burger.dpr > 1) burger.setDpr(Math.max(1, burger.dpr * 0.72));
    else if (mean > 48) useSprites();
  }

  let dirty = true;
  function tick(now) {
    raf = 0;
    const dt = last ? now - last : 16;
    if (last) watchSpeed(dt);
    last = now;
    clock += Math.min(dt, 64) / 1000;
    spin = lerp(spin, spinTarget, 1 - Math.exp(-Math.min(dt, 64) / 95));
    // da fermi basta metà dei fotogrammi
    beat += 1;
    if (dirty || beat % 2 === 0) draw(clock);
    dirty = Math.abs(spin - spinTarget) > 0.001;
    if (visible && !document.hidden && (mode === '3d' || dirty)) raf = requestAnimationFrame(tick);
    else last = 0;
  }

  function wake() {
    dirty = true;
    if (!raf && visible) raf = requestAnimationFrame(tick);
  }

  /* ---------- livelli ---------- */

  function setMode(next) {
    mode = next;
    root.dataset.mode = next;
    wake();
  }

  function showSprites() {
    if (!layers) {
      spriteBox.innerHTML = LAYERS.map(({ id }) => {
        const s = sprites.layers[id];
        return `<img src="${DIR}strato-${id}.webp?v=${ASSET_VERSION}" alt="" width="${s.w}" height="${s.h}" decoding="async"
          style="left:${s.x - sprites.size / 2}px;top:${s.y - sprites.floor}px">`;
      }).join('');
      layers = [...spriteBox.children];
    }
    setMode('sprite');
  }

  function useSprites() {
    showSprites();
    burger?.dispose();
    burger = null;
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
      canvas, lite, url: `${DIR}${lite ? 'burger-lite' : 'burger'}.glb?v=3`, maxDpr: lite ? 1.75 : 2,
    });
    burger.layout({ width: size.w, height: size.h });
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

  /* ---------- si gira trascinando ---------- */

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

  showSprites();
  direct();
  let settle = 0;
  const resized = new ResizeObserver(() => {
    // la barra degli indirizzi non basta a rifare la regia; testi del menù e rotazione sì
    clearTimeout(settle);
    settle = setTimeout(() => {
      direct();
      burger?.layout({ width: size.w, height: size.h, dpr: burger.dpr });
    }, 80);
  });
  [stage, logo, intro, final].forEach(box => resized.observe(box));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  }).observe(root);
  document.addEventListener('visibilitychange', wake);
  bindDrag();

  // Il 3D parte solo a pagina pronta e quando il browser ha un attimo libero.
  const idle = window.requestIdleCallback || (run => setTimeout(run, 200));
  const go = () => idle(load, { timeout: 1500 });
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
}
