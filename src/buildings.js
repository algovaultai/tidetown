// Every building is made in code, so the game ships with no model files.
// The style: a calm Japanese village in cherry blossom season.
import { LIB, LIB_TYPES, LIB_REACH } from './library.js';
import { villagerLamp } from './folk.js';
import { theme } from './themes.js';
import { PASS_BUILD, beamMat } from './passbuild.js';
import { spruce } from './neighbours.js';
import { palm } from './arch.js';
import { leafTree, leafBamboo, RED } from './leaves.js';
import * as THREE from 'three';
import { rng, TILE, waterNormals } from './world.js';
import { pbr } from './textures.js';
import { std, enhance, look } from './look.js';
import { M, glowMats, setGlow, roof, box, cyl, grammarBuilding, stoneLantern, chochin, torii } from './temple.js';
import { makeSakura } from './sakura.js';
import { makePond } from './pond.js';
import { bake, makeHome, setWindows, headLight, tailLight, car, tierOf, TIER_NAME, STYLES, mat, at } from './arch.js';
import { civic, streetTile, railTile, draped } from './civic.js';
export { STYLES, TIER_NAME, tierOf, car };

// size: [min w, min d, max w, max d] in tiles for buildings you drag to size. fix: [w, d] for set sizes.
// lvl: town level that opens it. up: running cost per hour. serve: how many road tiles its service reaches.
export const TYPES = {
  road:      { name: 'Path',       icon: '🪨', cost: 30,    color: '#a8a296', on: 'land', line: true, tip: 'Stone path. Drag to draw.' },
  street:    { name: 'Street',     icon: '🛣️', cost: 60,    color: '#6b7078', on: 'land', line: true, lvl: 2, tip: 'Paved street with lamps. Cars and vans go twice as fast here.' },
  rail:      { name: 'Railway',    icon: '🛤️', cost: 120,   color: '#8a6f5a', on: 'land', line: true, lvl: 5, tip: 'Drag to lay track. It can cross roads. Join two stations to run trains.' },
  house:     { name: 'Home',       icon: '🏠', cost: 500,   color: '#e8c9a0', on: 'land', road: true, size: [1, 1, 4, 4], styled: true, home: true, tip: 'Drag to size it: cottage, house, villa, mansion or grand estate.' },
  tower:     { name: 'Penthouse tower', icon: '🏙️', cost: 1500, stone: 10, color: '#9fc0d8', on: 'land', road: true, size: [1, 1, 3, 3], styled: true, floors: [4, 24], home: true, lvl: 4, tip: 'Drag for the plot, use the slider for floors. A penthouse sits on top.' },
  apartment: { name: 'Inn',     icon: '🏯', cost: 2200,  stone: 40, color: '#c9a27a', on: 'land', road: true, people: 20, lvl: 3, home: true, tip: 'Inn for 20 people. Needs a road or path.' },
  shop:      { name: 'Tea house',  icon: '🍵', cost: 1200,  color: '#e26d5a', on: 'land', road: true, jobs: 8, joy: 2, shop: true, tip: '8 jobs. Earns more when it gets deliveries.' },
  store:     { name: 'Shops',      icon: '🛍️', cost: 1400,  color: '#f0a54a', on: 'land', road: true, size: [1, 1, 4, 2], styled: true, jobs: 9, shop: true, lvl: 2, tip: 'Drag for a longer shopping street. Earns more when it gets deliveries.' },
  office:    { name: 'Market',     icon: '🏮', cost: 3600,  stone: 30, color: '#f0a54a', on: 'land', road: true, jobs: 24, shop: true, lvl: 3, tip: '24 jobs. Busy and bright at night.' },
  offices:   { name: 'Offices',    icon: '🏢', cost: 2600,  stone: 15, color: '#8fb6e8', on: 'land', road: true, size: [1, 1, 3, 3], floors: [3, 18], jobs: 5, lvl: 5, tip: 'Glass office block. Drag for the plot, slider for floors.' },
  school:    { name: 'School',     icon: '🏫', cost: 4000,  color: '#e0b06a', on: 'land', road: true, fix: [3, 2], jobs: 10, up: 30, serve: 22, lvl: 2, tip: 'Serves homes along the roads around it.' },
  police:    { name: 'Police',     icon: '🚓', cost: 3500,  color: '#6a90d0', on: 'land', road: true, fix: [2, 1], jobs: 8, up: 28, serve: 28, lvl: 3, tip: 'Patrols the roads around it.' },
  fire:      { name: 'Fire station', icon: '🚒', cost: 3500, color: '#d8604a', on: 'land', road: true, fix: [2, 1], jobs: 8, up: 28, serve: 28, lvl: 3, tip: 'Keeps homes along its roads safe.' },
  hospital:  { name: 'Hospital',   icon: '🏥', cost: 9000,  stone: 60, color: '#cfe4ea', on: 'land', road: true, fix: [3, 2], jobs: 26, up: 70, serve: 40, lvl: 4, tip: 'Ambulances reach homes a long way along the roads.' },
  post:      { name: 'Post office', icon: '📮', cost: 1800, color: '#d8604a', on: 'land', road: true, fix: [2, 1], jobs: 6, up: 14, serve: 36, lvl: 2, tip: 'Post vans drive to homes one by one and bring the mail.' },
  depot:     { name: 'Delivery depot', icon: '📦', cost: 3200, stone: 20, color: '#e8b23a', on: 'land', road: true, fix: [2, 2], joy: -1, jobs: 12, up: 20, serve: 60, lvl: 3, tip: 'Vans keep shops stocked. It also buys food in when the town runs short.' },
  station:   { name: 'Railway station', icon: '🚉', cost: 7000, stone: 80, color: '#b8745a', on: 'land', road: true, fix: [3, 1], jobs: 14, up: 30, lvl: 5, tip: 'Put it beside railway track. Trains run between joined stations and bring visitors.' },
  airport:   { name: 'Airport',    icon: '✈️', cost: 30000, stone: 300, color: '#a8c4d8', on: 'land', road: true, fix: [8, 4], joy: -4, jobs: 60, up: 140, lvl: 7, tip: 'Planes land and take off, bringing visitors and goods. Needs a large plot.' },
  park:      { name: 'Garden',     icon: '🪴', cost: 350,   color: '#8fb86a', on: 'land', joy: 3, tip: 'Moss, rocks and raked gravel. Adds harmony.' },
  tree:      { name: 'Sakura',     icon: '🌸', cost: 80,    color: '#ffb7cb', on: 'land', paint: true, joy: 2, tip: 'A cherry tree. It grows in, then blooms.' },
  pond:      { name: 'Koi pond',   icon: '🐟', cost: 900,   stone: 20, color: '#5fb0c0', on: 'land', joy: 4, lvl: 2, tip: 'Clear water with koi. Lots of harmony.' },
  torii:     { name: 'Torii',      icon: '⛩️', cost: 600,   color: '#d9472a', on: 'land', joy: 2, tip: 'A gate. Looks lovely beside a path.' },
  temple:    { name: 'Temple',     icon: '🛕', cost: 6000,  stone: 250, color: '#c0392b', on: 'land', joy: 8, lvl: 4, tip: 'A great hall. Harmony for the whole area.' },
  farm:      { name: 'Field',      icon: '🥬', cost: 250,   color: '#8aa040', on: 'land', jobs: 3, farm: 24, tip: 'Vegetables grow in stages and are harvested for food. They rest in winter.' },
  paddy:     { name: 'Rice paddy', icon: '🌾', cost: 450,   color: '#b8c46a', on: 'land', jobs: 4, farm: 50, water: true, lvl: 2, tip: 'Flooded rice field. Needs water within 2 tiles: sea, pond, stream or spring.' },
  mine:      { name: 'Mine',       icon: '⛏️', cost: 1100,  color: '#9a948a', on: 'hill', jobs: 8, joy: -2, mine: true, tip: 'Digs stone out of a hillside. Build it on a steep slope.' },
  spring:    { name: 'Spring',     icon: '💧', cost: 200,   color: '#5fb0d0', on: 'any', tip: 'Fresh water bubbles up here and flows downhill.' },
  raise:     { name: 'Raise',      icon: '⛰️', cost: 4,     color: '#b49a72', terra: 'raise', tip: 'Drag to raise the land. Builds hills and mountains.' },
  lower:     { name: 'Lower',      icon: '🕳️', cost: 4,     color: '#8a7a62', terra: 'lower', tip: 'Drag to dig. Below sea level near the coast, the sea flows in.' },
  level:     { name: 'Level',      icon: '📏', cost: 3,     color: '#a8a090', terra: 'level', tip: 'Drag to flatten land to the height where you started.' },
  smooth:    { name: 'Smooth',     icon: '〰️', cost: 2,     color: '#9fb08a', terra: 'smooth', tip: 'Drag to soften slopes and bumps.' },
  pier:      { name: 'Dock',       icon: '⚓', cost: 300,   color: '#c49a6c', on: 'water', paint: true, joy: 1, tip: 'Wooden dock over shallow water by the coast.' },
  bulldoze:  { name: 'Remove',     icon: '🧹', cost: 0,     color: '#ff8a7a', paint: true, tip: 'Remove a building. Drag to clear.' },
  lighthouse: { name: 'Lighthouse', icon: '🗼', cost: 12000, color: '#ffd27a', on: 'land', locked: true, stone: 80, fix: [2, 2], joy: 4, tip: 'Its beam sweeps over the sea all night.' },
  castle: { name: 'Castle', icon: '🏰', cost: 45000, color: '#ffd27a', on: 'land', locked: true, stone: 400, fix: [4, 4], joy: 12, jobs: 20, tip: 'Walls, towers and a great hall. The crown of any town.' },
  wheel: { name: 'Ferris wheel', icon: '🎡', cost: 18000, color: '#ffd27a', on: 'land', locked: true, fix: [3, 2], joy: 8, jobs: 12, tip: 'Turns slowly with lights on every spoke.' },
  windmill: { name: 'Windmill', icon: '🌾', cost: 6000, color: '#ffd27a', on: 'land', locked: true, fix: [2, 2], joy: 3, jobs: 5, tip: 'Sails that turn in the wind and grind the harvest.' },
  balloon: { name: 'Hot air balloon', icon: '🎈', cost: 7000, color: '#ffd27a', on: 'land', locked: true, fix: [2, 2], joy: 5, jobs: 3, tip: 'Rises and sinks above the roofs all day.' },
  clock: { name: 'Clock tower', icon: '🕰️', cost: 8000, color: '#ffd27a', on: 'land', locked: true, stone: 40, joy: 4, tip: 'It shows the real time of your island.' },
  fountain: { name: 'Grand fountain', icon: '⛲', cost: 5000, color: '#ffd27a', on: 'land', locked: true, stone: 30, fix: [2, 2], joy: 5, tip: 'Twelve arcs of water in the middle of town.' },
  bath: { name: 'Hot spring bath', icon: '♨️', cost: 5500, color: '#ffd27a', on: 'land', locked: true, fix: [2, 2], joy: 6, jobs: 6, tip: 'A steaming pool with a bath house.' },
  glasshouse: { name: 'Glasshouse', icon: '🌿', cost: 4800, color: '#ffd27a', on: 'land', locked: true, fix: [2, 2], joy: 2, jobs: 6, farm: 70, tip: 'Grows food all year, even in the snow.' },
  forge: { name: 'Forge', icon: '🔥', cost: 5200, color: '#ffd27a', on: 'land', locked: true, stone: 40, fix: [2, 2], jobs: 18, joy: 1, tip: 'Fire, steel and 18 jobs.' },
  treehouse: { name: 'Tree house', icon: '🌳', cost: 2200, color: '#ffd27a', on: 'land', locked: true, home: true, people: 6, joy: 2, tip: 'A home for 6 in the branches. It needs no road.' },
  stilt: { name: 'Stilt house', icon: '🛖', cost: 2000, color: '#ffd27a', on: 'water', locked: true, home: true, people: 6, tip: 'A home for 6 over the water. Build it in the shallows by the coast.' },
  floating: { name: 'Floating market', icon: '🛶', cost: 2600, color: '#ffd27a', on: 'water', locked: true, jobs: 10, joy: 2, tip: 'Three boats full of fruit, with 10 jobs.' },
  pagoda:    { name: 'Pagoda',     icon: '🗼', cost: 9000,  color: '#ffd27a', on: 'land', joy: 6, locked: true, tip: 'Five storeys tall.' },
  pavilion:  { name: 'Gold hall',  icon: '✨', cost: 14000, color: '#ffd27a', on: 'land', joy: 8, locked: true, tip: 'A golden hall that shines at sunset.' },
  ...LIB_TYPES,
};
// What a building of a given size costs and holds.
export function specOf(type, w = 1, d = 1, floors = 0, lv = 1) {
  const T = TYPES[type], a = T.size ? w * d : 1, f = T.floors ? floors || T.floors[0] : 1, up = 1 + (lv - 1) * 0.3;
  const cost = Math.round(T.floors ? T.cost * a * (0.4 + f * 0.15) : T.cost * a * (T.home && a > 4 ? 1.35 : 1));
  const people = type === 'house' ? Math.round(4 * Math.pow(a, 0.75) * up) : type === 'tower' ? Math.round(a * f * 2.4 * up) : Math.round((T.people || 0) * up);
  return { cost, stone: Math.round((T.stone || 0) * a * (T.floors ? f / 6 : 1)), people, jobs: Math.round((T.jobs || 0) * a * (T.floors ? f * 0.55 : 1)), tax: type === 'house' && a > 2 ? 1 + a * 0.16 : type === 'tower' ? 1.4 : 1, area: a };
}
// how far a building spreads harmony, in tiles
export const REACH = { tree: 1, park: 2, pond: 2, torii: 1, temple: 3, shop: 1, lighthouse: 3, castle: 3, wheel: 3, windmill: 2, balloon: 3, clock: 3, fountain: 3, bath: 3, glasshouse: 1, forge: 1, treehouse: 1, floating: 2, pagoda: 3, pavilion: 3, mine: 2, depot: 2, airport: 3, ...LIB_REACH };

