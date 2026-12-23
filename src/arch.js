// Homes from around the world, at any size. A home is first laid out as plain blocks (a main house, wings,
// a tower) from its plot size; then a regional style dresses the blocks with its own walls, roofs, windows and porches.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbr } from './textures.js';
import { std, enhance } from './look.js';
import { M, glowMats, box, cyl, roof as curvedRoof, stoneLantern, chochin } from './temple.js';

export const STYLES = {
  japan:  { name: 'Japanese',      icon: '🏯' },
  us:     { name: 'American',      icon: '🏡' },
  europe: { name: 'European',      icon: '🏰' },
  med:    { name: 'Mediterranean', icon: '🏺' },
  india:  { name: 'Indian',        icon: '🌴' },
  nordic: { name: 'Nordic',        icon: '🛖' },
  modern: { name: 'Modern',        icon: '🏙️' },
};
const pick = (r, a) => a[Math.floor(r() * a.length)];

// ---- materials ----
const tinted = (name, color, rep = 1, extra = {}) => std(name + color + rep, { ...pbr(name, rep), color, ...extra }, { rim: 0.25 });
export const mat = {
  siding: c => tinted('siding', c, 1.7), stucco: c => tinted('stucco', c), brick: (c = '#ffffff') => tinted('brick', c, 2.2),
  ashlar: (c = '#ffffff') => tinted('ashlar', c, 1.3), concrete: (c = '#ffffff') => tinted('concrete', c, 0.6), wood: (c = '#ffffff') => tinted('wood', c, 1),
  shingle: c => tinted('shingle', c, 1.8), terra: (c = '#ffffff') => tinted('terracotta', c, 1.6),
  trim: c => std('trim' + c, { color: c, roughness: 0.55 }, { rim: 0.3 }),
  metal: c => std('metal' + c, { color: c, roughness: 0.32, metalness: 0.85 }, { rim: 0.5 }),
  asphalt: () => std('asphalt', { ...pbr('asphalt', 0.5), color: '#ffffff' }, { rim: 0.05 }),
};
// Two window glasses: about two thirds of the windows light up at night, the rest stay dark.
const glassOpt = { color: '#27384a', roughness: 0.06, metalness: 0.55, envMapIntensity: 1.6 };
export const winLit = enhance(new THREE.MeshStandardMaterial({ ...glassOpt, emissive: '#ffbf6e', emissiveIntensity: 0 }), { key: 'std', rim: 0.7, snow: 0 });
export const winDark = enhance(new THREE.MeshStandardMaterial(glassOpt), { key: 'std', rim: 0.7, snow: 0 });
export const winCool = enhance(new THREE.MeshStandardMaterial({ ...glassOpt, emissive: '#cfe4ff', emissiveIntensity: 0 }), { key: 'std', rim: 0.7, snow: 0 });
export const poolWater = enhance(new THREE.MeshStandardMaterial({ color: '#2fa9c4', roughness: 0.03, metalness: 0.15, emissive: '#0c4a5a', emissiveIntensity: 0.4 }), { key: 'std', rim: 0.6, snow: 0 });
export function setWindows(n) { winLit.emissiveIntensity = n * 1.05; winCool.emissiveIntensity = n * 0.6; poolWater.emissiveIntensity = 0.4 + n * 1.2; }

// ---- merging: hundreds of little parts become one mesh per material, which keeps big towns fast ----
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), buckets = new Map(), keep = [], m4 = new THREE.Matrix4();
  (function walk(o) {
    if (o !== group && (o.userData.live || o.isInstancedMesh)) { keep.push(o); return; }
    if (o.userData.light !== undefined && o !== group) { const l = new THREE.Object3D(); l.userData.light = o.userData.light; l.applyMatrix4(m4.copy(inv).multiply(o.matrixWorld)); keep.push(l); }
    if (o.isMesh) {
      const key = o.material.uuid + (o.castShadow ? 1 : 0) + o.renderOrder;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(m4.copy(inv).multiply(o.matrixWorld));
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, list: [] });
      buckets.get(key).list.push(g);
    }
    for (const c of o.children) walk(c);
  })(group);
  for (const k of keep) if (k.isMesh || k.isGroup) { k.updateMatrixWorld(true); m4.copy(inv).multiply(k.matrixWorld); m4.decompose(k.position, k.quaternion, k.scale); }
  group.clear();
  for (const b of buckets.values()) { const me = new THREE.Mesh(b.list.length > 1 ? mergeGeometries(b.list) : b.list[0], b.mat); me.castShadow = b.cast; me.receiveShadow = b.recv; me.renderOrder = b.ro; me.userData.own = true; group.add(me); }
  keep.forEach(k => group.add(k));
  return group;
}
export function dispose(obj) { obj?.traverse(o => { if (o.userData.own) o.geometry.dispose(); }); }

