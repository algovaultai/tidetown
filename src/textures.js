// Procedural PBR textures: every surface gets a color map, a normal map and a roughness map made from noise,
// so the game still ships without a single image file.
import * as THREE from 'three';

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Tileable value noise: repeats every `period` cells, so textures wrap without seams.
function tileNoise(seed) {
  const r = rng(seed), g = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) g[i] = r();
  const v = (x, y, p) => g[(((x % p) + p) % p) * 61 + (((y % p) + p) % p) * 7 & 4095];
  const f = t => t * t * (3 - 2 * t);
  const n = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), u = f(x - xi), w = f(y - yi); const a = v(xi, yi, p), b = v(xi + 1, yi, p), c = v(xi, yi + 1, p), d = v(xi + 1, yi + 1, p); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
  return (x, y, p = 8, oct = 4) => { let s = 0, a = 0.5, q = p, m = 1; for (let o = 0; o < oct; o++) { s += n(x * m, y * m, q) * a; a *= 0.5; m *= 2; q *= 2; } return s / (1 - Math.pow(0.5, oct)); };
}

// Tileable cell noise (Voronoi): distance to nearest and second nearest point, plus a cell id.
function cells(seed, count) {
  const r = rng(seed), pts = [];
  for (let k = 0; k < count; k++) pts.push([r(), r(), r()]);
  return (x, y) => {
    let d1 = 9, d2 = 9, id = 0;
    for (const [px, py, pid] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const d = Math.hypot(x - px - ox, y - py - oy);
      if (d < d1) { d2 = d1; d1 = d; id = pid; } else if (d < d2) d2 = d;
    }
    return [d1, d2, id];
  };
}

