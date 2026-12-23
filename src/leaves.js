// Leafy trees and bushes: a trunk with branches and a few hundred separate leaves that catch the light and move in the wind.
import * as THREE from 'three';
import { enhance } from './look.js';
import { theme } from './themes.js';
import { cyl } from './temple.js';
import { std } from './look.js';

let mat = null;
const leafMat = () => (mat ??= enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }), { key: 'leaves' + (theme.id === 'sakura' ? 'S' : ''), rim: 0.25, sss: 0.55, sssColor: theme.id === 'ember' ? '#ff8a4a' : '#c4f07a', patch: sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.4 + instanceMatrix[3].z * 0.3;
    #else
      float ph = modelMatrix[3].x * 0.4 + modelMatrix[3].z * 0.3;
    #endif
    float sway = sin(uTime * 1.1 + ph) * 0.022 + sin(uTime * 2.7 + ph * 2.0 + position.y * 5.0 + position.x * 7.0) * 0.009; transformed.x += sway * position.y; transformed.z += sway * 0.6 * position.y;`);
  if (theme.id === 'sakura') sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLeafColor; uniform float uLeafMix;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uLeafColor * (0.35 + 1.1 * dot(diffuseColor.rgb, vec3(0.33))) * 1.3, uLeafMix * 0.6);'); // follows the seasons
} }));

// puffs: [x, y, z, radius]. Leaves sit on the outside of each puff and face outward, so the crown is lit like a soft cloud.
export function foliage(r, puffs, colors, per = 60, size = 0.16, thin = 0.52) {
  const n = puffs.length * per, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), col = new Float32Array(n * 12), idx = [], d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), pal = colors.map(x => new THREE.Color(x)); let top = -9, low = 9; for (const q of puffs) { top = Math.max(top, q[1] + q[3]); low = Math.min(low, q[1] - q[3]); }
  let k = 0;
  for (const [x, y, z, R] of puffs) for (let i = 0; i < per; i++, k++) {
    const u = r() * 2 - 1, t = r() * 6.2832, s = Math.sqrt(1 - u * u); d.set(s * Math.cos(t), u, s * Math.sin(t)); p.set(x, y, z).addScaledVector(d, R * (0.72 + r() * 0.34));
    a.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize(); b.crossVectors(d, a).addScaledVector(d, 0.35 - r() * 0.7).normalize(); const L = size * (0.7 + r() * 0.7), w = L * thin;
    const v = [p.clone().addScaledVector(b, -L * 0.5), p.clone().addScaledVector(a, w * 0.5), p.clone().addScaledVector(b, L * 0.5), p.clone().addScaledVector(a, -w * 0.5)];
    c.copy(pal[Math.floor(r() * pal.length)]).multiplyScalar((0.7 + 0.42 * ((p.y - low) / (top - low))) * (0.82 + r() * 0.36));
    v.forEach((q, j) => { pos.set([q.x, q.y, q.z], (k * 4 + j) * 3); nor.set([d.x, d.y * 0.8 + 0.25, d.z], (k * 4 + j) * 3); col.set([c.r, c.g, c.b], (k * 4 + j) * 3); }); idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, leafMat()); m.castShadow = m.receiveShadow = true; m.userData.live = true; return m;
}
const core = (puffs, color) => puffs.map(([x, y, z, R]) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 0.68, 0), std('core' + color, { color, roughness: 1 })); m.position.set(x, y, z); m.castShadow = true; return m; });
const bark = () => std('barkw', { color: '#6a5442', roughness: 0.95, flatShading: true });
function limb(g, from, to, r0, r1) { const l = from.distanceTo(to), m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, 5, 1, true), bark()); m.position.copy(from).lerp(to, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()); m.castShadow = true; g.add(m); }
export function leafTree(r, { colors, dark, h = 0.9, spread = 0.62, puff = 0.42, n = 7, per = 54, size = 0.185 }) {
  const g = new THREE.Group(), puffs = [], fork = new THREE.Vector3((r() - 0.5) * 0.1, h * 0.72, (r() - 0.5) * 0.1); limb(g, new THREE.Vector3(0, -0.05, 0), fork, 0.075, 0.05);
  for (let k = 0; k < n; k++) { const a = (k / (n - 1)) * 6.28 + r() * 0.6, q = k === n - 1 ? 0 : spread * (0.7 + r() * 0.45), y = h + (k === n - 1 ? puff * 1.05 : r() * puff * 0.75), R = puff * (0.78 + r() * 0.4); puffs.push([Math.cos(a) * q, y, Math.sin(a) * q, R]); limb(g, fork, new THREE.Vector3(Math.cos(a) * q * 0.8, y - R * 0.3, Math.sin(a) * q * 0.8), 0.038, 0.014); }
  g.add(...core(puffs, dark), foliage(r, puffs, colors, per, size)); return g;
}
export function leafBush(r, { colors, dark, s = 0.3 }) { const g = new THREE.Group(), puffs = []; for (let k = 0; k < 3; k++) puffs.push([(r() - 0.5) * s * 1.3, s * (0.42 + r() * 0.22), (r() - 0.5) * s * 1.3, s * (0.62 + r() * 0.3)]); g.add(...core(puffs, dark), foliage(r, puffs, colors, 30, s * 0.46)); return g; }
export function leafBamboo(r, s = 1) {
  const g = new THREE.Group(), puffs = [], green = ['#8aa54c', '#7a9a44', '#9ab35a'].map((c, k) => std('stalk' + k, { color: c, roughness: 0.5 }));
  for (let k = 0; k < 8; k++) { const a = r() * 6.28, q = 0.1 + r() * 0.34, h = (1.9 + r() * 1.1) * s, lean = 0.1 + r() * 0.16, foot = new THREE.Vector3(Math.cos(a) * q, 0, Math.sin(a) * q), tip = new THREE.Vector3(Math.cos(a) * (q + lean), h, Math.sin(a) * (q + lean)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * s, 0.024 * s, h, 5, 1, true), green[k % 3]); m.position.copy(foot).lerp(tip, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(foot).normalize()); m.castShadow = true; g.add(m);
    for (let j = 0; j < 4; j++) { const p = foot.clone().lerp(tip, 0.5 + j * 0.165); puffs.push([p.x + (r() - 0.5) * 0.2, p.y, p.z + (r() - 0.5) * 0.2, (0.24 - j * 0.025) * s]); } }
  g.add(foliage(r, puffs, ['#6f9a3c', '#5b8a34', '#86ad4c', '#4e7a30'], 17, 0.24 * s, 0.26)); return g;
}
export const RED = { colors: ['#d8392a', '#c42a22', '#e8603a', '#b82a1e'], dark: '#96281c', h: 0.85, spread: 0.72, puff: 0.36, n: 8 };
export const GREEN = { colors: ['#6fa040', '#5a8c34', '#86b24e', '#4d7c30'], dark: '#476c2e' };