// ---- roofs with straight slopes ----
function surface(quads, material) { // quads: arrays of 3 or 4 points, wound counter-clockwise from outside
  const pos = [], uv = [], A = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), Nn = new THREE.Vector3(), T = new THREE.Vector3();
  for (const q of quads) {
    const p = q.map(a => new THREE.Vector3(...a));
    U.subVectors(p[1], p[0]).normalize(); T.subVectors(p[2], p[0]); Nn.crossVectors(U, T).normalize(); V.crossVectors(Nn, U);
    const uvOf = v => { A.subVectors(v, p[0]); return [A.dot(U) * 0.8, A.dot(V) * 0.8]; };
    for (const t of p.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) for (const i of t) { pos.push(p[i].x, p[i].y, p[i].z); uv.push(...uvOf(p[i])); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
}
// Gable roof with thickness; the ridge runs along the longer side unless axis says otherwise.
export function gable(w, d, h, rm, wall, o = 0.12, axis = w >= d ? 'x' : 'z') {
  const g = new THREE.Group(), L = axis === 'x' ? w : d, S = axis === 'x' ? d : w, a = L / 2 + o, b = S / 2 + o, k = h * (b / (S / 2)), y0 = h - k, t = 0.05;
  g.add(surface([[[-a, y0, b], [a, y0, b], [a, h, 0], [-a, h, 0]], [[a, y0, -b], [-a, y0, -b], [-a, h, 0], [a, h, 0]]].map(q => q.map(([x, y, z]) => [x, y + t, z])), rm));
  g.add(surface([[[-a, y0, -b], [a, y0, -b], [a, h, 0], [-a, h, 0]], [[a, y0, b], [-a, y0, b], [-a, h, 0], [a, h, 0]]], mat.trim('#d8d2c6')));
  for (const s of [1, -1]) { g.add(surface([[[-a, y0, b * s], [a, y0, b * s], [a, y0 + t, b * s], [-a, y0 + t, b * s]]].map(q => s > 0 ? q : q.slice().reverse()), mat.trim('#f2eee6')));
    const rake = [[a * s, y0, b], [a * s, y0, b].map((v, i) => i === 1 ? v + t : v), [a * s, h + t, 0], [a * s, h, 0]], rake2 = [[a * s, y0, -b], [a * s, y0 + t, -b], [a * s, h + t, 0], [a * s, h, 0]];
    g.add(surface(s > 0 ? [rake.slice().reverse(), rake2] : [rake, rake2.slice().reverse()], mat.trim('#f2eee6'))); }
  const e = L / 2;
  g.add(surface([[[e, 0, S / 2], [e, 0, -S / 2], [e, h, 0]], [[-e, 0, -S / 2], [-e, 0, S / 2], [-e, h, 0]]], wall));
  if (axis === 'z') g.rotation.y = Math.PI / 2;
  const out = new THREE.Group(); out.add(g); out.userData.noTurn = true; // it already knows which way its ridge runs
  return out;
}
// Hip roof: four slopes. flat > 0 cuts the top off (a mansard or a terrace).
export function hip(w, d, h, rm, o = 0.16, flat = 0) {
  const a = w / 2 + o, b = d / 2 + o, run = Math.min(a, b) * (1 - flat), rx = a - run, rz = b - run, g = new THREE.Group();
  const q = [[[-a, 0, b], [a, 0, b], [rx, h, rz], [-rx, h, rz]], [[a, 0, -b], [-a, 0, -b], [-rx, h, -rz], [rx, h, -rz]], [[a, 0, b], [a, 0, -b], [rx, h, -rz], [rx, h, rz]], [[-a, 0, -b], [-a, 0, b], [-rx, h, rz], [-rx, h, -rz]]];
  if (rx > 0.001 && rz > 0.001) q.push([[-rx, h, rz], [rx, h, rz], [rx, h, -rz], [-rx, h, -rz]]);
  g.add(surface(q.map(s => { // drop doubled points so every normal is sound
    const out = []; for (const p of s) if (!out.some(z => Math.hypot(z[0] - p[0], z[1] - p[1], z[2] - p[2]) < 1e-4)) out.push(p); return out; }).filter(s => s.length > 2), rm));
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(a * 2, 0.045, b * 2), mat.trim('#e9e2d4')); soffit.position.y = -0.022; soffit.castShadow = soffit.receiveShadow = true; g.add(soffit);
  return g;
}
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = o.userData.noTurn ? 0 : ry; return o; };

// ---- windows ----
const paneG = new THREE.PlaneGeometry(1, 1);
const glassPick = r => (r() < 0.66 ? winLit : winDark);
function windowUnit(r, w, h, s) { // sits on a wall that faces +z
  const g = new THREE.Group(), f = mat.trim(s.frame), p = new THREE.Mesh(paneG, glassPick(r)); p.scale.set(w, h, 1); p.position.z = 0.006; p.receiveShadow = true; g.add(p);
  const t = s.thin ? 0.014 : 0.024;
  g.add(box(w + t * 2, t, 0.03, f, 0, h / 2, 0.008, 0), box(t, h, 0.03, f, -w / 2 - t / 2, -h / 2, 0.008, 0), box(t, h, 0.03, f, w / 2 + t / 2, -h / 2, 0.008, 0), box(w + t * 4, t, 0.06, s.sill ? mat.trim(s.sill) : f, 0, -h / 2 - t, 0.02, 0));
  if (s.muntin) g.add(box(0.012, h, 0.014, f, 0, -h / 2, 0.01, 0), box(w, 0.012, 0.014, f, 0, 0, 0.01, 0));
  if (s.arch) { const a = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 10, 0, Math.PI), p.material); a.position.set(0, h / 2 + t, 0.02); g.add(a); }
  if (s.shutter) for (const x of [-1, 1]) g.add(box(w * 0.42, h, 0.018, mat.siding(s.shutter), x * (w * 0.72 + t), -h / 2, 0.008, 2));
  if (s.flowers && r() < 0.45) { g.add(box(w, 0.045, 0.06, mat.trim('#7a5236'), 0, -h / 2 - 0.05, 0.045, 0)); for (let k = -1; k <= 1; k++) { const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), mat.trim(pick(r, ['#d9485a', '#e88ab0', '#f0c04a']))); fl.position.set(k * w * 0.32, -h / 2 + 0.01, 0.05); g.add(fl); } }
  return g;
}
// Puts evenly spaced windows on every wall of a block. skipDoor leaves the middle of the ground floor front free.
function windows(g, r, v, s, skipDoor) {
  for (const [len, dist, ry] of [[v.w, v.d / 2, 0], [v.d, v.w / 2, Math.PI / 2], [v.w, v.d / 2, Math.PI], [v.d, v.w / 2, -Math.PI / 2]]) {
    const n = Math.max(1, Math.floor(len / (s.gap || 0.46)));
    for (let f = 0; f < v.floors; f++) for (let k = 0; k < n; k++) {
      const x = -len / 2 + (len / n) * (k + 0.5);
      if (skipDoor && ry === 0 && f === 0 && Math.abs(x) < 0.24) continue;
      const u = windowUnit(r, s.ww || 0.19, s.wh || 0.27, s), c = Math.cos(ry), sn = Math.sin(ry);
      u.position.set(v.x + x * c + dist * sn, v.y + v.fh * (f + 0.54), v.z - x * sn + dist * c); u.rotation.y = ry; g.add(u);
    }
  }
}
function door(g, x, y, z, color, style = {}) {
  g.add(box(0.24, 0.42, 0.03, mat.wood(color), x, y, z, 2), box(0.3, 0.03, 0.05, mat.trim(style.trim || '#f2eee6'), x, y + 0.42, z, 0));
  for (const s of [-1, 1]) g.add(box(0.03, 0.44, 0.04, mat.trim(style.trim || '#f2eee6'), x + s * 0.135, y, z, 0));
  const k = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), mat.metal('#d9b25a')); k.position.set(x + 0.08, y + 0.2, z + 0.025); g.add(k);
  for (let i = 0; i < 2; i++) g.add(box(0.4 - i * 0.06, 0.04, 0.1, M.stone(), x, y - 0.08 + i * 0.04, z + 0.13 - i * 0.05, 2));
}
function chimney(g, x, y, z, h, m) { g.add(box(0.15, h, 0.15, m, x, y, z, 2), box(0.19, 0.04, 0.19, mat.trim('#b8b0a2'), x, y + h, z, 0), cyl(0.03, 0.035, 0.07, mat.terra(), x, y + h + 0.04, z, 7)); }
function balcony(g, x, y, z, w, m) { g.add(box(w, 0.035, 0.22, mat.trim('#e6dfd0'), x, y, z + 0.11, 0), box(w, 0.018, 0.018, m, x, y + 0.18, z + 0.21, 0)); const n = Math.round(w / 0.06); for (let k = 0; k <= n; k++) g.add(box(0.01, 0.16, 0.01, m, x - w / 2 + (w / n) * k, y + 0.03, z + 0.21, 0)); }

