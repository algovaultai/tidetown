// The other islands. All four stand in the sea around yours, each with its own land, plants and homes.
// When one is unlocked, a long arched bridge rises out of the water and joins it to your island.
import * as THREE from 'three';
import { HALF, rng, makeNoise } from './world.js';
import { enhance, std } from './look.js';
import { M, box, cyl, glowMats, stoneLantern } from './temple.js';
import { FOLK, makeVillager } from './folk.js';
import { theme } from './themes.js';
import { bake, mat, hip, gable, palm, shadeTree, bush, winLit, poolWater, leaf, at } from './arch.js';

const DIST = HALF + 72, R = 25;
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const C = h => new THREE.Color(h);

// height(x, z, n) in island space (-1..1, the bridge arrives at +z) and paint(y, slope, x, z, n)
const LANDS = {
  sakura: {
    angle: 0.35,
    height: (x, z, n) => { const r = Math.hypot(x, z) + n(x * 2.2, z * 2.2 + 6, 3) * 0.15; if (r > 0.92) return -(r - 0.9) * 26; return smooth(0.92 - r, 0, 0.11) * 1.25 + 5 * Math.exp(-((x - 0.15) ** 2 + (z + 0.45) ** 2) / 0.07) + 3 * Math.exp(-((x + 0.42) ** 2 + (z + 0.1) ** 2) / 0.05); },
    paint: (y, s, x, z, n) => (y < 0.4 ? C('#e6d3a3') : s > 1.2 ? C('#8b867c') : C('#4f8a35').lerp(C('#7aa54a'), clamp(0.5 + n(x * 5, z * 5, 3), 0, 1))),
  },
  lantern: {
    angle: 0.35,
    height: (x, z, n) => { const r = Math.hypot(x, z) + n(x * 2 + 5, z * 2, 3) * 0.12, ring = 1 - Math.abs(r - 0.66) / 0.24, hill = Math.exp(-((x + 0.1) ** 2 + (z + 0.66) ** 2) / 0.05) * 4.5; return ring > 0 ? 0.1 + smooth(ring, 0, 0.7) * 1.1 + hill * smooth(ring, 0, 0.4) : r < 0.66 ? -0.7 : -0.2 - (r - 0.9) * 26; },
    paint: (y, s) => (y < 0.55 ? C('#ecd9ae') : s > 0.9 ? C('#8a8172') : C('#5d8a3c')),
  },
  frost: {
    angle: 1.95,
    height: (x, z, n) => { const r = Math.hypot(x, z) + n(x * 2.4, z * 2.4 + 8, 3) * 0.16; if (r > 0.92) return -(r - 0.9) * 26; const base = smooth(0.92 - r, 0, 0.12) * 1.3; let m = 0; for (const [a, b, w, h] of [[-0.25, -0.4, 0.05, 13], [0.22, -0.48, 0.045, 11], [-0.02, -0.18, 0.03, 7], [0.5, -0.25, 0.03, 6.5]]) m = Math.max(m, h * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / w)); return base + m * (0.82 + Math.abs(n(x * 5, z * 5, 4)) * 0.9); },
    paint: (y, s, x, z, n) => (s > 1.15 + n(x * 6, z * 6, 2) ? C('#5e666e') : y < 0.35 ? C('#bcd8e4') : C('#e9f0f6')),
  },
  bamboo: {
    angle: 3.45,
    height: (x, z, n) => { const r = Math.hypot(x, z) + n(x * 2.2 + 3, z * 2.2, 3) * 0.14; if (r > 0.92) return -(r - 0.9) * 26; const base = smooth(0.92 - r, 0, 0.1) * 1.2, h = 6.5 * Math.exp(-((x + 0.1) ** 2 + (z + 0.5) ** 2) / 0.09) + 4.5 * Math.exp(-((x + 0.55) ** 2 + (z + 0.1) ** 2) / 0.05), t = Math.max(0, 5 * (0.75 - r) * smooth(x, 0.02, 0.2)); return base + Math.max(h * (0.85 + n(x * 4, z * 4, 3) * 0.5), Math.floor(t / 0.62) * 0.62); },
    paint: (y, s, x, z, n) => (y < 0.4 ? C('#dcc89a') : s > 1.2 ? C(x > 0.05 ? '#8b7d5e' : '#7c7a68') : C('#4f8a35').lerp(C('#79ad48'), clamp(0.5 + n(x * 5, z * 5, 3), 0, 1))),
  },
  ember: {
    angle: 5.0,
    height: (x, z, n) => { const r = Math.hypot(x, z) + n(x * 2.3, z * 2.3 + 4, 3) * 0.16; if (r > 0.92) return -(r - 0.9) * 26; const v = Math.hypot(x, z + 0.32), cone = Math.max(0, 14 * Math.pow(Math.max(0, 1 - v / 0.62), 1.35)), cut = v < 0.1 ? 8.6 + v * 18 : 99; return smooth(0.92 - r, 0, 0.12) * 1.2 + Math.min(cone, cut) * (0.92 + n(x * 6, z * 6, 4) * 0.35); },
    paint: (y, s, x, z, n) => (y < 0.6 ? C('#35312f') : y > 3.2 || s > 1 ? C('#4a413c').lerp(C('#6b4a3a'), clamp(n(x * 7, z * 7, 3) + 0.3, 0, 1)) : C('#5a6a34').lerp(C('#3c3a30'), 0.35)),
  },
};

