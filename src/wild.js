// Wild nature: thousands of plants, flowers and rocks scattered over the island, drawn as instances.
// They grow in patches, follow the ground when it is reshaped, and step aside for anything you build.
import * as THREE from 'three';
import { N, TILE, HALF, rng, makeNoise, worldToTile } from './world.js';
import { theme } from './themes.js';
import { enhance, std } from './look.js';
import { bake, palm, leaf } from './arch.js';
import { spruce } from './neighbours.js';
import { leafTree, leafBush, leafBamboo, RED, GREEN } from './leaves.js';
import { M, box, cyl, glowMats } from './temple.js';
import { SCENES, PLACES } from './scenery.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// A boulder: a ball pushed in and out by layered noise, with moss (or snow) painted where it faces up.
function rock(seed, color, moss, detail) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv')), n = makeNoise(seed), p = g.attributes.position, v = new THREE.Vector3(), c = new Float32Array(p.count * 3), A = new THREE.Color(color), B = new THREE.Color(moss), k = new THREE.Color();
  const d = q => 1 + n(q.x * 1.3 + 4, q.y * 1.3 + q.z * 1.1, 2) * 0.75 + n(q.x * 3.4 + q.y * 2, q.z * 3.4 - q.y, 3) * 0.28;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = d(v); v.multiplyScalar(f); v.y = v.y * 0.72 + 0.18; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); const nm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const up = THREE.MathUtils.smoothstep(nm.getY(i) + n(p.getX(i) * 4, p.getZ(i) * 4, 2) * 0.7, 0.45, 0.95); k.copy(A).multiplyScalar(0.72 + 0.4 * THREE.MathUtils.clamp(0.5 + n(p.getX(i) * 6, p.getY(i) * 6 + p.getZ(i) * 3, 3), 0, 1)).lerp(B, up * 0.8); c.set([k.r, k.g, k.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, (rock.mat ??= enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, flatShading: true }), { key: 'rock', rim: 0.3 }))); const o = new THREE.Group(); o.add(m); m.castShadow = m.receiveShadow = true; o.userData.raw = true; return o;
}
function flowers(r, colors) {
  const g = new THREE.Group(), stem = leaf('#5f8f3c'); for (let k = 0; k < 7; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.34, h = 0.11 + r() * 0.12, x = Math.cos(a) * q, z = Math.sin(a) * q; g.add(cyl(0.004, 0.006, h, stem, x, 0, z, 4)); const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.026 + r() * 0.014, 0), leaf(colors[k % colors.length])); f.position.set(x, h, z); f.scale.y = 0.55; g.add(f); } return g;
}
function fern(r) { const g = new THREE.Group(), m = std('fern', { color: '#4f8a38', roughness: 0.85, side: THREE.DoubleSide }, { sss: 0.6, sssColor: '#b8f07a' }); for (let k = 0; k < 9; k++) { const p = new THREE.PlaneGeometry(0.1, 0.5, 1, 4); p.translate(0, 0.25, 0); const a = p.attributes.position; for (let i = 0; i < a.count; i++) { const t = a.getY(i) / 0.5; a.setX(i, a.getX(i) * (1.1 - t)); a.setZ(i, t * t * 0.32); a.setY(i, a.getY(i) * (1 - t * 0.35)); } p.computeVertexNormals(); const q = new THREE.Mesh(p, m); q.rotation.y = (k / 9) * 6.28 + r() * 0.4; g.add(q); } return g; }
const stump = () => { const g = new THREE.Group(); g.add(cyl(0.07, 0.13, 0.7, std('char', { color: '#2b2523', roughness: 1 }), 0, 0, 0, 7), cyl(0.02, 0.04, 0.4, std('char', {}), 0.08, 0.35, 0, 5)); return g; };
const floe = (r) => { const g = new THREE.Group(), ice = std('ice', { color: '#a8e0ee', roughness: 0.15, metalness: 0.1 }, { rim: 0.8 }); g.add(cyl(0.6 + r() * 0.8, 0.7 + r() * 0.9, 0.16, ice, 0, -0.03, 0, 7)); return g; };
const lamp = () => { const g = new THREE.Group(); g.add(box(0.36, 0.03, 0.36, M.timber(), 0, 0.01, 0, 0), box(0.24, 0.26, 0.24, glowMats.lantern, 0, 0.03, 0, 0)); return g; };