// ---- lights at night ----
// Light pools: soft warm light on the ground around lanterns. Contact shadows: soft dark patches under things.
export const poolMat = new THREE.ShaderMaterial({
  uniforms: { uNight: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform float uNight; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.2); gl_FragColor = vec4(vec3(1.0, 0.62, 0.3) * a * uNight * 0.75, 1.0); }',
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
});
const aoMat = new THREE.ShaderMaterial({
  name: 'contact',
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'varying vec2 vUv; void main(){ vec2 d = abs(vUv - 0.5) * 2.0; float r = length(max(d - 0.55, 0.0)) / 0.45; float a = (1.0 - smoothstep(0.0, 1.0, r)) * 0.38; gl_FragColor = vec4(0.04, 0.05, 0.03, a); }',
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
});
function pool(r = 0.9, x = 0, z = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), poolMat); m.position.set(x, 0.03, z); m.renderOrder = 2; m.castShadow = false; return m; }
function contact(w, d, x = 0, z = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), aoMat); m.position.set(x, 0.015, z); m.renderOrder = 1; m.castShadow = false; m.receiveShadow = false; return m; }

export const glow = glowMats;
export function setNight(n) { beamMat.uniforms.uOn.value = n * 0.55; setGlow(n); poolMat.uniforms.uNight.value = n; villagerLamp.emissiveIntensity = n * 5; setWindows(n); headLight.emissiveIntensity = 0.2 + n * 4; tailLight.emissiveIntensity = 0.3 + n * 2.5; }

