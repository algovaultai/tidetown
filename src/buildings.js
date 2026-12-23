// Every building is made in code from simple shapes, so the game ships with no model files.
import * as THREE from 'three';
import { rng, TILE } from './world.js';

export const TYPES = {
  road:      { name: 'Road',      icon: '🛣️', cost: 40,   color: '#5b6470', on: 'land', paint: true, tip: 'Connects buildings. Drag to draw.' },
  house:     { name: 'House',     icon: '🏠', cost: 600,  color: '#f1a66b', on: 'land', road: true, people: 4, tip: 'Home for 4 people. Needs a road.' },
  apartment: { name: 'Apartment', icon: '🏢', cost: 2400, color: '#8fb6e8', on: 'land', road: true, people: 24, tip: 'Home for 24 people. Needs a road.' },
  shop:      { name: 'Shop',      icon: '🏪', cost: 1500, color: '#f07c8c', on: 'land', road: true, jobs: 8, tip: '8 jobs. Workers pay taxes.' },
  office:    { name: 'Office',    icon: '🏬', cost: 4200, color: '#9ad0c2', on: 'land', road: true, jobs: 30, tip: '30 jobs. Needs a road.' },
  park:      { name: 'Park',      icon: '🌳', cost: 400,  color: '#7cc46a', on: 'land', joy: 6, tip: 'Makes people happier nearby.' },
  tree:      { name: 'Trees',     icon: '🌲', cost: 60,   color: '#4f9a5a', on: 'land', paint: true, joy: 1, tip: 'A few trees. Drag to plant.' },
  pier:      { name: 'Pier',      icon: '⚓', cost: 350,  color: '#c49a6c', on: 'water', paint: true, joy: 2, tip: 'Wooden pier over shallow water by the coast.' },
  bulldoze:  { name: 'Remove',    icon: '🧹', cost: 0,    color: '#ff8a7a', paint: true, tip: 'Remove a building. Drag to clear.' },
  lighthouse:{ name: 'Lighthouse',icon: '🗼', cost: 8000, color: '#ffd27a', locked: true, tip: 'Landmark with the Island Pass.' },
  ferris:    { name: 'Ferris wheel', icon: '🎡', cost: 12000, color: '#ffd27a', locked: true, tip: 'Landmark with the Island Pass.' },
};

const mats = {};
const std = (key, opts) => (mats[key] ??= new THREE.MeshStandardMaterial(opts));
export const glow = {
  window: new THREE.MeshStandardMaterial({ color: '#2b3442', emissive: '#ffc670', emissiveIntensity: 0, roughness: 0.25, metalness: 0.1 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffd98a', emissiveIntensity: 0 }),
  head: new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff2c4', emissiveIntensity: 0 }),
  tail: new THREE.MeshStandardMaterial({ color: '#7a1010', emissive: '#ff2a2a', emissiveIntensity: 0 }),
};
// Lights come on gradually at dusk.
export function setNight(n) {
  glow.window.emissiveIntensity = n * 2.4;
  glow.lamp.emissiveIntensity = n * 5;
  glow.head.emissiveIntensity = 0.3 + n * 4;
  glow.tail.emissiveIntensity = 0.4 + n * 2.5;
}

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };
const pastel = ['#f4e3c8', '#e9d4c0', '#f2c9b1', '#d9e4ea', '#efe6d8', '#cfdcc5', '#f6d8a8', '#e7c4c4'];
const roofs = ['#b5523b', '#8a4a3a', '#5c6670', '#c46a42', '#3f5568', '#9c3f33'];

function roof(w, d, h, color) {
  const shape = new THREE.Shape(); shape.moveTo(-w / 2 - 0.08, 0); shape.lineTo(0, h); shape.lineTo(w / 2 + 0.08, 0); shape.lineTo(-w / 2 - 0.08, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d + 0.16, bevelEnabled: false }); g.translate(0, 0, -(d + 0.16) / 2);
  const m = new THREE.Mesh(g, std('roof' + color, { color, roughness: 0.8 })); m.castShadow = m.receiveShadow = true; return m;
}
function windowsOn(group, w, h, d, y0, floors, cols, rot = 0) {
  const fh = h / floors;
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (w / cols) * (c + 0.5), y = y0 + fh * (f + 0.5);
    for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry((w / cols) * 0.5, fh * 0.5), glow.window); p.position.set(x, y, side * (d / 2 + 0.01)); if (side < 0) p.rotation.y = Math.PI; group.add(p); }
  }
  group.rotation.y += rot;
}