const land = (k, y) => k === 'land' && y > 0.8, slope = k => k === 'hill', green = (k, y) => (k === 'land' || k === 'hill') && y > 0.7 && y < 7, shore = (k, y) => k === 'beach' || (k === 'hill' && y < 1);
// [make, how many, where, size range, casts shadows, patchy]
const KINDS = {
  sakura: r => [[() => leafTree(r, GREEN), 260, green, [0.75, 1.35], 1, 1], [() => leafTree(r, { ...GREEN, h: 1.25, spread: 0.5, puff: 0.38 }), 160, green, [0.7, 1.2], 1, 1], [() => leafBush(r, GREEN), 260, green, [0.7, 1.5], 0, 1], [() => flowers(r, ['#f7b8cc', '#ffffff', '#f2d25a']), 420, land, [0.8, 1.6], 0, 1], [() => flowers(r, ['#8f9fe0', '#e6e0ff']), 260, land, [0.8, 1.5], 0, 1]],
  lantern: r => [[() => palm(r, 2.3), 190, (k, y) => y > 0.45 && k !== 'shallow' && k !== 'deep' && y < 5, [0.75, 1.3], 1, 0.5], [() => palm(r, 2.6), 130, green, [0.7, 1.2], 1, 0.5], [() => leafBush(r, GREEN), 260, green, [0.7, 1.6], 0, 1], [() => fern(r), 260, green, [1, 2], 0, 1], [() => flowers(r, ['#ff6a4a', '#ffb03a', '#ff8fa8']), 420, land, [1, 1.8], 0, 1], [lamp, 80, (k, y, x, z) => (k === 'shallow' || k === 'deep') && Math.hypot(x, z) < 46, [0.9, 1.4], 0, 0, 0]],
  frost: r => [[() => spruce(1.1), 340, (k, y) => (k === 'land' || k === 'hill') && y > 0.7 && y < 9, [0.7, 1.7], 1, 1], [() => spruce(1.3), 220, green, [0.7, 1.5], 1, 1], [() => leafBush(r, { colors: ['#6d8a7a', '#8aa396'], dark: '#5c7567' }), 120, green, [0.6, 1.2], 0, 1], [() => floe(r), 90, k => k === 'shallow', [0.6, 1.8], 0, 0, 0]],
  bamboo: r => [[() => leafBamboo(r, 1), 180, green, [0.8, 1.45], 1, 1], [() => leafBamboo(r, 1.15), 150, green, [0.8, 1.4], 1, 1], [() => leafTree(r, { ...GREEN, colors: ['#4f8f3a', '#3f7a30', '#6ca548'] }), 110, green, [0.8, 1.2], 1, 1], [() => fern(r), 620, green, [1, 2.2], 0, 1], [() => leafBush(r, { ...GREEN, colors: ['#4f8f3a', '#3f7a30', '#7fb04e'] }), 260, green, [0.7, 1.4], 0, 1], [() => flowers(r, ['#ffffff', '#f3e9a0']), 260, land, [0.9, 1.5], 0, 1]],
  ember: r => [[() => leafTree(r, RED), 200, green, [0.75, 1.35], 1, 1], [() => leafTree(r, { ...RED, colors: ['#e0702a', '#d8502a', '#f09a3a'], dark: '#a4501e', h: 1.05 }), 140, green, [0.7, 1.2], 1, 1], [stump, 50, green, [0.9, 1.7], 1, 1], [() => leafBush(r, { colors: ['#b8602c', '#8f4a26', '#c98a3a'], dark: '#7a4424' }), 220, green, [0.6, 1.3], 0, 1], [() => flowers(r, ['#ff8a3a', '#ffd060', '#c8402a']), 320, land, [0.9, 1.6], 0, 1]],
};
const ROCKS = { sakura: 90, lantern: 80, frost: 190, bamboo: 130, ember: 230 };

