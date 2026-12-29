// Fotografa il modello 3D: poster iniziale, burger montato e un ritaglio per ingrediente.
// Servono a chi non ha WebGL, ha un dispositivo lento o preferisce meno animazioni.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = path.join(__dirname, '../../src/main/resources/static');
const out = path.join(root, 'images/3d');
const SIZE = 900;

(async () => {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/') { res.setHeader('content-type', 'text/html'); return res.end('<canvas id="c"></canvas>'); }
    const file = path.join(root, path.normalize(url));
    res.setHeader('content-type', url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
    return res.end(fs.readFileSync(file));
  }).listen(0);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}`);
  const ids = await page.evaluate(async size => {
    const { mountBurger } = await import('/js/burger3d.js');
    window.b = await mountBurger({ canvas: document.getElementById('c'), url: '/images/3d/burger.glb' });
    window.snap = () => { b.render(); return document.getElementById('c').toDataURL(); };
    b.layout({ width: size, height: size, dpr: 1 });
    b.set({ build: 1, yaw: 0.75, mood: 1, pitch: 0.17, span: 0.9, spanX: 0.94 }, 0);
    return b.parts.map(part => part.id);
  }, SIZE);
  const grab = async fn => Buffer.from((await page.evaluate(fn)).split(',')[1], 'base64');

  const meta = { size: SIZE, layers: {} };
  await page.evaluate(() => { b.isolate(null); b.bare(true); b.set({ yaw: 2.35 }); });
  await sharp(await grab(() => window.snap())).webp({ quality: 86 }).toFile(path.join(out, 'burger-montato.webp'));
  // gli strati 2D restano nella luce della brace: si vedono soprattutto al buio
  await page.evaluate(() => b.set({ yaw: 0.75, mood: 0.45 }));
  for (const id of ids) {
    await page.evaluate(x => b.isolate(x), id);
    const png = await grab(() => window.snap());
    const { data, info } = await sharp(png).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 2 }).toBuffer({ resolveWithObject: true });
    await sharp(data).webp({ quality: 82 }).toFile(path.join(out, `strato-${id}.webp`));
    meta.layers[id] = { x: -info.trimOffsetLeft, y: -info.trimOffsetTop, w: info.width, h: info.height };
  }
  meta.unit = await page.evaluate(() => b.unit());
  meta.floor = SIZE / 2 + 0.95 * meta.unit;

  // primo fotogramma, in orizzontale e in verticale
  meta.poster = {};
  for (const [name, tilt, size] of [['wide', 0.62, 1200], ['tall', 0.2, 1200]]) {
    await page.evaluate(([t, z]) => {
      b.isolate(null);
      b.bare(true);
      b.layout({ width: z, height: z, dpr: 1 });
      b.set({ build: 0, yaw: -0.4, mood: 0, pitch: 0.1, tilt: t, span: 0.96, spanX: 0.96 }, 0);
    }, [tilt, size]);
    await sharp(await grab(() => window.snap())).webp({ quality: 78 }).toFile(path.join(out, `poster-${name}.webp`));
    meta.poster[name] = { size, unit: await page.evaluate(() => b.unit()) };
  }
  fs.writeFileSync(path.join(__dirname, 'src/sprites.json'), `${JSON.stringify(meta, null, 1)}\n`);
  await browser.close();
  server.close();
  for (const f of fs.readdirSync(out)) console.log(f, (fs.statSync(path.join(out, f)).size / 1024).toFixed(0), 'KB');
})();
