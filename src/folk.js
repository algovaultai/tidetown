// The villagers of Sakura Isle. Twenty people, each with a portrait and a small 3D body that matches it.
// A body is one mesh: colours live in the vertices, and legs and arms swing in the vertex shader as the person moves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { enhance } from './look.js';

const P = (name, job, look, lines) => ({ name, job, look, lines });
// look: skin, hair, style, top, legs, plus the clothes and things seen in the portrait. s: height, w: width
export const FOLK = [
  P('Tomas', 'Path builder', { hair: '#2a1d16', style: 'curly', top: '#5b4632', legs: '#3c342c', scarf: '#4d4a44', belt: 1, bag: 1 }, ['A good path is one your feet never notice.', 'I count my steps to the harbor. It is a lot of steps.']),
  P('Lila', 'Florist', { f: 1, hair: '#241815', style: 'braids', flower: '#f0a0a0', top: '#d9b98a', skirt: '#c79f72', basket: 1 }, ['The bees and I start work at the same time.', 'Plant one more tree. You can never have too many.']),
  P('Aldric', 'Storyteller', { hair: '#8f8b86', style: 'long', beard: 3, top: '#4a3c2f', legs: '#33302c', fur: '#8a745c', cloak: '#3f352b', staff: 1, w: 1.12 }, ['I knew this island when it was only grass and wind.', 'Sit down. This story has three endings.']),
  P('Nico', 'Schoolboy', { hair: '#1f1714', style: 'curly', top: '#8a6547', legs: '#4c4036', s: 0.7 }, ['I can run to the shore and back before you blink!', 'Race you to the gate!']),
  P('Marta', 'Baker', { f: 1, hair: '#2b1e19', style: 'bun', cap: '#b9685c', top: '#e2d8c6', skirt: '#7b5a41', apron: '#6e4d36', w: 1.38, s: 0.96, basket: 1 }, ['The first loaf is always for the baker.', 'You look hungry. Everyone looks hungry to me.']),
  P('Dario', 'Stonemason', { skin: '#c1875f', hair: '#1d1917', style: 'long', beard: 2, top: '#5a4736', legs: '#38312b', scarf: '#85705a', belt: 1, w: 1.18 }, ['Stone does not lie. If a wall leans, I made it lean.', 'Bring me a steep hill and I will bring you good stone.']),
  P('Wren', 'Gardener', { f: 1, hair: '#8f3f1c', style: 'braid', top: '#6f7046', skirt: '#575a38', cloak: '#5c6240' }, ['Rain is just the sky helping me with my work.', 'I named every tree on this street. Ask me later.']),
  P('Otto', 'Train engineer', { hair: '#4a4039', cap: '#4b3630', goggles: 1, mustache: 1, top: '#b39b7b', legs: '#4a3a2d', vest: '#6b4c35', w: 1.32, belt: 1 }, ['A train that is early is still not on time!', 'Hear that whistle? Finest sound in the world.']),
  P('Zara', 'Weaver', { f: 1, hair: '#1b1516', hood: '#6d5070', top: '#6b4e6c', skirt: '#54405a', cloak: '#6d5070' }, ['This pattern is the shoreline. I weave it as it changes.', 'Every color here comes from something that grows.']),
  P('Finn', 'Farmer', { hair: '#a9824f', style: 'short', hat: '#cfae72', top: '#ddd0b4', legs: '#5a4b38', vest: '#6a5a41', staff: 1 }, ['Fields near the water grow twice as happy.', 'Early to bed, early to carrots.']),
  P('Pia', 'Schoolgirl', { f: 1, hair: '#241915', style: 'braids', flower: '#f0a0a0', top: '#dccbb0', skirt: '#c2a27c', s: 0.66 }, ['I found a shell bigger than my hand!', 'When I grow up I will drive the train.']),
  P('Rosa', 'Tea house owner', { f: 1, hair: '#b9b6b2', style: 'bun', top: '#6f4a4d', skirt: '#54393d', cloak: '#75505a', s: 0.93, w: 1.1 }, ['Tea first. Problems second.', 'You work too hard, dear. Look at the sea for a minute.']),
  P('Luca', 'Messenger', { hair: '#231814', style: 'curly', top: '#8b7350', legs: '#443b31', scarf: '#8a2f2c', bag: 1 }, ['Three letters, two parcels and one very angry goose.', 'I know every door in this town.']),
  P('Gaspar', 'Ferryman', { hair: '#3a332f', beard: 2, beardC: '#6a6460', beret: '#4b443f', top: '#54493d', legs: '#312d2a', scarf: '#5d5245', w: 1.12, belt: 1 }, ['The sea is calm today. It is planning something.', 'Bridges are fine. Boats have manners.']),
  P('Elena', 'Singer', { f: 1, hair: '#241815', style: 'flow', laurel: 1, top: '#d8bb92', skirt: '#cfa877' }, ['I am singing by the lanterns tonight. Come early.', 'This street has a lovely echo.']),
  P('Kai', 'Night watch', { hair: '#1f1916', hood: '#665a49', beard: 1, top: '#5b4e3f', legs: '#332e29', cloak: '#665a49', lamp: 1 }, ['Sleep well. I will be awake.', 'I have seen the lights on the other islands move.']),
  P('Bo', 'Boat builder', { skin: '#a9704a', hair: '#1c1614', style: 'bald', top: '#6a4b34', legs: '#3b3028', bare: 1, belt: 1, w: 1.42, s: 1.06 }, ['Give me good wood and one quiet morning.', 'She floats! They always float. Almost always.']),
  P('Greta', 'Doctor', { f: 1, hair: '#c39a62', style: 'updo', top: '#5d4766', skirt: '#4a3a54', scarf: '#6f5b63', bag: 1 }, ['Fresh air, clean water, and fewer cakes from Marta.', 'Nobody sick today. My favorite kind of day.']),
  P('Silas', 'Herbalist', { hair: '#b8b3ab', style: 'long', beard: 3, hat: '#c2a768', leaves: 1, top: '#6b5c41', legs: '#40382c', scarf: '#6d7448', staff: 1, basket: 1, s: 0.96 }, ['That is not a weed. That is lunch.', 'The best plants hide on the steepest hills.']),
  P('Theo', 'Librarian', { hair: '#221813', style: 'curly', glasses: 1, top: '#d7cbb2', legs: '#46403a', vest: '#574a3a', book: 1 }, ['Did you know the tide has a favorite beach?', 'Shh. Well, you are outside. Never mind.']),
];
FOLK.forEach((p, k) => { p.id = k; p.img = `folk/sakura/${String(k + 1).padStart(2, '0')}.webp`; });

