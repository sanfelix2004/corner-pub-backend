/* Hamburger 3D della homepage (El Clasico). Modello: build_model.py. */
import {
  ACESFilmicToneMapping, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CustomBlending,
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping,
  DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, Scene, ShaderMaterial, ShadowMaterial, SphereGeometry,
  SRGBColorSpace, Vector3, Vector4, WebGLRenderer, ZeroFactor,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { LAYERS, clamp, framing, landing, lerp, smooth } from './layers.js';

/* grain, bump: scala e forza della grana fine; soft: quanto la luce gira attorno (pane, insalata, formaggio). */
const LOOK = {
  corona: { clearcoat: 0.30, clearcoatRoughness: 0.42, normal: 1, grain: 2.6, bump: 0.0016, soft: 0.35 },
  base: { clearcoat: 0.04, clearcoatRoughness: 0.6, normal: 1, grain: 2.6, bump: 0.0024, soft: 0.35 },
  hamburger: { clearcoat: 0.22, clearcoatRoughness: 0.30, normal: 1.15, grain: 2.2, bump: 0.0075, soft: 0.1 },
  insalata: { clearcoat: 0.18, clearcoatRoughness: 0.35, normal: 0.9, grain: 2.4, bump: 0.0014, soft: 0.6, glow: 0.05 },
  cheddar: { clearcoat: 0.28, clearcoatRoughness: 0.30, normal: 0.9, grain: 1.4, bump: 0.0008, soft: 0.5, glow: 0.05 },
  bacon: { clearcoat: 0.42, clearcoatRoughness: 0.28, normal: 1.1, grain: 2.2, bump: 0.0026, soft: 0.25 },
  ketchup: { clearcoat: 0.8, clearcoatRoughness: 0.14, normal: 0.9, grain: 1, bump: 0.0004, soft: 0.3, glow: 0.03 },
  maionese: { clearcoat: 0.35, clearcoatRoughness: 0.3, normal: 0.9, grain: 1, bump: 0.0006, soft: 0.5, glow: 0.04 },
};

/* Grana ripetibile (512 px): tiene nitidi gli ingredienti quando la camera si avvicina più della texture. */
function grainMap() {
  const S = 512;
  const data = new Uint8Array(S * S * 4);
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sum = new Float32Array(S * S);
  [[32, 0.42], [64, 0.30], [128, 0.18], [256, 0.10]].forEach(([n, amp]) => {
    const g = Float32Array.from({ length: n * n }, rnd);
    const cell = S / n;
    for (let y = 0; y < S; y += 1) {
      const fy = y / cell; const y0 = fy | 0; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      const a = y0 * n; const b = ((y0 + 1) % n) * n;
      for (let x = 0; x < S; x += 1) {
        const fx = x / cell; const x0 = fx | 0; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % n;
        sum[y * S + x] += amp * lerp(lerp(g[a + x0], g[a + x1], tx), lerp(g[b + x0], g[b + x1], tx), ty);
      }
    }
  });
  for (let i = 0; i < S * S; i += 1) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = clamp((sum[i] - 0.2) / 0.6) * 255;
    data[i * 4 + 3] = 255;
  }
  const t = new DataTexture(data, S, S);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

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
    shader.uniforms.uGrain = uniforms.grain;
    shader.uniforms.uSkin = { value: new Vector3(look.grain, look.bump, look.soft) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal; varying vec3 vObj; varying vec3 vFace;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLocal = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvec3 sz = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));\nvObj = transformed * sz; vFace = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLocal; varying vec3 vObj; varying vec3 vFace;
        uniform vec4 uClose; uniform sampler2D uGrain; uniform vec3 uSkin;
        float grainAt(vec3 q, vec3 w) {
          return dot(w, vec3(texture2D(uGrain, q.zy).r, texture2D(uGrain, q.xz).r, texture2D(uGrain, q.xy).r));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec3 gw = pow(abs(normalize(vFace)), vec3(4.0)); gw /= gw.x + gw.y + gw.z;
        float grain = grainAt(vObj * uSkin.x, gw);
        roughnessFactor = clamp(roughnessFactor + (grain - 0.5) * 0.22, 0.2, 1.0);
        diffuseColor.rgb *= 0.93 + 0.14 * grain;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(vViewPosition); vec3 sy = dFdy(vViewPosition);
          vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(grain) * r1 + dFdy(grain) * r2) * uSkin.y;
          normal = normalize(abs(det) * normal + grad);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          // la luce entra un poco e gira oltre l'ombra propria
          vec3 wrap = vec3(0.0);
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            float nl = dot(normal, directionalLights[i].direction);
            wrap += directionalLights[i].color * (clamp((nl + 0.5) / 1.5, 0.0, 1.0) - clamp(nl, 0.0, 1.0));
          }
          reflectedLight.indirectDiffuse += wrap * diffuseColor.rgb * uSkin.z * 0.10;
        }
        #endif`)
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