// ---- gardens ----
const leaf = c => std('leafy' + c, { color: c, roughness: 0.9, flatShading: true }, { sss: 0.35, sssColor: '#a8d86a' });
export function bush(r, s = 1, c = '#4f7f3a') { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1 * s, 1), leaf(c)); b.position.set((r() - 0.5) * 0.14 * s, 0.07 * s, (r() - 0.5) * 0.14 * s); b.scale.y = 0.85; b.castShadow = true; g.add(b); } return g; }
export function shadeTree(r, s = 1) { const g = new THREE.Group(); g.add(cyl(0.025 * s, 0.045 * s, 0.5 * s, M.timber(), 0, 0, 0, 6)); for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry((0.17 + r() * 0.09) * s, 1), leaf(pick(r, ['#4c7d38', '#5d9142', '#446f33']))); b.position.set((r() - 0.5) * 0.36 * s, (0.58 + r() * 0.3) * s, (r() - 0.5) * 0.36 * s); b.castShadow = true; g.add(b); } return g; }
export function cypress(s = 1) { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 7, 8), leaf('#2f5630')); c.scale.y = 4.6; c.position.y = 0.5 * s; c.castShadow = true; g.add(c, cyl(0.02, 0.025, 0.12, M.timber())); return g; }
export function palm(r, s = 1) {
  const g = new THREE.Group(); let x = 0; const lean = (r() - 0.5) * 0.12;
  for (let k = 0; k < 7; k++) { g.add(cyl(0.024 * s, 0.031 * s, 0.19 * s, std('palmbark', { color: '#8d765a', roughness: 0.95, flatShading: true }), x, k * 0.18 * s, 0, 7)); x += lean * 0.35 * s; }
  const fm = std('frond', { color: '#3f8a4a', roughness: 0.55, side: THREE.DoubleSide }, { sss: 0.6, sssColor: '#b8e07a' });
  for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.042 * s, 8, 6), std('coconut', { color: '#6b4a2c', roughness: 0.9 })); c.position.set(x + Math.cos(k * 2.1) * 0.05 * s, 1.25 * s, Math.sin(k * 2.1) * 0.05 * s); g.add(c); }
  for (let k = 0; k < 14; k++) { const p = new THREE.PlaneGeometry(0.2, 0.62, 4, 7), a = p.attributes.position; for (let i = 0; i < a.count; i++) { const t = a.getY(i) / 0.62 + 0.5, w = Math.sin(Math.PI * (0.12 + t * 0.86)); a.setXYZ(i, a.getX(i) * w, 0.16 * Math.sin(t * 2.4) - t * t * (0.2 + (k % 3) * 0.13) - Math.abs(a.getX(i)) * 0.55, t * (0.62 + (k % 2) * 0.1)); } p.computeVertexNormals(); const f = new THREE.Mesh(p, fm); f.position.set(x, 1.28 * s, 0); f.rotation.y = (k / 14) * 6.28 + r() * 0.3; f.scale.setScalar(s); f.castShadow = true; g.add(f); }
  return g;
}
function lawn(g, W, D, m) { const l = new THREE.Mesh(new THREE.BoxGeometry(W, 0.05, D), m); l.position.y = 0.012; l.receiveShadow = true; g.add(l); }
function swimPool(g, x, z, w, d, m) { g.add(box(w + 0.18, 0.06, d + 0.18, m, x, 0.01, z, 2)); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), poolWater); p.position.set(x, 0.075, z); g.add(p); for (const k of [-1, 1]) g.add(box(0.12, 0.03, 0.28, mat.trim('#f4f1ea'), x + k * 0.14, 0.07, z + d / 2 + 0.2, 0)); }
function fence(g, W, D, kind) {
  const m = kind === 'picket' ? mat.trim('#f6f3ec') : kind === 'hedge' ? leaf('#3f6b34') : kind === 'wall' ? mat.stucco('#f3e9d6') : kind === 'laterite' ? mat.brick('#d9a08a') : mat.trim('#3a3d40');
  const seg = (x, z, w, d) => kind === 'picket' ? (() => { const L = Math.max(w, d), n = Math.round(L / 0.09), ax = w > d; g.add(box(ax ? w : 0.012, 0.014, ax ? 0.012 : d, m, x, 0.12, z, 0)); for (let k = 0; k <= n; k++) g.add(box(0.026, 0.19, 0.026, m, ax ? x - w / 2 + (w / n) * k : x, 0.03, ax ? z : z - d / 2 + (d / n) * k, 0)); })() : g.add(box(Math.max(w, 0.08), kind === 'hedge' ? 0.2 : 0.18, Math.max(d, 0.08), m, x, 0.02, z, 1.5));
  seg(0, -D / 2, W, 0.02); seg(-W / 2, 0, 0.02, D); seg(W / 2, 0, 0.02, D); const s = (W - 0.7) / 2; seg(-W / 2 + s / 2, D / 2, s, 0.02); seg(W / 2 - s / 2, D / 2, s, 0.02);
}