// ---- buildings ----
function frameHouse(g, w, h, d, y = 0) {
  // plaster body with a dark timber frame and shoji panels on the front and back
  g.add(box(w, h, d, M.plaster(), 0, y, 0, 1.5));
  const t = M.timber(), fw = 0.05;
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) g.add(box(fw, h, fw, t, x, y, z));
  for (const z of [-d / 2, d / 2]) { g.add(box(w + 0.02, fw, fw, t, 0, y + h - fw, z)); g.add(box(w + 0.02, fw * 0.8, fw, t, 0, y + h * 0.45, z)); }
  for (const z of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.42), glowMats.shoji);
    sh.position.set(0, y + h * 0.68, z * (d / 2 + 0.006)); if (z < 0) sh.rotation.y = Math.PI; g.add(sh);
  }
}
function apartment(r) {
  // ryokan: two floors, a skirt roof between them, a balcony and lanterns at the door
  const g = new THREE.Group(), w = 1.55, d = 1.3, h1 = 0.62, h2 = 0.55;
  g.add(contact(w + 0.6, d + 0.6));
  g.add(box(w + 0.1, 0.1, d + 0.1, M.stone(), 0, 0, 0, 2));
  frameHouse(g, w, h1, d, 0.1);
  const skirt = roof(w, d, 0.16, { o: 0.2, lift: 0.07, ridge: 1 }); skirt.position.y = 0.1 + h1; g.add(skirt);
  frameHouse(g, w * 0.86, h2, d * 0.86, 0.1 + h1 + 0.06);
  for (let k = -3; k <= 3; k++) g.add(box(0.025, 0.14, 0.025, M.timber(), k * w * 0.12, 0.1 + h1 + 0.1, d * 0.43 + 0.12));
  g.add(box(w * 0.86, 0.025, 0.025, M.timber(), 0, 0.1 + h1 + 0.24, d * 0.43 + 0.12));
  const top = roof(w * 0.86, d * 0.86, 0.46, { o: 0.22, lift: 0.12, ridge: 0.9 }); top.position.y = 0.1 + h1 + 0.06 + h2; g.add(top);
  for (const x of [-0.3, 0.3]) { const c = chochin(0.5); c.position.set(x, 0, d / 2 + 0.2); g.add(c); }
  g.add(pool(1.0, 0, d / 2 + 0.4));
  return g;
}
function shop(r) {
  // tea house: open front with noren curtains, a red bench and a paper umbrella
  const g = new THREE.Group(), w = 1.35, d = 1.0, h = 0.62;
  g.add(contact(w + 0.8, d + 0.8));
  g.add(box(w + 0.08, 0.08, d + 0.08, M.stone(), 0, 0, 0, 2));
  g.add(box(w, h, 0.06, M.plaster(), 0, 0.08, -d / 2 + 0.03, 1.5));
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) g.add(box(0.06, h, d, M.plaster(), x, 0.08, 0, 1.5));
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, h * 0.5), glowMats.shoji); back.position.set(0, 0.08 + h * 0.45, -d / 2 + 0.065); g.add(back);
  for (const x of [-w / 2, w / 2]) g.add(box(0.05, h, 0.05, M.timber(), x, 0.08, d / 2));
  const indigo = std('noren', { color: '#2c3e6b', roughness: 0.95, side: THREE.DoubleSide }, { sss: 0.3, sssColor: '#6b86c9' });
  for (let k = 0; k < 4; k++) { const n = new THREE.Mesh(new THREE.PlaneGeometry(w / 4 - 0.02, 0.22), indigo); n.position.set(-w / 2 + (w / 4) * (k + 0.5), 0.08 + h - 0.12, d / 2 + 0.01); g.add(n); }
  const rf = roof(w, d, 0.36, { o: 0.24, lift: 0.1, ridge: 0.8 }); rf.position.y = 0.08 + h; g.add(rf);
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) { const c = chochin(0.52); c.position.set(x, 0, d / 2 + 0.16); g.add(c); }
  // bench with red felt, and a wagasa umbrella
  const felt = std('felt', { color: '#b8322a', roughness: 1 });
  g.add(box(0.6, 0.12, 0.22, M.wood(), 0.25, 0, d / 2 + 0.42), box(0.62, 0.015, 0.24, felt, 0.25, 0.12, d / 2 + 0.42));
  g.add(cyl(0.012, 0.012, 0.75, M.timber(), -0.35, 0, d / 2 + 0.45, 6));
  const umb = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.16, 16, 1, true), enhance(new THREE.MeshStandardMaterial({ color: '#c8352b', roughness: 0.8, side: THREE.DoubleSide }), { key: 'wagasa', sss: 0.8, sssColor: '#ff7a5a' }));
  umb.position.set(-0.35, 0.8, d / 2 + 0.45); umb.castShadow = true; g.add(umb);
  g.add(pool(1.1, 0, d / 2 + 0.3));
  return g;
}
function office(r) {
  // market: a long open hall with stalls of goods and strings of lanterns
  const g = new THREE.Group(), w = 1.75, d = 1.35, h = 0.6;
  g.add(contact(w + 0.5, d + 0.5));
  g.add(box(w, 0.06, d, M.stone(), 0, 0, 0, 2));
  for (const x of [-w / 2, 0, w / 2]) for (const z of [-d / 2, d / 2]) g.add(box(0.06, h, 0.06, M.timber(), x, 0.06, z));
  const rf = roof(w, d, 0.4, { o: 0.22, lift: 0.12, ridge: 0.95 }); rf.position.y = 0.06 + h; g.add(rf);
  const goods = ['#e0a33a', '#c9543c', '#6f9a3a', '#e9d8b0', '#8a5a9c', '#d97a30'];
  for (let k = 0; k < 3; k++) {
    const x = -0.55 + k * 0.55;
    g.add(box(0.42, 0.2, 0.4, M.wood(), x, 0.06, 0.05));
    for (let c = 0; c < 4; c++) g.add(box(0.09, 0.06, 0.09, std('goods' + ((k * 4 + c) % 6), { color: goods[(k * 4 + c) % 6], roughness: 0.8 }), x - 0.14 + (c % 2) * 0.2, 0.26, -0.05 + Math.floor(c / 2) * 0.18));
  }
  for (let k = 0; k < 5; k++) { const c = chochin(0.6); c.position.set(-w / 2 + 0.15 + k * (w - 0.3) / 4, 0, d / 2 + 0.05); c.scale.setScalar(0.8); g.add(c); }
  g.add(pool(1.3, 0, d / 2));
  return g;
}
function pine(r, s = 1) {
  const g = new THREE.Group(), leaf = std('pine', { color: '#2f5a32', roughness: 0.9, flatShading: true }, { sss: 0.2, sssColor: '#7fbf6a' });
  g.add(cyl(0.025 * s, 0.04 * s, 0.35 * s, std('pinebark', { ...pbr('bark', 1), color: '#c9b3a0' }), 0, 0, 0, 6));
  for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s * (1 - k * 0.2), 7, 5), leaf); c.scale.y = 0.45; c.position.set((r() - 0.5) * 0.12 * s, (0.3 + k * 0.14) * s, (r() - 0.5) * 0.12 * s); c.castShadow = true; g.add(c); }
  return g;
}
function park(r) {
  // zen garden: moss, raked gravel, rocks, a lantern and a little pine or maple
  const g = new THREE.Group(), S = TILE * 0.96;
  const moss = new THREE.Mesh(new THREE.BoxGeometry(S, 0.05, S), std('mossBed', { ...pbr('moss', 2), color: '#ffffff' })); moss.position.y = 0.025; moss.receiveShadow = true; g.add(moss);
  const grav = new THREE.Mesh(new THREE.BoxGeometry(S * 0.6, 0.055, S * 0.55), std('gravelBed', { ...pbr('gravel', 1), color: '#ffffff' })); grav.position.set(0.15, 0.028, 0.1); grav.receiveShadow = true; g.add(grav);
  for (let k = 0; k < 3; k++) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1 + r() * 0.08, 1), M.stone());
    rock.position.set(0.15 + (r() - 0.5) * 0.6, 0.08, 0.1 + (r() - 0.5) * 0.5); rock.scale.set(1.2, 0.8 + r() * 0.5, 1); rock.rotation.set(r(), r() * 6, r()); rock.castShadow = rock.receiveShadow = true; g.add(rock);
  }
  const l = stoneLantern(0.9); l.position.set(-0.65, 0.05, -0.6); g.add(l, pool(0.7, -0.65, -0.6));
  if (r() > 0.5) { const p = pine(r, 1.1); p.position.set(-0.6, 0.05, 0.55); g.add(p); }
  else { const m = maple(r); m.position.set(-0.6, 0.05, 0.55); g.add(m); }
  return g;
}
export const mapleMat = std('maple', { color: '#c0392b', roughness: 0.8, flatShading: true }, { sss: 0.9, sssColor: '#ff6a3a' });
function maple(r) {
  const g = new THREE.Group(), leaf = mapleMat;
  g.add(cyl(0.02, 0.035, 0.4, M.timber(), 0, 0, 0, 6));
  for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), leaf); c.position.set((r() - 0.5) * 0.25, 0.42 + r() * 0.12, (r() - 0.5) * 0.25); c.castShadow = true; g.add(c); }
  return g;
}
function sakura(r, variant) {
  const g = new THREE.Group();
  g.add(contact(1.9, 1.9));
  const t = makeSakura(variant, false); t.rotation.y = r() * 6.28; t.scale.setScalar(0.9 + r() * 0.25); g.add(t);
  g.userData.sakura = t;
  return g;
}
let pondNormals = null;
function pond(r, variant) { pondNormals ??= waterNormals(); return makePond(variant, pondNormals); }
function gate() { const g = torii(); g.add(contact(1.6, 0.5)); return g; }
function temple() { const g = grammarBuilding('temple'); g.add(contact(2, 2)); for (const x of [-0.85, 0.85]) { const l = stoneLantern(1); l.position.set(x, 0, 0.85); g.add(l, pool(0.8, x, 0.85)); } return g; }
function pier(r) {
  const g = new THREE.Group(), wood = std('dock', { ...pbr('wood', 1), color: '#ffffff' });
  g.add(box(TILE * 0.98, 0.1, TILE * 0.98, wood, 0, 0.5, 0, 1));
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.add(cyl(0.06, 0.06, 2.6, M.timber(), x, -2.0, z, 8));
  if (r() > 0.6) { const l = stoneLantern(0.7); l.position.set(0.7, 0.6, 0.7); g.add(l); }
  return g;
}

