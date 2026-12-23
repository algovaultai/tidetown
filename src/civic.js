// Towers, shops, offices, public services and transport, plus street and railway pieces.
// Each builder gets its plot (W by D in world units, front facing +z) and returns a group.
import * as THREE from 'three';
import { TILE } from './world.js';
import { pbr } from './textures.js';
import { std, enhance } from './look.js';
import { M, glowMats, box, cyl } from './temple.js';
import { mat, windowUnit, windows, door, at, hip, gable, bush, shadeTree, car, bake, fence, swimPool, balcony, palm, winLit, winCool, winDark, poolWater, beacon, fountain } from './arch.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];
const paneG = new THREE.PlaneGeometry(1, 1);
const pave = () => mat.concrete('#e8e4dc');
const white = '#f6f4ee';
const mast = (g, x, y, z, h) => g.add(cyl(0.012, 0.016, h, mat.metal('#c9ccd0'), x, y, z, 6));

// ---- signs: words drawn on a canvas, softly lit at night ----
const signs = {};
function sign(text, w, h, bg, fg = '#ffffff') {
  const key = text + bg + fg;
  if (!signs[key]) {
    const c = document.createElement('canvas'); c.height = 64; c.width = Math.max(64, Math.round(64 * w / h)); const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, 64); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 44; do x.font = `700 ${s}px system-ui, sans-serif`; while (x.measureText(text).width > c.width - 14 && --s > 10); x.fillText(text, c.width / 2, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    signs[key] = enhance(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.5 }), { key: 'std', snow: 0, rim: 0.2 });
  }
  const m = new THREE.Mesh(paneG, signs[key]); m.scale.set(w, h, 1); return m;
}
function cross(g, x, y, z, s, ry = 0) { const c = new THREE.Group(), m = mat.trim('#d8362c'); c.add(box(s, s * 0.32, 0.03, m, 0, -s * 0.16, 0, 0), box(s * 0.32, s, 0.03, m, 0, -s / 2, 0, 0)); g.add(at(c, x, y, z, ry)); }
function flag(g, x, z, h, color) { mast(g, x, 0.04, z, h); const f = box(0.26, 0.15, 0.008, mat.trim(color), x + 0.14, h - 0.16, z, 0); g.add(f); }
function plot(g, W, D, m = pave()) { const b = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, D), m); const uv = b.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W * 0.6, uv.getY(i) * D * 0.6); b.position.y = -0.205; b.receiveShadow = true; g.add(b); }
const block = (g, v, m) => { g.add(box(v.w, v.fh * v.floors, v.d, m, v.x, v.y, v.z, 0.9)); return v; };
const V = (x, z, w, d, floors, fh = 0.5, y = 0.05) => ({ x, z, w, d, floors, fh, y });
const parapet = (g, v, m = mat.trim(white)) => { const t = v.y + v.fh * v.floors; for (const s of [-1, 1]) g.add(box(v.w + 0.06, 0.09, 0.05, m, v.x, t, v.z + s * v.d / 2, 0), box(0.05, 0.09, v.d + 0.06, m, v.x + s * v.w / 2, t, v.z, 0)); return t; };
function roofKit(g, r, v) { const t = v.y + v.fh * v.floors; for (let k = 0; k < 3; k++) g.add(box(0.2 + r() * 0.14, 0.13, 0.18, mat.metal('#a9afb4'), v.x + (r() - 0.5) * v.w * 0.6, t, v.z + (r() - 0.5) * v.d * 0.5, 0)); g.add(cyl(0.05, 0.05, 0.12, mat.metal('#8d949a'), v.x + v.w * 0.3, t, v.z, 8)); }

// Glass curtain wall: panes with slim mullions on all four sides, some lit warm, some cool, some dark.
function curtain(g, r, v, frame, bay = 0.3) {
  const fm = mat.metal(frame);
  for (const [len, dist, ry] of [[v.w, v.d / 2, 0], [v.d, v.w / 2, Math.PI / 2], [v.w, v.d / 2, Math.PI], [v.d, v.w / 2, -Math.PI / 2]]) {
    const n = Math.max(1, Math.round(len / bay)), c = Math.cos(ry), s = Math.sin(ry), put = (o, q, y, e) => { o.position.set(v.x + q * c + (dist + e) * s, y, v.z - q * s + (dist + e) * c); o.rotation.y = ry; g.add(o); };
    for (let f = 0; f < v.floors; f++) for (let k = 0; k < n; k++) { const x = r(), p = new THREE.Mesh(paneG, x < 0.4 ? winLit : x < 0.6 ? winCool : winDark); p.scale.set(len / n - 0.02, v.fh - 0.09, 1); put(p, -len / 2 + (len / n) * (k + 0.5), v.y + v.fh * (f + 0.5), 0.012); }
    for (let k = 0; k <= n; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.018, v.fh * v.floors, 0.03), fm); b.castShadow = true; put(b, -len / 2 + (len / n) * k, v.y + v.fh * v.floors / 2, 0.012); }
    for (let f = 0; f <= v.floors; f++) { const b = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, 0.07, 0.03), mat.trim('#dfe2e4')); put(b, 0, v.y + v.fh * f, 0.01); }
  }
}

