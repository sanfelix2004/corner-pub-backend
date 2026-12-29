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

/* Da qui in poi il burger è chiuso e gira su se stesso. */
export const BUILT = 0.8;

/* Quanto un ingrediente è sceso (0 = sospeso, 1 = al suo posto): parte piano e atterra in fretta. */
export function landing(layer, p) {
  const t = clamp((clamp(p / BUILT) - layer.at[0]) / (layer.at[1] - layer.at[0]));
  return { t, fall: t * t * (1.9 - 0.9 * t) };
}