function hut(r, wall, roofM, kind, s = 1.7, stilts = false) {
  const g = new THREE.Group(), w = 1.2 + r() * 0.5, d = 0.95, h = 0.6; g.add(stilts ? box(w + 0.5, 0.08, d + 0.5, mat.wood('#c99a68'), 0, -0.04, 0, 1) : box(w + 0.06, 1.75, d + 0.06, M.stone(), 0, -1.7, 0, 1), box(w * 0.98, h, d * 0.98, wall, 0, 0, 0, 1));
  for (const z of [-1, 1]) for (const x of [-0.3, 0.3]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.3), winLit); p.position.set(x * w, 0.33, z * (d / 2 + 0.01)); if (z < 0) p.rotation.y = Math.PI; g.add(p); }
  g.add(at(kind === 'gable' ? gable(w, d, 0.6, roofM, wall, 0.16) : hip(w, d, 0.5, roofM, 0.24), 0, h, 0)); g.scale.setScalar(s); return g;
}
export function spruce(s) { const g = new THREE.Group(), n = std('spruceN', { color: '#3c6650', roughness: 0.9, flatShading: true }), sn = std('spruceS', { color: '#eef4f8', roughness: 0.9, flatShading: true }); g.add(cyl(0.05, 0.08, 0.5, M.timber())); for (let k = 0; k < 4; k++) { const w = 0.62 - k * 0.13, c = new THREE.Mesh(new THREE.ConeGeometry(w, 0.75, 7), n), t = new THREE.Mesh(new THREE.ConeGeometry(w * 0.8, 0.5, 7), sn); c.position.y = 0.6 + k * 0.42; t.position.y = c.position.y + 0.16; g.add(c, t); } g.scale.setScalar(s); return g; }
export function bamboo(r, s) { const g = new THREE.Group(), st = std('bstalk', { color: '#8fae4a', roughness: 0.5 }), lf = std('bleaf', { color: '#6fa83c', roughness: 0.8, flatShading: true }, { sss: 0.5, sssColor: '#c8f08a' }); for (let k = 0; k < 9; k++) { const x = (r() - 0.5) * 1.3, z = (r() - 0.5) * 1.3, h = 2.2 + r() * 1.5; g.add(cyl(0.03, 0.045, h, st, x, 0, z, 5)); for (let q = 0; q < 3; q++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + r() * 0.16, 0), lf); b.scale.y = 0.6; b.position.set(x + (r() - 0.5) * 0.4, h * (0.62 + q * 0.18), z + (r() - 0.5) * 0.4); g.add(b); } } g.scale.setScalar(s); return g; }
export function maple(r, s) { const g = new THREE.Group(), lf = std('emaple', { color: '#c8322a', roughness: 0.8, flatShading: true }, { sss: 0.8, sssColor: '#ff6a3a' }); g.add(cyl(0.07, 0.13, 0.9, M.timber())); for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 + r() * 0.2, 0), lf); b.scale.y = 0.7; b.position.set((r() - 0.5) * 1.3, 1.05 + r() * 0.55, (r() - 0.5) * 1.3); g.add(b); } g.scale.setScalar(s); return g; }