/* Luce che si somma alla pagina sotto al canvas: colore pieno, alfa a zero. */
const glow = {
  transparent: true, depthWrite: false, blending: CustomBlending,
  blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
};

/* Braci che salgono e scintille quando la carne tocca la piastra. */
function embers(count, sparks) {
  const total = count + sparks * 2;
  const seed = new Float32Array(total * 4);
  const kind = new Float32Array(total);
  let r = 7;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < total; i += 1) {
    seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    kind[i] = i < count ? 0 : 1 + ((i - count) % 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(total * 3), 3));
  g.setAttribute('seed', new BufferAttribute(seed, 4));
  g.setAttribute('kind', new BufferAttribute(kind, 1));
  const m = new ShaderMaterial({
    ...glow,
    uniforms: { uTime: { value: 0 }, uFire: { value: 1 }, uPx: { value: 1 }, uHit: { value: new Vector4(0, 0, 0, 0) } },
    vertexShader: `
      attribute vec4 seed; attribute float kind;
      uniform float uTime, uFire, uPx; uniform vec4 uHit;
      varying float vA; varying float vHot;
      void main() {
        vec3 p; float size;
        if (kind < 0.5) {
          float k = fract(seed.x + uTime * (0.035 + 0.06 * seed.y));
          p = vec3((seed.z - 0.5) * 8.0 + sin(uTime * (0.4 + seed.y) + seed.w * 20.0) * 0.35, k * 6.5 - 1.6, (seed.w - 0.6) * 5.0);
          vA = sin(k * 3.1416) * (0.55 + 0.45 * sin(uTime * (3.0 + seed.x * 6.0) + seed.y * 40.0)) * uFire;
          size = 0.012 + 0.022 * seed.y * seed.y;
          vHot = seed.x;
        } else {
          vec2 h = kind < 1.5 ? uHit.xy : uHit.zw;
          float k = h.x; float a = seed.x * 6.2832; float v = 1.2 + 2.2 * seed.y;
          p = vec3(cos(a) * (0.95 + v * k), h.y + (0.5 + 2.4 * seed.z) * k - 2.6 * k * k, sin(a) * (0.95 + v * k));
          vA = k <= 0.0 || k >= 1.0 ? 0.0 : (1.0 - k) * (0.4 + 0.6 * seed.w);
          size = 0.014 + 0.02 * seed.w;
          vHot = 1.0 - k * 0.6;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.5, size * uPx * projectionMatrix[1][1] / -mv.z);
      }`,
    fragmentShader: `
      varying float vA; varying float vHot;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d); a *= a * vA;
        gl_FragColor = vec4(mix(vec3(1.0, 0.18, 0.03), vec3(1.0, 0.72, 0.32), vHot) * a * 1.6, 0.0);
      }`,
  });
  const points = new Points(g, m);
  points.frustumCulled = false;
  return points;
}