// ---------- bodies ----------
const col = new THREE.Color();
const B = (list, geo, color, limb = 0, piv = 0) => { // colour a piece and say how it swings
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3), l = new Float32Array(n * 2); col.set(color);
  for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; l[i * 2] = limb; l[i * 2 + 1] = piv; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('limb', new THREE.BufferAttribute(l, 2)); g.deleteAttribute('uv'); list.push(g); return g;
};
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, d = 10) => new THREE.SphereGeometry(r, d, Math.max(6, d - 2)).scale(sx, sy, sz).translate(x, y, z);
const tube = (a, b, h, x, y, z, seg = 8) => new THREE.CylinderGeometry(a, b, h, seg).translate(x, y, z);
const lathe = (pts, seg = 14, from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, len);
const ring = (r, t, x, y, z, rx = Math.PI / 2, seg = 14) => new THREE.TorusGeometry(r, t, 6, seg).rotateX(rx).translate(x, y, z);

const cache = [];
function body(id) {
  if (cache[id]) return cache[id];
  const o = { skin: '#e2b08a', legs: '#3c342c', w: 1, s: 1, ...FOLK[id].look }, L = [], w = o.w, dk = (h, k = 0.78) => '#' + new THREE.Color(h).multiplyScalar(k).getHexString();
  const HIP = 0.165, SH = 0.268, boot = '#33251b';
  // legs and boots
  for (const s of [-1, 1]) {
    const x = s * 0.021 * Math.min(1.25, w), a = s * (o.skirt ? 0.2 : 0.55); B(L, tube(0.0185 * Math.min(1.25, w), 0.0135, 0.14, x, 0.1, 0), o.f ? o.skin : o.legs, a, HIP);
    B(L, tube(0.0165, 0.0165, 0.055, x, 0.033, 0), boot, a, HIP); B(L, ball(0.0185, x, 0.012, 0.01, 0.92, 0.65, 1.5, 8), boot, a, HIP);
  }
  // body: hips, waist, chest, shoulders
  const flat = g => g.scale(w, 1, 0.68 * (0.55 + 0.45 * w));
  B(L, flat(lathe([[0.001, 0.15], [0.036, 0.152], [0.041, 0.17], [o.f ? 0.031 : 0.037, 0.2], [0.042, 0.236], [0.045, 0.258], [0.036, 0.274], [0.015, 0.283], [0.001, 0.284]])), o.top);
  if (!o.f) B(L, flat(lathe([[0.043, 0.176], [0.047, 0.148], [0.045, 0.142]])), dk(o.top, 0.85)); // the hem of the shirt
  if (o.skirt) { B(L, flat(lathe([[0.034, 0.2], [0.043, 0.17], [0.056, 0.11], [0.066, 0.045], [0.064, 0.042]], 16)), o.skirt); B(L, flat(lathe([[0.0655, 0.054], [0.068, 0.043], [0.064, 0.041]], 16)), dk(o.skirt)); }
  if (o.apron) B(L, flat(lathe([[0.034, 0.25], [0.04, 0.2], [0.048, 0.17], [0.062, 0.1], [0.068, 0.06]], 8, -0.75, 1.5)).scale(1.03, 1, 1.05), o.apron);
  if (o.vest) for (const s of [-1, 1]) B(L, flat(lathe([[0.043, 0.165], [0.039, 0.2], [0.0445, 0.236], [0.047, 0.258], [0.038, 0.275]], 8, s > 0 ? 0.35 : Math.PI + 0.02, Math.PI - 0.37)).scale(1.03, 1, 1.05), o.vest);
  if (o.belt) { B(L, flat(ring(0.0405, 0.0045, 0, 0.182, 0)), '#3a2618'); B(L, new THREE.BoxGeometry(0.013, 0.011, 0.005).translate(0, 0.182, 0.032 * (0.55 + 0.45 * w)), '#c8a15a'); }
  // arms and hands
  for (const s of [-1, 1]) {
    const x = s * (0.046 * w + 0.007), a = -s * 0.42, sl = o.bare ? o.skin : o.top; B(L, ball(0.0165 * Math.sqrt(w), x, SH - 0.008, 0, 1, 1, 1, 8), sl, a, SH);
    B(L, tube(0.0145 * Math.sqrt(w), 0.0115 * Math.sqrt(w), 0.066, x + s * 0.004, 0.226, 0), sl, a, SH); B(L, tube(0.0115 * Math.sqrt(w), 0.0095, 0.05, x + s * 0.006, 0.174, 0.004), o.f || o.bare ? o.skin : dk(o.top, 0.9), a, SH);
    B(L, ball(0.0115, x + s * 0.006, 0.146, 0.006, 0.9, 1.15, 1, 8), o.skin, a, SH);
  }
  // cloak, fur, scarf
  if (o.cloak) B(L, flat(lathe([[0.03, 0.282], [0.05, 0.262], [0.06, 0.2], [0.07, 0.11], [0.074, 0.075]], 12, Math.PI * 0.36, Math.PI * 1.28)).scale(1.04, 1, 1.22), o.cloak);
  if (o.fur) for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283; B(L, ball(0.0165, Math.sin(a) * 0.042 * w, 0.272 + Math.sin(k * 2.3) * 0.003, Math.cos(a) * 0.03, 1, 0.8, 1, 6), k % 2 ? o.fur : dk(o.fur, 0.86)); }
  if (o.scarf) { B(L, ring(0.027, 0.0125, 0, 0.279, 0.002).scale(1.12 * Math.sqrt(w), 1, 0.95), o.scarf); B(L, ring(0.031, 0.009, 0, 0.268, 0.002).scale(1.12 * Math.sqrt(w), 1, 0.95), dk(o.scarf, 0.85)); B(L, new THREE.BoxGeometry(0.016, 0.052, 0.007).rotateX(-0.12).translate(0.014, 0.242, 0.034 * (0.6 + 0.4 * w)), o.scarf); }
  // head
  const Y = 0.325, R = 0.034, h = g => g; B(L, tube(0.0125, 0.0145, 0.03, 0, 0.288, 0), o.skin); B(L, h(ball(R, 0, Y, 0, 0.9 + (w - 1) * 0.3, 1.08, 0.94, 14)), o.skin); B(L, ball(0.0058, 0, Y - 0.004, R * 0.95, 0.8, 1, 1, 6), dk(o.skin, 0.94));
  for (const s of [-1, 1]) { B(L, ball(0.0044, s * 0.0122, Y + 0.004, R * 0.85, 1, 1.25, 0.6, 6), '#1d1512'); B(L, new THREE.BoxGeometry(0.0105, 0.0022, 0.003).rotateZ(s * -0.1).translate(s * 0.0122, Y + 0.0135, R * 0.86), o.style === 'bald' ? '#2a1e18' : dk(o.beardC || o.hair, 0.9)); B(L, ball(0.007, s * R * (0.9 + (w - 1) * 0.3), Y - 0.002, 0, 0.5, 1, 0.8, 6), o.skin); }
  B(L, new THREE.BoxGeometry(0.011, 0.0018, 0.002).translate(0, Y - 0.0165, R * 0.83), dk(o.skin, 0.62));
  // hair
  const H = o.hair, top = () => B(L, new THREE.SphereGeometry(R * 1.1, 14, 8, 0, 6.2832, 0, 1.45).scale(0.95, 1.08, 1).rotateX(-0.42).translate(0, Y + 0.002, -0.002), H), blob = (x, y, z, r = 0.011) => B(L, ball(r, x, y, z, 1, 1, 1, 6), H);
  if (o.style && o.style !== 'bald') top();
  if (o.style === 'curly') for (let k = 0; k < 20; k++) { const a = k * 2.4, q = 0.012 + 0.024 * Math.sqrt(k / 20), y = Y + 0.036 - q * q * 22; blob(Math.sin(a) * q * 1.1, y, Math.cos(a) * q - 0.004, 0.0098 + (k % 3) * 0.0014); }
  if (['long', 'flow', 'braids', 'braid'].includes(o.style)) B(L, lathe([[0.034, Y + 0.012], [0.037, Y - 0.02], [o.style === 'flow' ? 0.043 : 0.034, Y - (o.style === 'flow' ? 0.085 : 0.045)], [0.026, Y - (o.style === 'flow' ? 0.1 : 0.052)]], 12, Math.PI * 0.42, Math.PI * 1.16).scale(1, 1, 0.92), H);
  if (o.style === 'braids' || o.style === 'braid') for (const s of o.style === 'braids' ? [-1, 1] : [1]) for (let k = 0; k < 6; k++) blob(s * (0.031 + k * 0.0012), Y - 0.02 - k * 0.0125, 0.006 + k * 0.0028, 0.0092 - k * 0.0007);
  if (o.style === 'bun') blob(0, Y + 0.012, -0.036, 0.017); if (o.style === 'updo') { blob(0, Y - 0.004, -0.034, 0.018); for (let k = 0; k < 7; k++) blob(Math.sin(-1.2 + k * 0.4) * 0.033, Y + 0.018, Math.cos(-1.2 + k * 0.4) * 0.027, 0.0078); }
  if (o.beard) { const b = o.beardC || H, n = o.beard; B(L, ball(0.024, 0, Y - 0.018 - n * 0.0035, 0.0125, 1, 0.62 + n * 0.17, 0.92, 10), b); if (n > 2) B(L, ball(0.017, 0, Y - 0.046, 0.017, 1, 1.35, 0.72, 8), b); if (n > 1) for (const s of [-1, 1]) B(L, ball(0.007, s * 0.0065, Y - 0.0115, R * 0.88, 1.35, 0.6, 0.7, 6), b); }
  if (o.mustache) for (const s of [-1, 1]) B(L, ball(0.0085, s * 0.0085, Y - 0.0115, R * 0.88, 1.5, 0.62, 0.7, 6).rotateZ(0), '#2a201b');
  // hats and headwear
  if (o.hat) { B(L, lathe([[0.001, Y + 0.062], [0.02, Y + 0.058], [0.034, Y + 0.026], [0.08, Y + 0.012], [0.083, Y + 0.008], [0.034, Y + 0.018]], 20), o.hat); B(L, ring(0.0345, 0.0035, 0, Y + 0.028, 0), o.leaves ? '#6c8a3e' : dk(o.hat, 0.62)); if (o.leaves) for (let k = 0; k < 9; k++) B(L, ball(0.0075, Math.sin(k * 0.7) * 0.036, Y + 0.032, Math.cos(k * 0.7) * 0.036, 1.3, 0.5, 1, 6), k % 3 ? '#7d9c48' : '#c9c96a'); }
  if (o.cap) { B(L, new THREE.SphereGeometry(R * 1.16, 14, 8, 0, 6.2832, 0, 1.5).scale(0.96, 1.05, 1).rotateX(-0.3).translate(0, Y + 0.004, -0.002), o.cap); B(L, ball(0.013, 0, Y - 0.004, -0.036, 1, 1.2, 0.7, 6), o.cap); }
  if (o.beret) { B(L, ball(0.043, -0.008, Y + 0.034, -0.004, 1.08, 0.42, 1.05, 14).rotateZ(0), o.beret); B(L, ring(0.032, 0.005, 0, Y + 0.02, 0), dk(o.beret)); top(); }
  if (o.hood) { B(L, new THREE.SphereGeometry(R * 1.36, 16, 12, Math.PI * 0.82, Math.PI * 1.36, 0, 2.5).scale(0.92, 1.12, 1.02).rotateY(0).translate(0, Y + 0.002, -0.003), o.hood); B(L, ring(0.034, 0.011, 0, 0.283, 0), dk(o.hood, 0.88)); B(L, new THREE.SphereGeometry(R * 1.05, 12, 7, 0, 6.2832, 0, 1.3).rotateX(-0.25).translate(0, Y + 0.002, 0), H); if (o.f) for (const s of [-1, 1]) blob(s * 0.027, Y - 0.014, 0.018, 0.0095); }
  if (o.goggles) { B(L, ring(0.0385, 0.003, 0, Y + 0.02, 0, Math.PI / 2 - 0.15), '#3a2a20'); for (const s of [-1, 1]) { B(L, ring(0.0095, 0.0032, s * 0.0115, Y + 0.026, 0.036, 0, 10), '#a87a45'); B(L, ball(0.0085, s * 0.0115, Y + 0.026, 0.0345, 1, 1, 0.4, 8), '#7fa3b8'); } }
  if (o.laurel) { B(L, ring(0.0365, 0.0026, 0, Y + 0.02, 0, Math.PI / 2 - 0.2), '#d9ae4c'); for (let k = 0; k < 11; k++) { const a = -1.9 + k * 0.38; B(L, ball(0.0058, Math.sin(a) * 0.037, Y + 0.024 + Math.cos(a) * 0.007, Math.cos(a) * 0.036, 0.7, 1.4, 0.6, 6), '#e8c263'); } }
  if (o.flower) { for (let k = 0; k < 5; k++) B(L, ball(0.0062, -0.031, Y + 0.018 + Math.sin(k * 1.257) * 0.0085, 0.014 + Math.cos(k * 1.257) * 0.0085, 0.6, 1, 1, 6), o.flower); B(L, ball(0.0042, -0.035, Y + 0.018, 0.014, 1, 1, 1, 6), '#f3d36a'); }
  if (o.glasses) { for (const s of [-1, 1]) B(L, ring(0.0088, 0.0014, s * 0.0122, Y + 0.0035, R * 0.98, 0, 12), '#2b2420'); B(L, new THREE.BoxGeometry(0.007, 0.0016, 0.0016).translate(0, Y + 0.005, R), '#2b2420'); }
  // things they carry, in the hand on the right, so they swing with it
  const hx = 0.046 * w + 0.013, arm = -0.42;
  if (o.staff) B(L, tube(0.0042, 0.005, 0.3, hx + 0.008, 0.155, 0.014, 6), '#7a5a3a', arm * 0.35, 0.02);
  if (o.basket) { const bx = -hx - 0.004; B(L, lathe([[0.001, 0.098], [0.02, 0.099], [0.028, 0.126], [0.0255, 0.126]], 12).translate(bx, 0, 0.012), '#a67c48', 0.42 * 0.6, SH); B(L, ring(0.023, 0.0024, bx, 0.128, 0.012, 0, 12), '#8a6236', 0.42 * 0.6, SH); for (let k = 0; k < 5; k++) B(L, ball(0.0085, bx + Math.sin(k * 1.3) * 0.013, 0.127, 0.012 + Math.cos(k * 1.3) * 0.013, 1, 1, 1, 6), o.flower ? ['#f0a0a0', '#f6e3a0', '#e07a86'][k % 3] : o.leaves ? '#7d9c48' : '#cf9a55', 0.42 * 0.6, SH); }
  if (o.bag) { B(L, new THREE.BoxGeometry(0.02, 0.038, 0.044).translate(-0.045 * w - 0.008, 0.165, -0.004), '#6b4529'); B(L, new THREE.BoxGeometry(0.022, 0.016, 0.046).translate(-0.045 * w - 0.008, 0.177, -0.004), '#83583a'); B(L, new THREE.BoxGeometry(0.007, 0.125, 0.004).rotateZ(-0.62).translate(0, 0.225, 0.0325 * (0.6 + 0.4 * w)), '#5a3a24'); }
  if (o.book) { B(L, new THREE.BoxGeometry(0.03, 0.038, 0.011).translate(-hx + 0.004, 0.158, 0.02), '#7c2f2c', 0.2, SH); B(L, new THREE.BoxGeometry(0.027, 0.034, 0.0085).translate(-hx + 0.006, 0.158, 0.02), '#efe6cf', 0.2, SH); }
  if (o.lamp) B(L, ring(0.007, 0.0016, hx + 0.002, 0.143, 0.012, 0, 8), '#3a2a20', arm, SH);
  const g = mergeGeometries(L); g.scale(o.s, o.s, o.s); const l = g.attributes.limb; for (let i = 0; i < l.count; i++) l.setY(i, l.getY(i) * o.s); g.computeBoundingSphere(); return (cache[id] = g);
}