// ---- farming and mining ----
const soilMat = std('soil', { ...pbr('soil', 1), color: '#ffffff' }, { rim: 0.1 });
const cropMat = enhance(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, flatShading: true }), { key: 'crop', sss: 0.5, sssColor: '#a8e070' });
const cropGeo = new THREE.IcosahedronGeometry(0.07, 0); cropGeo.scale(1, 0.75, 1); cropGeo.translate(0, 0.05, 0);
const riceGeo = new THREE.ConeGeometry(0.035, 0.26, 4, 1, true); riceGeo.translate(0, 0.13, 0);
const young = new THREE.Color('#7fbf4a'), ripeVeg = new THREE.Color('#5a9a32'), ripeRice = new THREE.Color('#d9b84a');
function crops(geo, rows, spacing, y, kind) {
  const im = new THREE.InstancedMesh(geo, cropMat, rows * rows), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  im.castShadow = true; im.receiveShadow = true;
  const jitter = Array.from({ length: rows * rows }, () => [Math.random() - 0.5, Math.random() * 6.28, 0.8 + Math.random() * 0.4]);
  im.userData.setGrowth = g => {
    for (let a = 0; a < rows; a++) for (let b = 0; b < rows; b++) {
      const k = a * rows + b, [jx, rot, sc] = jitter[k];
      p.set((a - (rows - 1) / 2) * spacing + jx * 0.04, y, (b - (rows - 1) / 2) * spacing);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      const size = g <= 0 ? 0.0001 : (0.15 + g * 0.85) * sc;
      s.set(size, kind === 'rice' ? size * (0.7 + g * 0.5) : size, size);
      m.compose(p, q, s); im.setMatrixAt(k, m);
      im.setColorAt(k, c.copy(young).lerp(kind === 'rice' ? ripeRice : ripeVeg, Math.max(0, g - 0.45) / 0.55));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };
  im.userData.setGrowth(0.3);
  return im;
}
function farm(r) {
  const g = new THREE.Group(), S = TILE * 0.94;
  const bed = new THREE.Mesh(new THREE.BoxGeometry(S, 0.06, S), soilMat); bed.position.y = 0.03; bed.receiveShadow = true; g.add(bed);
  const plants = crops(cropGeo, 7, 0.25, 0.06, 'veg'); g.add(plants);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.add(box(0.025, 0.14, 0.025, M.timber(), Math.cos(a) > 0 ? S / 2 : -S / 2, 0, Math.sin(a) * S / 2)); }
  if (r() > 0.5) { // a scarecrow
    const s = new THREE.Group(); s.add(cyl(0.012, 0.012, 0.5, M.timber(), 0, 0, 0, 5), box(0.3, 0.02, 0.02, M.timber(), 0, 0.36, 0));
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.05, 10), std('straw', { color: '#d8b86a', roughness: 1 })); hat.position.y = 0.52; s.add(hat);
    s.position.set(S / 2 - 0.15, 0, -S / 2 + 0.15); g.add(s);
  }
  g.userData.crops = plants;
  return g;
}
function paddy(r) {
  const g = new THREE.Group(), S = TILE * 0.94;
  const mud = new THREE.Mesh(new THREE.BoxGeometry(S, 0.04, S), std('mud', { color: '#4a3a28', roughness: 1 })); mud.position.y = 0.02; g.add(mud);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(S - 0.1, S - 0.1).rotateX(-Math.PI / 2), enhance(new THREE.MeshStandardMaterial({ color: '#5a7468', roughness: 0.04, metalness: 0.25, envMapIntensity: 1.3 }), { key: 'paddywater', rim: 0.6, snow: 0.4 }));
  water.position.y = 0.075; water.receiveShadow = true; g.add(water);
  for (const [x, z, w, d] of [[0, -S / 2, S, 0.1], [0, S / 2, S, 0.1], [-S / 2, 0, 0.1, S], [S / 2, 0, 0.1, S]]) { const bund = box(w, 0.11, d, soilMat, x, 0, z, 2); g.add(bund); }
  const plants = crops(riceGeo, 8, 0.21, 0.06, 'rice'); g.add(plants);
  g.userData.crops = plants;
  return g;
}
function mine(r) {
  const g = new THREE.Group(), st = M.stone();
  const face = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), st); face.scale.set(1.2, 0.85, 0.9); face.position.set(0, 0.35, -0.45); face.castShadow = face.receiveShadow = true; g.add(face);
  const t = M.timber();
  for (const x of [-0.28, 0.28]) g.add(box(0.07, 0.62, 0.07, t, x, 0, 0.32));
  g.add(box(0.72, 0.08, 0.1, t, 0, 0.6, 0.32));
  g.add(box(0.48, 0.55, 0.06, std('dark', { color: '#0b0a09', roughness: 1 }, { snow: 0 }), 0, 0, 0.27));
  for (const x of [-0.1, 0.1]) g.add(box(0.02, 0.02, 1.0, std('rail', { color: '#5a5550', metalness: 0.8, roughness: 0.4 }), x, 0.02, 0.75));
  for (let k = 0; k < 5; k++) g.add(box(0.3, 0.02, 0.05, t, 0, 0, 0.35 + k * 0.2));
  const cart = new THREE.Group(); cart.add(box(0.26, 0.14, 0.34, M.wood(), 0, 0.06, 0));
  for (let k = 0; k < 5; k++) { const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.05, 0), st); rock.position.set((r() - 0.5) * 0.15, 0.22, (r() - 0.5) * 0.2); cart.add(rock); }
  cart.position.set(0, 0.02, 0.95); g.add(cart);
  for (let k = 0; k < 7; k++) { const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07 + r() * 0.06, 0), st); rock.position.set(0.55 + (r() - 0.5) * 0.3, 0.05, 0.75 + (r() - 0.5) * 0.3); rock.castShadow = true; g.add(rock); }
  // the headframe: a timber hoist with a winding wheel, so a mine reads as a mine from far away
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const leg = box(0.05, 1.5, 0.05, t, x * 0.2, 0.35, -0.35 + z * 0.2); leg.rotation.x = -z * 0.1; leg.rotation.z = x * 0.1; g.add(leg); }
  for (const y of [0.75, 1.15, 1.55]) g.add(box(0.42, 0.04, 0.42, t, 0, y, -0.35));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 18), mat.metal('#6a4a38')); wheel.position.set(0, 1.86, -0.35); wheel.rotation.y = Math.PI / 2; wheel.castShadow = true; g.add(wheel, box(0.02, 0.4, 0.02, mat.metal('#6a4a38'), 0, 1.66, -0.35, 0), box(0.02, 0.02, 0.4, mat.metal('#6a4a38'), 0, 1.85, -0.35, 0));
  g.add(box(0.5, 0.36, 0.42, mat.wood('#c9a27a'), -0.62, 0, 0.1, 2)); const sr = box(0.6, 0.03, 0.54, mat.metal('#8a5a44'), -0.62, 0.38, 0.1, 0); sr.rotation.z = 0.12; g.add(sr);
  const l = stoneLantern(0.8); l.position.set(-0.55, 0, 0.75); g.add(l, pool(0.7, -0.55, 0.75));
  return g;
}
function spring(r) {
  const g = new THREE.Group(), st = M.stone();
  for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28; const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + r() * 0.08, 0), st); rock.position.set(Math.cos(a) * 0.38, 0.06, Math.sin(a) * 0.38); rock.scale.y = 0.7; rock.castShadow = rock.receiveShadow = true; g.add(rock); }
  const pool2 = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24).rotateX(-Math.PI / 2), enhance(new THREE.MeshStandardMaterial({ color: '#3f8f9a', roughness: 0.05, metalness: 0.2, emissive: '#0a2a30' }), { key: 'springw', rim: 0.8, snow: 0 }));
  pool2.position.y = 0.08; g.add(pool2);
  return g;
}