export function createWild(scene, world, seed) {
  const r = rng(seed * 7 + 13), patch = makeNoise(seed + 21), root = new THREE.Group(); root.name = 'wild'; scene.add(root);
  const list = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const steam = [], perches = [], flowers = [], big = []; // big: set pieces keep their distance from each other
  const add = (make, count, where, size, cast, patchy, fixY, room = 0, name) => {
    const model = make(); if (!model.userData.raw) bake(model); const spots = [];
    for (let t = 0; t < count * 40 && spots.length < count; t++) {
      const x = (r() * 2 - 1) * HALF * 0.97, z = (r() * 2 - 1) * HALF * 0.97, [i, j] = worldToTile(x, z), y = world.heightAt(x, z), k = world.kinds[j * N + i], roll = r();
      if (Math.hypot(x, z) < (room > 5 ? 20 : 15) || !where(k, y, x, z)) continue; if (!room && cast === 1 && big.some(b => b[2] > 2.5 && Math.hypot(b[0] - x, b[1] - z) < b[2] * 0.42)) continue; if (room && big.some(b => Math.hypot(b[0] - x, b[1] - z) < Math.max(room, b[2]))) continue;
      if (room > 2.5 && fixY === undefined) { let lo = 9, hi = -9; for (let q = 0; q < 8; q++) { const h = world.heightAt(x + Math.cos(q * 0.785) * room * 0.24, z + Math.sin(q * 0.785) * room * 0.24); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > (name === 'terrace' ? 1.4 : 0.5)) continue; } if (patchy && patch(x * 0.055 + list.length * 3.1, z * 0.055, 2) < 0.12 - (1 - patchy) * 0.3 && roll > 0.07) continue;
      if (room > 1) big.push([x, z, room]); const cells = new Set(); if (room > 2.5) { const q = Math.min(3, Math.round(room / 5)); for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) cells.add((j + b) * N + i + a); }
      spots.push({ x, z, k: j * N + i, cells: [...cells], where, name, a: r() * 6.28, s: size[0] + r() * (size[1] - size[0]), tilt: fixY === undefined && cast !== 1 && !room ? (r() - 0.5) * 0.2 : 0, fixY });
    }
    if (!spots.length) return; const parts = []; model.updateMatrixWorld(true);
    model.traverse(o => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, spots.length); im.castShadow = !!cast; im.receiveShadow = true; im.frustumCulled = false; im.userData.off = o.matrixWorld.clone(); parts.push(im); root.add(im); });
    model.updateMatrixWorld(true); const top = new THREE.Box3().setFromObject(model).max.y; list.push({ spots, parts, keep: room > 2, tree: cast === 1 && !room ? top : 0, bloom: !cast && !room && size[0] >= 0.8 && where === land ? top : 0 });
  };
  for (const [name, count, where, size, cast, room, y] of PLACES[theme.id]) add(() => SCENES[name](r), count, where, size, cast, 0, y, room, name);
  for (const k of KINDS[theme.id](r)) add(...k);
  for (let k = 0; k < 4; k++) add(() => rock(seed + k * 9, theme.rock, theme.moss, k % 2 ? 2 : 4), Math.round(ROCKS[theme.id] / 4), k < 2 ? (t, y) => slope(t) || shore(t, y) : (t, y) => t !== 'deep' && y > -0.5, k % 2 ? [0.12, 0.45] : [0.3, 1.15], k % 2 ? 0 : 2, 0);
  let amount = 1;
  function refresh(taken) { // taken(tile index): something is built there
    steam.length = perches.length = flowers.length = 0;
    for (const l of list) {
      const n = Math.floor(l.spots.length * amount);
      l.spots.forEach((o, i) => {
        const y = o.fixY ?? world.heightAt(o.x, o.z), ok = (l.keep || i < n) && !taken(o.k) && !o.cells.some(taken) && o.where(world.kinds[o.k], world.heightAt(o.x, o.z), o.x, o.z);
        if (ok && l.tree) perches.push([o.x, y + l.tree * o.s * 0.93, o.z]); if (ok && l.bloom) flowers.push([o.x, y + l.bloom * o.s * 0.8, o.z]);
        if (ok && (o.name === 'hotPool' || o.name === 'vent')) steam.push([o.x, y + 0.15, o.z]);
        m4.compose(p.set(o.x, y - (o.fixY === undefined ? 0.03 : 0), o.z), q.setFromEuler(e.set(o.tilt, o.a, o.tilt * 0.6)), s.setScalar(ok ? o.s : 0)); for (const im of l.parts) im.setMatrixAt(i, m4.clone().multiply(im.userData.off));
      });
      for (const im of l.parts) im.instanceMatrix.needsUpdate = true;
    }
  }
  return { root, steam, perches, flowers, refresh, setAmount(a) { amount = a; } };
}