function house(r) {
  const g = new THREE.Group(), w = 1.15 + r() * 0.3, d = 1.0 + r() * 0.3, h = 0.75 + r() * 0.35, wall = pastel[Math.floor(r() * pastel.length)];
  g.add(box(w, h, d, std('wall' + wall, { color: wall, roughness: 0.9 })));
  const rf = roof(w, d, 0.55 + r() * 0.2, roofs[Math.floor(r() * roofs.length)]); rf.position.y = h; g.add(rf);
  const door = box(0.22, 0.4, 0.02, std('door', { color: '#5a3d2b' }), (r() - 0.5) * 0.4, 0, d / 2); g.add(door);
  for (const x of [-w / 3, w / 3]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), glow.window); p.position.set(x, h * 0.6, d / 2 + 0.012); g.add(p); }
  if (r() > 0.5) { const t = tree(r, 0.6); t.position.set(0.7, 0, -0.6); g.add(t); }
  if (r() > 0.6) g.add(box(0.18, 0.5, 0.18, std('chim', { color: '#7b6a5e' }), w / 4, h + 0.15, 0));
  return g;
}
function apartment(r) {
  const g = new THREE.Group(), floors = 3 + Math.floor(r() * 4), fh = 0.55, w = 1.5, d = 1.4, h = floors * fh, wall = ['#e8e1d6', '#d7dde3', '#e3d3c3', '#c9d6d2'][Math.floor(r() * 4)];
  g.add(box(w, h, d, std('apt' + wall, { color: wall, roughness: 0.85 })));
  g.add(box(w + 0.08, 0.08, d + 0.08, std('trim', { color: '#9aa3ab', roughness: 0.6 }), 0, h));
  const inner = new THREE.Group(); windowsOn(inner, w, h, d, 0, floors, 3); g.add(inner);
  const inner2 = new THREE.Group(); windowsOn(inner2, d, h, w, 0, floors, 2, Math.PI / 2); g.add(inner2);
  if (r() > 0.5) g.add(box(0.4, 0.3, 0.4, std('ac', { color: '#b8bec4' }), 0.3, h + 0.08, 0.2));
  return g;
}
function shop(r) {
  const g = new THREE.Group(), w = 1.6, d = 1.3, h = 0.85, awn = ['#e45a5a', '#3a8fd6', '#f0a43a', '#2fa37a', '#8e5fd1'][Math.floor(r() * 5)];
  g.add(box(w, h, d, std('shopwall', { color: '#f1ece3', roughness: 0.9 })));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, h * 0.5), glow.window); glass.position.set(0, h * 0.38, d / 2 + 0.012); g.add(glass);
  const a = box(w + 0.1, 0.06, 0.42, std('awn' + awn, { color: awn, roughness: 0.7 }), 0, h * 0.72, d / 2 + 0.18); a.rotation.x = 0.3; g.add(a);
  g.add(box(w * 0.6, 0.26, 0.06, std('sign' + awn, { color: awn, roughness: 0.5 }), 0, h + 0.02, d / 2 - 0.1));
  return g;
}
function office(r) {
  const g = new THREE.Group(), floors = 7 + Math.floor(r() * 5), fh = 0.5, w = 1.55, d = 1.55, h = floors * fh;
  const glass = std('officeGlass' + (r() > 0.5 ? 'a' : 'b'), { color: r() > 0.5 ? '#2f5d7c' : '#45606e', roughness: 0.08, metalness: 0.85 });
  g.add(box(w, h, d, glass));
  for (let f = 1; f < floors; f++) g.add(box(w + 0.03, 0.05, d + 0.03, std('band', { color: '#d7dde2', roughness: 0.5 }), 0, f * fh));
  const lit = new THREE.Group(); windowsOn(lit, w, h, d, 0, floors, 4); lit.children.forEach(c => c.scale.set(1.3, 0.8, 1)); g.add(lit);
  g.add(box(0.5, 0.35, 0.5, std('roofbox', { color: '#8d969c' }), 0, h));
  return g;
}
export function tree(r, s = 1) {
  const g = new THREE.Group(), kind = r();
  const trunk = box(0.09 * s, 0.4 * s, 0.09 * s, std('trunk', { color: '#6b4a32', roughness: 1 })); g.add(trunk);
  const leaf = std('leaf' + (kind > 0.5 ? 'a' : 'b'), { color: kind > 0.5 ? '#3f8a45' : '#5fa04a', roughness: 0.9, flatShading: true });
  if (kind > 0.55) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.38 * s, 0.95 * s, 7), leaf); c.position.y = 0.8 * s; c.castShadow = true; g.add(c); }
  else { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 * s, 0), leaf); c.position.y = 0.7 * s; c.castShadow = true; g.add(c); }
  g.rotation.y = r() * 6.28;
  return g;
}
function park(r) {
  const g = new THREE.Group();
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.96, 0.06, TILE * 0.96), std('lawn', { color: '#6fb85a', roughness: 1 })); lawn.position.y = 0.03; lawn.receiveShadow = true; g.add(lawn);
  const path = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.96, 0.07, 0.25), std('path', { color: '#d9c9a3' })); path.position.y = 0.035; g.add(path);
  for (let k = 0; k < 3; k++) { const t = tree(r, 0.8 + r() * 0.4); t.position.set((r() - 0.5) * 1.3, 0.06, (k % 2 ? 0.5 : -0.5) + (r() - 0.5) * 0.2); g.add(t); }
  g.add(box(0.5, 0.12, 0.15, std('bench', { color: '#7a5537' }), 0.3, 0.06, 0.22));
  const fount = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.15, 14), std('stone', { color: '#c8c2b6' })); fount.position.set(-0.45, 0.1, 0); g.add(fount);
  return g;
}
function trees(r) { const g = new THREE.Group(); const n = 2 + Math.floor(r() * 3); for (let k = 0; k < n; k++) { const t = tree(r, 0.7 + r() * 0.6); t.position.set((r() - 0.5) * 1.4, 0, (r() - 0.5) * 1.4); g.add(t); } return g; }
function pier(r) {
  const g = new THREE.Group(), wood = std('wood', { color: '#a77c52', roughness: 0.9 });
  const deck = box(TILE * 0.98, 0.12, TILE * 0.98, wood, 0, 0.55); g.add(deck);
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.add(box(0.14, 2.6, 0.14, std('post', { color: '#6e5136' }), x, -2.0, z));
  for (let k = -3; k <= 3; k++) { const plank = box(0.03, 0.02, TILE * 0.98, std('plank', { color: '#8a6440' }), k * 0.27, 0.67); g.add(plank); }
  return g;
}

