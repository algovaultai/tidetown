// Shape grammar for temples and pagodas: a few simple rules (platform, hall, posts, brackets, roof, finial)
// applied recursively turn plain boxes into a temple. Also the curved roofs, lanterns and torii used everywhere.
import * as THREE from 'three';
import { pbr } from './textures.js';
import { std, enhance } from './look.js';

export const M = {
  roof: () => std('m-roof', { ...pbr('roof', 1), color: '#ffffff', metalness: 0.05 }, { rim: 0.5 }),
  roofGold: () => std('m-roofgold', { ...pbr('roof', 1), color: '#e8c27a', metalness: 0.7, roughness: 0.3 }, { rim: 0.6 }),
  lacquer: () => std('m-lacq', { ...pbr('lacquer', 1), color: '#ffffff' }, { rim: 0.4 }),
  gold: () => std('m-gold', { color: '#d9a94a', metalness: 0.95, roughness: 0.28 }, { rim: 0.7 }),
  timber: () => std('m-timber', { ...pbr('timber', 1), color: '#ffffff' }, { rim: 0.3 }),
  wood: () => std('m-wood', { ...pbr('wood', 1), color: '#ffffff' }, { rim: 0.3 }),
  plaster: () => std('m-plaster', { ...pbr('plaster', 1), color: '#ffffff' }, { rim: 0.25 }),
  stone: () => std('m-stone', { ...pbr('stone', 1), color: '#ffffff' }, { rim: 0.2 }),
  stoneLight: () => std('m-stonel', { ...pbr('stone', 0.5), color: '#d8d2c4' }, { rim: 0.2 }),
};

// Paper and lantern lights that glow at night (they pass light through, like real washi).
export const glowMats = {
  shoji: enhance(new THREE.MeshStandardMaterial({ ...pbr('shoji', 1), color: '#ffffff', emissive: '#ffb45e', emissiveIntensity: 0, side: THREE.DoubleSide }), { key: 'shoji', sss: 0.6, sssColor: '#ffd9a0', rim: 0.2 }),
  lantern: enhance(new THREE.MeshStandardMaterial({ color: '#f6e7c8', emissive: '#ffb050', emissiveIntensity: 0, roughness: 0.8 }), { key: 'lant', sss: 0.8, sssColor: '#ffcf8a' }),
  chochin: enhance(new THREE.MeshStandardMaterial({ color: '#d8432f', emissive: '#ff6a3a', emissiveIntensity: 0, roughness: 0.7 }), { key: 'choch', sss: 1, sssColor: '#ff8a5a' }),
};
export function setGlow(n) {
  glowMats.shoji.emissiveIntensity = 0.05 + n * 1.6;
  glowMats.lantern.emissiveIntensity = n * 6;
  glowMats.chochin.emissiveIntensity = 0.1 + n * 4.5;
}

export const box = (w, h, d, mat, x = 0, y = 0, z = 0, uvScale = 1) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale) { const uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5 ? d : w, ay = Math.abs(n.getY(i)) > 0.5 ? d : h; uv.setXY(i, uv.getX(i) * ax * uvScale, uv.getY(i) * ay * uvScale); } }
  const m = new THREE.Mesh(g, mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m;
};
export const cyl = (r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 10) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };

/**
 * A Japanese roof: concave slopes, deep eaves and corners that sweep upward.
 * w, d: footprint; h: height; o: eave overhang; lift: corner sweep; ridge: 0 = pyramid, 1 = long ridge
 */
