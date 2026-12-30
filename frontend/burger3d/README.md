# Burger 3D della homepage

Il burger è l'El Clasico del menù: otto strati generati da `build_model.py`, senza modelli o foto di terzi. A inizio pagina è aperto con il logo nel mezzo; scorrendo il logo va nell'intestazione e il burger si chiude.

| Comando | Cosa fa |
| --- | --- |
| `npm install` | Installa gli strumenti (Three.js, esbuild, gltf-transform). Servono anche Python 3 con numpy, scipy e Pillow |
| `npm run model` | Genera e comprime `burger.glb` (computer) e `burger-lite.glb` (telefono) in `static/images/3d` |
| `npm run bundle` | Compila `src/` in `static/js/hero.js` e `static/js/burger3d.js` |
| `npm run fallback` | Rifà burger montato e ritagli 2D fotografando il modello (richiede Playwright) |
| `npm run build` | Tutto quanto, in ordine |

- `src/layers.js`: ordine e quote degli ingredienti, più l'inquadratura usata sia dal 3D sia dalle immagini 2D.
- `src/hero.js`: la regia. Una timeline GSAP legata allo scroll muove camera, luce e testi; sceglie tra 3D, ritagli 2D e
  immagine ferma. Contiene anche il parallasse delle foto grandi (`data-drift`).
- `src/burger3d.js`: luci, materiali, piastra, fumo, braci e scintille.

Per provare un livello preciso: `/?burger=3d` oppure `/?burger=sprite`. Dopo una modifica agli asset, alza
`ASSET_VERSION` in `src/hero.js` e i `?v=` in `index.html`: i file statici restano in cache 30 giorni.

React Three Fiber non è usato: il sito non è in React e aggiungerlo solo per la hero peserebbe senza vantaggi.