// ---- layout ----
// tier: 1 cottage, 2 house, 3 villa, 4 mansion, 5 estate
export const tierOf = area => (area <= 1 ? 1 : area <= 2 ? 2 : area <= 4 ? 3 : area <= 9 ? 4 : 5);
export const TIER_NAME = ['', 'Cottage', 'House', 'Villa', 'Mansion', 'Grand estate'];
function blocks(W, D, tier, fh, r) {
  const base = 0.1, B = (x, z, w, d, floors, extra) => ({ x, z, w, d, floors, y: base, fh, ...extra });
  if (tier === 1) return [B(0, -0.12, W * 0.68, D * 0.52, 1 + (r() > 0.6 ? 1 : 0), { main: 1 })];
  if (tier === 2) { const wide = W >= D, w = wide ? W * 0.5 : W * 0.72, d = wide ? D * 0.56 : D * 0.42, s = r() > 0.5 ? 1 : -1; return [B(wide ? -s * W * 0.13 : 0, wide ? -0.1 : -D * 0.1, w, d, 2, { main: 1 }), wide ? B(s * W * 0.25, 0.02, W * 0.27, d * 0.86, 1) : B(0, -D * 0.1 - d * 0.5 - D * 0.1, w * 0.7, D * 0.2, 1)]; }
  if (tier === 3) { const w = Math.min(W * 0.62, 2.7), d = Math.min(D * 0.38, 1.35), s = r() > 0.5 ? 1 : -1, z = -D * 0.16; return [B(0, z, w, d, 2, { main: 1 }), B(s * (w / 2 - 0.36), z + d / 2 + 0.28, 0.74, 0.62, 2), B(-s * (w / 2 + 0.26), z, 0.56, d * 0.8, 1)]; }
  const f = tier === 5 ? 3 : 2, w = Math.min(W * 0.62, 5), d = Math.min(D * 0.3, 1.7), z = -D * 0.2, ww = Math.min(1.1, W * 0.17), wd = Math.min(D * 0.34, 2);
  return [B(0, z, w, d, f, { main: 1 }), B(-w / 2 + 0.1, z + wd * 0.42, ww, wd + d * 0.5, f - (tier === 5 ? 1 : 0), { wing: -1 }), B(w / 2 - 0.1, z + wd * 0.42, ww, wd + d * 0.5, f - (tier === 5 ? 1 : 0), { wing: 1 }), B(0, z + d / 2 + 0.06, Math.min(1.1, w * 0.3), 0.36, f, { centre: 1 })];
}

