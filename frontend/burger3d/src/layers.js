/* Dal basso verso l'alto. y: quota da montato; up: distanza da separato;
   over: sta sopra al logo quando il burger è aperto; at: finestra di scroll [inizio, fine] in cui l'ingrediente va al suo posto. */
export const LAYERS = [
  { id: 'base', mesh: 'base', y: 0, up: 0, at: [0, 0.01] },
  { id: 'maionese', mesh: 'maionese', y: 0.425, up: 0.12, at: [0.01, 0.10] },
  { id: 'insalata', mesh: 'insalata', y: 0.495, up: 0.36, at: [0.05, 0.20] },
  { id: 'hamburger', mesh: 'hamburger', y: 0.515, up: 0.72, at: [0.12, 0.32], turn: 0.4, press: true },
  { id: 'cheddar', mesh: 'cheddar', y: 0.90, up: 0.92, at: [0.26, 0.50], turn: 0.5, melt: true, over: true },
  { id: 'bacon', mesh: 'bacon', y: 0.94, up: 1.16, at: [0.40, 0.66], over: true },
  { id: 'ketchup', mesh: 'ketchup', y: 1.07, up: 1.42, at: [0.56, 0.84], over: true },
  { id: 'corona', mesh: 'corona', y: 1.115, up: 1.66, at: [0.66, 1.0], over: true },
];

export const HEIGHT = 1.92;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/* Quanto un ingrediente è sceso (0 = sospeso, 1 = al suo posto): parte piano e atterra in fretta.
   build: 0 = tutto sospeso, 1 = burger chiuso. */
export function landing(layer, build) {
  const t = clamp((clamp(build) - layer.at[0]) / (layer.at[1] - layer.at[0]));
  return { t, fall: t * t * (1.9 - 0.9 * t) };
}

export const heightOf = (layer, build, gap = 0) => layer.y + layer.up * (1 - landing(layer, build).fall) + (layer.over ? gap : 0);

/* Misure a burger aperto: cima della carne e sotto del cheddar (lì in mezzo sta il logo), cima del pane. */
export const OPEN = { below: 1.64, above: 1.80, top: 3.55 };

/* Inquadratura: la usano sia la camera 3D sia le immagini 2D di riserva, così coincidono.
   tilt: inclinazione della pila; span, spanX: quota di schermo da occupare; zoom: quanto ci si avvicina;
   focus e aim: ingrediente da guardare (quota) e quanto spostarsi verso di lui; gap: spazio aperto per il logo;
   px e fix: pixel per unità imposti dalla pagina, e quanto contano rispetto al calcolo automatico. */
export const HALF_FOV = Math.tan((24 * Math.PI) / 360);
export function framing({ w, h, build, tilt = 0, span = 0.9, spanX = 0.9, zoom = 1, focus = 1, aim = 0, gap = 0, px = 100, fix = 0 }) {
  const tall = Math.max(HEIGHT, heightOf(LAYERS[LAYERS.length - 1], build, gap) + 0.77);
  const c = Math.abs(Math.cos(tilt));
  const s = Math.abs(Math.sin(tilt));
  const needH = ((tall * c + 2.1 * s) * 1.06) / (2 * HALF_FOV * span);
  const needW = (2.35 * c + tall * s) / (2 * HALF_FOV * (w / h) * spanX);
  const dist = lerp(Math.max(needH, needW) / zoom + 0.9, h / (2 * HALF_FOV * px), fix);
  return { tall, dist, shift: (focus - tall / 2) * aim, unit: h / (2 * HALF_FOV * dist) };
}