// Legs and arms follow the ground covered: the stride comes from where the person stands, so feet never slide.
const swing = amp => sh => {
  sh.uniforms.uAmp = { value: amp };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 limb; uniform float uAmp;\nvec3 folkTurn(vec3 p, float py){ float a = limb.x * uAmp * sin((modelMatrix[3].x + modelMatrix[3].z) * 17.0); float c = cos(a), s = sin(a); p.y -= py; return vec3(p.x, p.y * c - p.z * s + py, p.y * s + p.z * c); }')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = folkTurn(objectNormal, 0.0);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = folkTurn(transformed, limb.y);');
};
const make = amp => enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }), { key: 'folk', rim: 0.35, sss: 0.12, sssColor: '#ffb08a', snow: 0, patch: swing(amp) });
const walking = make(1), standing = make(0);
export const lampsOn = on => { for (const l of lamps) l.visible = on; };
const lamps = new Set();
export const villagerLamp = new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb050', emissiveIntensity: 0 });
const lampGeo = new THREE.SphereGeometry(0.013, 8, 6);

export function makeVillager(id) {
  const m = new THREE.Mesh(body(id), walking), o = FOLK[id].look; m.castShadow = true; m.receiveShadow = true; m.userData.person = id;
  if (o.lamp || id % 3 === 0) { const l = new THREE.Mesh(lampGeo, villagerLamp); l.visible = false; lamps.add(l); l.position.set((0.046 * (o.w || 1) + 0.015) * (o.s || 1), 0.128 * (o.s || 1), 0.014); m.add(l); }
  return m;
}
export const standStill = (m, on) => { m.material = on ? standing : walking; };