// Each style: wall(v), trim, window look, roof over a block, and finishing touches.
const PALETTE = {
  us: ['#e9ecee', '#a9bccb', '#dcd3b8', '#8fa58d', '#c7b7a4', '#6f8597'], europe: ['#f0e4c8', '#e8d3b0', '#d9c9b8', '#e6ddcf'], med: ['#fbf4e6', '#f3dcb4', '#eec39a', '#f7e8d8'],
  india: ['#fbf6ea', '#f6e3b8', '#f0cfae', '#dfe8d6'], nordic: ['#9c3226', '#b98a35', '#2f4a5c', '#e8e4da', '#3b4a3a'], modern: ['#f4f3ef', '#e2e0da', '#d6d2c8'],
};
export function makeHome({ style = 'japan', W, D, area, r, lv = 1 }) {
  const g = new THREE.Group(), tier = tierOf(area), fh = style === 'modern' ? 0.6 : 0.54, vs = blocks(W, D, tier, fh, r), main = vs[0], front = main.z + main.d / 2;
  const top = v => v.y + v.fh * v.floors, c = pick(r, PALETTE[style] || ['#fff']);
  const green = std('lawn', { ...pbr('moss', 1.2), color: '#c9e29a' }, { rim: 0.1 });
  lawn(g, W, D, style === 'japan' ? std('mossBed', { ...pbr('moss', 2), color: '#ffffff' }) : green);
  const pathM = style === 'us' ? mat.concrete('#e6e2da') : style === 'med' || style === 'india' ? mat.terra('#e9c9ab') : M.stone();
  g.add(box(tier >= 4 ? 0.7 : 0.34, 0.05, D / 2 - front, pathM, tier === 3 || tier === 2 ? main.x : 0, 0.005, (D / 2 + front) / 2, 2));
  for (const v of vs) g.add(box(v.w + 0.06, v.y + 0.5, v.d + 0.06, style === 'us' ? mat.brick() : M.stone(), v.x, -0.5, v.z, 1.5));
  const body = (v, m) => g.add(box(v.w, v.fh * v.floors, v.d, m, v.x, v.y, v.z, 0.9));
  const dz = front + 0.015, dx = main.x, dy = main.y;

  if (style === 'japan') {
    const t = M.timber();
    for (const v of vs) {
      body(v, M.plaster()); const h = v.fh * v.floors;
      for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(box(0.05, h, 0.05, t, v.x + x * v.w / 2, v.y, v.z + z * v.d / 2, 1));
      for (let f = 0; f < v.floors; f++) {
        for (const z of [-1, 1]) { g.add(box(v.w + 0.04, 0.04, 0.05, t, v.x, v.y + v.fh * (f + 1) - 0.04, v.z + z * v.d / 2, 1)); const n = Math.max(1, Math.round(v.w / 0.55)); for (let k = 0; k < n; k++) { const p = new THREE.Mesh(paneG, glowMats.shoji); p.scale.set((v.w / n) * 0.78, v.fh * 0.55, 1); at(p, v.x - v.w / 2 + (v.w / n) * (k + 0.5), v.y + v.fh * (f + 0.46), v.z + z * (v.d / 2 + 0.008), z < 0 ? Math.PI : 0); g.add(p); } }
        if (f > 0) { const s = curvedRoof(v.w, v.d, 0.12, { o: 0.17, lift: 0.05, ridge: 1 }); s.position.set(v.x, v.y + v.fh * f, v.z); g.add(s); }
      }
      const rf = curvedRoof(Math.max(v.w, v.d), Math.min(v.w, v.d), 0.3 + Math.min(v.w, v.d) * 0.2, { o: 0.19, lift: 0.1, ridge: 0.85 }); at(rf, v.x, top(v), v.z, v.d > v.w ? Math.PI / 2 : 0); g.add(rf);
    }
    g.add(box(main.w + 0.08, 0.05, 0.24, M.wood(), main.x, dy, front + 0.12, 2));
    const l = stoneLantern(0.75); l.position.set(W / 2 - 0.25, 0.03, D / 2 - 0.25); g.add(l);
    if (tier >= 3) { const l2 = stoneLantern(0.75); l2.position.set(-W / 2 + 0.25, 0.03, D / 2 - 0.25); g.add(l2); for (const x of [-0.24, 0.24]) g.add(at(chochin(0.4), main.x + x, dy, front + 0.2)); }
  } else if (style === 'us') {
    const w = tier >= 4 ? mat.brick() : mat.siding(c), rm = mat.shingle(pick(r, ['#7d838a', '#8a7565', '#6b737c'])), s = { frame: '#f7f5ef', muntin: 1, shutter: tier >= 4 ? '#22303c' : pick(r, ['#2f4658', '#3a4a3a', '#7a2f2a']), flowers: 1, gap: 0.56 };
    for (const v of vs) { body(v, w); g.add(box(v.w + 0.05, 0.05, v.d + 0.05, mat.trim('#f7f5ef'), v.x, top(v) - 0.05, v.z, 0)); windows(g, r, v, s, v.main || v.centre); const ax = v.centre || (!v.main && tier === 3) || v.wing ? 'z' : undefined; const S = (ax || (v.w >= v.d ? 'x' : 'z')) === 'x' ? v.d : v.w; g.add(at(gable(v.w, v.d, S * 0.42, rm, w, 0.11, ax), v.x, top(v), v.z, ax === 'z' || (!ax && v.w < v.d) ? Math.PI / 2 : 0)); }
    chimney(g, main.x - main.w / 2 - 0.05, 0, main.z, top(main) + 0.52, mat.brick());
    if (tier >= 4) { const fz = vs[3].z + vs[3].d / 2, n = 4, pw = vs[3].w + 0.35, ph = top(main) - 0.1; for (let k = 0; k < n; k++) { const x = -pw / 2 + (pw / (n - 1)) * k; g.add(cyl(0.045, 0.05, ph - dy, mat.trim('#faf8f2'), x, dy, fz + 0.3, 12), box(0.13, 0.05, 0.13, mat.trim('#faf8f2'), x, ph - 0.05, fz + 0.3, 0)); } g.add(box(pw + 0.2, 0.05, 0.46, mat.trim('#efeae0'), 0, dy - 0.03, fz + 0.2, 0)); g.add(at(gable(pw + 0.12, 0.62, 0.3, rm, mat.trim('#faf8f2'), 0.04, 'z'), 0, ph, fz + 0.16, 0)); door(g, 0, dy, fz + 0.015, '#8a2f2a'); }
    else { const pw = main.w * 0.8; g.add(box(pw, 0.05, 0.36, mat.wood('#d8c8b4'), dx, dy - 0.04, front + 0.18, 2)); for (const k of [-1, -0.33, 0.33, 1]) g.add(box(0.035, 0.44, 0.035, mat.trim('#f7f5ef'), dx + k * (pw / 2 - 0.04), dy, front + 0.33, 0)); const pr = box(pw + 0.1, 0.035, 0.44, rm, dx, dy + 0.45, front + 0.18, 1); pr.rotation.x = 0.16; g.add(pr); door(g, dx, dy, dz, pick(r, ['#b5412f', '#2f5a78', '#d9a13a'])); }
    if (tier >= 2) { g.add(box(0.5, 0.045, D * 0.34, mat.concrete('#dcd8cf'), W / 2 - 0.4, 0.01, D / 2 - D * 0.17, 1)); g.add(at(car(r), W / 2 - 0.4, 0.05, D / 2 - 0.5)); }
    fence(g, W - 0.06, D - 0.06, tier >= 4 ? 'hedge' : 'picket'); for (let k = 0; k < tier; k++) g.add(at(shadeTree(r, 0.9 + r() * 0.4), (r() > 0.5 ? 1 : -1) * (W / 2 - 0.28), 0.03, -D / 2 + 0.3 + r() * (D - 0.9)));
    g.add(at(mailbox(), 0.4, 0.03, D / 2 - 0.12));
  } else if (style === 'europe') {
    const stoneH = tier >= 4, w = stoneH ? mat.ashlar() : mat.stucco(c), rm = stoneH ? mat.shingle('#5f6f80') : mat.terra('#d8a58c'), s = { frame: '#efe9dc', muntin: 1, sill: '#cfc3aa', shutter: stoneH ? null : pick(r, ['#4a6b52', '#5b7a94', '#8a4a3a']), flowers: 1, gap: 0.48, wh: 0.29 };
    for (const v of vs) {
      body(v, w); windows(g, r, v, s, v.main || v.centre);
      if (!stoneH) { const t = mat.wood('#8a6a50'), h = v.fh * v.floors; for (const z of [-1, 1]) { const n = Math.max(2, Math.round(v.w / 0.42)); for (let k = 0; k <= n; k++) g.add(box(0.035, h, 0.02, t, v.x - v.w / 2 + (v.w / n) * k, v.y, v.z + z * v.d / 2, 2)); for (let f = 0; f <= v.floors; f++) g.add(box(v.w, 0.035, 0.022, t, v.x, v.y + v.fh * f - (f ? 0.035 : 0), v.z + z * v.d / 2, 2)); } }
      else g.add(box(v.w + 0.1, 0.07, v.d + 0.1, mat.ashlar('#fff6e4'), v.x, top(v) - 0.03, v.z, 1));
      if (stoneH) { g.add(at(hip(v.w, v.d, 0.55, rm, 0.05, 0.55), v.x, top(v) + 0.04, v.z)); if (v.main) for (let k = -2; k <= 2; k++) if (k) { const x = v.x + k * v.w * 0.17, y = top(v) + 0.08; g.add(box(0.24, 0.26, 0.2, w, x, y, v.z + v.d / 2 - 0.12, 1)); g.add(at(windowUnit(r, 0.13, 0.17, { frame: '#efe9dc', muntin: 1 }), x, y + 0.14, v.z + v.d / 2 - 0.015)); g.add(at(gable(0.24, 0.24, 0.13, rm, w, 0.03, 'z'), x, y + 0.26, v.z + v.d / 2 - 0.12, Math.PI / 2)); } }
      else { const S = Math.min(v.w, v.d); g.add(at(gable(v.w, v.d, S * 0.72, rm, w, 0.1), v.x, top(v), v.z, v.w < v.d ? Math.PI / 2 : 0)); }
    }
    if (stoneH) { const R = 0.34; for (const x of [-1, 1]) { const v = x < 0 ? vs[1] : vs[2], tx = v.x + x * (v.w / 2), tz = v.z + v.d / 2, h = top(main) + 0.3; g.add(cyl(R, R * 1.04, h, w, tx, 0, tz, 18)); g.add(cyl(R * 1.12, R * 1.12, 0.07, mat.ashlar('#fff6e4'), tx, h, tz, 18)); const cone = new THREE.Mesh(new THREE.ConeGeometry(R * 1.18, 1.0, 18), rm); cone.position.set(tx, h + 0.57, tz); cone.castShadow = true; g.add(cone, cyl(0.008, 0.012, 0.22, mat.metal('#d9b25a'), tx, h + 1.05, tz, 5)); for (let f = 0; f < 3; f++) for (const a of [-0.5, 0.5, 1.6 * x]) g.add(at(windowUnit(r, 0.11, 0.24, { frame: '#efe9dc', arch: 1 }), tx + Math.sin(a) * (R + 0.005), 0.4 + f * main.fh, tz + Math.cos(a) * (R + 0.005), a)); } balcony(g, 0, dy + main.fh, vs[3].z + vs[3].d / 2, 0.8, mat.metal('#2c2f33')); door(g, 0, dy, vs[3].z + vs[3].d / 2 + 0.015, '#6b4a34', { trim: '#d9cdb4' }); }
    else door(g, dx, dy, dz, pick(r, ['#4a6b52', '#7a3b2c', '#355a7a']), { trim: '#cfc3aa' });
    chimney(g, main.x + main.w * 0.28, top(main), main.z - main.d * 0.15, stoneH ? 0.85 : Math.min(main.w, main.d) * 0.72 + 0.1, mat.brick());
    fence(g, W - 0.06, D - 0.06, tier >= 3 ? 'hedge' : 'iron'); if (stoneH) { fountain(g, 0, D * 0.24); for (const x of [-1, 1]) for (let k = 0; k < 3; k++) g.add(at(cypress(0.8), x * (0.6 + k * 0.02), 0.03, D / 2 - 0.35 - k * 0.5)); }
    for (let k = 0; k < tier + 1; k++) g.add(at(bush(r, 1), (r() - 0.5) * (W - 0.4), 0.03, D / 2 - 0.2));
  } else if (style === 'med') {
    const w = mat.stucco(c), rm = mat.terra(), s = { frame: '#6b4a34', arch: 1, shutter: pick(r, ['#3d7f8c', '#5a7f5a', '#2f6aa0']), gap: 0.58, wh: 0.24, flowers: 1 };
    for (const v of vs) { body(v, w); windows(g, r, v, s, v.main || v.centre); g.add(at(hip(v.w, v.d, Math.min(v.w, v.d) * 0.24, rm, 0.13), v.x, top(v) + 0.04, v.z)); }
    const n = Math.max(3, Math.round(main.w / 0.45)) | 1, lz = tier >= 4 ? vs[3].z + vs[3].d / 2 : front, lw = tier >= 4 ? vs[3].w + 0.5 : main.w; // an arcade along the front
    for (let k = 0; k <= n; k++) g.add(cyl(0.035, 0.04, 0.4, w, (tier >= 4 ? 0 : dx) - lw / 2 + (lw / n) * k, dy, lz + 0.32, 9)); g.add(box(lw + 0.1, 0.08, 0.1, w, tier >= 4 ? 0 : dx, dy + 0.4, lz + 0.32, 1)); const ar = box(lw + 0.18, 0.035, 0.46, rm, tier >= 4 ? 0 : dx, dy + 0.51, lz + 0.18, 1); ar.rotation.x = 0.2; g.add(ar);
    door(g, tier >= 4 ? 0 : dx, dy, lz + 0.015, '#5a7f8c', { trim: '#e9d3ae' });
    if (tier >= 3) { swimPool(g, tier >= 4 ? 0 : W * 0.24, D * 0.28, Math.min(1.5, W * 0.3), 0.6, mat.terra('#f0d9bd')); const tw = { x: main.x + main.w / 2 - 0.1, z: main.z - 0.1, w: 0.55, d: 0.55, floors: main.floors + 1, y: 0.1, fh }; body(tw, w); windows(g, r, tw, s); g.add(at(hip(0.55, 0.55, 0.2, rm, 0.1), tw.x, top(tw) + 0.04, tw.z)); }
    fence(g, W - 0.08, D - 0.08, 'wall'); for (let k = 0; k <= tier; k++) g.add(at(cypress(0.75 + r() * 0.35), -W / 2 + 0.24 + k * 0.32, 0.03, -D / 2 + 0.22)); g.add(at(bush(r, 1.3, '#c2527e'), dx + 0.55, 0.03, front + 0.14));
  } else if (style === 'india') { // Kerala: wide tiled roofs in two tiers, wooden pillars, a deep veranda and coconut palms
    const w = tier >= 4 ? mat.stucco('#fbf6ea') : mat.stucco(c), rm = mat.terra('#e8a78a'), teak = mat.wood('#a86f45'), s = { frame: '#7a4a2a', muntin: 1, gap: 0.52, wh: 0.26 };
    for (const v of vs) {
      body(v, w); windows(g, r, v, s, v.main || v.centre);
      g.add(box(v.w + 0.02, 0.1, v.d + 0.02, mat.brick('#d98a6a'), v.x, v.y, v.z, 1.5));
      if (v.floors > 1) { g.add(at(hip(v.w, v.d, 0.17, rm, 0.3, 0.62), v.x, v.y + v.fh * (v.floors - 1) - 0.02, v.z)); body({ ...v, y: v.y + v.fh * (v.floors - 1), floors: 1 }, w); }
      const S = Math.min(v.w, v.d); g.add(at(hip(v.w, v.d, S * 0.36, rm, 0.26), v.x, top(v) + 0.03, v.z)); // small gablets at the ridge ends
      const rl = Math.abs(v.w - v.d) / 2; for (const e of [-1, 1]) g.add(at(gable(0.3, 0.26, 0.15, rm, teak, 0.03, v.w >= v.d ? 'x' : 'z'), v.x + (v.w >= v.d ? e * rl : 0), top(v) + S * 0.36 - 0.06, v.z + (v.w >= v.d ? 0 : e * rl), v.w >= v.d ? 0 : Math.PI / 2));
    }
    const lw = tier >= 4 ? main.w - 1.2 : main.w, lz = tier >= 4 ? vs[3].z + vs[3].d / 2 : front, cx = tier >= 4 ? 0 : dx, n = Math.max(3, Math.round(lw / 0.4)); g.add(box(lw, 0.08, 0.42, std('redoxide', { color: '#8f3527', roughness: 0.25 }, { rim: 0.4 }), cx, dy - 0.06, lz + 0.21, 0));
    for (let k = 0; k <= n; k++) { const x = cx - lw / 2 + 0.04 + ((lw - 0.08) / n) * k; g.add(cyl(0.026, 0.032, 0.42, teak, x, dy, lz + 0.37, 8), box(0.09, 0.03, 0.09, teak, x, dy + 0.4, lz + 0.37, 0)); } const vr = box(lw + 0.3, 0.04, 0.6, rm, cx, dy + 0.46, lz + 0.24, 1); vr.rotation.x = 0.26; g.add(vr);
    door(g, cx, dy, lz + 0.015, '#8a5532', { trim: '#7a4a2a' });
    if (tier >= 3) { swimPool(g, W * 0.26, D * 0.27, Math.min(1.1, W * 0.26), 0.7, mat.brick('#d98a6a')); }
    fence(g, W - 0.08, D - 0.08, 'laterite'); for (let k = 0; k < tier + 1; k++) g.add(at(palm(r, 0.95 + r() * 0.35), (k % 2 ? 1 : -1) * (W / 2 - 0.24), 0.03, -D / 2 + 0.25 + r() * (D * 0.45)));
    g.add(box(0.12, 0.2, 0.12, M.stone(), cx + 0.3, 0.03, D / 2 - 0.4, 2), at(bush(r, 0.45, '#3f7f3a'), cx + 0.3, 0.22, D / 2 - 0.4)); // tulsi stand
  } else if (style === 'nordic') {
    const w = mat.siding(c), rm = r() > 0.5 ? std('turf', { ...pbr('moss', 1), color: '#dff0b0' }, { rim: 0.1 }) : mat.shingle('#4c5257'), s = { frame: '#ffffff', muntin: 1, gap: 0.5, ww: 0.2, wh: 0.26 };
    for (const v of vs) { body(v, w); windows(g, r, v, s, v.main || v.centre); for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(box(0.05, v.fh * v.floors, 0.05, mat.trim('#ffffff'), v.x + x * v.w / 2, v.y, v.z + z * v.d / 2, 0)); const ax = v.centre || v.wing ? 'z' : undefined, S = (ax || (v.w >= v.d ? 'x' : 'z')) === 'x' ? v.d : v.w; g.add(at(gable(v.w, v.d, S * 0.6, rm, w, 0.12, ax), v.x, top(v), v.z, ax === 'z' || (!ax && v.w < v.d) ? Math.PI / 2 : 0)); }
    const fz = tier >= 4 ? vs[3].z + vs[3].d / 2 : front, cx = tier >= 4 ? 0 : dx; g.add(box(0.8, 0.04, 0.42, mat.wood('#e0cdb2'), cx, dy - 0.03, fz + 0.21, 2)); for (const x of [-1, 1]) g.add(box(0.035, 0.46, 0.035, mat.trim('#ffffff'), cx + x * 0.36, dy, fz + 0.38, 0)); g.add(at(gable(0.8, 0.46, 0.24, rm, mat.siding(c), 0.05, 'z'), cx, dy + 0.46, fz + 0.2, Math.PI / 2)); door(g, cx, dy, fz + 0.015, '#d9a13a', { trim: '#ffffff' });
    chimney(g, main.x - main.w * 0.2, top(main), main.z, Math.min(main.w, main.d) * 0.6 + 0.12, mat.brick('#d8b8a8')); for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) { const l = cyl(0.03, 0.03, 0.3, mat.wood('#c9a27a'), 0, 0, 0, 7); l.rotation.x = Math.PI / 2; l.position.set(main.x - main.w / 2 - 0.12, 0.06 + j * 0.058, main.z - 0.1 + k * 0.0 + (j % 2) * 0.01); l.position.x -= k * 0.058; g.add(l); }
    for (let k = 0; k <= tier; k++) g.add(at(spruce(r, 0.9 + r() * 0.5), (k % 2 ? 1 : -1) * (W / 2 - 0.22), 0.03, -D / 2 + 0.25 + r() * D * 0.4)); fence(g, W - 0.06, D - 0.06, 'picket');
  } else { // modern: stacked slabs, big glass, warm wood, a pool
    const w = mat.stucco(c), wood = mat.wood('#d8a878'), con = mat.concrete(), slab = mat.trim('#f7f6f2');
    for (const v of vs.filter(v => !v.centre)) for (let f = 0; f < v.floors; f++) {
      const sh = f % 2 ? 0.22 : 0, y = v.y + f * v.fh, x = v.x + (v.main ? sh : 0), z = v.z + (f % 2 ? 0.1 : 0), m = f % 2 ? w : r() > 0.5 ? con : wood;
      g.add(box(v.w, v.fh, v.d, m, x, y, z, 1)); g.add(box(v.w + 0.34, 0.055, v.d + 0.34, slab, x, y + v.fh - 0.03, z, 0));
      for (const [len, dist, ry] of [[v.w, v.d / 2, 0], [v.d, v.w / 2, r() > 0.5 ? Math.PI / 2 : -Math.PI / 2]]) { const n = Math.max(1, Math.round(len * 0.78 / 0.36)); for (let k = 0; k < n; k++) { const u = windowUnit(r, (len * 0.78) / n - 0.03, v.fh * 0.7, { frame: '#2a2d30', thin: 1 }), q = -len * 0.39 + ((len * 0.78) / n) * (k + 0.5); u.position.set(x + q * Math.cos(ry) + dist * Math.sin(ry), y + v.fh * 0.47, z - q * Math.sin(ry) + dist * Math.cos(ry)); u.rotation.y = ry; g.add(u); } }
      if (f) { g.add(box(v.w * 0.8, 0.13, 0.012, winDark, x, y + 0.02, z + v.d / 2 + 0.16, 0)); }
    }
    for (let k = 0; k < 7; k++) g.add(box(0.02, main.fh * main.floors * 0.95, 0.05, wood, main.x - main.w / 2 - 0.1 - k * 0.05, main.y, main.z + main.d / 2, 1)); // timber screen
    door(g, dx + main.w * 0.32, dy, dz, '#3a2a20', { trim: '#2a2d30' }); for (let k = 0; k < 4; k++) g.add(box(0.3, 0.02, 0.42, mat.metal('#26384a'), main.x - main.w * 0.3 + k * 0.33, top(main) + 0.05, main.z, 0)); // solar panels
    if (tier >= 2) swimPool(g, tier >= 4 ? 0 : -W * 0.2, D * 0.3, Math.min(2.2, W * 0.36), Math.min(0.9, D * 0.18), mat.wood('#e0bf98')); for (let k = 0; k < tier; k++) g.add(at(r() > 0.5 ? shadeTree(r, 0.8) : palm(r, 0.7), (k % 2 ? 1 : -1) * (W / 2 - 0.25), 0.03, D / 2 - 0.3 - r() * 0.8)); fence(g, W - 0.06, D - 0.06, 'hedge');
  }
  // homes that have been upgraded gain garden lights, flower beds and, at the top level, gilded roof finials
  if (lv >= 2) for (const x of [-1, 1]) { const l = new THREE.Group(); l.add(cyl(0.012, 0.012, 0.22, mat.metal('#3a3d40'), 0, 0, 0, 6)); const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), glowMats.lantern); b.position.y = 0.24; l.add(b); l.userData.light = 0.24; l.position.set(x * 0.3, 0.03, D / 2 - 0.3); g.add(l); for (let k = 0; k < 6; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), mat.trim(pick(r, ['#e8607a', '#f2b53a', '#c78ae0', '#ffffff']))); f.position.set(x * (0.45 + k * 0.07), 0.06, D / 2 - 0.18); g.add(f); } }
  if (lv >= 3) for (const v of vs) if (!v.centre) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mat.metal('#f0c04a')); const S = Math.min(v.w, v.d); f.position.set(v.x, top(v) + (style === 'modern' ? 0.05 : S * (style === 'med' ? 0.26 : style === 'us' ? 0.44 : 0.5) + 0.05), v.z); g.add(f); }
  return g;
}
function spruce(r, s) { const g = new THREE.Group(); g.add(cyl(0.02 * s, 0.035 * s, 0.2 * s, M.timber(), 0, 0, 0, 6)); for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry((0.24 - k * 0.05) * s, 0.32 * s, 8), leaf('#335a3c')); c.position.y = (0.28 + k * 0.17) * s; c.castShadow = true; g.add(c); } return g; }
function mailbox() { const g = new THREE.Group(); g.add(box(0.02, 0.16, 0.02, mat.trim('#f7f5ef'), 0, 0, 0, 0), box(0.05, 0.05, 0.1, mat.trim('#c23a30'), 0, 0.16, 0, 0)); return g; }
export function fountain(g, x, z) { g.add(cyl(0.4, 0.42, 0.12, mat.ashlar(), x, 0.03, z, 20), cyl(0.05, 0.07, 0.36, mat.ashlar(), x, 0.1, z, 10), cyl(0.18, 0.08, 0.05, mat.ashlar(), x, 0.4, z, 16)); for (const [R, y] of [[0.35, 0.155], [0.15, 0.456]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(R, 20).rotateX(-Math.PI / 2), poolWater); p.position.set(x, y, z); g.add(p); } }

