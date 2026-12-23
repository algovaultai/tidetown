// The island, the ocean, the sky and the light. Day and night live here too.
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { detailTerrain, createGrass } from './grass.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

export const N = 44;          // tiles per side
export const TILE = 2;        // world units per tile
export const LAND_Y = 1.0;    // height of flat buildable land
const HALF = (N * TILE) / 2;

// Small seeded noise so every island is different but repeatable from its seed.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function makeNoise(seed) {
  const r = rng(seed), perm = new Uint8Array(512), g = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; g[i] = r() * 2 - 1; }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const fade = t => t * t * (3 - 2 * t);
  const v = (x, y) => g[perm[(x & 255) + perm[y & 255]]];
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = fade(xf), w = fade(yf);
    const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
  return (x, y, oct = 4) => { let s = 0, amp = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += n2(x * f, y * f) * amp; amp *= 0.5; f *= 2; } return s; };
}

export function tileToWorld(i, j) { return new THREE.Vector3(-HALF + (i + 0.5) * TILE, 0, -HALF + (j + 0.5) * TILE); }
export function worldToTile(x, z) { return [Math.floor((x + HALF) / TILE), Math.floor((z + HALF) / TILE)]; }

// Island shape: a blob with a ragged coast, a flat plateau to build on, and one rocky hill.
export function makeShape(seed) {
  const noise = makeNoise(seed), r = rng(seed + 7);
  const R = HALF * 0.78;
  const hillA = r() * Math.PI * 2, hillD = R * 0.45, hx = Math.cos(hillA) * hillD, hz = Math.sin(hillA) * hillD;
  const shape = (x, z) => {
    const d = Math.hypot(x, z) / R, a = Math.atan2(z, x);
    return 1 - d + noise(Math.cos(a) * 1.3 + 3, Math.sin(a) * 1.3 + 3, 3) * 0.55 + noise(x * 0.05, z * 0.05, 3) * 0.12;
  };
  const hill = (x, z) => { const g = Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (2 * (R * 0.16) ** 2)); return Math.max(0, g * (7 + noise(x * 0.15, z * 0.15, 3) * 3)); };
  const height = (x, z) => {
    const s = shape(x, z);
    if (s > 0.12) { const h = hill(x, z); return LAND_Y + (h > 0.35 ? h : 0); }
    if (s > -0.06) { const t = (s + 0.06) / 0.18; return -1.4 + t * t * (3 - 2 * t) * (LAND_Y + 1.4); }
    return -1.4 + s * 14;
  };
  return { height, shape };
}

// Classify each tile: land (flat, buildable), hill, beach, shallow water, deep water.
export function classify(shape) {
  const kinds = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = tileToWorld(i, j), hs = [];
    for (const [dx, dz] of [[0, 0], [-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) hs.push(shape.height(c.x + dx, c.z + dz));
    const lo = Math.min(...hs), hi = Math.max(...hs);
    let k = 'deep';
    if (lo >= LAND_Y - 0.01 && hi <= LAND_Y + 0.01) k = 'land';
    else if (lo >= LAND_Y - 0.01) k = 'hill';
    else if (hs[0] > -0.2) k = 'beach';
    else if (hs[0] > -3.5) k = 'shallow';
    kinds.push(k);
  }
  return kinds;
}

function terrainMesh(shape, seed) {
  const size = N * TILE + 24, seg = N * 4;
  const noise = makeNoise(seed + 3);
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), gr = new Float32Array(pos.count), c = new THREE.Color(), g2 = new THREE.Color();
  const sand = new THREE.Color('#e6d3a3'), wet = new THREE.Color('#b19d70'), lush = new THREE.Color('#3f6f2a'), fresh = new THREE.Color('#5e8c3a'), dry = new THREE.Color('#8c8c4e'), dark = new THREE.Color('#33592a'), rock = new THREE.Color('#8a857a'), sea = new THREE.Color('#2c6f76');
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), y = shape.height(x, z);
    pos.setY(k, y);
    // big soft patches of lush, fresh and sun-dried grass
    const n1 = noise(x * 0.045, z * 0.045, 4), n2 = noise(x * 0.16 + 9, z * 0.16 - 4, 3);
    g2.copy(lush).lerp(fresh, THREE.MathUtils.clamp(0.5 + n1 * 1.6, 0, 1));
    g2.lerp(dry, THREE.MathUtils.clamp(n2 * 1.8 - 0.25, 0, 0.55));
    g2.lerp(dark, THREE.MathUtils.clamp(-n2 * 1.5 - 0.3, 0, 0.5));
    let gw = 0;
    if (y > LAND_Y + 0.4) { const t = Math.min(1, (y - LAND_Y - 0.4) / 3.2 + noise(x * 0.3, z * 0.3, 3) * 0.6); c.copy(g2).lerp(rock, THREE.MathUtils.clamp(t, 0, 1)); gw = 1 - THREE.MathUtils.clamp(t, 0, 1); }
    else if (y >= LAND_Y - 0.02) { c.copy(g2); gw = 1; }
    else if (y > LAND_Y - 0.35) { const t = (y - LAND_Y + 0.35) / 0.33; c.copy(sand).lerp(g2, t); gw = t; }
    else if (y > 0.1) c.copy(sand);
    else if (y > -1.2) c.copy(wet).lerp(sand, (y + 1.2) / 1.3);
    else c.copy(sea).lerp(wet, Math.max(0, (y + 6) / 5));
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; gr[k] = gw;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('grassy', new THREE.BufferAttribute(gr, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 });
  detailTerrain(mat, size);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

