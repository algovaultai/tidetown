// Brings a town from the old 56 by 56 map onto today's bigger one. Every building stays exactly where it was;
// new land grows around the old coast. The original save is kept under tidetown.backup56.* first.
import { N, TILE, LAND_Y, makeShape, rng, G, SIZE, STEP } from './world.js';

const OLD = { N: 56 }; OLD.SIZE = OLD.N * TILE + 24; OLD.SEG = OLD.N * 4; OLD.G = OLD.SEG + 1; OLD.STEP = OLD.SIZE / OLD.SEG;
const PIER = 300; // what a dock cost

export function growSave(old, decode) {
  const off = (N - OLD.N) / 2, d = structuredClone(old), was = { ...old.shape, hills: old.shape?.hills ?? 2 };
  // docks stood in the old shallows, which are land now: their price comes back
  let docks = 0; const at = [];
  d.tiles = old.tiles?.filter(t => t[1] !== 'pier' || (docks++, false)).map(t => { const i = (t[0] % OLD.N) + off, j = ((t[0] / OLD.N) | 0) + off; at.push([(i + 0.5 - N / 2) * TILE, (j + 0.5 - N / 2) * TILE]); return [j * N + i, ...t.slice(1)]; });
  if (docks) d.money = (d.money || 0) + docks * PIER;
  // a few new hills on the new land, never near anything that was built
  const r = rng((old.seed || 1) + 91), R = N * TILE * 0.4 * (was.size ?? 1), extra = [];
  if (was.hills) for (let k = 0; k < 60 && extra.length < 3; k++) { const a = r() * 6.283, q = R * (0.7 + r() * 0.12), w = R * (0.07 + r() * 0.035), x = Math.cos(a) * q, z = Math.sin(a) * q; if (at.every(p => Math.hypot(p[0] - x, p[1] - z) > w * 3.2) && extra.every(e => Math.hypot(e[0] - x, e[1] - z) > 22)) extra.push([x, z, w, (3 + r() * 3) * (was.height ?? 1)].map(v => Math.round(v * 100) / 100)); }
  d.n = N; d.shape = { ...was, from: OLD.N, extra }; delete d.heights;

  // the old ground, and how the player had changed it
  const g = OLD.G, H0 = new Float32Array(g * g), shape = makeShape(old.seed, was, OLD.N * TILE / 2);
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) H0[j * g + i] = shape(-OLD.SIZE / 2 + i * OLD.STEP, -OLD.SIZE / 2 + j * OLD.STEP);
  const H1 = old.heights ? decode(old.heights, H0) : null;
  const heights = H1 && H1.length === g * g ? base => {
    const H = base.slice(), D = H1.map((v, k) => (Math.abs(v - H0[k]) < 0.004 ? 0 : v - H0[k]));
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const fx = (-SIZE / 2 + i * STEP + OLD.SIZE / 2) / OLD.STEP, fz = (-SIZE / 2 + j * STEP + OLD.SIZE / 2) / OLD.STEP; if (fx < 0 || fz < 0 || fx >= g - 1 || fz >= g - 1) continue;
      const a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, q = b * g + a, mix = M => (M[q] * (1 - u) + M[q + 1] * u) * (1 - v) + (M[q + g] * (1 - u) + M[q + g + 1] * u) * v, dh = mix(D); if (!dh) continue;
      const h0 = mix(H0), inland = Math.min(1, Math.max(0, (h0 - 0.3) / (LAND_Y - 0.3))), k = j * G + i; H[k] = Math.max(base[k] + dh * inland, dh > 0 ? h0 + dh : -99);
    }
    return H;
  } : null;
  return { data: d, heights, docks };
}