// Builds the three maps from one function that returns [height, r, g, b, roughness] for each pixel.
function bake(S, fn, normalStrength = 2) {
  const H = new Float32Array(S * S), col = new Uint8Array(S * S * 4), rough = new Uint8Array(S * S * 4), nrm = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [h, r, g, b, ro] = fn(x / S, y / S), k = y * S + x;
    H[k] = h;
    col[k * 4] = r * 255; col[k * 4 + 1] = g * 255; col[k * 4 + 2] = b * 255; col[k * 4 + 3] = 255;
    rough[k * 4] = rough[k * 4 + 1] = rough[k * 4 + 2] = Math.max(0, Math.min(1, ro)) * 255; rough[k * 4 + 3] = 255;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = (a, b) => H[((b + S) % S) * S + ((a + S) % S)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * normalStrength * S / 64, dy = (at(x, y + 1) - at(x, y - 1)) * normalStrength * S / 64;
    const l = Math.hypot(dx, dy, 1), k = (y * S + x) * 4;
    nrm[k] = (-dx / l * 0.5 + 0.5) * 255; nrm[k + 1] = (dy / l * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[k + 3] = 255;
  }
  const tex = (data, srgb) => { const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(col, true), normalMap: tex(nrm), roughnessMap: tex(rough) };
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = h => { const c = new THREE.Color(h).convertLinearToSRGB(); return [c.r, c.g, c.b]; }; // the maps are stored as sRGB
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const cache = {};
export function tex(name) { return (cache[name] ??= MAKERS[name]()); }

const MAKERS = {
  // Weathered cedar planks: grain lines, knots, darker seams between boards.
  wood() {
    const n = tileNoise(11), light = hex('#9a6b44'), dark = hex('#5a3b24');
    return bake(256, (u, v) => {
      const plank = Math.floor(v * 6), pv = v * 6 - plank, seam = smooth(0.0, 0.06, pv) * smooth(1.0, 0.94, pv);
      const grain = Math.sin((u * 40 + n(u * 2, v * 12 + plank * 3, 4, 3) * 6) * Math.PI) * 0.5 + 0.5;
      const tone = n(u * 3 + plank * 7, v * 6, 4, 2);
      const c = lerp3(dark, light, clamp(0.35 + tone * 0.5 + grain * 0.22) * seam);
      return [seam * 0.6 + grain * 0.12, ...c, 0.62 + grain * 0.12 + (1 - seam) * 0.2];
    }, 3);
  },
  // Dark wood beams and pillars.
  timber() {
    const n = tileNoise(12), a = hex('#3e2a1d'), b = hex('#6b4a32');
    return bake(128, (u, v) => { const g = Math.sin((u * 26 + n(u, v * 6, 4, 3) * 4) * Math.PI) * 0.5 + 0.5; const c = lerp3(a, b, g * 0.5 + n(u * 4, v * 4, 4, 2) * 0.4); return [g * 0.3, ...c, 0.55 + g * 0.15]; }, 2);
  },
  // Vermilion lacquered wood for temple pillars and torii.
  lacquer() {
    const n = tileNoise(13), a = hex('#b8321f'), b = hex('#d9472a');
    return bake(128, (u, v) => { const w = n(u * 6, v * 2, 2, 4); const c = lerp3(a, b, w); return [w * 0.15, ...c, 0.32 + w * 0.15]; }, 1);
  },
  // Lime plaster walls, slightly uneven, with faint stains near the bottom.
  plaster() {
    const n = tileNoise(14), a = hex('#efe6d4'), b = hex('#d9ccb4');
    return bake(256, (u, v) => { const w = n(u * 8, v * 8, 8, 5), s = smooth(0.55, 1.0, v) * n(u * 3, v * 2, 4, 3); const c = lerp3(a, b, w * 0.6 + s * 0.7); return [w * 0.4, ...c, 0.9]; }, 1.5);
  },
  // Kawara roof tiles: rows of rounded tiles, glazed so they catch the light.
  roof() {
    const n = tileNoise(15), a = hex('#2f3439'), b = hex('#4b545c');
    return bake(256, (u, v) => {
      const cu = u * 8 % 1, cv = v * 8 % 1;
      const barrel = Math.sqrt(Math.max(0, 1 - Math.pow(cu * 2 - 1, 2)));
      const lap = smooth(0, 0.12, cv) * (0.65 + cv * 0.35);
      const h = barrel * 0.7 * lap + lap * 0.3, w = n(u * 8, v * 8, 8, 3);
      const c = lerp3(a, b, barrel * 0.45 + w * 0.35);
      return [h, ...c, 0.32 + (1 - barrel) * 0.35 + w * 0.1];
    }, 4);
  },
  // Stone path: flagstones with moss in the joints, and shallow puddles that stay wet and glossy.
  stone() {
    const n = tileNoise(16), cell = cells(31, 22), a = hex('#807c73'), b = hex('#a8a396'), moss = hex('#4d6b35'), wet = hex('#5c5a55');
    return bake(256, (u, v) => {
      const [d1, d2, id] = cell(u, v), gap = smooth(0.0, 0.045, d2 - d1);
      const w = n(u * 8, v * 8, 8, 5), pud = smooth(0.58, 0.68, n(u * 4 + 5, v * 4 + 2, 4, 4));
      let c = lerp3(a, b, id * 0.6 + w * 0.4);
      c = lerp3(moss, c, gap);
      c = lerp3(c, wet, pud * gap * 0.55);
      const h = gap * (0.6 + w * 0.3) - pud * 0.15;
      return [h, ...c, mix(mix(0.95, 0.88, w), 0.08, pud * gap)];
    }, 3);
  },
  // Smooth river pebbles for pond beds.
  pebbles() {
    const n = tileNoise(17), cell = cells(37, 60), cols = ['#8f8576', '#b5aa96', '#6f6a62', '#a39a8c', '#c9c1b2'].map(hex);
    return bake(256, (u, v) => {
      const [d1, d2, id] = cell(u, v), e = d2 - d1, dome = smooth(0, 0.12, e);
      const c = lerp3([0.18, 0.16, 0.13], cols[Math.floor(id * cols.length)], dome * (0.85 + n(u * 16, v * 16, 16, 2) * 0.3));
      return [dome, ...c, mix(0.9, 0.35, dome)];
    }, 4);
  },
  // Raked gravel for zen gardens.
  gravel() {
    const n = tileNoise(18), a = hex('#cfc8b8'), b = hex('#e6e0d2');
    return bake(256, (u, v) => { const rake = Math.sin(v * 2 * Math.PI * 14) * 0.5 + 0.5, w = n(u * 32, v * 32, 32, 2); const c = lerp3(a, b, rake * 0.6 + w * 0.4); return [rake * 0.5 + w * 0.3, ...c, 0.95]; }, 3);
  },
  // Washi paper with a wooden lattice: the screens of shoji doors and lanterns.
  shoji() {
    const n = tileNoise(19), paper = hex('#f3ead6'), frame = hex('#5b3e28');
    return bake(128, (u, v) => { const gx = Math.min(u * 3 % 1, 1 - u * 3 % 1), gy = Math.min(v * 4 % 1, 1 - v * 4 % 1); const f = Math.min(gx, gy) < 0.06 ? 1 : 0; const w = n(u * 16, v * 16, 16, 3); const c = f ? frame : lerp3(paper, [0.9, 0.85, 0.72], w * 0.5); return [f * 0.5, ...c, f ? 0.6 : 0.95]; }, 2);
  },
  // Cherry bark: horizontal lenticels on dark reddish brown.
  bark() {
    const n = tileNoise(20), a = hex('#3a2621'), b = hex('#6b4a40');
    return bake(128, (u, v) => { const len = smooth(0.62, 0.7, n(u * 2, v * 24, 2, 2)); const w = n(u * 8, v * 8, 8, 4); const c = lerp3(lerp3(a, b, w), [0.62, 0.55, 0.5], len * 0.6); return [w * 0.5 - len * 0.3, ...c, 0.85]; }, 3);
  },
  // Tilled soil in furrows for fields.
  soil() {
    const n = tileNoise(22), a = hex('#6a4e34'), b = hex('#a07a52');
    return bake(256, (u, v) => { const row = Math.sin(v * 2 * Math.PI * 7) * 0.5 + 0.5, w = n(u * 16, v * 16, 16, 4); const c = lerp3(a, b, row * 0.55 + w * 0.45); return [row * 0.8 + w * 0.3, ...c, 0.95 - (1 - row) * 0.1]; }, 4);
  },
  // Brick in running bond with recessed mortar; each brick has its own shade.
  brick() {
    const n = tileNoise(41), r = rng(41), id = Array.from({ length: 256 }, () => r()), a = hex('#8a3f2c'), b = hex('#b9674a'), mortar = hex('#cbbfae');
    return bake(256, (u, v) => {
      const row = Math.floor(v * 16), x = u * 8 + (row % 2) * 0.5, c0 = ((Math.floor(x) % 8) + 8) % 8, fx = x - Math.floor(x), fy = v * 16 - row;
      const e = smooth(0, 0.07, fx) * smooth(1, 0.93, fx) * smooth(0, 0.14, fy) * smooth(1, 0.86, fy), w = n(u * 16, v * 16, 16, 4);
      return [e * 0.7 + w * 0.2, ...lerp3(mortar, lerp3(a, b, id[row * 8 + c0] * 0.7 + w * 0.4), e), 0.82 + w * 0.12];
    }, 3);
  },
  // Painted clapboard siding: overlapping boards that throw a thin shadow line. Tinted by the material color.
  siding() {
    const n = tileNoise(42);
    return bake(256, (u, v) => { const f = v * 10 % 1, lip = smooth(0, 0.1, f), g = n(u * 4, v * 40, 4, 3), k = (0.62 + 0.38 * lip) * (0.93 + g * 0.09); return [lip * 0.4 + f * 0.5 + g * 0.06, k, k, k, 0.6 + g * 0.15]; }, 3);
  },
  // Asphalt shingles: staggered tabs with mixed tones.
  shingle() {
    const n = tileNoise(43), r = rng(43), id = Array.from({ length: 256 }, () => r());
    return bake(256, (u, v) => {
      const row = Math.floor(v * 12), x = u * 10 + (row % 2) * 0.5, c0 = ((Math.floor(x) % 10) + 10) % 10, fx = x - Math.floor(x), fy = v * 12 - row;
      const e = smooth(0, 0.05, fx) * smooth(1, 0.95, fx) * smooth(0, 0.12, fy), w = n(u * 32, v * 32, 32, 2), k = (0.5 + id[row * 10 + c0] * 0.35 + w * 0.2) * (0.55 + 0.45 * e);
      return [e * (0.4 + fy * 0.5) + w * 0.12, k, k, k, 0.9];
    }, 3);
  },
  // Terracotta barrel tiles.
  terracotta() {
    const n = tileNoise(44), a = hex('#a5482a'), b = hex('#d98a58');
    return bake(256, (u, v) => {
      const cu = u * 10 % 1, cv = v * 8 % 1, id = n(Math.floor(u * 10) * 1.7 + 0.5, Math.floor(v * 8) * 1.3 + 0.5, 16, 1);
      const barrel = Math.sqrt(Math.max(0, 1 - Math.pow(cu * 2 - 1, 2))), lap = smooth(0, 0.14, cv), w = n(u * 16, v * 16, 16, 3), k = 0.45 + barrel * 0.35 + lap * 0.2;
      const c = lerp3(a, b, id * 0.7 + w * 0.35);
      return [barrel * 0.7 * (0.7 + 0.3 * lap) + lap * 0.25, c[0] * k * 1.15, c[1] * k * 1.15, c[2] * k * 1.15, 0.78];
    }, 4);
  },
  // Cut stone blocks for castles, banks and town halls.
  ashlar() {
    const n = tileNoise(45), r = rng(45), id = Array.from({ length: 64 }, () => r()), a = hex('#b3a68d'), b = hex('#d9cdb4'), joint = hex('#7d7362');
    return bake(256, (u, v) => {
      const row = Math.floor(v * 8), x = u * 4 + (row % 2) * 0.5, c0 = ((Math.floor(x) % 4) + 4) % 4, fx = x - Math.floor(x), fy = v * 8 - row;
      const e = smooth(0, 0.035, fx) * smooth(1, 0.965, fx) * smooth(0, 0.07, fy) * smooth(1, 0.93, fy), w = n(u * 16, v * 16, 16, 5);
      return [e * 0.6 + w * 0.3, ...lerp3(joint, lerp3(a, b, id[row * 4 + c0] * 0.6 + w * 0.5), e), 0.85];
    }, 3);
  },
  // Trowelled render, tinted by the material color.
  stucco() {
    const n = tileNoise(46);
    return bake(256, (u, v) => { const w = n(u * 16, v * 16, 16, 5), s = n(u * 4, v * 4, 4, 3), k = 0.84 + w * 0.14 - smooth(0.6, 0.8, s) * 0.06; return [w * 0.6, k, k, k * 0.99, 0.92]; }, 2);
  },
  // Board-marked concrete with panel joints and tie holes.
  concrete() {
    const n = tileNoise(47);
    return bake(256, (u, v) => {
      const fx = u * 2 % 1, fy = v * 2 % 1, j = smooth(0, 0.015, fx) * smooth(0, 0.015, fy), h = Math.hypot(Math.min(fx, 1 - fx) - 0.15, Math.min(fy, 1 - fy) - 0.15) < 0.018 ? 0 : 1, w = n(u * 8, v * 16, 8, 5);
      const k = (0.62 + w * 0.2) * (0.6 + 0.4 * j) * (0.65 + 0.35 * h); return [j * 0.4 + h * 0.3 + w * 0.12, k, k * 0.99, k * 0.96, 0.8];
    }, 2);
  },
  // Street asphalt: coarse grain, faint cracks and worn patches.
  asphalt() {
    const n = tileNoise(48), cell = cells(49, 9);
    return bake(256, (u, v) => {
      const g = n(u * 64, v * 64, 64, 2), p = n(u * 4, v * 4, 4, 3), [d1, d2] = cell(u, v), crack = 0.75 + 0.25 * smooth(0.001, 0.005, d2 - d1);
      const k = (0.27 + g * 0.12 + p * 0.05) * crack; return [g * 0.5 * crack, k, k, k * 1.02, 0.9 - smooth(0.6, 0.75, p) * 0.35];
    }, 0.5);
  },
  // Moss for gardens.
  moss() {
    const n = tileNoise(21), a = hex('#3f6a2c'), b = hex('#7aa04a');
    return bake(128, (u, v) => { const w = n(u * 16, v * 16, 16, 5); const c = lerp3(a, b, w); return [w, ...c, 1]; }, 4);
  },
};

// Gives a texture set its own scale (how many times it repeats across the surface).
export function pbr(name, repeat = 1, extra = {}) {
  const t = tex(name), set = {};
  for (const k of ['map', 'normalMap', 'roughnessMap']) { const c = t[k].clone(); c.repeat.set(repeat, repeat); c.needsUpdate = true; set[k] = c; }
  return { ...set, ...extra };
}