// A tiling normal map for the ocean, drawn in code so the game needs no image files.
function waterNormals() {
  const S = 256, data = new Uint8Array(S * S * 4), r = rng(42), waves = [];
  for (let k = 0; k < 28; k++) waves.push({ a: r() * Math.PI * 2, f: 3 + Math.floor(r() * 22), p: r() * 6.28, amp: (0.3 + r()) / (1 + k * 0.08) });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const kx = Math.round(Math.cos(w.a) * w.f), ky = Math.round(Math.sin(w.a) * w.f);
      const ph = ((kx * x + ky * y) / S) * Math.PI * 2 + w.p, d = Math.cos(ph) * w.amp;
      dx += d * kx; dy += d * ky;
    }
    const n = new THREE.Vector3(-dx * 0.012, -dy * 0.012, 1).normalize(), o = (y * S + x) * 4;
    data[o] = (n.x * 0.5 + 0.5) * 255; data[o + 1] = (n.y * 0.5 + 0.5) * 255; data[o + 2] = (n.z * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createWorld(renderer, scene, seed) {
  const shape = makeShape(seed);
  const kinds = classify(shape);
  const terrain = terrainMesh(shape, seed);
  scene.add(terrain);
  const grass = createGrass(shape, scene);

  const water = new Water(new THREE.PlaneGeometry(4000, 4000), {
    textureWidth: 1024, textureHeight: 1024, waterNormals: waterNormals(),
    sunDirection: new THREE.Vector3(), sunColor: 0xffffff, waterColor: 0x0b5566, distortionScale: 1.4, fog: true, alpha: 1.0,
  });
  water.rotation.x = -Math.PI / 2;
  water.material.uniforms.size.value = 0.9;
  water.material.transparent = true;
  water.name = 'water';
  scene.add(water);

  const sky = new Sky();
  sky.scale.setScalar(5000);
  const su = sky.material.uniforms;
  su.turbidity.value = 6; su.rayleigh.value = 1.6; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.82;
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -HALF - 4; sc.right = HALF + 4; sc.top = HALF + 4; sc.bottom = -HALF - 4; sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a5a3a, 0.6);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xa9c8dc, 0.0032);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(), envSky = new Sky();
  envSky.scale.setScalar(1000); envScene.add(envSky);
  let envRT = null, lastEnvHour = -99;

  const sunDir = new THREE.Vector3(), fogDay = new THREE.Color(0xb8d4e6), fogDusk = new THREE.Color(0xe7b28d), fogNight = new THREE.Color(0x0c1a2b);
  const state = { night: 0 };

  // hour: 0..24. Sun rises at 6, sets at 18. At night a soft blue moon light takes over.
  function setTime(hour) {
    const t = ((hour - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(t), az = t * 0.9 + 0.6;
    const e = Math.max(elev, -0.25);
    sunDir.set(Math.cos(az) * Math.cos(e * 1.2), Math.max(e, 0.02) * 1.0 + 0.0, Math.sin(az) * Math.cos(e * 1.2)).normalize();
    const day = THREE.MathUtils.smoothstep(elev, -0.12, 0.18);
    const dusk = Math.max(0, 1 - Math.abs(elev - 0.05) / 0.22) * day;
    state.night = 1 - day;
    su.sunPosition.value.copy(sunDir).multiplyScalar(elev < 0 ? -1 : 1).setY(elev);
    su.sunPosition.value.copy(new THREE.Vector3(sunDir.x, elev, sunDir.z));
    su.rayleigh.value = 1.2 + dusk * 1.8;
    su.turbidity.value = 4 + dusk * 6;
    const lightDir = elev > -0.05 ? sunDir : new THREE.Vector3(-sunDir.x, 0.8, -sunDir.z).normalize();
    sun.position.copy(lightDir).multiplyScalar(140);
    sun.color.setHSL(elev > -0.05 ? 0.09 + day * 0.04 : 0.6, elev > -0.05 ? 0.6 - day * 0.45 : 0.4, elev > -0.05 ? 0.75 : 0.7);
    sun.intensity = elev > -0.05 ? 0.5 + day * 2.4 : 0.9;
    hemi.intensity = 0.4 + day * 0.35;
    hemi.color.setHSL(0.58, 0.5, 0.55 + day * 0.25);
    renderer.toneMappingExposure = 0.55 + day * 0.1;
    scene.fog.color.copy(fogNight).lerp(fogDay, day).lerp(fogDusk, dusk * 0.6);
    water.material.uniforms.sunDirection.value.copy(lightDir);
    water.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar(day * 0.9 + 0.1);
    water.material.uniforms.waterColor.value.setHex(0x0b5566).lerp(new THREE.Color(0x03111c), state.night);
    if (Math.abs(hour - lastEnvHour) > 0.35 || !envRT) {
      lastEnvHour = hour;
      for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = su[k].value;
      envSky.material.uniforms.sunPosition.value.copy(su.sunPosition.value);
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.25 + day * 0.75;
    }
  }

  return { shape, kinds, terrain, grass, water, sky, sun, state, setTime, update(dt) { water.material.uniforms.time.value += dt * 0.6; grass.update(dt); } };
}