// ---- vehicles, all built from the same body plan ----
const CARS = ['#b8322a', '#2f5d8f', '#e9e7e1', '#23272b', '#c9a03a', '#3f6f52', '#8c9299'];
export const headLight = new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#fff0c4', emissiveIntensity: 0 });
export const tailLight = new THREE.MeshStandardMaterial({ color: '#7a1410', emissive: '#ff2a1a', emissiveIntensity: 0.3 });
export const beacon = new THREE.MeshStandardMaterial({ color: '#4a8cff', emissive: '#3a7cff', emissiveIntensity: 2 });
export function car(r, kind = 'car') { // faces +z
  const g = new THREE.Group(), K = { car: [0.2, 0.42, 0.085], van: [0.22, 0.5, 0.2], post: [0.22, 0.48, 0.2], ambulance: [0.23, 0.54, 0.22], police: [0.2, 0.44, 0.085], fire: [0.24, 0.72, 0.2], bus: [0.24, 0.8, 0.22] }[kind];
  const [w, l, h] = K, color = { post: '#c23a30', van: '#e8b23a', ambulance: '#f7f7f4', police: '#f4f5f6', fire: '#c22a1f' }[kind] || pick(r, CARS), paint = std('paint' + color, { color, roughness: 0.22, metalness: 0.45, envMapIntensity: 1.4 }, { rim: 0.5 }), gl = winDark, bl = mat.trim('#17181a');
  g.add(box(w, h * (h > 0.1 ? 1 : 0.9), l, paint, 0, 0.045, 0, 0));
  if (h < 0.1) { g.add(box(w * 0.84, 0.075, l * 0.5, gl, 0, 0.12, -0.02, 0), box(w * 0.78, 0.012, l * 0.4, paint, 0, 0.195, -0.02, 0)); }
  else { g.add(box(w * 0.86, h * 0.42, 0.012, gl, 0, 0.045 + h * 0.5, l / 2, 0), box(w + 0.006, h * 0.36, l * 0.2, gl, 0, 0.045 + h * 0.54, l * 0.33, 0)); if (kind === 'bus') g.add(box(w + 0.006, h * 0.34, l * 0.8, gl, 0, 0.045 + h * 0.5, 0, 0)); }
  for (const x of [-1, 1]) { for (const z of [-1, 1]) { const wh = cyl(0.045, 0.045, 0.03, bl, 0, 0, 0, 12); wh.rotation.z = Math.PI / 2; wh.position.set(x * w * 0.46, 0.045, z * l * 0.31); g.add(wh); } g.add(box(0.04, 0.025, 0.008, headLight, x * w * 0.34, 0.085, l / 2 + 0.003, 0), box(0.04, 0.02, 0.008, tailLight, x * w * 0.34, 0.085, -l / 2 - 0.003, 0)); }
  if (['police', 'ambulance', 'fire'].includes(kind)) g.add(box(w * 0.6, 0.025, 0.045, beacon, 0, kind === 'police' ? 0.207 : 0.045 + h, l * 0.12, 0));
  if (kind === 'police') g.add(box(w + 0.004, 0.035, l * 0.6, mat.trim('#20406e'), 0, 0.075, 0, 0));
  if (kind === 'ambulance') g.add(box(w + 0.004, 0.03, l * 0.9, mat.trim('#d8362c'), 0, 0.12, 0, 0));
  if (kind === 'fire') { const ld = box(0.09, 0.02, l * 0.86, mat.metal('#c9ccd0'), 0, 0.27, -0.03, 0); ld.rotation.x = 0.04; g.add(ld); }
  if (kind === 'post') g.add(box(w + 0.004, 0.05, 0.12, mat.trim('#fff4e0'), 0, 0.13, -0.08, 0));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
export { windows, windowUnit, door, at, leaf, swimPool, fence, balcony, chimney, glassPick };