// every island plants its own tree
const treeR = v => rng((Number(v) || 0) * 17 + 3), themedTree = (...a) => { const v = a[1]; if (theme.id === 'sakura') return sakura(...a); const r = treeR(v), s = 0.85 + r() * 0.35, g = new THREE.Group(); g.add(theme.id === 'lantern' ? palm(r, 1.55 * s) : theme.id === 'frost' ? spruce(1.15 * s) : theme.id === 'bamboo' ? leafBamboo(r, 0.95 * s) : leafTree(r, RED)); g.rotation.y = r() * 6.28; return bake(g); };
const BUILD = { farm, paddy, mine, spring, apartment, shop, office, park, tree: themedTree, pond, torii: gate, temple, pier, pagoda: () => grammarBuilding('pagoda'), pavilion: () => grammarBuilding('pavilion') };
// spec: { variant, w, d (tiles, as the building sees them: w along its front), style, floors, lv }
export function makeBuilding(type, spec = {}) {
  const { variant = 1, w = 1, d = 1, style = 'japan', floors = 0, lv = 1 } = spec, r = rng(variant * 9973 + 17), W = w * TILE - 0.12, D = d * TILE - 0.12;
  if (type === 'house') return bake(makeHome({ style, W, D, area: w * d, r, lv }));
  if (PASS_BUILD[type]) { const g = PASS_BUILD[type](r), { tick, steam } = g.userData; bake(g); g.userData.tick = tick; g.userData.steam = steam; return g; }
  if (civic[type] || LIB[type]) { const g = (civic[type] || LIB[type])({ W, D, w, d, r, style, floors: floors || TYPES[type].floors?.[0] || 1, lv }), { tick, steam } = g.userData; bake(g); g.userData.tick = tick; g.userData.steam = steam; return g; }
  const g = BUILD[type](r, variant);
  if (['shop', 'apartment', 'office', 'park', 'torii', 'temple', 'mine', 'spring', 'pagoda', 'pavilion'].includes(type)) bake(g);
  return g;
}
export { stoneLantern, bake };