function makeIsland(id, seed) {
  const L = LANDS[id], noise = makeNoise(seed), r = rng(seed * 31 + 7), g = new THREE.Group(), h = (x, z) => L.height(x / R, z / R, noise);
  // land: a ring grid, finer than the eye needs at this distance
  const A = 96, B = 46, pos = [0, h(0, 0), 0], idx = [];
  for (let b = 1; b <= B; b++) for (let a = 0; a < A; a++) { const q = (b / B) * R * 1.12, t = (a / A) * Math.PI * 2, x = Math.cos(t) * q, z = Math.sin(t) * q; pos.push(x, Math.max(-7, h(x, z)), z); }
  for (let a = 0; a < A; a++) idx.push(0, 1 + ((a + 1) % A), 1 + a); for (let b = 0; b < B - 1; b++) for (let a = 0; a < A; a++) { const p = 1 + b * A + a, q = 1 + b * A + ((a + 1) % A); idx.push(p, q, p + A, q, q + A, p + A); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const col = [], nm = geo.attributes.normal; for (let i = 0; i < pos.length / 3; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], ny = nm.getY(i), c = y < -0.3 ? C('#7fb3a0').lerp(C('#1d5f6b'), clamp(-y / 4.2, 0, 1)) : L.paint(y, Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(0.05, ny), x / R, z / R, noise); const k = 0.92 + r() * 0.14; col.push(c.r * k, c.g * k, c.b * k); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.add(new THREE.Mesh(geo, enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { key: 'std', rim: 0.2 })));
  // props, all merged into a few meshes
  const p = new THREE.Group(), slope = (x, z) => Math.hypot(h(x + 0.6, z) - h(x - 0.6, z), h(x, z + 0.6) - h(x, z - 0.6)) / 1.2, put = (o, x, z, dy = 0, ry = r() * 6.28) => { o.position.set(x, h(x, z) + dy, z); o.rotation.y = ry; p.add(o); };
  const taken = []; // [x, z, radius], so nothing grows through a house or a pool
  const scatter = (n, make, ok, gap = 1.1) => { for (let k = 0, t = 0; k < n && t < n * 30; t++) { const x = (r() * 2 - 1) * R * 0.86, z = (r() * 2 - 1) * R * 0.86, y = h(x, z), s = slope(x, z); if (Math.abs(x) < 2 && z > R * 0.45) continue; if (ok(y, s, x / R, z / R) && taken.every(q => Math.hypot(q[0] - x, q[1] - z) > q[2] + gap)) { put(make(), x, z); taken.push([x, z, gap]); k++; } } };
  const lamps = n => scatter(n, () => stoneLantern(2.2), (y, s) => y > 0.7 && y < 3 && s < 0.4);
  if (id === 'sakura') {
    scatter(46, () => maple2(r), (y, s) => y > 0.7 && s < 1); scatter(16, () => shadeTree(r, 3), (y, s) => y > 0.7 && s < 0.9); scatter(9, () => hut(r, mat.wood('#d8c8a8'), M.roof(), 'hip'), (y, s) => y > 0.8 && y < 2.6 && s < 0.35, 1.8); lamps(10);
  } else if (id === 'lantern') {
    scatter(26, () => palm(r, 1.9 + r() * 0.6), (y, s) => y > 0.7 && s < 1); scatter(10, () => maple2(r), (y, s) => y > 0.8 && s < 0.9); scatter(24, () => bush(r, 3), (y, s) => y > 0.8 && s < 1.2);
    const th = mat.shingle('#b89a72'), wd = mat.wood('#c99a68'); for (let k = 0; k < 9; k++) { const a = 0.35 + k * 0.66, q = R * 0.44, x = Math.sin(a) * q, z = Math.cos(a) * q, b = hut(r, wd, th, 'hip', 1.7, true); b.position.set(x, 0.75, z); b.rotation.y = a; p.add(b); for (const e of [-1, 1]) p.add(cyl(0.08, 0.08, 3, M.timber(), x + e, -2, z, 6)); }
    const top = hut(r, wd, th, 'hip', 3); put(top, -0.1 * R, -0.66 * R, 0, 0); for (let k = 0; k < 72; k++) { const a = (k / 72) * 6.283, q = R * 0.5; const b = box(1.1, 0.08, 2.3, wd, Math.sin(a) * q, 0.62, Math.cos(a) * q, 1); b.rotation.y = a + Math.PI / 2; p.add(b); }
    for (let k = 0; k < 34; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * R * 0.36; p.add(box(0.3, 0.34, 0.3, glowMats.lantern, Math.sin(a) * q, 0.02, Math.cos(a) * q, 0)); } for (let k = 0; k < 26; k++) { const a = (k / 26) * 6.283; p.add(cyl(0.03, 0.03, 1.2, M.timber(), Math.sin(a) * R * 0.53, 0.6, Math.cos(a) * R * 0.53, 5)); const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), glowMats.lantern); l.position.set(Math.sin(a) * R * 0.53, 1.9, Math.cos(a) * R * 0.53); p.add(l); }
  } else if (id === 'frost') {
    for (const [x, z, q] of [[-0.35, 0.3, 2.6], [-0.12, 0.42, 2], [-0.42, 0.5, 1.7]]) { const y = h(x * R, z * R); p.add(cyl(q + 0.35, q + 0.6, 0.5, M.stone(), x * R, y - 0.25, z * R, 20)); const w = new THREE.Mesh(new THREE.CircleGeometry(q, 24).rotateX(-Math.PI / 2), poolWater); w.position.set(x * R, y + 0.27, z * R); p.add(w); taken.push([x * R, z * R, q + 0.6]); }
    scatter(8, () => hut(r, mat.wood('#a87848'), std('snowroof', { color: '#f2f6fa', roughness: 0.8 }), 'gable'), (y, s) => y > 0.8 && y < 2.6 && s < 0.3, 1.8); scatter(95, () => spruce(0.9 + r() * 0.8), (y, s) => y > 0.7 && y < 6 && s < 0.85, 0.5); lamps(9);
    const ice = std('ice', { color: '#a8e0ee', roughness: 0.15, metalness: 0.1 }, { rim: 0.8 }); for (let k = 0; k < 22; k++) { const a = r() * 6.28, q = R * (0.98 + r() * 0.2), f = cyl(0.5 + r() * 0.9, 0.6 + r(), 0.18, ice, Math.sin(a) * q, -0.03, Math.cos(a) * q, 6); f.rotation.y = r() * 6; p.add(f); }
  } else if (id === 'bamboo') {
    scatter(7, () => hut(r, mat.wood('#b98a58'), std('thatch', { color: '#b8925a', roughness: 1 }), 'gable'), (y, s) => y > 0.8 && y < 4 && s < 0.25, 1.8); scatter(44, () => bamboo(r, 0.95 + r() * 0.45), (y, s, x) => y > 0.8 && s < 1.6 && x < 0.08); scatter(9, () => shadeTree(r, 2.6), (y, s, x) => y > 0.8 && s < 1 && x < 0.1);  lamps(8);
    const pw = std('terracewater', { color: '#7fa8a0', roughness: 0.05, metalness: 0.3 }, { rim: 0.6, snow: 0 }), rice = leaf('#8fbf4a'); scatter(20, () => { const q = new THREE.Group(), w = 0.9 + r() * 0.7, c = new THREE.Mesh(new THREE.CircleGeometry(w, 16).rotateX(-Math.PI / 2), pw); c.position.y = 0.12; q.add(cyl(w + 0.12, w + 0.16, 0.1, M.stone(), 0, 0, 0, 16), c); for (let k = 0; k < 14; k++) { const a = r() * 6.28, e = Math.sqrt(r()) * w * 0.85; q.add(box(0.05, 0.24, 0.05, rice, Math.cos(a) * e, 0.1, Math.sin(a) * e, 0)); } return q; }, (y, s, x) => x > 0.14 && y > 1 && s < 0.45);
  } else {
    scatter(8, () => hut(r, mat.ashlar('#9a9288'), M.roof(), 'hip'), (y, s) => y > 0.8 && y < 2.6 && s < 0.35, 1.8); scatter(34, () => maple(r, 1.2 + r() * 0.7), (y, s) => y > 0.8 && y < 4.2 && s < 0.9);  lamps(12); scatter(26, () => { const d = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + r() * 0.7, 0), std('basalt', { color: '#2f2b2a', roughness: 0.9, flatShading: true })); return d; }, (y, s) => y > 0.1 && y < 2.4);
  }
  bake(p); p.traverse(o => { if (o.isMesh) o.castShadow = false; }); g.add(p);
  let tick = null;
  if (id === 'ember') {
    const lava = new THREE.Mesh(new THREE.CircleGeometry(R * 0.085, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a0a04', emissive: '#ff5a1a', emissiveIntensity: 2.6 })); lava.position.set(0, h(0, -0.32 * R) + 0.7, -0.32 * R); g.add(lava);
    const sm = [], base = lava.position.y; for (let k = 0; k < 9; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#8a7f7a', transparent: true, opacity: 0.3, depthWrite: false })); g.add(m); sm.push(m); }
    tick = t => { lava.material.emissiveIntensity = 2.4 + Math.sin(t * 1.3) * 0.5; sm.forEach((m, k) => { const u = (t * 0.045 + k / 9) % 1; m.position.set(u * u * 7 + Math.sin(t * 0.3 + k) * 0.4, base + u * 13, -0.32 * R); m.scale.setScalar(0.9 + u * 3); m.material.opacity = 0.34 * Math.sin(Math.PI * Math.min(1, u * 1.1)); }); };
  }
  return { g, h, tick };
}
function maple2(r) { const g = new THREE.Group(), lf = std('pinkbloom', { color: '#f0a0bd', roughness: 0.8, flatShading: true }, { sss: 0.7 }); g.add(cyl(0.06, 0.1, 0.7, M.timber())); for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), lf); b.scale.y = 0.7; b.position.set((r() - 0.5) * 1.1, 0.85 + r() * 0.4, (r() - 0.5) * 1.1); g.add(b); } g.scale.setScalar(1.3); return g; }