const BUILD = { house, apartment, shop, office, park, tree: trees, pier };
export function makeBuilding(type, variant) {
  const r = rng(variant * 9973 + 17), g = BUILD[type](r);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow ?? true; } });
  if (type !== 'park' && type !== 'tree' && type !== 'pier') g.rotation.y = Math.floor(r() * 4) * Math.PI / 2;
  return g;
}

// Roads: asphalt with a dashed center line drawn toward each connected neighbor, and a street lamp now and then.
const asphalt = new THREE.MeshStandardMaterial({ color: '#3b4048', roughness: 0.85 });
const curb = new THREE.MeshStandardMaterial({ color: '#c9c3b6', roughness: 0.9 });
const paint = new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 0.6 });
export function makeRoad(links, variant) {
  const g = new THREE.Group(), s = TILE;
  const base = new THREE.Mesh(new THREE.BoxGeometry(s, 0.05, s), curb); base.position.y = 0.025; base.receiveShadow = true; g.add(base);
  const core = new THREE.Mesh(new THREE.BoxGeometry(s * 0.72, 0.06, s * 0.72), asphalt); core.position.y = 0.03; core.receiveShadow = true; g.add(core);
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  links.forEach((on, k) => {
    if (!on) return;
    const [dx, dz] = dirs[k];
    const arm = new THREE.Mesh(new THREE.BoxGeometry(dx ? s * 0.5 : s * 0.72, 0.061, dz ? s * 0.5 : s * 0.72), asphalt);
    arm.position.set(dx * s * 0.25, 0.03, dz * s * 0.25); arm.receiveShadow = true; g.add(arm);
    for (let t = 0.18; t < 0.5; t += 0.22) { const m = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.16 : 0.05, 0.065, dz ? 0.16 : 0.05), paint); m.position.set(dx * s * t, 0.032, dz * s * t); g.add(m); }
  });
  if (variant % 3 === 0) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.1, 6), std('pole', { color: '#4a4f55', metalness: 0.6, roughness: 0.4 }));
    pole.position.set(s * 0.43, 0.55, s * 0.43); pole.castShadow = true; g.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), glow.lamp); bulb.position.set(s * 0.43, 1.12, s * 0.43); g.add(bulb);
  }
  return g;
}

// Cars and boats.
const carColors = ['#d94c4c', '#3c7bd6', '#f2f2f2', '#2b2b2b', '#e8b33c', '#4fa874', '#8e5fd1'];
export function makeCar(r) {
  const g = new THREE.Group(), paintM = std('car' + Math.floor(r() * 7), { color: carColors[Math.floor(r() * carColors.length)], roughness: 0.35, metalness: 0.5 });
  g.add(box(0.36, 0.14, 0.7, paintM, 0, 0.06));
  g.add(box(0.3, 0.13, 0.36, std('cabin', { color: '#1f2933', roughness: 0.15, metalness: 0.6 }), 0, 0.2, -0.04));
  for (const x of [-0.12, 0.12]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), glow.head); h.position.set(x, 0.14, 0.36); g.add(h); const t = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.02), glow.tail); t.position.set(x, 0.14, -0.36); g.add(t); }
  return g;
}
export function makeBoat(r) {
  const g = new THREE.Group(), hullC = ['#f4f4f0', '#2a5f8f', '#b33b3b'][Math.floor(r() * 3)];
  const hullShape = new THREE.Shape(); hullShape.moveTo(0, 1.4); hullShape.quadraticCurveTo(0.55, 0.6, 0.5, -1.2); hullShape.lineTo(-0.5, -1.2); hullShape.quadraticCurveTo(-0.55, 0.6, 0, 1.4);
  const hg = new THREE.ExtrudeGeometry(hullShape, { depth: 0.4, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); hg.rotateX(Math.PI / 2); hg.translate(0, 0.35, 0);
  const hull = new THREE.Mesh(hg, std('hull' + hullC, { color: hullC, roughness: 0.4 })); hull.castShadow = true; g.add(hull);
  g.add(box(0.6, 0.35, 0.8, std('cab', { color: '#eef1f2', roughness: 0.5 }), 0, 0.35, -0.3));
  const w = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.14), glow.window); w.position.set(0, 0.58, 0.11); g.add(w);
  return g;
}