// ---- roads, streets and rails: they follow the slope of the land ----
const gravelMat = std('pathGravel', { ...pbr('gravel', 1), color: '#d9d2c2' }, { rim: 0.1 });
const flagMat = std('pathStone', { ...pbr('stone', 1), color: '#ffffff' }, { rim: 0.15 });
// c: { x, z, y } tile centre, h(x, z) ground height
export function makeRoad(kind, links, variant, c, h, railLinks) {
  const g = new THREE.Group(), s = TILE, D = (x0, x1, z0, z1, lift, m, uv = 0.5) => g.add(draped(c, h, x0, x1, z0, z1, lift, m, uv));
  if (kind === 'street') streetTile(g, D, links, variant, c, h);
  else if (kind === 'road') {
    D(-s / 2, s / 2, -s / 2, s / 2, 0.045, gravelMat); const a = s * 0.3; D(-a, a, -a, a, 0.06, flagMat);
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dz], k) => { if (links[k]) dx ? D(Math.min(dx * a, dx * s / 2), Math.max(dx * a, dx * s / 2), -a, a, 0.06, flagMat) : D(-a, a, Math.min(dz * a, dz * s / 2), Math.max(dz * a, dz * s / 2), 0.06, flagMat); });
    if (variant % 3 === 0) { const l = stoneLantern(1), o = s * 0.42; l.position.set(o, h(c.x + o, c.z + o) - c.y + 0.04, o); g.add(l); const p = pool(0.9, o, o); p.position.y = l.position.y + 0.05; g.add(p); }
  }
  if (kind === 'rail' || railLinks) railTile(g, D, railLinks || links, c, h, kind !== 'rail');
  return bake(g);
}

