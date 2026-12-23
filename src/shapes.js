// Small shape helpers shared by all animals. Every shape carries its colours and the number of the body part it belongs to.
import * as THREE from 'three';
const col = new THREE.Color();
export const V3 = THREE.Vector3;
// part: 0 body, 1 wing, 2 leg, 3 neck and head (nods), 4 tail that sways sideways, 5 tail that beats up and down, 6 fin that rows, 7 bell or arms that pulse
// 8 leg (py: step phase, hip at p.y pz), 9 tail that swings from its root, 10 whole body winds from side to side
export const add = (L, g, c, part = 0, px = 0, py = 0, pz = 0) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, C = new Float32Array(n * 3), P = new Float32Array(n * 4), p = g.attributes.position; for (let i = 0; i < n; i++) { const v = typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i)) : c; col.set(v); C.set([col.r, col.g, col.b], i * 3); P.set([part, px, py, pz], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('part', new THREE.BufferAttribute(P, 4)); g.deleteAttribute('uv'); L.push(g); };
export const ball = (x, y, z, a, b, c, s = 10) => new THREE.SphereGeometry(1, s, Math.max(6, s - 2)).scale(a, b, c).translate(x, y, z);
export const spike = (r, h, x, y, z, rx = Math.PI / 2, sx = 1, seg = 7) => new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0).rotateX(rx).scale(sx, 1, 1).translate(x, y, z); // points forward
export const blade = pts => { const g = new THREE.BufferGeometry(), v = []; for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) v.push(...q); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