// ---------- what they say ----------
export function say(id, c) { // c: what the town is like right now
  const p = FOLK[id], pick = a => a[Math.floor(Math.random() * a.length)], needs = [], mood = [];
  if (c.food < c.people * 0.4) needs.push('The food stores are getting low. Could we have another farm?');
  if (!c.has('school') && (p.look.s < 0.8 || c.people > 25)) needs.push(p.look.s < 0.8 ? 'I wish we had a school. My friends could all go!' : 'The children need a school.');
  if (!c.has('hospital') && c.people > 40) needs.push('If someone falls ill, where do we go? We need a hospital.');
  if (!c.has('store') && !c.has('shop')) needs.push('A shop would be nice. I walk a long way for thread.');
  if (c.people >= c.cap && c.people > 12) needs.push('Every house is full. My cousin wants to move here!');
  if (c.harmony > 75) mood.push('This is a beautiful place to live. Thank you for that.'); else if (c.harmony < 35) mood.push('A few more trees and ponds would make these streets kinder.');
  if (c.night) mood.push('The stars are bright over the water tonight.'); if (c.rain) mood.push('Rain again. The fields are happy, my shoes are not.'); if (c.snow) mood.push('Snow on the roofs! The whole town went quiet.');
  if (needs.length && Math.random() < 0.55) return pick(needs); if (mood.length && Math.random() < 0.35) return pick(mood); return pick(p.lines);
}
