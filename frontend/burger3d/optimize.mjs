// Comprime i GLB grezzi: texture WebP, mesh quantizzate e codificate con meshopt.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, statSync, existsSync } from 'node:fs';

const src = process.argv[2] || 'build';
const out = process.argv[3] || '../../src/main/resources/static/images/3d';
mkdirSync(out, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

for (const name of ['burger', 'burger-lite']) {
  if (!existsSync(`${src}/${name}-raw.glb`)) continue;
  const doc = await io.read(`${src}/${name}-raw.glb`);
  await doc.transform(
    dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, quality: 82 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/, quality: 66 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /(occlusion|metallicRoughness)/, quality: 60 }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  await io.write(`${out}/${name}.glb`, doc);
  console.log(name, (statSync(`${out}/${name}.glb`).size / 1024).toFixed(0), 'KB');
}
