/* Smash burger 3D della homepage. Modello: build_model.py. */
import {
  ACESFilmicToneMapping, BackSide, CanvasTexture, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial,
  SphereGeometry, SRGBColorSpace, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BUILT, HEIGHT, LAYERS, landing, lerp, smooth } from './layers.js';

const LOOK = {
  corona: { clearcoat: 0.45, clearcoatRoughness: 0.34, normal: 0.9 },
  base: { clearcoat: 0.08, clearcoatRoughness: 0.5, normal: 0.9 },
  smash: { clearcoat: 0.3, clearcoatRoughness: 0.32, normal: 1.25 },
  cheddar1: { clearcoat: 0.55, clearcoatRoughness: 0.22, normal: 0.8, glow: 0.10 },
  cheddar2: { clearcoat: 0.55, clearcoatRoughness: 0.22, normal: 0.8, glow: 0.10 },
  bacon: { clearcoat: 0.6, clearcoatRoughness: 0.25, normal: 1 },
  tartufo1: { clearcoat: 0.35, clearcoatRoughness: 0.3, normal: 0.9, glow: 0.05 },
  tartufo2: { clearcoat: 0.35, clearcoatRoughness: 0.3, normal: 0.9, glow: 0.05 },
};

/* Set fotografico: grandi pannelli luminosi, come un softbox sul bancone. Nessun file HDR da scaricare. */
function studio(renderer) {
  const scene = new Scene();
  const room = new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: 0x15110d, side: BackSide }));
  scene.add(room);
  const panel = (x, y, z, w, h, color, power) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(-7, 8, 5, 9, 6, 0xfff0dc, 7);       // chiave, in alto a sinistra
  panel(9, 4, 3, 3, 8, 0xffe2bd, 3.2);      // riempimento caldo
  panel(-9, 3, -7, 4, 8, 0xffd19a, 9);      // controluce
  panel(8, 5, -8, 5, 7, 0xdfe9ff, 6);       // controluce freddo
  panel(0, -7, 6, 14, 5, 0xffa860, 1.1);   // rimbalzo del bancone
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  return target.texture;
}

function material(source, look, uniforms) {
  const m = new MeshPhysicalMaterial({
    map: source.map, normalMap: source.normalMap, roughnessMap: source.roughnessMap, aoMap: source.aoMap,
    roughness: 1, metalness: 0, clearcoat: look.clearcoat, clearcoatRoughness: look.clearcoatRoughness,
    aoMapIntensity: 1,
  });
  m.normalScale.copy(source.normalScale).multiplyScalar(look.normal);
  if (look.glow) {
    // luce che filtra: basta un velo del colore stesso, il subsurface vero costerebbe troppo su mobile
    m.emissive.set(0xffffff);
    m.emissiveMap = source.map;
    m.emissiveIntensity = look.glow;
  }
  // Tra uno strato e l'altro la luce ambiente non arriva: scurisce verso l'interno quando il burger si chiude.
  m.onBeforeCompile = shader => {
    shader.uniforms.uClose = uniforms.close;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLocal = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;\nuniform vec4 uClose;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float rr = length(vLocal.xz);
        float inner = smoothstep(0.80, 1.10, rr);
        float below = mix(1.0, mix(0.12, 1.0, max(inner, smoothstep(0.0, 0.10, uClose.x - vLocal.y))), uClose.y);
        float above = mix(1.0, mix(0.12, 1.0, max(inner, smoothstep(0.0, 0.10, vLocal.y - uClose.z))), uClose.w);
        float shut = below * above;
        reflectedLight.indirectDiffuse *= shut;
        reflectedLight.indirectSpecular *= shut * shut;
        reflectedLight.directDiffuse *= mix(1.0, shut, 0.6);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= shut * shut;
        #endif`);
  };
  return m;
}