export function roof(w, d, h, { o = 0.22, lift = 0.16, ridge = 0.6, mat = M.roof() } = {}) {
  const W = w + o * 2, D = d + o * 2;
  const rw = Math.max(0.02, (w - d) * ridge * 0.5 + 0.02), rd = 0.02;
  const U = 64, V = 10, pos = [], uv = [], idx = [];
  const P = (s, ww, dd) => { // point on a rectangle perimeter, s in [0,4)
    const side = Math.floor(s) % 4, t = s - Math.floor(s);
    if (side === 0) return [-ww / 2 + ww * t, -dd / 2];
    if (side === 1) return [ww / 2, -dd / 2 + dd * t];
    if (side === 2) return [ww / 2 - ww * t, dd / 2];
    return [-ww / 2, dd / 2 - dd * t];
  };
  let per = 0;
  for (let i = 0; i <= U; i++) {
    const s = (i / U) * 4, t = s % 1;
    const corner = Math.pow(Math.max(0, 1 - t / 0.3, 1 - (1 - t) / 0.3), 2);
    const [ox, oz] = P(s, W, D), [ix, iz] = P(s, rw * 2, rd * 2);
    if (i > 0) { const [px, pz] = P(((i - 1) / U) * 4, W, D); per += Math.hypot(ox - px, oz - pz); }
    for (let j = 0; j <= V; j++) {
      const v = j / V;
      const x = ox + (ix - ox) * v, z = oz + (iz - oz) * v;
      const y = h * Math.pow(v, 1.75) + lift * corner * Math.pow(1 - v, 2.6);
      pos.push(x, y, z); uv.push(per * 0.55, v * Math.hypot(W, h) * 0.45);
    }
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const grp = new THREE.Group();
  const top = new THREE.Mesh(g, mat); top.castShadow = top.receiveShadow = true; grp.add(top);
  // underside, slightly lower, in dark wood so the eaves read as thick
  const ug = g.clone(); ug.index.array.reverse(); ug.computeVertexNormals();
  const under = new THREE.Mesh(ug, M.timber()); under.position.y = -0.045; under.scale.set(0.985, 1, 0.985); under.receiveShadow = true;
  grp.add(under);
  // ridge beam with end caps
  const rb = box(rw * 2 + 0.12, 0.07, 0.09, mat, 0, h - 0.02, 0); grp.add(rb);
  return grp;
}

// ---- grammar ----
// Each rule takes a "scope" (size and height) and returns parts, sometimes calling other rules.
const R = {
  Platform(s, g) {
    const steps = 3, mat = M.stone();
    for (let k = 0; k < steps; k++) g.add(box(s.w + 0.3 - k * 0.12, 0.07, s.d + 0.3 - k * 0.12, mat, 0, k * 0.07, 0, 2));
    // front stairs
    for (let k = 0; k < 3; k++) g.add(box(0.5, 0.07 * (k + 1), 0.12, mat, 0, 0, s.d / 2 + 0.2 + 0.12 * (2 - k), 2));
    return { ...s, y: steps * 0.07 };
  },
  Posts(s, g) {
    const n = Math.max(2, Math.round(s.w / 0.45)), mat = s.style === 'gold' ? M.gold() : s.style === 'red' ? M.lacquer() : M.timber();
    for (let i = 0; i <= n; i++) for (const z of [-s.d / 2, s.d / 2]) g.add(cyl(0.04, 0.045, s.h, mat, -s.w / 2 + (s.w / n) * i, s.y, z, 8));
    const m = Math.max(1, Math.round(s.d / 0.45));
    for (let i = 1; i < m; i++) for (const x of [-s.w / 2, s.w / 2]) g.add(cyl(0.04, 0.045, s.h, mat, x, s.y, -s.d / 2 + (s.d / m) * i, 8));
    return s;
  },
  Walls(s, g) {
    // inner walls: plaster below, shoji above, so light glows through at night
    const inset = 0.06, wall = s.style === 'gold' ? M.gold() : M.plaster();
    g.add(box(s.w - inset, s.h * 0.4, s.d - inset, wall, 0, s.y, 0));
    const p = box(s.w - inset * 1.4, s.h * 0.55, s.d - inset * 1.4, glowMats.shoji, 0, s.y + s.h * 0.4, 0, 3);
    p.castShadow = false; g.add(p);
    return s;
  },
  Brackets(s, g) {
    // a beam ring and a row of small bracket blocks under the eaves (tokyo)
    const mat = s.style === 'gold' ? M.gold() : s.style === 'red' ? M.lacquer() : M.timber();
    g.add(box(s.w + 0.1, 0.06, s.d + 0.1, mat, 0, s.y + s.h, 0));
    const n = Math.round(s.w / 0.16);
    for (let i = 0; i <= n; i++) for (const z of [-1, 1]) g.add(box(0.05, 0.05, 0.08, mat, -s.w / 2 + (s.w / n) * i, s.y + s.h + 0.06, z * (s.d / 2 + 0.06), 0));
    return { ...s, y: s.y + s.h + 0.11 };
  },
  Roof(s, g, last) {
    const rh = last ? s.w * 0.42 : s.w * 0.22;
    const r = roof(s.w, s.d, rh, { o: s.w * 0.2, lift: 0.08 + s.w * 0.06, ridge: s.ridge, mat: s.style === 'gold' ? M.roofGold() : M.roof() });
    r.position.y = s.y; g.add(r);
    return { ...s, y: s.y + rh * (last ? 1 : 0.35) };
  },
  Hall(s, g, level) {
    R.Posts(s, g); R.Walls(s, g);
    const after = R.Brackets(s, g);
    const last = level === s.tiers - 1;
    const top = R.Roof(after, g, last);
    if (!last) R.Hall({ ...top, w: s.w * s.shrink, d: s.d * s.shrink, h: s.h * 0.8, y: top.y }, g, level + 1);
    else if (s.finial) R.Finial(top, g);
  },
  Finial(s, g) {
    const mat = M.gold();
    g.add(cyl(0.015, 0.02, 0.5, mat, 0, s.y - 0.05, 0, 6));
    for (let k = 0; k < 6; k++) g.add(cyl(0.05 - k * 0.003, 0.05 - k * 0.003, 0.012, mat, 0, s.y + 0.08 + k * 0.05, 0, 12));
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), mat); jewel.position.y = s.y + 0.48; g.add(jewel);
  },
};