const TOWER = { japan: ['#e9e0cf', '#4a3324'], us: ['#b9674a', '#ece6da'], europe: ['#e6dcc4', '#5f6f80'], med: ['#f6e2c2', '#c9744c'], india: ['#f4e6cc', '#a8573c'], nordic: ['#dfe3e2', '#8a3a2c'], modern: ['#f2f1ed', '#2f3438'] };
export const civic = {
  // Penthouse tower: a lobby, floors with balconies in the regional colours, then a glass penthouse with a terrace, pool and garden.
  tower({ W, D, w, d, r, style, floors, lv }) {
    const g = new THREE.Group(), [c1, c2] = TOWER[style], fh = 0.44, tw = W * 0.72, td = D * 0.7; plot(g, W, D);
    const body = style === 'us' ? mat.brick() : style === 'europe' ? mat.ashlar() : style === 'nordic' ? mat.siding(c1) : style === 'modern' ? mat.concrete('#f4f2ee') : mat.stucco(c1), acc = mat.trim(c2);
    const lob = V(0, 0, tw + 0.12, td + 0.12, 1, 0.52), main = V(0, 0, tw, td, floors - 1, fh, 0.57); block(g, lob, mat.ashlar('#e9e2d4')); curtain(g, r, { ...lob, w: lob.w - 0.1, d: lob.d + 0.01 }, '#3a3f44', 0.36);
    if (style === 'modern') { block(g, main, winDark); curtain(g, r, main, '#c8ccd0', 0.26); for (const s of [-1, 1]) g.add(box(0.12, fh * main.floors, 0.12, body, s * tw / 2, main.y, td / 2, 1)); }
    else {
      block(g, main, body); windows(g, r, main, { frame: style === 'japan' || style === 'india' ? '#6b4a34' : white, muntin: 1, gap: 0.4, wh: 0.24, ww: 0.2, arch: style === 'med' });
      for (let f = 1; f < main.floors; f++) { if (f % 4 === 0) g.add(box(tw + 0.07, 0.05, td + 0.07, acc, 0, main.y + f * fh - 0.02, 0, 0)); const n = Math.max(1, Math.round(tw / 0.8)); for (let k = 0; k < n; k++) balcony(g, -tw / 2 + (tw / n) * (k + 0.5), main.y + f * fh, td / 2, Math.min(0.46, tw / n - 0.12), acc); }
      for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(box(0.07, fh * main.floors, 0.07, acc, x * tw / 2, main.y, z * td / 2, 0));
    }
    const top = main.y + fh * main.floors; g.add(box(tw + 0.24, 0.07, td + 0.24, mat.trim(white), 0, top, 0, 0));
    for (const s of [-1, 1]) g.add(box(tw + 0.2, 0.12, 0.012, winDark, 0, top + 0.07, s * (td / 2 + 0.1), 0), box(0.012, 0.12, td + 0.2, winDark, s * (tw / 2 + 0.1), top + 0.07, 0, 0));
    const pent = V(-tw * 0.1, -td * 0.08, tw * 0.62, td * 0.6, tw * td > 4 ? 2 : 1, 0.5, top + 0.07); block(g, pent, winDark); curtain(g, r, pent, '#d8c090', 0.28); const pt = pent.y + pent.fh * pent.floors;
    if (style === 'modern' || style === 'us') g.add(box(pent.w + 0.3, 0.05, pent.d + 0.3, mat.trim(white), pent.x, pt, pent.z, 0)); else g.add(at(hip(pent.w, pent.d, 0.34, style === 'med' || style === 'india' ? mat.terra() : style === 'japan' ? M.roof() : mat.shingle(c2), 0.13), pent.x, pt + 0.04, pent.z));
    g.add(box(tw * 0.24, 0.05, td * 0.34, mat.trim(white), tw * 0.36, top + 0.07, 0.06, 0)); const p = new THREE.Mesh(new THREE.PlaneGeometry(tw * 0.2, td * 0.3).rotateX(-Math.PI / 2), poolWater); p.position.set(tw * 0.36, top + 0.124, 0.06); g.add(p);
    for (let k = 0; k < 4; k++) g.add(at(bush(r, 0.7), -tw * 0.42 + k * tw * 0.2, top + 0.07, td * 0.43)); mast(g, pent.x, pt + 0.05, pent.z, 0.5);
    g.add(box(0.7, 0.04, 0.4, acc, 0, 0.5, td / 2 + 0.22, 0)); door(g, 0, 0.06, td / 2 + 0.09, '#5a4636', { trim: c2 }); for (const x of [-1, 1]) g.add(at(shadeTree(r, 0.8), x * (W / 2 - 0.2), 0.05, D / 2 - 0.22)); if (lv > 1) cylLamps(g, W, D);
    return g;
  },
  // A row of shops, each front with its own awning, sign and window display.
  store({ W, D, r, style }) {
    const g = new THREE.Group(); plot(g, W, D, M.stone()); const n = Math.max(1, Math.round(W / 1.0)), sw = (W - 0.1) / n, dd = Math.min(D * 0.62, 1.7), z = -D / 2 + dd / 2 + 0.06, front = z + dd / 2;
    const names = ['BAKERY', 'BOOKS', 'FLOWERS', 'COFFEE', 'TOYS', 'FRUIT', 'RAMEN', 'TAILOR', 'MUSIC', 'SWEETS'], cols = ['#b8322a', '#2f6a5a', '#2c4a7a', '#c98a2a', '#7a3f6a', '#3a3d42'], o = Math.floor(r() * 10);
    for (let k = 0; k < n; k++) {
      const x = -W / 2 + 0.05 + sw * (k + 0.5), fl = 1 + (r() > 0.35 ? 1 : 0) + (r() > 0.8 ? 1 : 0), col = pick(r, cols), v = V(x, z, sw - 0.02, dd, fl, 0.54);
      const wall = style === 'us' ? mat.brick(pick(r, ['#ffffff', '#e8c9b8', '#d8d0c8'])) : style === 'nordic' ? mat.siding(pick(r, ['#9c3226', '#2f4a5c', '#d9a13a'])) : style === 'japan' ? M.plaster() : style === 'modern' ? mat.concrete() : mat.stucco(pick(r, ['#f3dcb4', '#eec39a', '#dfe8d6', '#f0cfae', '#e8d3b0'])); block(g, v, wall);
      windows(g, r, { ...v, y: v.y + v.fh, floors: fl - 1 }, { frame: white, muntin: 1, gap: 0.42 });
      const glass = new THREE.Mesh(paneG, winLit); glass.scale.set(sw * 0.56, 0.34, 1); glass.position.set(x - sw * 0.14, 0.27, front + 0.012); g.add(glass, box(sw * 0.6, 0.08, 0.03, mat.trim(col), x - sw * 0.14, 0.05, front + 0.01, 0)); const dr = new THREE.Mesh(paneG, winLit); dr.scale.set(0.17, 0.4, 1); dr.position.set(x + sw * 0.3, 0.26, front + 0.012); g.add(dr);
      const aw = std('awn' + col, { color: col, roughness: 0.9 }, { sss: 0.3 }), wh = mat.trim(white), ns = 8; for (let q = 0; q < ns; q++) { const a = box(sw * 0.9 / ns, 0.012, 0.3, q % 2 ? wh : aw, x - sw * 0.45 + (sw * 0.9 / ns) * (q + 0.5), 0.49, front + 0.13, 0); a.rotation.x = 0.38; g.add(a); }
      const s = sign(names[(k * 3 + o) % 10], sw * 0.72, 0.12, col); s.position.set(x, 0.63, front + 0.022); g.add(s);
      const t = v.y + v.fh * fl; if (style === 'modern' || style === 'us') parapet(g, v, mat.trim(style === 'us' ? '#e6dccb' : white)); else if (style === 'europe' || style === 'nordic') g.add(at(gable(v.w, v.d, sw * 0.5, style === 'nordic' ? mat.shingle('#4c5257') : mat.terra('#d8a58c'), wall, 0.03, 'z'), x, t, z)); else g.add(at(hip(v.w, v.d, 0.26, style === 'japan' ? M.roof() : mat.terra(), 0.08), x, t + 0.04, z));
      for (let q = 0; q < 3; q++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 0), mat.trim(pick(r, ['#e0a33a', '#c9543c', '#6f9a3a', '#e88ab0']))); f.position.set(x - sw * 0.3 + q * 0.09, 0.17, front + 0.2); g.add(f); } g.add(box(0.32, 0.08, 0.12, mat.wood('#c9a27a'), x - sw * 0.3 + 0.09, 0.05, front + 0.2, 2));
    }
    for (let k = 0; k < n; k += 2) g.add(at(shadeTree(r, 0.75), -W / 2 + 0.3 + k * sw, 0.05, D / 2 - 0.2)); cylLamps(g, W, D); return g;
  },
  offices({ W, D, r, floors }) {
    const g = new THREE.Group(); plot(g, W, D); const w = W * 0.78, d = D * 0.74, a = V(0, 0, w, d, Math.max(2, Math.ceil(floors * 0.62)), 0.44), b = V(-w * 0.1, -d * 0.08, w * 0.7, d * 0.74, floors - a.floors, 0.44, a.y + a.floors * 0.44);
    for (const v of [a, b]) if (v.floors > 0) { block(g, v, winDark); curtain(g, r, v, '#aeb6bd', 0.3); } parapet(g, a); if (b.floors > 0) parapet(g, b); const T = b.floors > 0 ? b : a; roofKit(g, r, T); mast(g, T.x, T.y + T.floors * 0.44, T.z, 0.9);
    for (const x of [-1, 1]) g.add(box(0.1, a.floors * 0.44, 0.1, mat.concrete(), x * w / 2, 0.05, d / 2, 1)); g.add(box(w * 0.5, 0.05, 0.4, mat.trim(white), 0, 0.46, d / 2 + 0.18, 0)); door(g, 0, 0.05, d / 2 + 0.03, '#3a4046'); for (let k = 0; k < 3; k++) g.add(at(bush(r, 1.1), -W / 2 + 0.3 + k * (W - 0.6) / 2, 0.05, D / 2 - 0.16)); return g;
  },
  school({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D, std('lawn', { ...pbr('moss', 1.2), color: '#c9e29a' }, { rim: 0.1 })); const b = mat.brick('#f4d9c4'), s = { frame: white, muntin: 1, gap: 0.42, ww: 0.24, wh: 0.28 };
    const m = V(0, -D * 0.2, W * 0.86, D * 0.34, 2, 0.54), c = V(0, -D * 0.12, 1.1, D * 0.42, 3, 0.54); block(g, m, b); windows(g, r, m, s); g.add(at(hip(m.w, m.d, 0.34, mat.shingle('#7a4a3e'), 0.1), m.x, 1.17, m.z)); block(g, c, b); windows(g, r, c, s, true); g.add(at(gable(c.w, c.d, 0.42, mat.shingle('#7a4a3e'), b, 0.08, 'z'), 0, 1.67, c.z));
    const cf = c.z + c.d / 2; const face = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), mat.trim('#fffdf6')); face.position.set(0, 1.78, cf + 0.03); g.add(face, box(0.012, 0.09, 0.01, mat.trim('#22262a'), 0, 1.78, cf + 0.034, 0), box(0.06, 0.012, 0.01, mat.trim('#22262a'), 0.03, 1.775, cf + 0.034, 0));
    const sn = sign('SCHOOL', 0.8, 0.13, '#2f5a3f'); sn.position.set(0, 0.62, cf + 0.02); g.add(sn); door(g, 0, 0.05, cf + 0.015, '#2f5a3f'); g.add(box(0.6, 0.02, D / 2 - cf, pave(), 0, 0.045, (D / 2 + cf) / 2, 1));
    // a running track, a slide and swings
    const track = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28).rotateX(-Math.PI / 2), std('track', { color: '#b8573c', roughness: 0.95 })); track.scale.x = 1.35; track.position.set(-W * 0.3, 0.06, D * 0.27); track.receiveShadow = true; g.add(track); const px = W * 0.3, pz = D * 0.27; g.add(box(0.14, 0.4, 0.14, mat.trim('#3a7fc0'), px, 0.05, pz, 0)); const sl = box(0.13, 0.02, 0.62, mat.trim('#f0b83a'), px, 0.24, pz + 0.32, 0); sl.rotation.x = 0.68; g.add(sl); for (const x of [0.3, 0.62]) g.add(box(0.025, 0.42, 0.025, mat.trim('#d8483a'), px + x, 0.05, pz, 0)); g.add(box(0.36, 0.025, 0.025, mat.trim('#d8483a'), px + 0.46, 0.46, pz, 0), box(0.08, 0.012, 0.05, M.timber(), px + 0.46, 0.18, pz, 0));
    flag(g, 0.8, D / 2 - 0.4, 1.1, '#2f6aa0'); for (let k = 0; k < 4; k++) g.add(at(shadeTree(r, 1), -W / 2 + 0.25 + k * (W - 0.5) / 3, 0.05, -D / 2 + 0.16)); fence(g, W - 0.06, D - 0.06, 'iron'); return g;
  },
  police({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D); const a = block(g, V(-W * 0.14, -D * 0.12, W * 0.62, D * 0.62, 2), mat.ashlar('#eef0f4')); windows(g, r, a, { frame: '#20406e', gap: 0.4 }, true); parapet(g, a, mat.trim('#20406e')); g.add(box(a.w + 0.03, 0.09, a.d + 0.03, mat.trim('#20406e'), a.x, 0.52, a.z, 0)); const f = a.z + a.d / 2;
    const s = sign('POLICE', 0.9, 0.15, '#20406e'); s.position.set(a.x, 0.72, f + 0.03); g.add(s); door(g, a.x, 0.05, f + 0.02, '#20406e'); for (const x of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), beacon); l.position.set(a.x + x * 0.26, 0.45, f + 0.08); g.add(l); } roofKit(g, r, a); mast(g, a.x - 0.5, 1.05, a.z, 0.7);
    g.add(box(W * 0.3, 0.4, D * 0.5, mat.concrete(), W * 0.33, 0.05, -D * 0.18, 1), box(W * 0.33, 0.04, D * 0.56, mat.trim('#20406e'), W * 0.33, 0.45, -D * 0.18, 0)); g.add(at(car(r, 'police'), W * 0.27, 0.05, D * 0.26), at(car(r, 'police'), W * 0.4, 0.05, D * 0.26)); flag(g, -W / 2 + 0.2, D / 2 - 0.2, 1, '#20406e'); return g;
  },
  fire({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D); const a = block(g, V(-W * 0.1, -D * 0.14, W * 0.7, D * 0.6, 2), mat.brick('#f0b8a8')); windows(g, r, { ...a, y: a.y + 0.5, floors: 1 }, { frame: white, muntin: 1, gap: 0.38 }); parapet(g, a); const f = a.z + a.d / 2;
    for (let k = 0; k < 3; k++) { const x = a.x - a.w / 2 + (a.w / 3) * (k + 0.5); g.add(box(a.w / 3 - 0.12, 0.38, 0.02, mat.siding('#c22a1f'), x, 0.05, f + 0.005, 3)); const wn = new THREE.Mesh(paneG, winLit); wn.scale.set(a.w / 3 - 0.2, 0.07, 1); wn.position.set(x, 0.32, f + 0.018); g.add(wn); } const s = sign('FIRE STATION', 1.1, 0.13, '#c22a1f'); s.position.set(a.x, 0.54, f + 0.02); g.add(s);
    const t = V(W * 0.36, -D * 0.2, 0.4, 0.4, 4, 0.48); block(g, t, mat.brick('#f0b8a8')); windows(g, r, { ...t, y: 0.05 + 3 * 0.48, floors: 1 }, { frame: white, gap: 0.4, arch: 1, ww: 0.16 }); g.add(at(hip(0.4, 0.4, 0.3, mat.metal('#7a2a22'), 0.06), t.x, 2.01, t.z)); g.add(at(car(r, 'fire'), a.x, 0.05, D * 0.3), at(car(r, 'fire'), a.x + 0.42, 0.05, D * 0.3)); return g;
  },
  hospital({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D); const w = mat.stucco('#f8f8f5'), s = { frame: '#b8ccd2', gap: 0.38, ww: 0.24, wh: 0.24 }, m = block(g, V(-W * 0.12, -D * 0.2, W * 0.62, D * 0.42, 5, 0.48), w), e = block(g, V(W * 0.32, -D * 0.16, W * 0.28, D * 0.52, 3, 0.48), w), c = block(g, V(-W * 0.12, D * 0.07, W * 0.4, D * 0.2, 1, 0.52), w);
    for (const v of [m, e]) { windows(g, r, v, s); parapet(g, v); for (let f = 1; f < v.floors; f++) g.add(box(v.w + 0.03, 0.035, v.d + 0.03, mat.trim('#5aa8b0'), v.x, v.y + f * v.fh - 0.02, v.z, 0)); } curtain(g, r, c, '#c8d4d8', 0.26); parapet(g, c);
    cross(g, m.x, 2.1, m.z + m.d / 2 + 0.03, 0.42); cross(g, e.x + e.w / 2 + 0.03, 1.2, e.z, 0.3, Math.PI / 2); const sn = sign('HOSPITAL', 1.1, 0.16, '#2f7f88'); sn.position.set(c.x, 0.66, c.z + c.d / 2 + 0.05); g.add(sn); const em = sign('EMERGENCY', 0.8, 0.12, '#d8362c'); em.position.set(e.x, 0.5, e.z + e.d / 2 + 0.03); g.add(em);
    // helipad on the main roof
    const y = 0.05 + 5 * 0.48; g.add(cyl(0.44, 0.44, 0.05, mat.concrete('#a8b0b4'), m.x - 0.4, y + 0.06, m.z, 24)); const ring = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.38, 24).rotateX(-Math.PI / 2), mat.trim('#f8f8f5')); ring.position.set(m.x - 0.4, y + 0.115, m.z); g.add(ring); for (const x of [-0.1, 0.1]) g.add(box(0.045, 0.006, 0.3, mat.trim('#f8f8f5'), m.x - 0.4 + x, y + 0.11, m.z, 0)); g.add(box(0.2, 0.006, 0.045, mat.trim('#f8f8f5'), m.x - 0.4, y + 0.11, m.z, 0)); roofKit(g, r, e);
    for (const x of [0.26, 0.38]) g.add(at(car(r, 'ambulance'), W * x, 0.05, D * 0.3)); g.add(box(W * 0.26, 0.04, 0.5, mat.trim('#d8362c'), e.x, 0.6, e.z + e.d / 2 + 0.24, 0)); for (let k = 0; k < 4; k++) g.add(at(shadeTree(r, 0.9), -W / 2 + 0.3 + k * 0.7, 0.05, D / 2 - 0.25)); cylLamps(g, W, D); return g;
  },
  post({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D); const a = block(g, V(-W * 0.12, -D * 0.12, W * 0.64, D * 0.6, 2), mat.brick('#ffffff')); windows(g, r, a, { frame: '#f3e6cc', muntin: 1, gap: 0.42, arch: 1, sill: '#f3e6cc' }, true); g.add(at(hip(a.w, a.d, 0.36, mat.shingle('#5b6066'), 0.1), a.x, 1.09, a.z)); const f = a.z + a.d / 2, s = sign('POST OFFICE', 1, 0.14, '#c23a30', '#ffe9b8'); s.position.set(a.x, 0.6, f + 0.02); g.add(s); door(g, a.x, 0.05, f + 0.015, '#c23a30');
    for (const x of [-0.42, 0.42]) { g.add(cyl(0.065, 0.065, 0.24, mat.trim('#c23a30'), a.x + x, 0.05, f + 0.24, 14)); const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 6, 0, 6.3, 0, 1.57), mat.trim('#c23a30')); cap.position.set(a.x + x, 0.29, f + 0.24); g.add(cap, box(0.06, 0.012, 0.01, mat.trim('#17181a'), a.x + x, 0.23, f + 0.302, 0)); }
    g.add(box(W * 0.28, 0.42, D * 0.5, mat.concrete(), W * 0.34, 0.05, -D * 0.16, 1), box(W * 0.32, 0.04, D * 0.56, mat.trim('#c23a30'), W * 0.34, 0.47, -D * 0.16, 0)); for (const x of [0.27, 0.41]) g.add(at(car(r, 'post'), W * x, 0.05, D * 0.28)); flag(g, -W / 2 + 0.2, D / 2 - 0.2, 0.95, '#c23a30'); return g;
  },
  depot({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D, mat.asphalt()); const a = block(g, V(0, -D * 0.2, W * 0.88, D * 0.46, 1, 0.95), mat.siding('#c9d0d4')); g.add(at(gable(a.w, a.d, 0.26, mat.metal('#8f9aa2'), mat.siding('#c9d0d4'), 0.06), 0, 1, a.z)); const f = a.z + a.d / 2, n = 4; for (let k = 0; k < n; k++) { const x = -a.w / 2 + (a.w / n) * (k + 0.5); g.add(box(a.w / n - 0.2, 0.44, 0.03, mat.siding('#e8b23a'), x, 0.12, f, 3), box(a.w / n - 0.12, 0.1, 0.14, mat.concrete('#b8b8b4'), x, 0.02, f + 0.08, 1)); } const s = sign('DEPOT', 0.9, 0.18, '#e8b23a', '#1f2226'); s.position.set(0, 0.78, f + 0.02); g.add(s);
    for (let k = 0; k < 9; k++) g.add(box(0.15, 0.13, 0.15, mat.wood(pick(r, ['#d9b68a', '#c49a6c', '#e6cba6'])), W * 0.3 + (k % 3) * 0.17, 0.045 + (k > 5 ? 0.13 : 0), D * 0.12 + Math.floor((k % 6) / 3) * 0.17, 3)); for (const x of [-0.32, -0.14, 0.04]) g.add(at(car(r, 'van'), W * x, 0.045, D * 0.27, Math.PI)); for (const [x, c] of [[-0.3, '#b8482f'], [-0.05, '#2f6a8a']]) g.add(box(0.7, 0.28, 0.27, mat.siding(c), W * x, 0.045, D / 2 - 0.22, 4)); fence(g, W - 0.05, D - 0.05, 'iron'); return g;
  },
  station({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D, M.stone()); const b = mat.brick(), m = block(g, V(0, 0.05, W * 0.3, D * 0.56, 2, 0.56), b); for (const x of [-1, 1]) { const v = block(g, V(x * W * 0.29, 0.05, W * 0.3, D * 0.44, 1, 0.6), b); windows(g, r, v, { frame: '#f3e6cc', muntin: 1, gap: 0.4, arch: 1, wh: 0.3, sill: '#f3e6cc' }); g.add(at(hip(v.w, v.d, 0.3, mat.shingle('#4f6a5f'), 0.1), v.x, 0.69, v.z)); }
    windows(g, r, m, { frame: '#f3e6cc', gap: 0.44, arch: 1, wh: 0.3 }, true); g.add(at(hip(m.w, m.d, 0.46, mat.shingle('#4f6a5f'), 0.1), 0, 1.21, m.z)); const f = m.z + m.d / 2, t = V(m.w / 2, m.z, 0.42, 0.42, 4, 0.55); block(g, t, b); g.add(box(0.5, 0.06, 0.5, mat.ashlar(), t.x, 2.25, t.z, 1), at(hip(0.42, 0.42, 0.62, mat.shingle('#4f6a5f'), 0.05), t.x, 2.33, t.z)); for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), winLit); c.position.set(t.x + Math.sin(a) * 0.217, 2.02, t.z + Math.cos(a) * 0.217); c.rotation.y = a; g.add(c); }
    const s = sign('STATION', 1, 0.15, '#2f4a40', '#ffe9b8'); s.position.set(-0.1, 0.66, f + 0.02); g.add(s); door(g, 0, 0.05, f + 0.015, '#6b4a34');
    // platform canopy along the back, where the trains stop
    const z = -D / 2 + 0.2; g.add(box(W, 0.12, 0.36, mat.concrete(), 0, 0.03, z, 1), box(W, 0.006, 0.04, mat.trim('#f0c83a'), 0, 0.15, z - 0.14, 0), box(W * 0.94, 0.035, 0.46, mat.metal('#4f6a5f'), 0, 0.68, z, 0)); for (let k = 0; k <= 6; k++) g.add(cyl(0.02, 0.025, 0.54, mat.metal('#2f4a40'), -W * 0.45 + k * W * 0.15, 0.15, z + 0.08, 8)); for (let k = 0; k < 4; k++) g.add(box(0.3, 0.05, 0.1, mat.wood('#b98a5a'), -W * 0.36 + k * W * 0.24, 0.2, z + 0.1, 2)); cylLamps(g, W, D); return g;
  },
  // Airport: a runway along the back, a glass terminal with a control tower, and planes that come and go.
  airport({ W, D, r }) {
    const g = new THREE.Group(); plot(g, W, D, std('lawn', { ...pbr('moss', 1.2), color: '#c9e29a' }, { rim: 0.1 })); const rz = -D * 0.3, wh = mat.trim('#f4f4f0'), tar = mat.asphalt(); g.add(box(W - 0.2, 0.02, 1.35, tar, 0, 0.042, rz, 0.5), box(W * 0.62, 0.02, D * 0.3, mat.concrete('#c8c6be'), 0, 0.042, D * 0.04, 0.5)); for (const x of [-0.27, 0.27]) g.add(box(0.7, 0.021, D * 0.2, tar, W * x, 0.043, -D * 0.12, 0.5));
    for (let k = -9; k <= 9; k++) g.add(box(0.42, 0.004, 0.045, wh, k * W / 21, 0.063, rz, 0)); for (const s of [-1, 1]) { for (let k = 0; k < 6; k++) g.add(box(0.5, 0.004, 0.07, wh, s * (W / 2 - 0.5), 0.063, rz - 0.45 + k * 0.18, 0)); for (let k = 0; k <= 16; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), k % 2 ? glowMats.lantern : beacon); b.position.set(-W / 2 + 0.2 + k * (W - 0.4) / 16, 0.075, rz + s * 0.72); g.add(b); } }
    const t = V(-W * 0.06, D * 0.26, W * 0.56, D * 0.17, 2, 0.5); block(g, t, winDark); curtain(g, r, t, '#d0d4d6', 0.36); const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, t.w + 0.5, 24, 1, false, -0.75, 1.5).rotateZ(Math.PI / 2), mat.metal('#e6e9ea')); shell.scale.set(1, 0.62, t.d * 0.98); shell.rotation.x = -Math.PI / 2 + Math.PI / 2; shell.position.set(t.x, 0.72, t.z); shell.castShadow = true; g.add(shell);
    const s = sign('AIRPORT', 1.6, 0.24, '#23405c'); s.position.set(t.x, 0.9, t.z + t.d / 2 + 0.05); g.add(s); const cx = W * 0.32, cz = D * 0.24; g.add(cyl(0.16, 0.24, 1.9, mat.concrete(), cx, 0.05, cz, 14), cyl(0.42, 0.3, 0.34, winLit, cx, 1.95, cz, 12), cyl(0.46, 0.46, 0.05, wh, cx, 2.29, cz, 12), cyl(0.02, 0.02, 0.6, mat.metal('#d8362c'), cx, 2.34, cz, 6));
    for (const x of [0.42]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 18, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2 - Math.PI / 2), mat.metal('#b8c0c4')); h.position.set(W * x, 0.05, D * 0.06); h.rotation.z = 0; h.castShadow = true; g.add(h); } g.add(box(W * 0.5, 0.02, D * 0.12, tar, t.x, 0.042, D / 2 - D * 0.07, 0.5)); for (let k = 0; k < 7; k++) g.add(at(car(r), t.x - W * 0.2 + k * 0.6, 0.06, D / 2 - 0.35)); for (let k = 0; k < 4; k++) g.add(at(palm(r, 1), -W / 2 + 0.4 + k * 0.5, 0.05, D / 2 - 0.4));
    for (const x of [-0.2, 0.06]) g.add(at(plane(r), W * x, 0.05, D * 0.07, Math.PI)); // parked at the gates
    const p = plane(r); p.userData.live = true; bake(p); g.add(p); let tm = 6 + r() * 6, landed = false; const G = 0.17;
    g.userData.tick = (dt, onLand) => { // a 60 second round trip: approach, touch down, turn around, take off
      tm = (tm + dt) % 60; let x, y = G, pitch = 0, dir = 1; const e = W * 0.42;
      if (tm < 14) { const k = tm / 14, q = 1 - k; x = -e - q * q * 34 - q * 14; y = G + q * q * 13; pitch = 0.09 * Math.min(1, q * 4); landed = false; }
      else if (tm < 21) { const k = (tm - 14) / 7; x = -e + (1 - (1 - k) * (1 - k)) * e * 1.9; if (!landed) { landed = true; onLand?.(); } }
      else if (tm < 26) { x = e * 0.9; dir = Math.cos(((tm - 21) / 5) * Math.PI); }
      else if (tm < 36) { x = e * 0.9; dir = -1; }
      else if (tm < 60) { const k = (tm - 36) / 24; x = e * 0.9 - k * k * 90; y = G + Math.pow(Math.max(0, k - 0.28), 1.7) * 42; pitch = k > 0.26 ? Math.min(0.24, (k - 0.26) * 3) : 0; dir = -1; }
      p.position.set(x, y - 0.12, rz); p.rotation.set(0, tm >= 21 && tm < 26 ? Math.PI / 2 + ((tm - 21) / 5) * Math.PI : dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0); p.children[0] && (p.rotation.order = 'YXZ', p.rotation.x = -pitch); p.visible = Math.abs(x) < 78;
    };
    return g;
  },
};
function plane(r) { // nose toward +z
  const g = new THREE.Group(), w = mat.trim('#f8f8f6'), c = mat.trim(pick(r, ['#2f6aa0', '#c23a30', '#2f8a7a', '#e0962a'])), al = mat.metal('#c4cace'), f = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.95, 8, 16).rotateX(Math.PI / 2), w); f.position.y = 0.22; f.castShadow = true; g.add(f);
  const wing = (sx, l, ch, y, z, sweep) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(sx * l, -sweep); s.lineTo(sx * l, -sweep - ch * 0.4); s.lineTo(0, -ch); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false }).rotateX(Math.PI / 2), al); m.scale.z = 1; m.position.set(0, y, z); m.castShadow = true; m.material = al; return m; };
  for (const s of [-1, 1]) { const W1 = wing(s, 0.74, 0.3, 0.2, 0.2, 0.26); g.add(W1, wing(s, 0.28, 0.16, 0.26, -0.42, 0.1)); const e = cyl(0.045, 0.04, 0.18, c, 0, 0, 0, 12); e.rotation.x = Math.PI / 2; e.position.set(s * 0.28, 0.14, 0.1); g.add(e); }
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(-0.24, 0); fin.lineTo(-0.3, 0.3); fin.lineTo(-0.18, 0.3); const fm = new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.02, bevelEnabled: false }).rotateY(-Math.PI / 2), c); fm.position.set(0.01, 0.3, -0.36); fm.castShadow = true; g.add(fm);
  g.add(box(0.216, 0.03, 0.8, winDark, 0, 0.235, 0.02, 0), box(0.13, 0.04, 0.05, winDark, 0, 0.27, 0.52, 0), box(0.214, 0.02, 1.0, c, 0, 0.19, 0, 0)); for (const [x, z] of [[0, 0.4], [-0.1, -0.05], [0.1, -0.05]]) g.add(box(0.02, 0.1, 0.05, mat.trim('#17181a'), x, 0.02, z, 0)); return g;
}
function cylLamps(g, W, D) { for (const x of [-1, 1]) { const l = new THREE.Group(); l.add(cyl(0.012, 0.018, 0.62, mat.metal('#3a3f44'), 0, 0, 0, 6)); const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), glowMats.lantern); b.position.y = 0.65; l.add(b); l.userData.light = 0.65; l.position.set(x * (W / 2 - 0.12), 0.05, D / 2 - 0.1); g.add(l); } }