export async function mountBurger({ canvas, url, lite = false, maxDpr = 2 }) {
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.62;
  const camera = new PerspectiveCamera(24, 1, 1, 40);

  const key = new DirectionalLight(0xfff1de, 2.7);
  key.position.set(-3.2, 5.4, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 2.9, bottom: -2.4, near: 1, far: 14 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.018;
  key.shadow.radius = 5;
  const rim = new DirectionalLight(0xffc98a, 2.2);
  rim.position.set(4.5, 2.6, -4.5);
  scene.add(key, key.target, rim);

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const source = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (o.isMesh) source[o.name || o.parent.name] = o; });

  const burger = new Group();
  scene.add(burger);
  const parts = LAYERS.map(layer => {
    const src = source[layer.mesh];
    const uniforms = { close: { value: new Vector4(9, 0, -9, 0) } };
    const mesh = new Mesh(src.geometry, material(src.material, LOOK[layer.mesh], uniforms));
    // la quantizzazione sposta scala e origine sul nodo
    src.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = mesh.receiveShadow = true;
    const holder = new Group();
    holder.add(mesh);
    burger.add(holder);
    return { ...layer, holder, mesh, uniforms };
  });

  const floor = new Mesh(new PlaneGeometry(12, 12), new ShadowMaterial({ color: 0x000000, opacity: 0.55 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  // ombra di contatto morbida, disegnata una volta sola
  const pad = document.createElement('canvas');
  pad.width = pad.height = 128;
  const ink = pad.getContext('2d');
  const fade = ink.createRadialGradient(64, 64, 20, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,.85)');
  fade.addColorStop(0.45, 'rgba(0,0,0,.45)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ink.fillStyle = fade;
  ink.fillRect(0, 0, 128, 128);
  const contact = new Mesh(new PlaneGeometry(4, 4),
    new MeshBasicMaterial({ map: new CanvasTexture(pad), transparent: true, depthWrite: false, toneMapped: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.002;
  scene.add(floor, contact);

  const view = { x: 0, y: 0, span: 1, w: 1, h: 1, dpr: 1 };
  let progress = 0;
  let spin = 0;

  function pose(p) {
    const build = Math.min(1, p / BUILT);
    const turn = smooth(BUILT, 1, p);
    const local = parts.map(part => landing(part, p));
    parts.forEach((part, i) => {
      const { t, fall } = local[i];
      const y = part.y + part.up * (1 - fall);
      part.now = y;
      part.holder.position.set(0, y, 0);
      const away = 1 - fall;
      const side = i % 2 ? 1 : -1;
      part.holder.rotation.set(0.10 * away * side, (part.turn || 0) + 0.9 * away * side, 0.07 * away * -side);
      if (part.press) {
        const k = 1 - smooth(0.55, 1, t);
        part.holder.scale.set(1 - 0.13 * k, 1 + 0.55 * k, 1 - 0.13 * k);
      }
      if (part.melt && part.mesh.morphTargetInfluences) part.mesh.morphTargetInfluences[0] = 1 - smooth(0.45, 1, t);
    });
    // quanto è chiuso ogni strato rispetto ai vicini
    parts.forEach((part, i) => {
      const up = parts[i + 1];
      const down = parts[i - 1];
      const u = part.uniforms.close.value;
      if (up) { u.x = up.now + 0.02; u.y = 1 - smooth(0.02, 0.5, (up.now - part.now) - (up.y - part.y)); }
      if (down) { u.z = part.now; u.w = 1 - smooth(0.02, 0.5, (part.now - down.now) - (part.y - down.y)); }
    });
    // piccolo contraccolpo quando il pane chiude il burger
    const hit = build >= 1 ? Math.exp(-(p - BUILT) * 42) * Math.sin((p - BUILT) * 120) * 0.05 : 0;
    burger.scale.set(1 + hit * 0.5, 1 - hit, 1 + hit * 0.5);
    burger.rotation.y = -0.35 + 0.75 * build + turn * 1.25 + spin;
    return { build, turn };
  }

  function frame() {
    const { build, turn } = pose(progress);
    const open = 1 - smooth(0.1, 1, build);
    const top = parts[parts.length - 1].now + 0.75;
    const tall = Math.max(HEIGHT, top);
    const aspect = view.w / view.h;
    const pitch = lerp(0.17, 0.13, open) + turn * 0.02;
    // la camera segue l'altezza della pila: sempre tutta dentro l'area assegnata
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const needH = (tall * 1.06) / (2 * half * view.span);
    const needW = 2.75 / (2 * half * aspect * view.spanX);
    const dist = Math.max(needH, needW) + 1.1;
    const cy = tall * 0.5;
    camera.aspect = aspect;
    camera.position.set(0, cy + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
    camera.lookAt(0, cy, 0);
    camera.setViewOffset(view.w, view.h, -view.x * view.w, view.y * view.h, view.w, view.h);
    camera.updateProjectionMatrix();
    floor.material.opacity = 0.26;
    key.target.position.set(0, cy * 0.8, 0);
    key.position.set(-3.2, 5.4 + cy * 0.8, 4.2);
    renderer.render(scene, camera);
  }

  const api = {
    parts,
    /* x, y: spostamento del centro in frazioni del canvas; span: quota di altezza (e larghezza) occupata dal burger */
    layout({ width, height, x = 0, y = 0, span = 0.9, spanX = 0.9, dpr = window.devicePixelRatio || 1 }) {
      Object.assign(view, { x, y, span, spanX, w: width, h: height, dpr: Math.min(dpr, maxDpr) });
      renderer.setPixelRatio(view.dpr);
      renderer.setSize(width, height, false);
    },
    setDpr(dpr) { view.dpr = dpr; renderer.setPixelRatio(dpr); renderer.setSize(view.w, view.h, false); },
    get dpr() { return view.dpr; },
    set(p, extraSpin = 0) { progress = p; spin = extraSpin; },
    /* Punto sullo schermo (px) del bordo di un ingrediente: serve alle etichette. */
    anchor(id, side = 1) {
      const part = parts.find(entry => entry.id === id);
      const v = new Vector3(0, part.now + 0.08, 0).project(camera);
      const e = new Vector3(1.05, part.now + 0.08, 0).project(camera);
      return { x: (v.x + (e.x - v.x) * side + 1) / 2 * view.w, y: (1 - v.y) / 2 * view.h };
    },
    shadows(on) { floor.visible = contact.visible = on; },
    isolate(id) { parts.forEach(part => { part.mesh.visible = !id || part.id === id; }); floor.visible = contact.visible = !id; },
    /* Pixel per unità e quota del piano d'appoggio: servono ai ritagli 2D di riserva. */
    scaleAtAxis() {
      frame();
      const y = h => (1 - new Vector3(0, h, 0).project(camera).y) / 2 * view.h;
      return { floor: y(0), unit: y(0) - y(1) };
    },
    render: frame,
    dispose() {
      renderer.dispose();
      scene.traverse(o => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose(); } });
    },
  };
  return api;
}