/* Fumo illuminato dalla brace, dietro al burger. */
function smoke(octaves) {
  const m = new ShaderMaterial({
    ...glow, depthTest: true,
    uniforms: { uTime: { value: 0 }, uFire: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime, uFire;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < ${octaves}; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
      void main() {
        vec2 p = (vUv - 0.5) * vec2(2.4, 2.0);
        float t = uTime * 0.09;
        vec2 q = vec2(p.x * 1.7, p.y * 1.1 - t * 1.6);
        float bend = fbm(q + vec2(0.0, -t));
        float d = fbm(q * 1.4 + vec2(bend * 1.5, -t * 1.8));
        float shape = smoothstep(1.0, 0.1, length(p * vec2(1.0, 0.95)));
        float a = smoothstep(0.36, 0.85, d) * shape;
        vec3 c = mix(vec3(0.85, 0.16, 0.04), vec3(0.75, 0.42, 0.26), smoothstep(-0.8, 0.7, p.y));
        gl_FragColor = vec4(c * a * uFire * 0.62, 0.0);
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(9.5, 7.6), m);
  mesh.renderOrder = -1;
  return mesh;
}

/* La piastra: acciaio tornito, sfumato ai bordi. */
function griddle() {
  const S = 1024;
  const draw = paint => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    paint(c.getContext('2d'));
    return new CanvasTexture(c);
  };
  const rough = draw(ctx => {
    ctx.fillStyle = '#8a8a8a';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i += 1) {
      const g = 95 + Math.random() * 110;
      ctx.strokeStyle = `rgba(${g},${g},${g},.35)`;
      ctx.lineWidth = 0.5 + Math.random() * 1.6;
      ctx.beginPath();
      const a = Math.random() * 7;
      ctx.arc(S / 2, S / 2, Math.random() * S * 0.5, a, a + 0.4 + Math.random() * 3);
      ctx.stroke();
    }
  });
  const alpha = draw(ctx => {
    const f = ctx.createRadialGradient(S / 2, S / 2, S * 0.16, S / 2, S / 2, S / 2);
    f.addColorStop(0, '#fff');
    f.addColorStop(0.45, '#999');
    f.addColorStop(1, '#000');
    ctx.fillStyle = f;
    ctx.fillRect(0, 0, S, S);
  });
  const mesh = new Mesh(new CircleGeometry(4.6, 64), new MeshStandardMaterial({
    color: 0x6a5a52, metalness: 0.95, roughness: 0.62, roughnessMap: rough, bumpMap: rough, bumpScale: 0.6,
    alphaMap: alpha, transparent: true, depthWrite: false,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.004;
  mesh.receiveShadow = true;
  return mesh;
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
  // la brace: accesa di notte, spenta quando il burger è servito
  const fireL = new DirectionalLight(0xff6a2e, 0);
  fireL.position.set(-5, 0.4, -3.4);
  const fireR = new DirectionalLight(0xffa25c, 0);
  fireR.position.set(5, 1.6, -2.6);
  const under = new DirectionalLight(0xff7a3c, 0);
  under.position.set(0.6, -4, 2.2);
  scene.add(key, key.target, rim, fireL, fireR, under);

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const source = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (o.isMesh) source[o.name || o.parent.name] = o; });

  const burger = new Group();
  const stack = new Group();
  stack.add(burger);
  scene.add(stack);
  const grain = grainMap();
  const parts = LAYERS.map(layer => {
    const src = source[layer.mesh];
    const uniforms = { close: { value: new Vector4(9, 0, -9, 0) }, grain: { value: grain } };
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
  const plate = griddle();
  const fire = embers(lite ? 70 : 170, lite ? 50 : 110);
  const haze = smoke(lite ? 3 : 5);
  haze.position.z = -2.4;
  scene.add(plate, floor, contact, fire, haze);

  const view = { w: 1, h: 1, dpr: 1 };
  /* Lo stato della scena, mosso dallo scroll (hero.js). mood: 0 = notte sulla brace, 1 = servito. */
  const shot = { x: 0, y: 0, span: 0.9, spanX: 0.9, build: 0, yaw: 0, tilt: 0, pitch: 0.15, zoom: 1, focus: 1, aim: 0, mood: 0, settle: 0, gap: 0, px: 100, fix: 0 };
  let time = 0;
  let extras = true;

  function pose() {
    const { build, settle } = shot;
    const local = parts.map(part => landing(part, build));
    parts.forEach((part, i) => {
      const { t, fall } = local[i];
      const y = part.y + part.up * (1 - fall) + (part.over ? shot.gap : 0);
      part.now = y;
      const away = 1 - fall;
      part.holder.position.set(0, y + Math.sin(time * 0.9 + i * 1.3) * 0.025 * away, 0);
      const side = i % 2 ? 1 : -1;
      part.holder.rotation.set(0.10 * away * side, (part.turn || 0) + (0.9 * away + Math.sin(time * 0.35 + i) * 0.06 * away) * side, 0.07 * away * -side);
      if (part.press) {
        const k = 1 - smooth(0.55, 1, t);
        part.holder.scale.set(0.97 - 0.05 * k, 1 + 0.22 * k, 0.97 - 0.05 * k);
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
    const hit = settle > 0 ? Math.exp(-settle * 5) * Math.sin(settle * 16) * 0.05 : 0;
    burger.scale.set(1 + hit * 0.5, 1 - hit, 1 + hit * 0.5);
    burger.rotation.y = -0.35 + shot.yaw;
  }

  /* Scintille: partono quando la carne arriva sulla piastra. */
  const press = parts.find(part => part.press);
  function sparks() {
    const k = part => clamp((shot.build - part.at[1] + 0.012) / 0.13);
    fire.material.uniforms.uHit.value.set(k(press), press.y, k(press) - 0.12, press.y);
  }

  function light() {
    const night = 1 - shot.mood;
    const flicker = 1 + 0.07 * Math.sin(time * 9.1) * Math.sin(time * 5.3) + 0.05 * Math.sin(time * 14.7);
    key.intensity = lerp(2.7, 2.1, night);
    rim.intensity = lerp(2.2, 0.6, night);
    scene.environmentIntensity = lerp(0.62, 0.42, night);
    fireL.intensity = 4.6 * night * flicker;
    fireR.intensity = 4.0 * night * (2 - flicker);
    under.intensity = 0.7 * night * flicker;
    const lying = smooth(0.32, 0.04, Math.abs(shot.tilt));
    plate.material.opacity = night * lying;
    plate.visible = extras && plate.material.opacity > 0.01;
    floor.material.opacity = 0.34 * lying * (1 - night * 0.6);
    contact.material.opacity = lying * 0.9;
    fire.visible = haze.visible = extras;
    fire.material.uniforms.uTime.value = haze.material.uniforms.uTime.value = time;
    fire.material.uniforms.uFire.value = night;
    haze.material.uniforms.uFire.value = night * flicker;
    fire.material.uniforms.uPx.value = view.h * view.dpr * 0.5;
  }

  const look = new Vector3();
  function frame() {
    pose();
    sparks();
    const f = framing({ ...view, ...shot });
    const cy = f.tall * 0.5;
    stack.position.set(0, cy, 0);
    stack.rotation.z = -shot.tilt;
    burger.position.y = -cy;
    look.set(Math.sin(shot.tilt) * f.shift, cy + Math.cos(shot.tilt) * f.shift, 0);
    camera.aspect = view.w / view.h;
    camera.position.set(look.x, look.y + Math.sin(shot.pitch) * f.dist, Math.cos(shot.pitch) * f.dist);
    camera.lookAt(look);
    camera.setViewOffset(view.w, view.h, -shot.x * view.w, shot.y * view.h, view.w, view.h);
    camera.updateProjectionMatrix();
    haze.position.y = cy + 0.3;
    key.target.position.set(0, cy * 0.8, 0);
    key.position.set(-3.2, 5.4 + cy * 0.8, 4.2);
    light();
    renderer.render(scene, camera);
  }

  const api = {
    parts,
    layout({ width, height, dpr = window.devicePixelRatio || 1 }) {
      Object.assign(view, { w: width, h: height, dpr: Math.min(dpr, maxDpr) });
      renderer.setPixelRatio(view.dpr);
      renderer.setSize(width, height, false);
    },
    setDpr(dpr) { view.dpr = dpr; renderer.setPixelRatio(dpr); renderer.setSize(view.w, view.h, false); },
    get dpr() { return view.dpr; },
    /* x, y: spostamento del centro in frazioni del canvas; il resto è in "shot". */
    set(next, seconds = time) { Object.assign(shot, next); time = seconds; },
    /* Solo il burger, senza piastra, fumo, braci e ombre a terra. */
    bare(on) { extras = !on; floor.visible = contact.visible = !on; },
    isolate(id) { parts.forEach(part => { part.mesh.visible = !id || part.id === id; }); floor.visible = contact.visible = !id; },
    /* Pixel per unità alla distanza del burger: serve alle immagini di riserva. */
    unit: () => framing({ ...view, ...shot }).unit,
    render: frame,
    dispose() {
      renderer.dispose();
      scene.traverse(o => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose(); } });
    },
  };
  return api;
}
