# Burger 3D della homepage

Il burger è il Truffle smash del menù: nove strati generati da `build_model.py`, senza modelli o foto di terzi.

| Comando | Cosa fa |
| --- | --- |
| `npm install` | Installa gli strumenti (Three.js, esbuild, gltf-transform). Servono anche Python 3 con numpy, scipy e Pillow |
| `npm run model` | Genera e comprime `burger.glb` (computer) e `burger-lite.glb` (telefono) in `static/images/3d` |
| `npm run bundle` | Compila `src/` in `static/js/hero.js` e `static/js/burger3d.js` |
| `npm run fallback` | Rifà poster e ritagli 2D fotografando il modello (richiede Playwright) |
| `npm run build` | Tutto quanto, in ordine |

- `src/layers.js`: ordine, quote e tempi di scroll di ogni ingrediente.
- `src/hero.js`: scroll, parola "SMASH", etichette, scelta tra 3D, ritagli 2D e immagine ferma.
- `src/burger3d.js`: luci, materiali e camera.

Per provare un livello preciso: `/?burger=3d` oppure `/?burger=sprite`. Dopo una modifica agli asset, alza
`ASSET_VERSION` in `src/hero.js` e i `?v=` in `index.html`: i file statici restano in cache 30 giorni.