// The bridge: vermilion rails, a timber deck, stone piers and a lantern every few steps.
function makeBridge(a, b) { // a, b: Vector3 end points on land
  const g = new THREE.Group(), L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.round(L / 1.1), ry = Math.atan2(b.x - a.x, b.z - a.z), at2 = t => new THREE.Vector3(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + Math.sin(Math.PI * t) * 5, lerp(a.z, b.z, t)), side = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry)), wood = mat.wood('#d8b088'), red = M.lacquer();
  for (let k = 0; k < n; k++) {
    const p = at2(k / n), q = at2((k + 1) / n), m = p.clone().lerp(q, 0.5), len = p.distanceTo(q) + 0.03, pitch = -Math.asin((q.y - p.y) / p.distanceTo(q)), add = (w, h, d, mt, off, up) => { const o = box(w, h, d, mt, 0, 0, 0, 1); o.geometry.translate(0, 0, 0); o.position.copy(m).addScaledVector(side, off); o.position.y += up; o.rotation.order = 'YXZ'; o.rotation.set(pitch, ry, 0); g.add(o); };
    add(2, 0.12, len, wood, 0, 0.06); for (const s of [-1, 1]) { add(0.1, 0.1, len, red, s * 0.98, 0.72); add(0.06, 0.06, len, red, s * 0.98, 0.42); add(0.12, 0.7, 0.12, red, s * 0.98, 0.42); add(0.14, 0.22, len, red, s * 0.94, -0.06); }
    if (k % 7 === 3) for (const s of [-1, 1]) { const v = m.clone().addScaledVector(side, s * 0.8); g.add(cyl(0.16, 0.24, v.y + 5, M.stone(), v.x, -5, v.z, 8)); const e = m.clone().addScaledVector(side, s * 0.98), l = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), glowMats.lantern); l.position.set(e.x, e.y + 1.0, e.z); g.add(l); }
  }
  bake(g); return { g, at: at2, side, ry, L };
}

