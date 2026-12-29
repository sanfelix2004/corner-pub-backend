/* Dal basso verso l'alto. y: quota da montato; up: distanza da separato;
   at: finestra di scroll [inizio, fine] in cui l'ingrediente va al suo posto. */
export const LAYERS = [
  { id: 'base', mesh: 'base', y: 0, up: 0, at: [0, 0.01] },
  { id: 'tartufo2', mesh: 'tartufo2', y: 0.425, up: 0.20, at: [0.02, 0.20] },
  { id: 'smash1', mesh: 'smash', y: 0.44, up: 0.52, at: [0.08, 0.32], turn: 0.4, press: true },
  { id: 'cheddar1', mesh: 'cheddar1', y: 0.638, up: 0.86, at: [0.18, 0.43], melt: true },
  { id: 'smash2', mesh: 'smash', y: 0.655, up: 1.16, at: [0.28, 0.54], turn: 2.7, press: true },
  { id: 'cheddar2', mesh: 'cheddar2', y: 0.856, up: 1.50, at: [0.38, 0.65], melt: true },
  { id: 'bacon', mesh: 'bacon', y: 0.892, up: 1.84, at: [0.48, 0.77] },
  { id: 'tartufo1', mesh: 'tartufo1', y: 1.02, up: 2.12, at: [0.58, 0.87] },
  { id: 'corona', mesh: 'corona', y: 1.075, up: 2.46, at: [0.66, 1.0] },
];

export const HEIGHT = 1.9;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/* Quanto un ingrediente è sceso (0 = sospeso, 1 = al suo posto): parte piano e atterra in fretta.
   build: 0 = tutto sospeso, 1 = burger chiuso. */
export function landing(layer, build) {
  const t = clamp((clamp(build) - layer.at[0]) / (layer.at[1] - layer.at[0]));
  return { t, fall: t * t * (1.9 - 0.9 * t) };
}

export const heightOf = (layer, build) => layer.y + layer.up * (1 - landing(layer, build).fall);

/* Inquadratura: la usano sia la camera 3D sia le immagini 2D di riserva, così coincidono.
   tilt: inclinazione della pila; span, spanX: quota di schermo da occupare; zoom: quanto ci si avvicina;
   focus e aim: ingrediente da guardare (quota) e quanto spostarsi verso di lui. */
export const HALF_FOV = Math.tan((24 * Math.PI) / 360);
export function framing({ w, h, build, tilt = 0, span = 0.9, spanX = 0.9, zoom = 1, focus = 1, aim = 0 }) {
  const tall = Math.max(HEIGHT, heightOf(LAYERS[LAYERS.length - 1], build) + 0.77);
  const c = Math.abs(Math.cos(tilt));
  const s = Math.abs(Math.sin(tilt));
  const needH = ((tall * c + 2.1 * s) * 1.06) / (2 * HALF_FOV * span);
  const needW = (2.35 * c + tall * s) / (2 * HALF_FOV * (w / h) * spanX);
  const dist = Math.max(needH, needW) / zoom + 0.9;
  return { tall, dist, shift: (focus - tall / 2) * aim, unit: h / (2 * HALF_FOV * dist) };
}
