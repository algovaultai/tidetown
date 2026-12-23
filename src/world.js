// The island, the ocean, the sky and the light. Day and night, the stars and the shape of the land live here.
// The land is a height grid you can reshape with the terraform tools.
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { theme } from './themes.js';
import { detailTerrain, createGrass } from './grass.js';

export const N = 80;          // tiles per side (56 before December 2026, see grow.js)
export const TILE = 2;        // world units per tile
export const LAND_Y = 1.0;    // height of the island's natural plateau
export const HALF = (N * TILE) / 2;
export const SIZE = N * TILE + 36;   // terrain mesh covers the map plus a sea margin
export const SEG = N * 4;            // terrain grid cells per side
export const G = SEG + 1;            // terrain grid points per side
export const STEP = SIZE / SEG;
export const MIN_H = -3, MAX_H = 14;

// Small seeded random numbers so every island is different but repeatable from its seed.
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
export { makeNoise };

export function tileToWorld(i, j) { return new THREE.Vector3(-HALF + (i + 0.5) * TILE, 0, -HALF + (j + 0.5) * TILE); }
export function worldToTile(x, z) { return [Math.floor((x + HALF) / TILE), Math.floor((z + HALF) / TILE)]; }

// The starting island: a ragged coast, a flat plateau to build on, and two hills.
// from: an island that began on a smaller map keeps its hills and lagoon where they were. extra: hills added on its new land.
// o: size 0.7..1.15, hills 0..5, height 0.4..1.3, coast 0.2..1.7 (how ragged), lagoon true/false
export const SHAPE = { size: 1, hills: 3, height: 1, coast: 1, lagoon: false, volcano: false, soft: false };
export function makeShape(seed, opts, half = HALF) {
  const o = { ...SHAPE, ...opts }, noise = makeNoise(seed), r = rng(seed + 7), R = half * 0.8 * o.size, Q = o.from ? o.from * TILE * 0.4 * o.size : R;
  const hills = [];
  for (let k = 0; k < o.hills; k++) { const a = r() * Math.PI * 2 + k * 2.6, d = Q * (0.42 + r() * 0.15); hills.push([Math.cos(a) * d, Math.sin(a) * d, Q * (k ? 0.11 : 0.15), (k ? 4.5 : 7) * o.height]); }
  if (o.extra) hills.push(...o.extra);
  const la = r() * Math.PI * 2, lx = Math.cos(la) * Q * 0.34, lz = Math.sin(la) * Q * 0.34, lr = Q * 0.3;
  const shape = (x, z) => { const d = Math.hypot(x, z) / R, a = Math.atan2(z, x); return 1 - d + (noise(Math.cos(a) * 1.3 + 3, Math.sin(a) * 1.3 + 3, 3) * 0.55 + noise(x * 0.05, z * 0.05, 3) * 0.12) * o.coast; };
  const hill = (x, z) => { let h = 0; for (const [hx, hz, w, top] of hills) { const g = Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (2 * w * w)); h = Math.max(h, g * (top + noise(x * 0.15, z * 0.15, 3) * 3)); } return h; };
  // a volcano: a steep cone with a crater, standing off the middle of the island
  const va = r() * Math.PI * 2, vx = Math.cos(va) * Q * 0.56, vz = Math.sin(va) * Q * 0.56, vr = Math.min(20, Q * 0.34), cr = vr * 0.17;
  const cone = (x, z) => { const d = Math.hypot(x - vx, z - vz) * (1 + noise(x * 0.12, z * 0.12, 3) * 0.16); if (d > vr) return 0; const h = 12.6 * Math.pow(1 - d / vr, 1.25); return d < cr * 1.35 ? Math.min(h, 7.2 + Math.pow(d / (cr * 1.35), 2.4) * 2.6) : h; };
  // soft: hills roll down to the shore instead of ending in a cliff
  const land = (x, z) => {
    const s = shape(x, z);
    if (s > 0.12) { const ease = o.soft ? THREE.MathUtils.smoothstep(s, 0.12, 0.42) : 1, h = (o.volcano ? Math.max(hill(x, z), cone(x, z)) : hill(x, z)) * ease; return LAND_Y + (h > 0.35 ? h : 0); }
    if (s > -0.06) { const t = (s + 0.06) / 0.18; return -1.4 + t * t * (3 - 2 * t) * (LAND_Y + 1.4); }
    return Math.max(-14, -1.4 + s * 14);
  };
  const out = f => { if (o.volcano) f.volcano = { x: vx, z: vz, y: LAND_Y + 7.75, r: cr }; return f; };
  if (!o.lagoon) return out(land);
  return out((x, z) => { const y = land(x, z), d = (Math.hypot(x - lx, z - lz) + noise(x * 0.12, z * 0.12, 3) * 6) / lr; return d >= 1 ? y : THREE.MathUtils.lerp(Math.min(y, -2), y, THREE.MathUtils.smoothstep(d, 0.55, 1)); });
}