export function createNeighbours(scene, world) {
  const root = new THREE.Group(); root.name = 'neighbours'; scene.add(root); const list = {}; let time = 0;
  // when you live on one of these four, Sakura Isle takes its place on the horizon
  Object.entries(LANDS).filter(([id]) => id !== 'sakura').map(([id, L]) => (id === theme.id ? ['sakura', { ...LANDS.sakura, angle: L.angle }] : [id, L])).forEach(([id, L], k) => {
    const dir = new THREE.Vector3(Math.sin(L.angle), 0, Math.cos(L.angle)), isl = makeIsland(id, 401 + k * 77); isl.g.position.copy(dir).multiplyScalar(DIST); isl.g.rotation.y = L.angle + Math.PI; root.add(isl.g); // its landing side faces home
    list[id] = { ...isl, id, dir, pos: isl.g.position, bridge: null, rise: 0, folk: [] };
  });
  // Raises the bridge to an island. instant: no animation (when a game with the bridge is loaded).
  function open(id, instant) {
    const o = list[id]; if (!o || o.bridge) return; let s = 20; for (let q = 20; q < HALF * 1.12; q += 0.5) if (world.heightAt(o.dir.x * q, o.dir.z * q) > 0.35) s = q; s -= 2.5; let e = R; for (let q = 4; q < R; q += 0.4) if (o.h(0, q) > 0.35) e = q; e -= 2;
    const a = o.dir.clone().multiplyScalar(s), b = o.dir.clone().multiplyScalar(DIST - e); a.y = Math.max(0.5, world.heightAt(a.x, a.z)); b.y = Math.max(0.5, o.h(0, e)); o.bridge = makeBridge(a, b); o.rise = instant ? 1 : 0; o.bridge.g.position.y = instant ? 0 : -11; root.add(o.bridge.g);
    const r = rng(17 + id.length); for (let k = 0; k < 6; k++) { const m = makeVillager(Math.floor(r() * FOLK.length)); m.scale.setScalar(1.15); m.visible = false; root.add(m); o.folk.push({ m, t: r(), sp: (0.55 + r() * 0.35) * (k % 2 ? 1 : -1) / o.bridge.L, s: k % 2 ? 0.45 : -0.45 }); }
  }
  return {
    root, list, open, isOpen: id => !!list[id]?.bridge, R, DIST,
    update(dt) {
      time += dt; for (const o of Object.values(list)) {
        o.tick?.(time); if (!o.bridge) continue; if (o.rise < 1) { o.rise = Math.min(1, o.rise + dt / 4); const u = 1 - Math.pow(1 - o.rise, 3); o.bridge.g.position.y = -11 * (1 - u); }
        for (const f of o.folk) { f.m.visible = o.rise >= 1; f.t = (f.t + f.sp * dt + 1) % 1; const p = o.bridge.at(f.t); f.m.position.copy(p).addScaledVector(o.bridge.side, f.s); f.m.position.y += 0.19 + Math.abs(Math.sin(time * 7 + f.s * 9 + f.t * 40)) * 0.015; f.m.rotation.y = o.bridge.ry + (f.sp > 0 ? 0 : Math.PI); }
      }
    },
  };
}