// ---- pieces that follow the ground ----
export function draped(c, h, x0, x1, z0, z1, lift, m, uvs = 0.5) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.max(1, Math.ceil((x1 - x0) / 0.34)), Math.max(1, Math.ceil((z1 - z0) / 0.34))).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + c.x, z = p.getZ(i) + c.z; p.setY(i, h(x, z) - c.y + lift); uv.setXY(i, x * uvs, z * uvs); }
  g.computeVertexNormals(); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}
const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export function streetTile(g, D, links, variant, c, h) {
  const s = TILE / 2, a = 0.68, n = links.filter(Boolean).length, tar = mat.asphalt(), wh = mat.trim('#eceae2'); D(-s, s, -s, s, 0.055, mat.concrete('#d8d4ca'), 0.7);
  D(-a, a, -a, a, 0.07, tar); DIR.forEach(([dx, dz], k) => { if (!links[k]) return; const lo = v => Math.min(v * a, v * s), hi = v => Math.max(v * a, v * s); dx ? D(lo(dx), hi(dx), -a, a, 0.07, tar) : D(-a, a, lo(dz), hi(dz), 0.07, tar);
    if (n >= 3) for (let q = -2; q <= 2; q++) { const u = q * 0.24, e = dx + dz, z0 = Math.min(e * 0.74, e * 0.93), z1 = Math.max(e * 0.74, e * 0.93); dx ? D(z0, z1, u - 0.055, u + 0.055, 0.08, wh) : D(u - 0.055, u + 0.055, z0, z1, 0.08, wh); } // zebra crossing
    else for (const t of [0.1, 0.6]) { const z0 = Math.min((dx + dz) * t, (dx + dz) * (t + 0.26)), z1 = Math.max((dx + dz) * t, (dx + dz) * (t + 0.26)); dx ? D(z0, z1, -0.022, 0.022, 0.08, wh) : D(-0.022, 0.022, z0, z1, 0.08, wh); } });
  if (variant % 2 === 0) { const l = new THREE.Group(), m = mat.metal('#2f3438'); l.add(cyl(0.016, 0.026, 1.05, m, 0, 0, 0, 8), box(0.3, 0.02, 0.02, m, -0.14, 1.04, 0, 0)); const b = box(0.13, 0.025, 0.06, glowMats.lantern, -0.25, 1.012, 0, 0); b.castShadow = false; l.add(b); l.userData.light = 0.95; const o = s - 0.14; l.position.set(o, h(c.x + o, c.z + o) - c.y + 0.05, o); g.add(l); }
}
export function railTile(g, D, links, c, h, crossing) {
  const on = [0, 1, 2, 3].filter(k => links[k]), pairs = []; if (on.length === 2 && (on[1] - on[0]) % 2) pairs.push(on); else { if (links[0] || links[2]) pairs.push([0, 2]); if (links[1] || links[3] || !on.length) pairs.push([3, 1]); }
  const steel = mat.metal('#b9b4ae'), tie = mat.wood('#8a6a4e');
  if (!crossing) for (const [a, b] of pairs) { if ((b - a) % 2) D(-1, 1, -1, 1, 0.035, std('ballast', { ...pbr('pebbles', 0.9), color: '#ffffff' }, { rim: 0.1 }), 0.8); else a === 0 ? D(-0.55, 0.55, -1, 1, 0.045, std('ballast', { ...pbr('pebbles', 0.9), color: '#ffffff' }, { rim: 0.1 }), 0.8) : D(-1, 1, -0.55, 0.55, 0.045, std('ballast', { ...pbr('pebbles', 0.9), color: '#ffffff' }, { rim: 0.1 }), 0.8); }
  for (const [a, b] of pairs) {
    const A = DIR[a], B = DIR[b], P = t => [A[0] * (1 - t) ** 2 + B[0] * t * t, A[1] * (1 - t) ** 2 + B[1] * t * t], n = 9, y = (x, z) => h(c.x + x, c.z + z) - c.y;
    for (let k = 0; k < n; k++) {
      const straight = (b - a) % 2 === 0, L = t => straight ? [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t] : P(t), p = L(k / n), q = L((k + 1) / n), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), ry = Math.atan2(dx, dz), nx = dz / l, nz = -dx / l, pit = -Math.atan2(y(q[0], q[1]) - y(p[0], p[1]), l);
      const put = (w, hh, len, m, off, up) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, len), m); o.position.set(mx + nx * off, y(mx, mz) + up, mz + nz * off); o.rotation.order = 'YXZ'; o.rotation.set(pit, ry, 0); o.castShadow = o.receiveShadow = true; g.add(o); };
      if (!crossing) put(0.62, 0.045, 0.09, tie, 0, 0.065); else if (k > 1 && k < 7) put(0.34, 0.02, l, tie, 0, 0.085); for (const e of [-0.2, 0.2]) put(0.028, 0.04, l * 1.06, steel, e, 0.105);
    }
  }
}
// A small train: engine and carriages, each facing +z.
export function makeTrain() {
  const cars = [], red = mat.trim('#a8322a'), cream = mat.trim('#f3e6cc'), dark = mat.metal('#2a2d30');
  for (let k = 0; k < 4; k++) { const g = new THREE.Group(), L = 1.42; g.add(box(0.36, 0.05, L, dark, 0, 0.08, 0, 0), box(0.38, 0.16, L, red, 0, 0.13, 0, 0), box(0.38, 0.16, L, cream, 0, 0.29, 0, 0), box(0.384, 0.1, L * 0.86, winLit, 0, 0.31, 0, 0), box(0.4, 0.035, L + 0.03, dark, 0, 0.45, 0, 0)); for (const z of [-0.45, -0.3, 0.3, 0.45]) for (const x of [-0.17, 0.17]) { const w = cyl(0.055, 0.055, 0.025, dark, 0, 0, 0, 12); w.rotation.z = Math.PI / 2; w.position.set(x, 0.06, z); g.add(w); } if (k === 0 || k === 3) { const s = k ? -1 : 1; g.add(box(0.3, 0.12, 0.02, winDark, 0, 0.31, s * (L / 2 + 0.004), 0)); for (const x of [-0.12, 0.12]) g.add(box(0.05, 0.035, 0.012, glowMats.lantern, x, 0.17, s * (L / 2 + 0.006), 0)); } cars.push(bake(g)); }
  return cars;
}
export { sign, cross, flag, plot, block, V, parapet, roofKit, curtain, mast, pave };