// A tiling normal map for water, drawn in code so the game needs no image files.
export function waterNormals() {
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

// Stars that twinkle, a moon with a soft halo, and the odd shooting star.
function nightSky(scene) {
  const n = 2600, pos = new Float32Array(n * 3), sz = new Float32Array(n), r = rng(3);
  for (let i = 0; i < n; i++) {
    const u = r(), v = r() * 0.95, th = u * Math.PI * 2, ph = Math.acos(1 - v);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * 1500; pos[i * 3 + 1] = Math.cos(ph) * 1500; pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 1500;
    sz[i] = Math.pow(r(), 6) * 3.2 + 0.7;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'attribute float size; uniform float uTime; varying float vT; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vT = 0.65 + 0.35 * sin(uTime * (1.0 + size) + position.x * 0.01); gl_PointSize = size * 1.6; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uAlpha; varying float vT; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(0.92, 0.95, 1.0) * 1.4, a * uAlpha * vT); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const stars = new THREE.Points(g, mat); stars.renderOrder = -1; stars.frustumCulled = false; scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(22, 32, 20), new THREE.MeshBasicMaterial({ color: '#f4efe0', fog: false, transparent: true }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uAlpha; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.75, 0.82, 1.0), pow(max(1.0 - d, 0.0), 3.0) * 0.55 * uAlpha); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  moon.add(halo); scene.add(moon);
  // shooting star: a short bright streak now and then
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(60, 1.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(streak);
  let shoot = 0, next = 8;
  return {
    update(dt, night, clear, sunDir, camera) {
      mat.uniforms.uTime.value += dt; mat.uniforms.uAlpha.value = night * clear;
      moon.position.copy(sunDir).multiplyScalar(-1300).setY(Math.max(300, -sunDir.y * 1300));
      moon.material.opacity = night * (0.4 + clear * 0.6); halo.material.uniforms.uAlpha.value = night * clear;
      halo.lookAt(camera.position);
      next -= dt;
      if (next < 0 && night > 0.8 && clear > 0.7) { next = 12 + Math.random() * 20; shoot = 1; const a = Math.random() * 6.28; streak.position.set(Math.cos(a) * 900, 500 + Math.random() * 300, Math.sin(a) * 900); streak.lookAt(camera.position); streak.rotateZ(-0.5); }
      if (shoot > 0) { shoot -= dt * 1.4; streak.material.opacity = Math.max(0, Math.sin(shoot * Math.PI)) * night; streak.translateX(-dt * 700); }
    },
    stars, moon,
  };
}

export function createWorld(renderer, scene, seed, savedHeights, shapeOpts) {
  const shapeH = makeShape(seed, shapeOpts);
  // ---- height grid ----
  const H = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H[j * G + i] = shapeH(-SIZE / 2 + i * STEP, -SIZE / 2 + j * STEP);
  const H0 = H.slice(); // the island before anyone reshaped it: saves only keep what changed
  const early = typeof savedHeights === 'function' ? savedHeights(H0) : savedHeights; if (early && early.length === G * G) H.set(early);
  const heightAt = (x, z) => {
    const fx = THREE.MathUtils.clamp((x + SIZE / 2) / STEP, 0, SEG - 0.001), fz = THREE.MathUtils.clamp((z + SIZE / 2) / STEP, 0, SEG - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * G + i;
    return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + G] * (1 - u) * v + H[k + G + 1] * u * v;
  };

  // ---- tiles ----
  const kinds = new Array(N * N), tileY = new Float32Array(N * N);
  function classifyTile(i, j) {
    const c = tileToWorld(i, j), hs = [];
    for (const [dx, dz] of [[0, 0], [-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9], [0, -0.95], [0, 0.95], [-0.95, 0], [0.95, 0]]) hs.push(heightAt(c.x + dx, c.z + dz));
    const lo = Math.min(...hs), hi = Math.max(...hs), m = hs.reduce((a, b) => a + b) / hs.length;
    let k;
    if (hi - lo < 0.14 && m >= 0.3) k = 'land';
    else if (m >= 0.3) k = 'hill';
    else if (m > -0.25) k = 'beach';
    else if (m > -3.5) k = 'shallow';
    else k = 'deep';
    kinds[j * N + i] = k; tileY[j * N + i] = k === 'land' ? m : Math.max(m, 0);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) classifyTile(i, j);

  // ---- terrain mesh ----
  const noise = makeNoise(seed + 3);
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), gr = new Float32Array(pos.count);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('grassy', new THREE.BufferAttribute(gr, 1));
  const sand = new THREE.Color('#e6d3a3'), wet = new THREE.Color('#b19d70'), lush = new THREE.Color('#3f6f2a'), fresh = new THREE.Color('#5e8c3a'), dry = new THREE.Color('#8c8c4e'), dark = new THREE.Color('#33592a'), rock = new THREE.Color('#7d776c'), rockDark = new THREE.Color('#57524a'), sea = new THREE.Color('#1d5f6b'), soil = new THREE.Color('#6b5038');
  for (const [k, v] of Object.entries({ sand, wet, lush, fresh, dry, dark, rock, rockDark, soil })) if (theme.land[k]) v.set(theme.land[k]);
  const c = new THREE.Color(), g2 = new THREE.Color();
  function shadeVertex(k) {
    const i = k % G, j = Math.floor(k / G), x = pos.getX(k), z = pos.getZ(k), y = H[k];
    pos.setY(k, y);
    const sx = (H[j * G + Math.min(G - 1, i + 1)] - H[j * G + Math.max(0, i - 1)]) / (2 * STEP), sz = (H[Math.min(G - 1, j + 1) * G + i] - H[Math.max(0, j - 1) * G + i]) / (2 * STEP);
    const slope = Math.hypot(sx, sz);
    const n1 = noise(x * 0.045, z * 0.045, 4), n2 = noise(x * 0.16 + 9, z * 0.16 - 4, 3);
    g2.copy(lush).lerp(fresh, THREE.MathUtils.clamp(0.5 + n1 * 1.6, 0, 1));
    g2.lerp(dry, THREE.MathUtils.clamp(n2 * 1.8 - 0.25, 0, 0.55));
    g2.lerp(dark, THREE.MathUtils.clamp(-n2 * 1.5 - 0.3, 0, 0.5));
    let gw = 0;
    if (y >= 0.3) {
      // steep ground and high peaks turn to rock; bare soil where the slope is moderate
      const rk = THREE.MathUtils.clamp((slope - 0.75) * 1.3 + (y - 5.5) * 0.25 + noise(x * 0.3, z * 0.3, 3) * 0.5, 0, 1);
      const soilK = THREE.MathUtils.clamp((slope - 0.3) * 2.2, 0, 1) * (1 - rk);
      c.copy(g2).lerp(soil, soilK * 0.5).lerp(rock, rk).lerp(rockDark, rk * THREE.MathUtils.clamp(n2 + 0.3, 0, 1) * 0.6);
      if (rk > 0.05) pos.setY(k, y + rk * (noise(x * 0.7, z * 0.7, 4) * 0.9 + Math.abs(noise(x * 1.9 + 5, z * 1.9, 2)) * 0.35)); // rock breaks up into ledges and lumps
      gw = (1 - rk) * (1 - soilK * 0.4);
      if (y < 0.55) { const t = (y - 0.3) / 0.25; c.copy(sand).lerp(c, t); gw *= t; }
    } else if (y > 0.05) c.copy(sand);
    else if (y > -1.2) c.copy(wet).lerp(sand, (y + 1.2) / 1.25);
    else c.copy(sea).lerp(wet, Math.pow(Math.max(0, (y + 4.6) / 3.4), 1.4));
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; gr[k] = gw;
  }
  for (let k = 0; k < pos.count; k++) shadeVertex(k);
  geo.computeVertexNormals();
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  detailTerrain(tmat, SIZE);
  const terrain = new THREE.Mesh(geo, tmat);
  terrain.receiveShadow = true; terrain.name = 'terrain';
  scene.add(terrain);

  // Heights as a texture, so grass and water can follow the ground on the GPU.
  const hData = new Uint16Array(G * G);
  const heightTex = new THREE.DataTexture(hData, G, G, THREE.RedFormat, THREE.HalfFloatType);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.wrapS = heightTex.wrapT = THREE.ClampToEdgeWrapping;
  const syncHeightTex = () => { for (let k = 0; k < G * G; k++) hData[k] = THREE.DataUtils.toHalfFloat(H[k]); heightTex.needsUpdate = true; };
  syncHeightTex();

  const grass = createGrass(scene, heightTex);

  // ---- ocean ----
  const water = new Water(new THREE.PlaneGeometry(5000, 5000), {
    textureWidth: 1024, textureHeight: 1024, waterNormals: waterNormals(),
    sunDirection: new THREE.Vector3(), sunColor: 0xffffff, waterColor: 0x0e5a62, distortionScale: 1.6, fog: true, alpha: 0.82,
  });
  // shallow water turns clear and turquoise, and foam rolls onto the shore (the shader reads the real depth of the ground)
  Object.assign(water.material.uniforms, { uH: { value: heightTex }, uDay: { value: 1 }, uSea: { value: new THREE.Color(theme.sea || '#1a8a8a') }, uSeaK: { value: theme.seaK || 0.75 } });
  water.material.fragmentShader = water.material.fragmentShader.replace('varying vec4 worldPosition;', 'varying vec4 worldPosition; uniform sampler2D uH; uniform float uDay; uniform vec3 uSea; uniform float uSeaK;').replace('gl_FragColor = vec4( outgoingLight, alpha );', `
    vec2 huv = (worldPosition.xz + ${(SIZE / 2).toFixed(1)}) / ${SIZE.toFixed(1)}; float inMap = step(0.0, huv.x) * step(huv.x, 1.0) * step(0.0, huv.y) * step(huv.y, 1.0);
    float depth = mix(9.0, -texture2D(uH, clamp(huv, 0.0, 1.0)).r, inMap);
    vec2 wn = noise.xz * 1.6; float shallow = exp(-max(depth, 0.0) * 0.42);
    outgoingLight = mix(outgoingLight, uSea * (0.1 + 0.9 * uDay), min(0.9, shallow * uSeaK + uSeaK * 0.42));
    float line = depth + wn.x * 0.22 + wn.y * 0.16, set = 0.5 + 0.5 * sin(time * 0.35 + worldPosition.x * 0.05 + worldPosition.z * 0.04), roll = fract(line * 1.15 + time * 0.2), crest = smoothstep(0.55, 0.93, roll) * (1.0 - smoothstep(0.93, 1.0, roll)) * (0.45 + 0.55 * set); line -= 0.1 * sin(time * 0.9 + worldPosition.x * 0.12); // waves come in sets and wash up the sand
    float foam = clamp((1.0 - smoothstep(0.0, 0.2, line)) * 0.95 + crest * (1.0 - smoothstep(0.1, 1.5, depth)) * smoothstep(-0.25, 0.5, wn.x + wn.y + 0.25) * 1.25, 0.0, 1.0) * inMap;
    outgoingLight = mix(outgoingLight, vec3(0.93, 0.97, 0.98) * (0.1 + 0.9 * uDay), foam * 0.85);
    gl_FragColor = vec4( outgoingLight, max(mix(alpha, alpha * 0.8, shallow), foam * 0.9) );`);
  water.rotation.x = -Math.PI / 2;
  water.material.uniforms.size.value = 0.9;
  water.material.transparent = true;
  water.name = 'water';
  scene.add(water);

  // the floor of the open sea, so the water has depth all the way to the horizon
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1d5f6b' }));
  floor.position.y = -4.6; floor.name = 'seafloor'; scene.add(floor);

  const sky = new Sky();
  sky.scale.setScalar(5000);
  const su = sky.material.uniforms;
  su.turbidity.value = 6; su.rayleigh.value = 1.6; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.82;
  scene.add(sky);
  const night = nightSky(scene);

  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -HALF - 6; sc.right = HALF + 6; sc.top = HALF + 6; sc.bottom = -HALF - 6; sc.near = 1; sc.far = 340;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 7; sun.shadow.blurSamples = 16;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a5a3a, 0.6);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xd6dde6, 0.0028);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(), envSky = new Sky();
  envSky.scale.setScalar(1000); envScene.add(envSky);
  let envRT = null, lastEnv = '';

  const fogOwn = new THREE.Color(), sunDir = new THREE.Vector3(), fogDay = new THREE.Color(0xd6dde6), fogDusk = new THREE.Color(0xf0b9a6), fogNight = new THREE.Color(0x0c1a2b), fogStorm = new THREE.Color(0x8d98a3);
  const state = { night: 0, day: 1, sunDir, cloud: 0 };

  // Shadows cover the part of the island you are looking at, so they stay as sharp as on a smaller map.
  function focusShadows(x, z, dist) {
    const full = HALF + 6, h = Math.min(full, 62 + 8 * Math.round(THREE.MathUtils.clamp((dist - 60) / 25, 0, 4))), lim = full - h, snap = v => Math.round(THREE.MathUtils.clamp(v, -lim, lim) / 4) * 4;
    sun.target.position.set(snap(x), 0, snap(z));
    if (sc.right !== h) { sc.left = sc.bottom = -h; sc.right = sc.top = h; sc.updateProjectionMatrix(); }
  }

  // hour: 0..24. cloud: 0 clear .. 1 overcast (rain and snow). Sun rises at 6, sets at 18.
  function setTime(hour, cloud = 0) {
    state.cloud = cloud;
    const t = ((hour - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(t), az = t * 0.9 + 0.6;
    const e = Math.max(elev, -0.25);
    sunDir.set(Math.cos(az) * Math.cos(e * 1.2), Math.max(e, 0.02), Math.sin(az) * Math.cos(e * 1.2)).normalize();
    const day = THREE.MathUtils.smoothstep(elev, -0.12, 0.18);
    const dusk = Math.max(0, 1 - Math.abs(elev - 0.05) / 0.22) * day * (1 - cloud);
    state.night = 1 - day; state.day = day;
    su.sunPosition.value.set(sunDir.x, elev, sunDir.z);
    su.rayleigh.value = THREE.MathUtils.lerp(1.2 + dusk * 1.8, 0.4, cloud);
    su.turbidity.value = THREE.MathUtils.lerp(4 + dusk * 6, 18, cloud);
    su.mieCoefficient.value = THREE.MathUtils.lerp(0.004, 0.02, cloud);
    const lightDir = elev > -0.05 ? sunDir : new THREE.Vector3(-sunDir.x, 0.8, -sunDir.z).normalize();
    sun.position.copy(lightDir).multiplyScalar(170).add(sun.target.position);
    sun.color.setHSL(elev > -0.05 ? 0.09 + day * 0.04 : 0.6, (elev > -0.05 ? 0.6 - day * 0.45 : 0.4) * (1 - cloud * 0.7), elev > -0.05 ? 0.75 : 0.7);
    sun.intensity = (elev > -0.05 ? 0.5 + day * 3.9 : 0.75) * (1 - cloud * 0.72);
    sun.shadow.radius = 4 + cloud * 14;
    hemi.intensity = 0.4 + day * 0.3 + cloud * 0.35 * day;
    hemi.color.setHSL(0.58, 0.5 * (1 - cloud * 0.6), 0.55 + day * 0.25);
    renderer.toneMappingExposure = 0.55 + day * 0.1 - cloud * 0.04;
    scene.fog.color.copy(fogNight).lerp(fogDay, day).lerp(fogDusk, dusk * 0.6).lerp(fogStorm.clone().multiplyScalar(0.3 + day * 0.7), cloud * 0.75);
    if (theme.fog) scene.fog.color.lerp(fogOwn.set(theme.fog).multiplyScalar(0.12 + day * 0.88), 0.2 + dusk * 0.3);
    scene.fog.density = (0.0028 + cloud * 0.0036) * theme.fogK; water.material.uniforms.uDay.value = day * (1 - cloud * 0.35);
    water.material.uniforms.sunDirection.value.copy(lightDir);
    water.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar((day * 0.9 + 0.1) * (1 - cloud * 0.7));
    water.material.uniforms.waterColor.value.setHex(0x0e5a62).lerp(new THREE.Color(0x3d5258), cloud * 0.6).lerp(new THREE.Color(0x03111c), state.night);
    water.material.uniforms.distortionScale.value = 1.6 + cloud * 2.2;
    const key = `${Math.round(hour / 0.35)}|${Math.round(cloud * 6)}`;
    if (key !== lastEnv || !envRT) {
      lastEnv = key;
      for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = su[k].value;
      envSky.material.uniforms.sunPosition.value.copy(su.sunPosition.value);
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene);
      scene.environment = envRT.texture;
      scene.environmentIntensity = (0.22 + day * 0.1) * (1 + cloud * 0.9); // the sky fills shadows softly without washing them out
    }
  }

  // ---- terraforming ----
  // op: raise, lower, level, smooth. locked(i, j) says which tiles hold buildings and must not move.
  let dirty = null;
  function terraform(op, x, z, radius, strength, dt, levelY, locked) {
    const ci = (x + SIZE / 2) / STEP, cj = (z + SIZE / 2) / STEP, rr = radius / STEP;
    const i0 = Math.max(1, Math.floor(ci - rr)), i1 = Math.min(G - 2, Math.ceil(ci + rr)), j0 = Math.max(1, Math.floor(cj - rr)), j1 = Math.min(G - 2, Math.ceil(cj + rr));
    let changed = false;
    const src = op === 'smooth' ? H.slice() : null;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i - ci, j - cj) / rr; if (d > 1) continue;
      const wx = -SIZE / 2 + i * STEP, wz = -SIZE / 2 + j * STEP;
      const [ti, tj] = worldToTile(wx, wz);
      if (locked && (locked(ti, tj) || locked(worldToTile(wx + 0.3, wz)[0], tj) || locked(worldToTile(wx - 0.3, wz)[0], tj) || locked(ti, worldToTile(wx, wz + 0.3)[1]) || locked(ti, worldToTile(wx, wz - 0.3)[1]))) continue;
      const fall = Math.pow(Math.cos(d * Math.PI / 2), 2), k = j * G + i, a = strength * dt * fall;
      let h = H[k];
      if (op === 'raise') h += a * 2.2;
      else if (op === 'lower') h -= a * 2.2;
      else if (op === 'level') h += (levelY - h) * Math.min(1, a * 4);
      else if (op === 'smooth') { const avg = (src[k - 1] + src[k + 1] + src[k - G] + src[k + G] + src[k] * 4) / 8; h += (avg - h) * Math.min(1, a * 5); }
      h = THREE.MathUtils.clamp(h, MIN_H, MAX_H);
      if (h !== H[k]) { H[k] = h; changed = true; }
    }
    if (changed) {
      dirty = dirty ? [Math.min(dirty[0], i0), Math.min(dirty[1], j0), Math.max(dirty[2], i1), Math.max(dirty[3], j1)] : [i0, j0, i1, j1];
    }
    return changed;
  }
  // Levels a plot for a building and blends its edges into the land around it.
  function flatten(x0, z0, x1, z1, y, locked) {
    const M = 1.1, i0 = Math.max(1, Math.floor((x0 - M + SIZE / 2) / STEP)), i1 = Math.min(G - 2, Math.ceil((x1 + M + SIZE / 2) / STEP)), j0 = Math.max(1, Math.floor((z0 - M + SIZE / 2) / STEP)), j1 = Math.min(G - 2, Math.ceil((z1 + M + SIZE / 2) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -SIZE / 2 + i * STEP, z = -SIZE / 2 + j * STEP, e = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
      if (e > M) continue;
      const inside = e < 0.01, k = j * G + i;
      if (!inside && locked(...worldToTile(x, z))) continue;
      const t = inside ? 1 : 1 - THREE.MathUtils.smoothstep(e, 0.1, M);
      if (H[k] < 0.05 && !inside) continue;
      H[k] += (y - H[k]) * t;
    }
    dirty = dirty ? [Math.min(dirty[0], i0), Math.min(dirty[1], j0), Math.max(dirty[2], i1), Math.max(dirty[3], j1)] : [i0, j0, i1, j1];
  }
  // Applies height changes to the mesh, grass and tile types (called a few times a second while you sculpt).
  function commitTerrain() {
    if (!dirty) return null;
    const [i0, j0, i1, j1] = dirty; dirty = null;
    for (let j = Math.max(0, j0 - 1); j <= Math.min(G - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(G - 1, i1 + 1); i++) shadeVertex(j * G + i);
    pos.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.grassy.needsUpdate = true;
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
    syncHeightTex();
    const a = worldToTile(-SIZE / 2 + i0 * STEP - 2, -SIZE / 2 + j0 * STEP - 2), b = worldToTile(-SIZE / 2 + i1 * STEP + 2, -SIZE / 2 + j1 * STEP + 2);
    const changedTiles = [];
    for (let j = Math.max(0, a[1]); j <= Math.min(N - 1, b[1]); j++) for (let i = Math.max(0, a[0]); i <= Math.min(N - 1, b[0]); i++) { classifyTile(i, j); changedTiles.push([i, j]); }
    return changedTiles;
  }

  return {
    volcano: shapeH.volcano, kinds, tileY, H, H0, heightAt, terrain, grass, water, sky, sun, state, night,
    setTime, focusShadows, terraform, flatten, commitTerrain, heightTex,
    update(dt, camera) {
      water.material.uniforms.time.value += dt * (0.6 + state.cloud * 0.8);
      grass.update(dt);
      night.update(dt, state.night, 1 - state.cloud, sunDir, camera);
    },
  };
}