// ---- boats ----
export function makeBoat(r) {
  // a wooden sampan with a little roof and a lantern at the stern
  const g = new THREE.Group();
  const hullShape = new THREE.Shape(); hullShape.moveTo(0, 1.1); hullShape.quadraticCurveTo(0.42, 0.4, 0.36, -0.9); hullShape.lineTo(-0.36, -0.9); hullShape.quadraticCurveTo(-0.42, 0.4, 0, 1.1);
  const hg = new THREE.ExtrudeGeometry(hullShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }); hg.rotateX(Math.PI / 2); hg.translate(0, 0.2, 0);
  const hull = new THREE.Mesh(hg, std('hull', { ...pbr('wood', 0.6), color: '#c8a07a' })); hull.castShadow = true; g.add(hull);
  const canopy = roof(0.5, 0.7, 0.16, { o: 0.06, lift: 0.04, ridge: 0.2 }); canopy.position.set(0, 0.55, -0.1); g.add(canopy);
  for (const [x, z] of [[-0.22, -0.4], [0.22, -0.4], [-0.22, 0.2], [0.22, 0.2]]) g.add(cyl(0.015, 0.015, 0.36, M.timber(), x, 0.2, z, 5));
  const c = chochin(0.42); c.position.set(0, 0, -0.85); g.add(c);
  return g;
}