// temple: 2-tier hall with a long ridge; pagoda: 5 shrinking tiers with a spire; pavilion: gold, 3 tiers
export function grammarBuilding(kind) {
  const g = new THREE.Group();
  const presets = {
    temple: { w: 1.25, d: 0.95, h: 0.55, tiers: 2, shrink: 0.82, ridge: 0.9, style: 'red', finial: false },
    pagoda: { w: 0.95, d: 0.95, h: 0.42, tiers: 5, shrink: 0.86, ridge: 0, style: 'red', finial: true },
    pavilion: { w: 1.15, d: 0.95, h: 0.5, tiers: 3, shrink: 0.8, ridge: 0.7, style: 'gold', finial: true },
  };
  const s = R.Platform({ ...presets[kind], y: 0 }, g);
  R.Hall(s, g, 0);
  return g;
}

// Ishi-doro stone lantern; its window glows at night.
export function stoneLantern(scale = 1) {
  const g = new THREE.Group(), st = M.stoneLight();
  g.add(cyl(0.09, 0.11, 0.05, st, 0, 0, 0, 6));
  g.add(cyl(0.035, 0.045, 0.28, st, 0, 0.05, 0, 8));
  g.add(cyl(0.08, 0.06, 0.04, st, 0, 0.33, 0, 6));
  const fire = cyl(0.055, 0.055, 0.1, glowMats.lantern, 0, 0.37, 0, 6); fire.castShadow = false; g.add(fire);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.09, 6), st); cap.position.y = 0.515; cap.castShadow = true; g.add(cap);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), st); knob.position.y = 0.575; g.add(knob);
  g.scale.setScalar(scale);
  g.userData.light = 0.37 * scale;
  return g;
}
// Red paper lantern on a cord.
export function chochin(y = 0.6) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10).scale(1, 1.25, 1), glowMats.chochin); body.position.y = y; g.add(body);
  for (const dy of [0.09, -0.09]) g.add(cyl(0.045, 0.045, 0.02, M.timber(), 0, y + dy - 0.01, 0, 10));
  return g;
}
// Torii gate.
export function torii() {
  const g = new THREE.Group(), red = M.lacquer(), black = M.timber();
  for (const x of [-0.55, 0.55]) { g.add(cyl(0.05, 0.06, 1.25, red, x, 0, 0, 12)); g.add(cyl(0.075, 0.075, 0.12, black, x, 0, 0, 12)); }
  g.add(box(1.3, 0.07, 0.1, red, 0, 0.98, 0));
  // kasagi: the top beam curves up at both ends
  const shape = new THREE.Shape(); const L = 0.88;
  shape.moveTo(-L, 0.06); shape.quadraticCurveTo(0, -0.02, L, 0.06); shape.lineTo(L + 0.02, 0.16); shape.quadraticCurveTo(0, 0.08, -L - 0.02, 0.16); shape.closePath();
  const kg = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }); kg.translate(0, 0, -0.08);
  const k = new THREE.Mesh(kg, black); k.position.y = 1.16; k.castShadow = true; g.add(k);
  const k2 = new THREE.Mesh(kg, red); k2.position.y = 1.1; k2.scale.set(0.95, 0.6, 0.9); k2.castShadow = true; g.add(k2);
  g.add(box(0.08, 0.16, 0.05, black, 0, 0.98, 0.06));
  return g;
}
