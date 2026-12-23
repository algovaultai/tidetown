// Tidetown: a calm island village builder for the browser.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createWorld, worldToTile, tileToWorld, waterNormals, makeShape, SHAPE, HALF, N, TILE, G } from './world.js';
import { createCity } from './city.js';
import { TYPES, STYLES, TIER_NAME, tierOf, specOf, makeBuilding, setNight, mapleMat } from './buildings.js';
import { LEVELS, progress, reward } from './levels.js';
import { tex } from './textures.js';
import { createHighlighter } from './highlight.js';
import { updateLook, look } from './look.js';
import { warmSakura, createPetals } from './sakura.js';
import { updatePonds, setPondQuality } from './pond.js';
import { createAO, createGodRays, createCinematic } from './post.js';
import { createFlow } from './flow.js';
import { createEnv, SEASONS } from './env.js';
import { createAudio } from './audio.js';
import { createCloud } from './cloud.js';
import { growSave } from './grow.js';
import { FOLK, say, makeVillager, lampsOn } from './folk.js';
import { THEMES, theme, useTheme } from './themes.js';
import { NEWS } from './news.js';
import { createMoods } from './moods.js';
import { createCreatures } from './creatures.js';
import { createWild } from './wild.js';
import { createFx } from './fx.js';
import { thumbnail } from './thumbs.js';
import { createNeighbours } from './neighbours.js';
import { PASS, PERKS, hasPass, previewIslands, tester, testAsFree, setTestAsFree, leaveTester, testFree, setTestFree } from './pass.js';

const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch {} } };
const SLOT_KEY = 'tidetown.' + (store.get('tidetown.active') || 'slot1'), SET_KEY = 'tidetown.settings';
const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- settings ----------
const settings = Object.assign({
  layout: 'builder', invertZoom: false, edgeScroll: false, camSpeed: 1,
  quality: isTouch ? 'balanced' : 'high', tiltShift: true, grain: true,
  season: 'auto', weather: 'auto', sound: true, volume: 0.6, music: true, musicVol: 0.6,
}, (() => { try { return JSON.parse(localStorage.getItem(SET_KEY) || '{}'); } catch { return {}; } })());
const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch {} };

// ---------- renderer, camera ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.quality === 'low' ? 1 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.3, 7000);
camera.position.set(74, 66, 96);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 6; controls.maxDistance = 235;
controls.maxPolarAngle = Math.PI * 0.46; controls.minPolarAngle = 0.12;
controls.screenSpacePanning = false;
controls.zoomSpeed = 1.1;

// ---------- load the island ----------
const params0 = new URLSearchParams(location.search);
let saved = null;
try { saved = JSON.parse(localStorage.getItem(SLOT_KEY) || 'null'); } catch { saved = null; }
let oldSave = false, grown = null;
if (params0.get('test')) saved = null;
const params = new URLSearchParams(location.search);
const decodeHeights = s => { try { const bin = atob(s), a = new Int16Array(bin.length / 2); for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); return Float32Array.from(a, v => v / 400); } catch { return null; } };
// Reshaped land is saved as the difference from the original island: "count of unchanged points, then changed values".
const encodeDiff = (H, H0) => { const out = []; let k = 0; while (k < H.length) { let z = 0; while (k < H.length && Math.abs(H[k] - H0[k]) < 0.002) { z++; k++; } const run = []; while (k < H.length && Math.abs(H[k] - H0[k]) >= 0.002) run.push(Math.round((H[k++] - H0[k - 1]) * 200).toString(36)); out.push(z.toString(36) + (run.length ? ',' + run.join(',') : '')); } return 'd:' + out.join(';'); };
const decodeDiff = (t, H0) => { try { const H = H0.slice(); let k = 0; for (const part of t.slice(2).split(';')) { const [z, ...run] = part.split(','); k += parseInt(z, 36) || 0; for (const v of run) { H[k] = H0[k] + parseInt(v, 36) / 200; k++; } } return H; } catch { return null; } };

if (saved && saved.n === 56) { store.set('tidetown.backup56.' + SLOT_KEY.slice(9), JSON.stringify(saved)); grown = growSave(saved, (t, H0) => (t.startsWith('d:') ? decodeDiff(t, H0) : decodeHeights(t))); saved = grown.data; }
else if (saved && saved.n !== N) { oldSave = true; saved = null; }
const seed = saved?.seed ?? (Number(params0.get('seed')) || Math.floor(Math.random() * 1e9));

useTheme(saved?.theme || (params0.get('test') && params0.get('theme'))); if (theme.tree) Object.assign(TYPES.tree, theme.tree);
if (hasPass) for (const T of Object.values(TYPES)) if (T.locked) T.locked = false; // false (not missing) marks a pass building
warmSakura();
const newShape = () => ({ ...theme.shape, soft: true });
const world = createWorld(renderer, scene, seed, grown ? grown.heights : saved?.heights ? (saved.heights.startsWith('d:') ? H0 => decodeDiff(saved.heights, H0) : decodeHeights(saved.heights)) : null, saved ? saved.shape : newShape());
if (grown) { // settle the ground under every building at the height it stood on
  const list = (saved.tiles || []).filter(t => t[12] !== undefined && !['road', 'street', 'rail'].includes(t[1])), taken = new Set(); for (const [k, , , , w, d] of list) for (let b = 0; b < (d || 1); b++) for (let a = 0; a < (w || 1); a++) taken.add(k + b * N + a);
  for (const t of list) { const p = tileToWorld(t[0] % N, (t[0] / N) | 0); world.flatten(p.x - 1, p.z - 1, p.x - 1 + (t[4] || 1) * TILE, p.z - 1 + (t[5] || 1) * TILE, t[12], (i, j) => taken.has(j * N + i)); }
  world.commitTerrain();
}
let terraformed = !!saved?.heights || !!grown;
let islandName = saved?.name || 'Sakura Isle';
const env = createEnv(scene);
env.st.override.season = settings.season; env.st.override.weather = settings.weather;
const petals = createPetals(scene);
const audio = createAudio();
let ready = false, lanternsDirty = false, natureDirty = true, natureT = 0;
const city = createCity(scene, world, saved, {
  onChange: () => { if (!ready) return; petals.setTrees(city.treeList()); flow.setSprings(city.springList()); lanternsDirty = true; natureDirty = true; },
  onLevel: (l, opens) => levelUp(l, opens),
  onHarvest: (t, food) => { if (Math.random() < 0.35) toast(`Harvest: +${food} food`); hl.ripple(centreOf(t), hl.colors.ok); },
  onUpgrade: t => { hl.ripple(centreOf(t), hl.colors.select, Math.max(t.w, t.d)); toast(`⭐ A ${city.describe(t).name} was upgraded`); },
  onTrip: (kind, v) => { if (kind !== 'goods') toast(kind === 'train' ? `🚉 A train arrived with visitors: +${Math.round(v)}` : `✈️ A plane landed with visitors: +${v}`); },
  onTerrain: () => { if (!ready) return; terraformed = true; natureDirty = true; flow.syncGround(); flow.poke(); },
  onHungry: () => toast('The village is hungry. Build fields or paddies.', 3600),
  season: () => (theme.id === 'frost' ? 2 : env.st.season), // hardy mountain crops grow in the snow
});
const flow = createFlow(scene, world, waterNormals());
city.setFlow(flow);
const near = createNeighbours(scene, world);
const wild = createWild(scene, world, seed), fx = createFx(scene, world, seed), life = createCreatures(scene, world, city, wild, seed, (id, o) => audio.animal(id, Math.hypot(o.x - camera.position.x, o.y - camera.position.y, o.z - camera.position.z))), faces = createMoods(fx.root);
// plants make room for buildings, and chimneys start to smoke, shortly after something changes
function natureStep(dt) {
  if (!natureDirty || (natureT -= dt) > 0) return; natureDirty = false; natureT = 0.4;
  wild.refresh(k => !!city.tiles[k]); const b = new THREE.Box3(); fx.setHomes(city.homes.map(t => { if (t.obj.userData.topY === undefined) { b.setFromObject(t.obj); t.obj.userData.topY = b.max.y - t.obj.position.y; } const p = t.obj.position; return [p.x + ((t.k % 5) - 2) * 0.12, p.y + t.obj.userData.topY - 0.12, p.z + ((t.k % 3) - 1) * 0.12]; }), [...[...city.blds].filter(t => t.obj.userData.steam).map(t => { const p = t.obj.position; return t.type === 'forge' ? [p.x, p.y + 1.7, p.z] : [p.x, p.y + 0.1, p.z + 0.3]; }), ...wild.steam]); life.survey();
}
petals.setTrees(city.treeList());
flow.setSprings(city.springList());
ready = true; terraformed = true;

// ---------- post ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const hideForPasses = [world.water, world.sky, city.carGroup, world.grass.mesh, petals.mesh, world.night.stars, flow.mesh, near.root];
const ao = createAO(scene, camera, hideForPasses);
composer.addPass(ao);
const hl = createHighlighter(scene, camera, composer, hideForPasses);
hl.passes.forEach(p => composer.addPass(p));
const rays = createGodRays(); composer.addPass(rays);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const cine = createCinematic(); composer.addPass(cine); cine.uniforms.uLow.value.set(theme.grade[0]); cine.uniforms.uHigh.value.set(theme.grade[1]);
// Shadows and the sea's mirror image change slowly, so they are redrawn every few frames instead of every frame.
renderer.shadowMap.autoUpdate = false;
let frameN = 0;
{ const mirror = world.water.onBeforeRender, skip = [world.grass.mesh, petals.mesh, fx.root, wild.root, life.root]; let last = -9;
  world.water.onBeforeRender = (r, s, c) => { if (frameN - last < 2) return; last = frameN; const v = skip.map(o => o.visible); skip.forEach(o => (o.visible = false)); mirror(r, s, c); skip.forEach((o, k) => (o.visible = v[k])); }; }
// If the computer cannot keep up, the picture is drawn slightly smaller until it can.
let ratio = 1, slowT = 0, slowN = 0;
const baseRatio = () => Math.min(window.devicePixelRatio, settings.quality === 'high' ? 2 : settings.quality === 'balanced' ? 1.5 : 1);
function setRatio(v) { ratio = v; renderer.setPixelRatio(baseRatio() * v); composer.setPixelRatio(baseRatio() * v); }
function keepSmooth(raw) {
  if (document.hidden || raw > 0.4) return; slowT += raw; slowN++;
  if (slowT < 2.5) return; const ms = (slowT / slowN) * 1000; slowT = slowN = 0;
  if (ms > 23 && ratio > 0.5) setRatio(Math.max(0.5, ratio - 0.15));
}
function applyQuality() {
  const q = settings.quality;
  ao.enabled = q === 'high';
  setPondQuality(q === 'high');
  rays.enabled = q !== 'low';
  world.grass.setDensity(q === 'high' ? 1 : q === 'balanced' ? 0.55 : 0.25);
  world.sun.shadow.mapSize.set(q === 'low' ? 1024 : 2048, q === 'low' ? 1024 : 2048);
  if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; }
  life.setAmount(q === 'high' ? 1 : q === 'balanced' ? 0.75 : 0.4); wild.setAmount(q === 'high' ? 1 : q === 'balanced' ? 0.7 : 0.35); natureDirty = true;
  setRatio(1); renderer.shadowMap.needsUpdate = true;
  composer.setSize(innerWidth, innerHeight);
  cine.uniforms.uBlur.value = settings.tiltShift ? 1 : 0;
  lights.forEach((l, k) => (l.visible = q !== 'low' && k < (q === 'high' ? 8 : 4)));
}

// Real lights for the lanterns nearest the camera, so paths glow warmly at night.
const lights = Array.from({ length: 8 }, () => { const l = new THREE.PointLight('#ffb15e', 0, 5.5, 1.8); scene.add(l); return l; });
let lanternList = city.lanterns(), lightT = 0;
function updateLights(dt, night) {
  lightT -= dt; if (lanternsDirty) { lanternList = city.lanterns(); lanternsDirty = false; lightT = 0; }
  if (lightT > 0) return; lightT = 0.4;
  const t = controls.target;
  const near = lanternList.map(p => [p, p.distanceToSquared(t)]).sort((a, b) => a[1] - b[1]).slice(0, lights.length);
  lights.forEach((l, k) => { if (near[k]) { l.position.copy(near[k][0]); l.intensity = night * 2.2; } else l.intensity = 0; });
}
applyQuality();

const clampPan = () => { const lim = N * TILE * 1.05; controls.target.x = THREE.MathUtils.clamp(controls.target.x, -lim, lim); controls.target.z = THREE.MathUtils.clamp(controls.target.z, -lim, lim); controls.target.y = THREE.MathUtils.lerp(controls.target.y, Math.max(0, world.heightAt(controls.target.x, controls.target.z)) * 0.6, 0.05); };

// ---------- tools ----------
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CATS = {
  build: { name: 'Homes', icon: ico('<path d="M3 11.5 12 4l9 7.500"/><path d="M5.500 9.800V20h13V9.800"/><path d="M10 20v-5.500h4V20"/>'), tools: ['house', 'townhouses', 'farmhouse', 'tower', 'apartment', 'flats', 'studenthall', 'courtyard'] },
  roads: { name: 'Roads', icon: ico('<path d="M8 3 4 21M16 3l4 18"/><path d="M12 4v3M12 10.500v3M12 17v3"/>'), tools: ['road', 'street', 'rail'] },
  work: { name: 'Work', icon: ico('<path d="M4 10v10h16V10"/><path d="M3 10l1.800-6h14.400L21 10a2.600 2.600 0 0 1-4.500 1.200 3 3 0 0 1-4.500 0 3 3 0 0 1-4.500 0A2.600 2.600 0 0 1 3 10z"/><path d="M9.500 20v-4.500h5V20"/>'), tools: ['shop', 'cafe', 'bakery', 'store', 'restaurant', 'office', 'supermarket', 'bank', 'cinema', 'offices', 'hotel', 'mall', 'skyscraper'] },
  farm: { name: 'Farms', icon: ico('<path d="M12 21V9"/><path d="M12 13c-3.500 0-5-2-5-4.500C10 8.500 12 10 12 13zM12 13c3.500 0 5-2 5-4.500C14 8.500 12 10 12 13zM12 8.500c-1.800-1.500-1.800-4 0-5.500 1.800 1.500 1.800 4 0 5.500z"/>'), tools: ['farm', 'paddy', 'barn', 'stable', 'dairy', 'mine', 'warehouse', 'factory', 'recycling', 'solar', 'turbine', 'watertower', 'substation', 'telecom'] },
  city: { name: 'Services', icon: ico('<path d="M12 3l7.500 3v5.500c0 4.600-3.200 7.900-7.500 9.500-4.300-1.600-7.500-4.900-7.500-9.500V6z"/><path d="M12 8.500v6M9 11.500h6"/>'), tools: ['kindergarten', 'school', 'highschool', 'university', 'library', 'clinic', 'hospital', 'kidshospital', 'pharmacy', 'vet', 'policebox', 'police', 'policehq', 'fire', 'rescue', 'post', 'townhall', 'courthouse', 'lab'] },
  fun: { name: 'Leisure', icon: ico('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c3 2.500 3 14.500 0 17M12 3.500c-3 2.500-3 14.500 0 17"/>'), tools: ['playground', 'community', 'tennis', 'basketball', 'swimming', 'gym', 'aquarium', 'museum', 'skydeck', 'concerthall', 'arena', 'temple', 'church', 'mandir', 'mosque'] },
  move: { name: 'Transport', icon: ico('<rect x="5.500" y="3.500" width="13" height="13" rx="3"/><path d="M5.500 10.500h13M9 13.600h.01M15 13.600h.01M8.500 16.500 6 20.500M15.500 16.500l2.500 4"/>'), tools: ['busstop', 'depot', 'carpark', 'busterminal', 'station', 'airport', 'pier'] },
  nature: { name: 'Nature', icon: ico('<path d="M12 21v-7"/><path d="M12 14.500c-4.200 0-6.500-2.200-6.500-5.200C5.500 6 8.500 3 12 3s6.500 3 6.500 6.300c0 3-2.300 5.200-6.500 5.200z"/><path d="M12 11l2.500-2.300"/>'), tools: ['tree', 'park', 'pond', 'torii'] },
  land: { name: 'Landscape', icon: ico('<path d="M2.500 19.500 9 7l4.200 7.600L15.500 11l6 8.500z"/><path d="M7.300 10.300l1.700 1.500 1.600-1.300"/>'), tools: ['raise', 'lower', 'level', 'smooth', 'spring'] },
  pass: { name: 'Island Pass', icon: ico('<path d="M4 8.500l4 3.500 4-7 4 7 4-3.500-1.800 9.500H5.800z"/><path d="M6 20.500h12"/>'), tools: ['lighthouse', 'castle', 'wheel', 'windmill', 'balloon', 'clock', 'fountain', 'bath', 'glasshouse', 'forge', 'treehouse', 'stilt', 'floating', 'pagoda', 'pavilion'] },
};
// what the next building will look like
const plan = { style: settings.style || theme.styles[0], floors: 10, rot: null, variant: Math.floor(Math.random() * 1e6) };
let tool = 'look', cat = 'build';
const toolbar = $('toolbar'), cats = $('cats');
let panelOpen = false;
const catButton = (key, name, icon, click) => { const b = document.createElement('button'); b.className = 'cat'; b.dataset.cat = key; b.title = name; b.setAttribute('aria-label', name); b.innerHTML = icon + `<span>${name}</span>`; b.onclick = click; cats.appendChild(b); return b; };
catButton('look', 'Look', ico('<path d="M5 3.500l13 8-5.600 1.400L9.500 19z"/>'), () => { openPanel(null); pickTool('look'); });
for (const [k, c] of Object.entries(CATS)) catButton(k, c.name, c.icon, () => openPanel(panelOpen && cat === k ? null : k));
catButton('bulldoze', 'Remove', ico('<path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500"/>'), () => { openPanel(null); pickTool('bulldoze'); });
function openPanel(k) { panelOpen = !!k; if (k) { cat = k; $('panel-name').textContent = CATS[k].name; renderTools(); } else if (tool !== 'look' && tool !== 'bulldoze') pickTool('look'); $('panel').classList.toggle('show', panelOpen); markCats(); }
function markCats() { document.querySelectorAll('.cat').forEach(x => x.classList.toggle('active', x.dataset.cat === (panelOpen ? cat : tool))); }
// Free build: nothing costs coins or stone and every building is open. Part of the Island Pass.
if (testFree()) city.s.free = true;
function paintFree() { $('free').classList.toggle('on', !!city.s.free); $('free').setAttribute('aria-checked', !!city.s.free); }
$('free').onclick = () => { if (!hasPass) return openPass('Free build comes with the Island Pass.'); city.s.free = !city.s.free; setTestFree(city.s.free); paintFree(); renderTools(); hud(); toast(city.s.free ? 'Free build is on. Everything is open and costs nothing' : 'Free build is off. Coins and stone count again', 3000); };
$('panel-close').onclick = () => openPanel(null);
// everything that floats above the bar follows its height
new ResizeObserver(() => document.documentElement.style.setProperty('--dock', $('dock').offsetHeight + 'px')).observe($('dock'));

// pictures of the buildings, taken inside the game one at a time while there is a quiet moment
const shots = new Map(), queue = []; let shotT = 0;
const shotKey = key => (TYPES[key].styled ? key + ':' + plan.style : key), canShoot = key => TYPES[key] && !TYPES[key].terra && !TYPES[key].line && key !== 'bulldoze';
function thumbStep() {
  if (!queue.length || performance.now() < shotT) return; const key = queue.shift(), id = shotKey(key); if (!shots.has(id)) { const T = TYPES[key], [w, d] = T.fix || (T.size ? (key === 'house' ? [2, 2] : key === 'store' ? [2, 1] : [1, 1]) : [1, 1]); shots.set(id, thumbnail(renderer, scene, world, makeBuilding(key, { w, d, style: plan.style, floors: T.floors ? 9 : 0, variant: 5, lv: 2 }))); }
  document.querySelectorAll(`.tool[data-shot="${id}"] .pic`).forEach(p => { p.style.backgroundImage = `url(${shots.get(id)})`; p.textContent = ''; }); shotT = performance.now() + 60;
}

function toolButton(key) {
  const T = TYPES[key], id = canShoot(key) ? shotKey(key) : '', url = shots.get(id);
  const b = document.createElement('button');
  b.className = 'tool' + (T.locked ? ' locked' : '') + (key === tool ? ' active' : '');
  b.dataset.tool = key;
  if (id) { b.dataset.shot = id; if (!url) queue.push(key); }
  const price = city.s.free ? 'Free' : T.terra ? 'brush' : T.size ? `${specOf(key).cost.toLocaleString()}+` : `${T.cost.toLocaleString()}${T.stone ? ` +${T.stone}🪨` : ''}`;
  b.innerHTML = `<span class="pic"${url ? ` style="background-image:url(${url})"` : ` style="--c:${T.color}"`}>${url ? '' : T.icon}</span><span class="name">${T.name}</span><span class="price">${price}</span>${T.locked ? '<span class="lock">PASS</span>' : ''}<span class="soonlock"></span>`;
  b.title = T.tip || '';
  b.onclick = () => {
    if (T.locked) return openPass(`${T.name} comes with the Island Pass.`);
    if (!city.unlocked(key)) return toast(`${T.name} opens at town level ${T.lvl}`);
    pickTool(key);
  };
  return b;
}
function renderTools() {
  toolbar.innerHTML = ''; queue.length = 0;
  CATS[cat].tools.forEach(k => toolbar.appendChild(toolButton(k)));
  toolbar.scrollLeft = 0; refreshLocks();
}
function refreshLocks() {
  document.querySelectorAll('.tool').forEach(b => { const T = TYPES[b.dataset.tool], l = T && T.lvl && !city.unlocked(b.dataset.tool); b.classList.toggle('gated', !!l); const sl = b.querySelector('.soonlock'); if (sl) sl.textContent = l ? `Lv ${T.lvl}` : ''; });
}
// options for the building in hand: region, floors, turn
function renderOptions() {
  const T = TYPES[tool], box = $('opts'), show = T && !T.terra && !T.line && !T.paint && (T.styled || T.floors || T.road); box.classList.toggle('show', !!show); if (!show) return;
  const st = $('opt-styles'); st.style.display = T.styled ? '' : 'none'; st.innerHTML = '';
  if (T.styled) for (const [k, s] of Object.entries(STYLES)) { const b = document.createElement('button'); b.className = 'chip' + (k === plan.style ? ' active' : ''); b.innerHTML = `<span>${s.icon}</span>${s.name}`; b.onclick = () => { plan.style = settings.style = k; saveSettings(); renderOptions(); renderTools(); ghostRefresh(); }; st.appendChild(b); }
  $('opt-floors-row').style.display = T.floors ? '' : 'none';
  if (T.floors) { const f = $('opt-floors'); f.min = T.floors[0]; f.max = T.floors[1]; plan.floors = Math.min(T.floors[1], Math.max(T.floors[0], plan.floors)); f.value = plan.floors; $('opt-floors-v').textContent = plan.floors; }
  $('opt-size').textContent = T.size ? 'Drag on the land to set the size' : T.fix ? `Takes ${T.fix[0]} by ${T.fix[1]} tiles` : 'Click to place';
  $('opt-turn').textContent = plan.rot === null ? 'Faces the road' : ['Facing north', 'Facing east', 'Facing south', 'Facing west'][plan.rot];
}
$('opt-floors').oninput = e => { plan.floors = Number(e.target.value); $('opt-floors-v').textContent = plan.floors; ghostRefresh(); };
const turnPlan = () => { plan.rot = plan.rot === null ? 0 : plan.rot === 3 ? null : plan.rot + 1; renderOptions(); ghostRefresh(); };
$('opt-turn').onclick = turnPlan;
function pickTool(key) {
  tool = key; document.querySelectorAll('.tool').forEach(x => x.classList.toggle('active', x.dataset.tool === key));
  markCats(); setControlMode(); if (key !== 'look') select(null);
  $('brush').classList.toggle('show', !!TYPES[key]?.terra);
  look.uBrush.value.w = 0; hl.line([]); renderOptions(); ghostRefresh();
}
renderTools(); renderOptions();
function setControlMode() {
  const building = tool !== 'look';
  const classic = settings.layout === 'classic';
  controls.mouseButtons = building
    ? (classic ? { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN } : { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.ROTATE })
    : (classic ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN } : { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.ROTATE });
  controls.touches = building ? { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.zoomSpeed = (settings.invertZoom ? -1 : 1) * 1.1;
  controls.rotateSpeed = 0.8 * settings.camSpeed; controls.panSpeed = settings.camSpeed;
}
setControlMode();

// ---------- picking and highlights ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function aim(e) {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
const inGrid = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
// Steps along the ray over the height field, then narrows in. Much quicker than testing every triangle.
function pickPoint(e) {
  aim(e); const o = ray.ray.origin, v = ray.ray.direction; if (v.y > -0.001) return null;
  const y = (t) => o.y + v.y * t - Math.max(0, world.heightAt(o.x + v.x * t, o.z + v.z * t)); let a = Math.max(0, (o.y - 10) / -v.y), b = a; const end = o.y / -v.y + 0.5;
  while (b < end && y(b) > 0) { a = b; b += 0.35; }
  for (let k = 0; k < 10; k++) { const c = (a + b) / 2; if (y(c) > 0) a = c; else b = c; }
  return hit.set(o.x + v.x * b, Math.max(0, world.heightAt(o.x + v.x * b, o.z + v.z * b)), o.z + v.z * b);
}
function pick(e) { const p = pickPoint(e); if (!p) return null; const [i, j] = worldToTile(p.x, p.z); return inGrid(i, j) ? [i, j] : null; }
function pickBuilding(e) {
  aim(e);
  const list = city.root.children.filter(o => o.userData.tile && city.tiles[o.userData.tile[1] * N + o.userData.tile[0]]?.type !== 'road' && !['street', 'rail'].includes(city.tiles[o.userData.tile[1] * N + o.userData.tile[0]]?.type));
  const h = ray.intersectObjects(list, true)[0];
  if (h) { let o = h.object; while (o && !o.userData.tile) o = o.parent; if (o) return o; }
  const t = pick(e); if (!t) return null;
  const cur = city.tiles[t[1] * N + t[0]];
  return cur && !TYPES[cur.type].line ? cur.obj : null;
}
const tilePos = (i, j) => { const p = tileToWorld(i, j); p.y = city.groundY(i, j); return p; };
const centreOf = t => { const p = city.centre(t.i, t.j, t.w, t.d); p.y = t.y; return p; };
const slopeAt = p => new THREE.Vector3(world.heightAt(p.x - 0.9, p.z) - world.heightAt(p.x + 0.9, p.z), 1.8, world.heightAt(p.x, p.z - 0.9) - world.heightAt(p.x, p.z + 0.9)).normalize();

// The plot for the tool in hand: from where the drag began to the cursor, held to the sizes the building allows.
function plotFor(a, b) {
  const T = TYPES[tool]; let w = 1, d = 1, i = b[0], j = b[1];
  if (T.fix) {
    // fixed sizes turn on their own so the front meets a road
    const tries = plan.rot === null ? [0, 1] : [plan.rot % 2]; let best = null;
    for (const q of tries) { const W = q ? T.fix[1] : T.fix[0], D = q ? T.fix[0] : T.fix[1], I = b[0] - (W >> 1), J = b[1] - (D >> 1), ok = !city.check(tool, I, J, { w: W, d: D }), r = plan.rot ?? city.autoRot(I, J, W, D), long = plan.rot !== null || r % 2 === q; const sc = (ok ? 2 : 0) + (long ? 1 : 0); if (!best || sc > best.sc) best = { sc, i: I, j: J, w: W, d: D, rot: long ? r : q ? 1 : 2 }; }
    return best;
  }
  if (T.size && a) { const cap = (v, n, x) => Math.max(n, Math.min(x, v)), m = Math.max(T.size[2], T.size[3]), n = Math.min(T.size[2], T.size[3]); w = cap(Math.abs(b[0] - a[0]) + 1, 1, m); d = cap(Math.abs(b[1] - a[1]) + 1, 1, m); if (w > n && d > n) { if (w >= d) d = n; else w = n; } i = b[0] < a[0] ? a[0] - w + 1 : a[0]; j = b[1] < a[1] ? a[1] - d + 1 : a[1]; }
  return { i, j, w, d, rot: plan.rot ?? city.autoRot(i, j, w, d) };
}
const planned = p => ({ w: p.w, d: p.d, rot: p.rot, style: plan.style, floors: TYPES[tool].floors ? plan.floors : undefined, variant: plan.variant });

let hover = null, lastEvent = null, curPlot = null;
function ghostAt(t, e) {
  hover = t; const T = TYPES[tool];
  if (tool === 'look') { hl.hover(e ? pickBuilding(e) : null); return null; }
  if (T?.terra || !t) { hl.clearCursor(); return null; }
  if (tool === 'bulldoze') { const o = city.tiles[t[1] * N + t[0]]; hl.remove(o ? { pos: centreOf(o), obj: o.obj, w: o.w, d: o.d } : { pos: tilePos(...t), obj: null }); return city.check(tool, ...t); }
  if (T.line) { const why = city.check(tool, ...t); hl.build({ pos: tilePos(...t), ok: !why }); return why; }
  const p = (curPlot = plotFor(down?.t, t)), o = planned(p), why = city.check(tool, p.i, p.j, o), pos = city.centre(p.i, p.j, p.w, p.d), side = p.rot % 2, spec = { ...o, w: side ? p.d : p.w, d: side ? p.w : p.d };
  pos.y = T.on === 'water' ? 0 : Math.max(0, city.ground(p.i, p.j, p.w, p.d).mean);
  hl.build({ key: [tool, spec.w, spec.d, T.styled ? plan.style : '', spec.floors || '', T.size ? plan.variant : ''].join(), make: () => { const g = makeBuilding(tool, spec); g.traverse(q => { if (q.userData.grow?.value !== undefined) q.userData.grow.value = 1; }); return g; }, pos, ok: !why, rotY: T.road || tool === 'torii' ? city.FACE[p.rot] : 0, w: p.w, d: p.d });
  const c = specOf(tool, p.w, p.d, o.floors); curPlot.label = `${tool === 'house' ? `${STYLES[plan.style].name} ${TIER_NAME[tierOf(p.w * p.d)].toLowerCase()}` : T.name}${T.size ? ` ${p.w} by ${p.d}` : ''}${T.floors ? `, ${o.floors} floors` : ''} · ${c.cost.toLocaleString()} coins${c.stone ? ` + ${c.stone} stone` : ''}${c.people ? ` · ${c.people} people` : c.jobs ? ` · ${c.jobs} jobs` : ''}`;
  if (T.size) $('opt-size').textContent = curPlot.label;
  return why;
}
function ghostRefresh() { if (lastEvent) ghostAt(hover, lastEvent); }

// ---------- meeting villagers: tap one and they stop, turn to you and talk ----------
let met = null, following = false; const vp = new THREE.Vector3();
function pickVillager(e) {
  const rect = canvas.getBoundingClientRect(); let best = null, bd = e.pointerType === 'touch' ? 34 : 22;
  for (const w of city.walkers) {
    vp.copy(w.mesh.position); vp.y += 0.2; const far = vp.distanceTo(camera.position); if (far > 60) continue;
    const size = 0.4 / (2 * far * Math.tan(camera.fov * Math.PI / 360)) * rect.height, v = vp.clone().project(camera), d = Math.hypot((v.x + 1) / 2 * rect.width + rect.left - e.clientX, (1 - v.y) / 2 * rect.height + rect.top - e.clientY) - size * 0.4;
    if (v.z < 1 && d < bd && !hidden(vp, far)) { bd = d; best = w; }
  }
  return best;
}
const hidden = (p, far) => { ray.set(camera.position, p.clone().sub(camera.position).normalize()); ray.far = far - 0.6; const h = ray.intersectObjects(city.root.children.filter(o => o.userData.tile && Math.hypot(o.position.x - p.x, o.position.z - p.z) < 14), true).length > 0; ray.far = Infinity; return h; };
// tap an animal to learn its name; the first time counts as a discovery
const spot = e => { const b = canvas.getBoundingClientRect(); return life.pick({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 }, camera, e.pointerType === 'touch' ? 0.045 : 0.028); };
function found(a) { const seen = (city.s.seen ??= []), first = !seen.includes(a.id); if (first) { seen.push(a.id); city.gain(a.rare ? 60 : 8); if (a.rare) city.s.money += 2000; } audio.animal(a.id, 6); toast(first ? `${a.rare ? '✨ Rare find: ' : 'New animal: '}${a.name}${a.rare ? '. You earned 2,000 coins' : ''} · ${seen.length} of ${life.herds.length} found here` : a.name, first ? 3600 : 1500); hl.ripple(new THREE.Vector3(a.at.x, a.at.y, a.at.z), hl.colors.ok, Math.max(0.15, a.s * 0.45)); }
function meet(w) {
  if (met) city.holdWalker(met, undefined); follow(false); met = w; $('folkcard').classList.toggle('show', !!w); if (!w) return;
  select(null); audio.click(660); city.holdWalker(w, Math.atan2(camera.position.x - w.mesh.position.x, camera.position.z - w.mesh.position.z));
  const p = FOLK[w.id]; $('folk-img').src = p.img; $('folk-img').alt = p.name; $('folk-name').textContent = p.name; $('folk-job').textContent = p.job; const mf = city.face(city.moodOf(city.homeOf(w))); $('folk-mood').textContent = ['😠 Angry', '😐 Neutral', '😊 Happy'][mf]; $('folk-mood').dataset.m = mf; talk();
}
function talk() { const why = city.whyMood(city.homeOf(met)); if (why && !met.told) { met.told = true; $('folk-say').textContent = why; return; } met.told = false; const types = new Set([...city.blds].flatMap(t => [t.type, TYPES[t.type].as, TYPES[t.type].shop ? 'shop' : ''].filter(Boolean))); $('folk-say').textContent = say(met.id, { food: city.s.food, people: Math.floor(city.s.people), cap: city.cap, harmony: city.s.harmony, has: t => types.has(t), night: world.state.night > 0.6, rain: env.st.rain > 0.2, snow: env.st.snowFall > 0.2 }); }
function follow(on) { following = on; controls.minDistance = on ? 2.2 : 6; $('folk-follow').textContent = on ? 'Stop following' : 'Walk with them'; if (on) { city.holdWalker(met, undefined); fly = null; } }
$('folk-talk').onclick = () => { talk(); audio.click(700); };
$('folk-follow').onclick = () => follow(!following);
$('folk-close').onclick = () => meet(null);
function folkStep(dt) {
  if (!met) return; if (met.gone || tool !== 'look') return meet(null); if (!following) return;
  const k = 1 - Math.exp(-dt * 5), t = vp.copy(met.mesh.position).setY(met.mesh.position.y + 0.22), off = camera.position.clone().sub(controls.target); off.setLength(THREE.MathUtils.lerp(off.length(), Math.min(off.length(), 3.4), k * 0.5));
  controls.target.lerp(t, k); camera.position.copy(controls.target).add(off); camera.position.y = Math.max(camera.position.y, world.heightAt(camera.position.x, camera.position.z) + 0.3);
}

// ---------- selection card ----------
const card = $('selcard');
let selected = null;
function select(obj) {
  selected = obj;
  if (!obj) { hl.select(null); card.classList.remove('show'); return; }
  const t = city.tiles[obj.userData.tile[1] * N + obj.userData.tile[0]]; selT = t;
  hl.select(obj, centreOf(t), t.w, t.d); fillCard(); card.classList.add('show'); audio.click(760);
}
let selT = null;
function fillCard() {
  const c = city.describe(selT); card.querySelector('.ico').textContent = c.icon; card.querySelector('.ico').style.background = c.color + '33';
  card.querySelector('.name').textContent = c.name + (c.stars ? ' ' + '★'.repeat(c.stars) + '☆'.repeat(3 - c.stars) : ''); card.querySelector('.meta').textContent = c.meta;
}
$('sel-remove').onclick = () => {
  if (!selected) return; const p = centreOf(selT), z = Math.max(selT.w, selT.d);
  city.remove(selT); hl.ripple(p, hl.colors.remove, z); audio.click(180); select(null); hud();
};
$('sel-close').onclick = () => select(null);

// ---------- path lines: drag out a straight or L-shaped path, see it, let go to build ----------
function lineTiles(a, b) {
  const out = [], [ai, aj] = a, [bi, bj] = b, horizFirst = Math.abs(bi - ai) >= Math.abs(bj - aj);
  const si = Math.sign(bi - ai), sj = Math.sign(bj - aj);
  let i = ai, j = aj; out.push([i, j]);
  if (horizFirst) { while (i !== bi) { i += si; out.push([i, j]); } while (j !== bj) { j += sj; out.push([i, j]); } }
  else { while (j !== bj) { j += sj; out.push([i, j]); } while (i !== bi) { i += si; out.push([i, j]); } }
  return out;
}
function previewLine(a, b) {
  let money = city.s.free ? Infinity : city.s.money;
  const list = lineTiles(a, b).map(t => {
    const cell = city.tiles[t[1] * N + t[0]], exists = cell && (cell.type === tool || (tool === 'road' && cell.type === 'street') || (tool === 'rail' && cell.rail)), price = TYPES[tool].cost;
    const why = exists ? null : city.check(tool, ...t), ok = !why && (exists || money >= price);
    if (ok && !exists) money -= price;
    const pos = tilePos(...t); return { t, pos, n: slopeAt(pos), ok, exists, why };
  });
  hl.line(list);
  const cost = list.filter(x => x.ok && !x.exists).length * (city.s.free ? 0 : TYPES[tool].cost);
  return { list, cost, bad: list.find(x => !x.ok) };
}

// ---------- input ----------
let down = null, painting = false, lastTile = null, brushLevel = 0, brushActive = false, terraT = 0;
const brush = { size: 3, strength: 1 };
canvas.addEventListener('pointerdown', e => {
  audio.unlock(); if (settings.sound) audio.set(true, settings.volume);
  if (e.button !== 0) return;
  if (e.pointerType === 'touch' && activeTouches() > 1) { down = null; return; }
  down = { x: e.clientX, y: e.clientY, t: pick(e) }; lastTile = null;
  painting = tool !== 'look' && !!TYPES[tool]?.paint;
  if (TYPES[tool]?.terra) { const p = pickPoint(e); if (p) { brushActive = true; brushLevel = world.heightAt(p.x, p.z); } }
  if (painting && down.t) tryPlace(down.t);
  else if (tool !== 'look' && !TYPES[tool]?.terra && !TYPES[tool]?.line) { curPlot = null; ghostAt(down.t, e); } // what you see is what gets built
});
canvas.addEventListener('pointermove', e => {
  lastEvent = e;
  if (TYPES[tool]?.terra) {
    const p = pickPoint(e);
    if (p) look.uBrush.value.set(p.x, p.z, brush.size, 1); else look.uBrush.value.w = 0;
    tip(null); return;
  }
  const t = pick(e);
  if (TYPES[tool]?.line && down?.t && t) {
    const { cost, list, bad } = previewLine(down.t, t);
    hl.clearCursor();
    tip(`${list.length} tiles · ${cost.toLocaleString()} coins${bad ? ' · ' + (bad.why || 'Not enough coins') : ''}`, e);
    return;
  }
  const why = ghostAt(t, e);
  if (tool !== 'look' && t) tip(why ? why : !TYPES[tool].line && tool !== 'bulldoze' && curPlot?.label ? curPlot.label : TYPES[tool].name, e);
  else tip(null);
  if (down && painting && t && (e.buttons & 1 || e.pointerType === 'touch')) tryPlace(t);
});
addEventListener('pointerup', e => {
  brushActive = false;
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (tool === 'look') { if (moved < 6 && e.target === canvas) { const w = pickVillager(e); const wildOne = !w && spot(e); if (w) meet(w); else if (wildOne) found(wildOne); else { meet(null); select(pickBuilding(e)); } } }
  else if (TYPES[tool]?.line && down.t) {
    const end = pick(e) || down.t;
    const { list } = previewLine(down.t, end);
    let n = 0; for (const x of list) if (x.ok && !x.exists && !city.place(tool, ...x.t)) { n++; if (n % 3 === 1) hl.ripple(x.pos, hl.colors.ok); }
    if (n) { audio.click(520); hud(); } else { const bad = list.find(x => !x.ok); toast(bad?.why || (bad ? 'Not enough coins' : 'Already here')); }
    hl.line([]);
  } else if (!painting && !TYPES[tool]?.terra && down.t && e.target === canvas) { const why = placePlot(pick(e) || down.t); if (why) toast(why, 2600); }
  down = null; painting = false; ghostRefresh();
});
// a right click (without dragging) puts the tool away, like in most city builders
let rc = null; canvas.addEventListener('pointerdown', e => { rc = e.button === 2 ? [e.clientX, e.clientY] : null; }, true);
addEventListener('pointerup', e => { if (e.button === 2 && rc && Math.hypot(e.clientX - rc[0], e.clientY - rc[1]) < 5) { if (tool !== 'look') pickTool('look'); else { select(null); meet(null); } } rc = null; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerleave', () => { hl.clearCursor(); tip(null); lastEvent = null; look.uBrush.value.w = 0; });
const touches = new Set();
canvas.addEventListener('pointerdown', e => e.pointerType === 'touch' && touches.add(e.pointerId), true);
addEventListener('pointerup', e => touches.delete(e.pointerId), true);
addEventListener('pointercancel', e => touches.delete(e.pointerId), true);
const activeTouches = () => touches.size;

function placePlot(t) {
  const p = curPlot || plotFor(down.t, t), why = city.place(tool, p.i, p.j, planned(p));
  if (!why) { const c = city.tiles[p.j * N + p.i]; audio.click(520); hud(); hl.ripple(centreOf(c), hl.colors.ok, Math.max(p.w, p.d)); plan.variant = Math.floor(Math.random() * 1e6); }
  return why;
}
function tryPlace(t) {
  if (lastTile && lastTile[0] === t[0] && lastTile[1] === t[1]) return null;
  lastTile = t;
  const why = city.place(tool, ...t);
  if (!why) {
    audio.click(tool === 'bulldoze' ? 180 : 520); hud();
    hl.ripple(tilePos(...t), tool === 'bulldoze' ? hl.colors.remove : hl.colors.ok);
    if (selected && !selT?.obj?.parent) select(null);
    ghostRefresh();
  }
  return why;
}

// terraform while the brush is held
function terraformStep(dt) {
  if (!brushActive || !TYPES[tool]?.terra || look.uBrush.value.w < 0.5) return;
  const T = TYPES[tool];
  if (!city.s.free && city.s.money < T.cost) { toast('Not enough coins'); brushActive = false; return; }
  const v = look.uBrush.value;
  if (world.terraform(T.terra, v.x, v.y, brush.size, brush.strength, dt, brushLevel, city.locked)) { if (!city.s.free) city.s.money -= T.cost * dt * 6; terraformed = true; }
  terraT += dt;
  if (terraT > 0.12) {
    terraT = 0;
    city.settle();
  }
}
$('brush-size').oninput = e => { brush.size = Number(e.target.value); $('brush-size-v').textContent = brush.size.toFixed(1); };
$('brush-strength').oninput = e => { brush.strength = Number(e.target.value); };

// ---------- keyboard and edge scrolling ----------
const keys = new Set();
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || !started || sheets().length) return;
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 't') turnPlan();
  if (e.key === 'Escape') { if (tool === 'look' && panelOpen) openPanel(null); select(null); pickTool('look'); }
  if (e.key === ' ') { e.preventDefault(); setSpeed(speedI === 3 ? lastSpeed : 3); }
  if (['1', '2', '3'].includes(e.key)) setSpeed(Number(e.key) - 1);
  if (e.key.toLowerCase() === 'b') pickTool(tool === 'bulldoze' ? 'look' : 'bulldoze');
  if (e.key === '[') { brush.size = Math.max(1, brush.size - 0.5); $('brush-size').value = brush.size; $('brush-size-v').textContent = brush.size.toFixed(1); }
  if (e.key === ']') { brush.size = Math.min(10, brush.size + 0.5); $('brush-size').value = brush.size; $('brush-size-v').textContent = brush.size.toFixed(1); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
let mouseXY = null; addEventListener('mousemove', e => (mouseXY = [e.clientX, e.clientY]));
const off = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
function cameraKeys(dt) {
  let mx = 0, mz = 0, rot = 0, zoom = 0;
  if (keys.has('w') || keys.has('arrowup')) mz += 1;
  if (keys.has('s') || keys.has('arrowdown')) mz -= 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  if (keys.has('q')) rot += 1; if (keys.has('e')) rot -= 1;
  if (keys.has('r')) zoom -= 1; if (keys.has('f')) zoom += 1;
  if (settings.edgeScroll && mouseXY && document.hasFocus()) {
    const m = 14; if (mouseXY[0] < m) mx -= 1; if (mouseXY[0] > innerWidth - m) mx += 1; if (mouseXY[1] < m) mz += 1; if (mouseXY[1] > innerHeight - m) mz -= 1;
  }
  if (!mx && !mz && !rot && !zoom) return;
  off.copy(camera.position).sub(controls.target);
  const dist = off.length(), sp = dist * 0.9 * dt * settings.camSpeed;
  fwd.set(-off.x, 0, -off.z).normalize(); right.crossVectors(fwd, new THREE.Vector3(0, 1, 0));
  const move = fwd.multiplyScalar(mz * sp).add(right.multiplyScalar(mx * sp));
  controls.target.add(move); camera.position.add(move);
  if (rot) { off.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot * dt * 1.6 * settings.camSpeed); camera.position.copy(controls.target).add(off); }
  if (zoom) { off.copy(camera.position).sub(controls.target).multiplyScalar(1 + zoom * dt * 1.2); if (off.length() > controls.minDistance && off.length() < controls.maxDistance) camera.position.copy(controls.target).add(off); }
}

// ---------- HUD ----------
const W_ICON = { clear: '☀️', cloudy: '☁️', rain: '🌧️', snow: '❄️' };
function hud() {
  const s = city.s;
  $('money').textContent = s.free ? 'Free build' : Math.round(s.money).toLocaleString();
  $('money').style.color = s.money < 0 ? 'var(--bad)' : '';
  $('pop').textContent = Math.floor(s.people).toLocaleString();
  $('food').textContent = Math.floor(s.food).toLocaleString();
  $('food').style.color = s.hungry ? 'var(--bad)' : '';
  $('stone').textContent = Math.floor(s.stone).toLocaleString();
  $('harmony').textContent = s.harmony + '%';
  const md = city.moods(); for (const k of ['happy', 'ok', 'angry']) $('m-' + k).textContent = md[k];
  const h = Math.floor(s.hour), m = Math.floor((s.hour % 1) * 60);
  const night = s.hour < 6 || s.hour >= 19;
  $('clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  $('season').textContent = `${night && env.st.weather === 'clear' ? '🌙' : W_ICON[env.st.weather] || '☀️'} ${SEASONS[env.st.season]} · Day ${s.day}`;
  refreshLocks();
  if (selected?.parent) fillCard(); else if (selected && selT?.obj?.parent) { selected = selT.obj; hl.select(selected, centreOf(selT), selT.w, selT.d); }
  const pr = progress(s.xp); $('lv').textContent = pr.l; $('lvbar').style.width = Math.round(pr.t * 100) + '%'; $('income').textContent = s.income ? (s.income > 0 ? '+' : '') + s.income : '';
}
const tipEl = $('tooltip');
function tip(text, e) { if (!text || isTouch) { tipEl.style.opacity = 0; return; } tipEl.textContent = text; tipEl.style.left = e.clientX + 'px'; tipEl.style.top = e.clientY + 'px'; tipEl.style.opacity = 1; }
let toastT = 0;
function toast(text, ms = 1900) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
const tellGrown = () => { if (!grown) return; const g = grown; grown = null; setTimeout(() => toast(`${islandName} just got twice as big. There is new land all around your town${g.docks ? ', and your old docks were refunded' : ''}`, 6000), 1200); };
if (oldSave) setTimeout(() => toast('Tidetown got a big update, so your island starts fresh', 4200), 1500);

const speeds = [1, 3, 8, 0]; let speedI = 0;
let lastSpeed = 0;
function setSpeed(i) { if (i !== 3) lastSpeed = i; speedI = i; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', Number(b.dataset.s) === i)); }
document.querySelectorAll('#speed button').forEach(b => (b.onclick = () => setSpeed(Number(b.dataset.s))));

// ---------- saving ----------
function snapshot() { return { seed, name: islandName, savedAt: Date.now(), ...city.serialize(), theme: theme.id, own: saved?.own, shape: saved ? saved.shape : newShape(), heights: terraformed ? encodeDiff(world.H, world.H0) : undefined }; }
function save(silent) {
  try { localStorage.setItem(SLOT_KEY, JSON.stringify(snapshot())); if (!silent) toast('Saved'); }
  catch { toast('Could not save in this browser'); }
  cloud.autosave(snapshot);
}
$('btn-save').onclick = () => save(false);
setInterval(() => started && save(true), 45000);
addEventListener('beforeunload', () => started && save(true));

function slots() {
  const el = $('slots'); el.innerHTML = '';
  let d = null; try { d = JSON.parse(store.get(SLOT_KEY) || 'null'); } catch {}
  const row = document.createElement('div'); row.className = 'slot';
  row.innerHTML = `<div class="meta"><span></span><small>${d ? `Day ${d.day ?? 1} · ${d.people ?? 0} people · saved ${new Date(d.savedAt).toLocaleString()}` : 'Not saved yet'}</small></div>`; row.querySelector('span').textContent = islandName;
  const b = document.createElement('button'); b.className = 'btn small'; b.textContent = 'Save'; b.onclick = () => { save(false); slots(); };
  row.appendChild(b); el.appendChild(row);
}

// ---------- opening and closing menus: every one has a close button, and closes with Esc or a click outside ----------
const sheets = () => [...document.querySelectorAll('.sheet, #start')].filter(s => !s.classList.contains('hidden'));
const openSheet = id => $(id).classList.remove('hidden'), closeSheet = id => $(id).classList.add('hidden');
for (const s of document.querySelectorAll('.sheet, #start')) {
  const x = document.createElement('button'); x.className = 'x-close'; x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.textContent = '✕'; x.onclick = () => s.classList.add('hidden');
  s.firstElementChild.prepend(x); s.addEventListener('pointerdown', e => { if (e.target === s) s.classList.add('hidden'); });
}
for (const id of ['opts', 'brush']) { const x = document.createElement('button'); x.className = 'x-close small'; x.type = 'button'; x.setAttribute('aria-label', 'Close and put the tool away'); x.textContent = '✕'; x.onclick = () => pickTool('look'); $(id).prepend(x); }
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (met && !sheets().length) { meet(null); e.stopImmediatePropagation(); return; } const s = sheets().pop() || (document.body.classList.contains('photo') ? 'photo' : null); if (!s) return; e.stopImmediatePropagation(); s === 'photo' ? photo(false) : s.classList.add('hidden'); }, true);

$('btn-menu').onclick = () => { slots(); cloud.render(); openSheet('menu'); };
$('btn-new').onclick = () => { closeSheet('menu'); openSelect(); };
$('btn-title').onclick = () => { save(true); go(); };
$('btn-worlds').onclick = () => { closeSheet('menu'); worldList(); };
$('btn-photo').onclick = () => { closeSheet('menu'); hasPass ? photo(true) : openPass('Photo mode comes with the Island Pass.'); };

// ---------- worlds ----------
// Reload into the active world, keeping any preview flag. next: 'play' starts it straight away, 'select' opens the island list.
function go(next) { started = false; if (next) sessionStorage.setItem('tidetown.next', next); const u = params.get('unlock'); location.href = location.pathname + (u ? '?unlock=' + u : ''); }
function worldKeys() { const o = []; for (let k = 0; k < localStorage.length; k++) { const n = localStorage.key(k); if (n === 'tidetown.slot1' || n.startsWith('tidetown.world.')) { try { const d = JSON.parse(localStorage.getItem(n)); if (d) o.push([n, d]); } catch {} } } return o.sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0)); }
function createWorldSave({ name, seed: sd, shape, theme: th = 'sakura' }) {
  if (started) save(true); let key = SLOT_KEY; if (hasPass && worldKeys().length) key = 'tidetown.world.' + Date.now().toString(36);
  if (!store.set(key, JSON.stringify({ v: 4, n: N, seed: sd ?? Math.floor(Math.random() * 1e9), name, own: shape ? true : undefined, theme: th, shape: { ...(shape || THEMES[th].shape), soft: true }, savedAt: Date.now() }))) return toast('This browser has no room left for another world. Delete one first.', 3600);
  store.set('tidetown.active', key.slice(9)); go('play');
}
function worldList() {
  if (started) save(true); const el = $('world-list'); el.innerHTML = ''; const all = worldKeys();
  for (const [key, d] of all) {
    const now = key === SLOT_KEY, row = document.createElement('div'); row.className = 'slot'; row.innerHTML = `<div class="meta"><span></span><small>${now ? 'Playing now · ' : ''}Day ${d.day ?? 1} · ${d.people ?? 0} people · ${d.shape?.seed !== undefined || d.own ? 'your own design' : (THEMES[d.theme] || THEMES.sakura).name}</small></div>`; row.querySelector('span').textContent = d.name || 'Island';
    const p = document.createElement('button'); p.className = 'btn small'; p.textContent = 'Play'; p.onclick = () => { if (now) { closeSheet('worlds'); if (!started) begin(); return; } store.set('tidetown.active', key.slice(9)); go('play'); };
    const x = document.createElement('button'); x.className = 'btn small ghost'; x.textContent = 'Delete'; x.onclick = () => { if (!confirm(`Delete ${d.name || 'this island'} for good? This cannot be undone.`)) return; store.del(key); if (now) { store.del('tidetown.active'); go(); } else worldList(); };
    row.append(p, x); el.appendChild(row);
  }
  if (!all.length) el.innerHTML = '<p class="muted">No islands yet. Start your first one.</p>';
  $('world-note').textContent = hasPass ? 'Your Island Pass gives you as many worlds as you like.' : 'The free game keeps one island. The Island Pass gives you unlimited worlds.'; openSheet('worlds');
}
$('world-new').onclick = () => { if (!hasPass && worldKeys().length) return openPass('More worlds come with the Island Pass.'); closeSheet('worlds'); openSelect(); };
$('world-create').onclick = () => { closeSheet('worlds'); openCreate(); };

// ---------- create your own island ----------
const own = { ...SHAPE, soft: true, hills: 2, seed: 1 };
function drawMap() {
  const c = $('map'), S = c.width, x = c.getContext('2d'), im = x.createImageData(S, S), f = makeShape(own.seed, own), span = HALF * 2.3, at = (a, b) => f((a / S - 0.5) * span, (b / S - 0.5) * span); let prev = new Float32Array(S);
  for (let b = 0; b < S; b++) { let left = 0; const row = new Float32Array(S); for (let a = 0; a < S; a++) { const y = (row[a] = at(a, b)), lit = Math.max(-0.35, Math.min(0.35, ((y - left) + (y - prev[a])) * 0.35)); left = y; const m = (p, q, t) => p.map((v, k) => v + (q[k] - v) * Math.max(0, Math.min(1, t))); const col = y < -0.05 ? m([110, 190, 190], [22, 74, 92], -y / 5) : y < 0.45 ? [232, 212, 164] : y < 1.4 ? [104, 156, 74] : m([92, 138, 66], [150, 142, 130], (y - 2) / 6); const k = (b * S + a) * 4, g = y < 0 ? 1 : 1 + lit; im.data[k] = col[0] * g; im.data[k + 1] = col[1] * g; im.data[k + 2] = col[2] * g; im.data[k + 3] = 255; } prev = row; }
  x.putImageData(im, 0, 0);
}
let mapT = 0; const mapSoon = () => { cancelAnimationFrame(mapT); mapT = requestAnimationFrame(drawMap); };
for (const k of ['size', 'hills', 'height', 'coast', 'lagoon', 'volcano']) $('own-' + k).oninput = e => { own[k] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value); mapSoon(); };
function openCreate() { if (!hasPass) return openPass('Creating your own islands comes with the Island Pass.'); own.seed = Math.floor(Math.random() * 1e9); openSheet('create'); mapSoon(); }
$('own-shuffle').onclick = () => { own.seed = Math.floor(Math.random() * 1e9); mapSoon(); };
$('own-go').onclick = () => { const { seed: sd, ...shape } = own; createWorldSave({ theme: $('own-theme').value, name: ($('own-name').value || 'My island').trim().slice(0, 32), seed: sd, shape }); };

// ---------- photo mode ----------
function photo(on) { document.body.classList.toggle('photo', on); if (on) { select(null); meet(null); pickTool('look'); } }
$('photo-done').onclick = () => photo(false);
$('photo-save').onclick = () => { frame(0); const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = `${islandName.replace(/[^\p{L}\p{N} _-]/gu, '') || 'Tidetown'}.png`; a.click(); toast('Photo saved'); };

// ---------- tester mode (only with the private link) ----------
if (tester) {
  $('tester').classList.remove('hidden'); $('tester-note').textContent = testAsFree ? 'You are seeing the game as a free player.' : 'Everything is open: the Island Pass and every town level. Only on this device.';
  const reload = () => { if (started) { save(true); go('play'); } else go(); };
  $('tester-coins').onclick = () => { city.s.money += 100000; city.s.stone += 1000; city.s.food += 1000; hud(); toast('Added 100,000 coins, 1,000 stone and 1,000 food'); };
  $('tester-free').textContent = testAsFree ? 'Open everything' : 'See it as a free player'; $('tester-free').onclick = () => { setTestAsFree(!testAsFree); reload(); };
  $('tester-off').onclick = () => { if (!confirm('Turn off tester mode on this device? Your private link turns it on again.')) return; leaveTester(); reload(); };
}

// ---------- the Island Pass ----------
function openPass(why) {
  $('pass-why').textContent = why || ''; $('pass-why').style.display = why ? '' : 'none'; $('pass-price').textContent = `$${PASS.price}`;
  const end = PASS.ends ? new Date(PASS.ends + 'T23:59:59') : null, left = end ? Math.ceil((end - Date.now()) / 864e5) : 0;
  $('pass-later').textContent = PASS.laterPrice ? `Goes up to $${PASS.laterPrice}${end && left > 0 ? ` after ${end.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}. ${left} day${left > 1 ? 's' : ''} left` : ' later'}` : 'Founder price. It goes up later.';
  $('pass-perks').innerHTML = PERKS.map(([i, t, d]) => `<div class="perk"><span>${i}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('');
  $('pass-buy').textContent = hasPass ? 'You have the Island Pass' : `Get Island Pass for $${PASS.price}`; $('pass-buy').disabled = hasPass; $('pass-note').textContent = hasPass ? 'Everything here is open. Enjoy.' : PASS.checkout ? 'Secure checkout opens in a new tab.' : 'Checkout is not open yet. It is coming soon.'; openSheet('pass');
}
$('pass-buy').onclick = () => { if (PASS.checkout) window.open(PASS.checkout, '_blank', 'noopener'); else toast('Checkout opens soon', 2600); };
document.querySelectorAll('[data-pass]').forEach(b => (b.onclick = () => openPass()));

// ---------- town levels ----------
function levelRows() {
  const p = progress(city.s.xp); $('lv-title').textContent = `Level ${p.l}: ${LEVELS[p.l - 1].name}`; $('lv-left').textContent = p.left ? `${p.left.toLocaleString()} more experience to reach level ${p.l + 1}. You earn it by building, welcoming people, harvests, deliveries, trains and flights.` : 'You have reached the top level.'; $('lv-big').style.width = Math.round(p.t * 100) + '%';
  $('lv-list').innerHTML = LEVELS.map((L, k) => { const o = Object.values(TYPES).filter(T => T.lvl === k + 1); return `<div class="lvrow${k + 1 <= p.l ? ' done' : ''}"><b>${k + 1}</b><div>${L.name}<small>${o.length ? o.map(T => `${T.icon} ${T.name}`).join(' · ') : k ? `Reward: ${reward(k + 1).toLocaleString()} coins` : 'Homes, paths, tea houses, gardens and fields'}</small></div></div>`; }).join('');
}
$('btn-level').onclick = () => { levelRows(); $('levels').classList.remove('hidden'); };
$('btn-levels-close').onclick = () => $('levels').classList.add('hidden');
let lvT = 0;
function levelUp(l, opens) {
  const el = $('levelup'); el.innerHTML = `<div class="lu-k">Level ${l}</div><div class="lu-n">${LEVELS[l - 1].name}</div><div class="lu-o">${opens.length ? 'Now open: ' + opens.map(k => `${TYPES[k].icon} ${TYPES[k].name}`).join(', ') : 'Your island keeps growing'}</div><div class="lu-r">+${reward(l).toLocaleString()} coins</div>`;
  el.classList.add('show'); clearTimeout(lvT); lvT = setTimeout(() => el.classList.remove('show'), 5200); [523, 659, 784].forEach((f, k) => setTimeout(() => audio.click(f, 0.5, 'sine'), k * 130)); refreshLocks();
}

// ---------- settings panel ----------
function bindSetting(id, key, kind = 'value', after) {
  const el = $(id); if (!el) return;
  if (kind === 'checked') el.checked = settings[key]; else el.value = settings[key];
  el.oninput = el.onchange = () => { settings[key] = kind === 'checked' ? el.checked : el.type === 'range' ? Number(el.value) : el.value; saveSettings(); after?.(); };
}
bindSetting('set-layout', 'layout', 'value', setControlMode);
bindSetting('set-invert', 'invertZoom', 'checked', setControlMode);
bindSetting('set-edge', 'edgeScroll', 'checked');
bindSetting('set-camspeed', 'camSpeed', 'value', setControlMode);
bindSetting('set-quality', 'quality', 'value', applyQuality);
bindSetting('set-tilt', 'tiltShift', 'checked', applyQuality);
bindSetting('set-grain', 'grain', 'checked');
bindSetting('set-season', 'season', 'value', () => (env.st.override.season = settings.season));
bindSetting('set-weather', 'weather', 'value', () => { env.st.override.weather = settings.weather; env.st.nextRoll = 0; });
bindSetting('set-music', 'music', 'checked', () => { audio.unlock(); audio.setMusic(settings.music, settings.musicVol); });
bindSetting('set-musicvol', 'musicVol', 'value', () => audio.setMusic(settings.music, settings.musicVol));
bindSetting('set-sound', 'sound', 'checked', () => { audio.unlock(); audio.set(settings.sound, settings.volume); });
bindSetting('set-volume', 'volume', 'value', () => audio.set(settings.sound, settings.volume));
$('btn-settings').onclick = () => { closeSheet('menu'); openSheet('settings'); };
$('btn-settings-hud').onclick = () => $('settings').classList.remove('hidden');
$('btn-settings-close').onclick = () => $('settings').classList.add('hidden');

// ---------- cloud saves ----------
const cloud = createCloud({
  toast,
  onLoad: data => { localStorage.setItem(SLOT_KEY, JSON.stringify(data)); location.reload(); },
  current: () => snapshot(),
});

// ---------- start screen ----------
let started = false;
// img: put a 3:2 picture in public/islands and name it here; without one the card shows a colour sketch
const ISLANDS = [
  { id: 'sakura', name: 'Sakura Isle', desc: 'Gentle hills, a calm bay and cherry trees. Your first island.', open: true, img: 'islands/sakura.jpg', art: 'linear-gradient(160deg,#ffd6e2 0%,#9fd6c8 55%,#2c7f86 100%)' },
  { id: 'lantern', name: 'Lantern Atoll', desc: 'A ring of reefs around a glowing lagoon.', img: 'islands/lantern.jpg', art: 'linear-gradient(160deg,#ffcf8a 0%,#e26d5a 45%,#1d3b5a 100%)' },
  { id: 'frost', name: 'Frost Peaks', desc: 'Snowy mountains and hot springs.', img: 'islands/frost.jpg', art: 'linear-gradient(160deg,#eef4fb 0%,#9fb8d6 50%,#3c5a7a 100%)' },
  { id: 'bamboo', name: 'Bamboo Reach', desc: 'Misty valleys of bamboo and terraced rice.', img: 'islands/bamboo.jpg', art: 'linear-gradient(160deg,#d9efb0 0%,#6aa04a 50%,#2c4f3a 100%)' },
  { id: 'ember', name: 'Ember Cove', desc: 'Black sand, a sleeping volcano and red maples.', img: 'islands/ember.jpg', art: 'linear-gradient(160deg,#ffb07a 0%,#a0402a 50%,#2a1a1a 100%)' },
];
// ---------- the islands around yours ----------
// An island is owned when the player has the Island Pass. Payments are not connected yet, so nothing is owned by default.
// To see a bridge while developing, add ?unlock=lantern (or several: lantern,frost,bamboo,ember) to the address.
const owned = new Set(previewIslands.filter(id => near.list[id]));
if (hasPass) Object.keys(near.list).forEach(id => owned.add(id));
function unlockIsland(id) { // call this after a purchase
  owned.add(id); near.open(id); const o = near.list[id]; flyTo(o.dir.clone().multiplyScalar(HALF + 14), 54); toast(`The bridge to ${ISLANDS.find(x => x.id === id).name} is rising`, 4200); paintChips(); audio.click(392, 0.6, 'sine');
}
let fly = null;
function flyTo(p, dist) { const d = camera.position.clone().sub(controls.target).setY(0).normalize(); fly = { t: 0, a: camera.position.clone(), b: p.clone().addScaledVector(d, dist * 0.82).setY(dist * 0.55), ta: controls.target.clone(), tb: p.clone() }; }
function flyStep(dt) { if (!fly) return; fly.t = Math.min(1, fly.t + dt / 2.6); const e = fly.t * fly.t * (3 - 2 * fly.t); camera.position.lerpVectors(fly.a, fly.b, e); controls.target.lerpVectors(fly.ta, fly.tb, e); if (fly.t >= 1) fly = null; }
canvas.addEventListener('pointerdown', () => (fly = null)); canvas.addEventListener('wheel', () => (fly = null), { passive: true });
const chips = {};
for (const isl of ISLANDS) if (near.list[isl.id]) { const b = document.createElement('button'); b.className = 'isl-chip'; b.onclick = () => islandSheet(isl); $('chips').appendChild(b); chips[isl.id] = b; }
function paintChips() { for (const isl of ISLANDS) if (chips[isl.id]) { const o = owned.has(isl.id); chips[isl.id].textContent = `${o ? '🌉' : '🔒'} ${isl.name}`; chips[isl.id].classList.toggle('owned', o); } }
paintChips(); owned.forEach(id => near.open(id, true));
const chipP = new THREE.Vector3();
// An island's name appears only once you have moved over to it, so nothing covers your own island.
function placeChips() {
  const W = innerWidth, H = innerHeight, top = W < 760 ? 172 : 142, bot = H - 205;
  for (const [id, b] of Object.entries(chips)) {
    const p = near.list[id].pos, close = started && Math.hypot(controls.target.x - p.x, controls.target.z - p.z) < 58;
    chipP.copy(p).setY(17).project(camera); const on = close && chipP.z < 1 && Math.abs(chipP.x) < 1.1;
    b.style.opacity = on ? 1 : 0; b.style.pointerEvents = on && tool === 'look' ? 'auto' : 'none'; if (!on) continue;
    const x = Math.min(W - 78, Math.max(78, (chipP.x + 1) / 2 * W)), y = Math.min(bot, Math.max(top, (1 - chipP.y) / 2 * H)); b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}
function islandSheet(isl) {
  const o = owned.has(isl.id); $('isl-img').src = isl.img; $('isl-name').textContent = isl.name; $('isl-desc').textContent = isl.desc;
  $('isl-note').textContent = o ? 'The bridge is open and villagers walk across it.' : 'Unlock it with the Island Pass. A bridge then rises from the sea and joins it to your island.'; $('isl-pass').style.display = o ? 'none' : '';
  $('isl-go').onclick = () => { $('islsheet').classList.add('hidden'); flyTo(near.list[isl.id].pos, 52); }; $('islsheet').classList.remove('hidden');
}
for (const isl of ISLANDS) if (near.list[isl.id]) { const b = document.createElement('button'); b.className = 'btn small ghost'; b.textContent = isl.name; b.onclick = () => { $('menu').classList.add('hidden'); flyTo(near.list[isl.id].pos, 52); }; $('visit').appendChild(b); }
$('isl-close').onclick = () => $('islsheet').classList.add('hidden');
$('btn-home').onclick = () => flyTo(new THREE.Vector3(0, 0.6, 0), 52);

// ---------- title screen ----------
// Sreeraj's island pictures drift slowly behind the title, starting with a different island every time.
const BG = ['lantern', 'frost', 'bamboo', 'ember', 'sakura']; let bgI = Math.floor(Math.random() * BG.length), titleCovers = false, bgT = 0;
function nextBg() {
  const im = new Image(), id = BG[bgI++ % BG.length]; im.onload = () => { if (started) return; im.className = 'bg'; im.alt = ''; $('t-bg').appendChild(im); requestAnimationFrame(() => requestAnimationFrame(() => im.classList.add('in'))); $('t-where').textContent = THEMES[id].name; audio.at(id); setTimeout(() => { if (!started) titleCovers = true; [...$('t-bg').children].slice(0, -1).forEach(o => o.remove()); }, 2300); }; im.src = `bg/${id}.webp`;
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { audio.unlock(); audio.set(settings.sound, settings.volume); audio.setMusic(settings.music, settings.musicVol); }, { once: true });
// the music belongs to the island you are looking at
function musicPlace() { if (!started) return; let id = theme.id, best = 46; for (const o of Object.values(near.list)) { const d = Math.hypot(controls.target.x - o.pos.x, controls.target.z - o.pos.z); if (d < best) { best = d; id = o.id; } } audio.at(id); }

function titleScreen() {
  $('t-continue').style.display = saved ? '' : 'none'; $('t-continue').querySelector('small').textContent = saved ? `${islandName} · Day ${city.s.day} · ${Math.floor(city.s.people)} people` : '';
  $('t-menu').classList.toggle('has-save', !!saved); $('t-play').setAttribute('aria-label', saved ? 'New island' : 'Start game'); $('title').classList.remove('hidden'); nextBg(); bgT = setInterval(nextBg, 11000);
}
$('t-continue').onclick = () => { $('island-name').value = islandName; begin(); };
$('t-play').onclick = () => openSelect();
$('t-worlds').onclick = () => worldList();
$('t-create').onclick = () => openCreate();
$('t-settings').onclick = () => openSheet('settings');
$('title').addEventListener('keydown', e => { const b = [...$('t-menu').children].filter(x => x.style.display !== 'none'), k = b.indexOf(document.activeElement), d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); b[(k + d + b.length) % b.length].focus(); });
addEventListener('keydown', e => { if (!started && !sheets().length && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key) && !$('title').contains(document.activeElement)) { e.preventDefault(); [...$('t-menu').children].find(x => x.style.display !== 'none').focus(); } });

// ---------- what's new ----------
const newsSeen = () => Number(store.get('tidetown.news') || 0);
function showNews() {
  const n = NEWS[0]; $('news-img').src = n.img; $('news-date').textContent = `What's new · ${n.date}`; $('news-title').textContent = n.title; $('news-list').innerHTML = n.points.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('');
  store.set('tidetown.news', String(n.id)); $('t-news').classList.remove('dot'); openSheet('news');
}
$('t-news').onclick = showNews; $('news-ok').onclick = () => closeSheet('news');
$('t-news').classList.toggle('dot', newsSeen() < NEWS[0].id);

// ---------- choose an island ----------
function openSelect() {
  const row = $('islands'); row.innerHTML = '';
  // Choosing an island is part of the Island Pass. The free game goes straight to naming its one island.
  $('start').classList.toggle('free', !hasPass); $('start-title').textContent = hasPass ? 'Choose your island' : 'Name your island';
  $('start-pass').onclick = () => openPass('Choosing your island comes with the Island Pass.');
  let chosen = 'sakura';
  for (const isl of hasPass ? ISLANDS : []) {
    const c = document.createElement('button'); c.type = 'button'; c.className = 'island open' + (isl.id === chosen ? ' selected' : '');
    c.innerHTML = `<div class="art" style="background:${isl.art}"><img src="${isl.img}" alt="" /></div><div class="iname">${isl.name}</div><div class="idesc">${isl.desc}</div><dl>${Object.entries(THEMES[isl.id].facts).map(([k, v]) => `<dt>${{ Good: 'Good for', Level: 'Difficulty' }[k] || k}</dt><dd>${v}</dd>`).join('')}</dl>`;
    c.onclick = () => { chosen = isl.id; row.querySelectorAll('.island').forEach(x => x.classList.toggle('selected', x === c)); $('island-name').placeholder = isl.name; audio.at(isl.id); audio.click(600); };
    row.appendChild(c);
  }
  const fresh = !saved && !started, replace = !fresh && !hasPass && worldKeys().length;
  $('island-name').value = ''; $('island-name').placeholder = 'Sakura Isle'; $('start-note').textContent = replace ? `The free game keeps one island, so this replaces ${islandName}.` : ''; $('btn-start').textContent = 'Start';
  $('btn-start').onclick = () => { if (fresh && chosen === theme.id) return begin(); if (replace && !confirm(`Start a new island? ${islandName} will be replaced and cannot be brought back.`)) return; createWorldSave({ theme: chosen, name: ($('island-name').value || THEMES[chosen].name).trim().slice(0, 32) }); };
  openSheet('start'); $('island-name').focus();
}
function begin() {
  islandName = ($('island-name').value || theme.name).trim().slice(0, 32);
  $('brand').textContent = islandName;
  closeSheet('start'); $('title').classList.add('hidden'); clearInterval(bgT); titleCovers = false; $('t-bg').innerHTML = ''; camera.clearViewOffset(); tellGrown();
  document.body.classList.add('playing');
  started = true; intro = 0;
  audio.unlock(); audio.set(settings.sound, settings.volume); audio.setMusic(settings.music, settings.musicVol); audio.at(theme.id);
  save(true);
  if (!saved) setTimeout(() => toast('Pick a category below, then a tool. Drag to draw paths, or to size a home.', 4200), 2600);
}
$('island-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-start').click(); });
$('brand').textContent = islandName;

// ---------- loop ----------
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight); hl.setSize(innerWidth, innerHeight); ao.setSize(innerWidth, innerHeight);
  cine.uniforms.uRes.value.set(innerWidth, innerHeight);
});
const clock3 = new THREE.Clock();
let elapsed = 0, hudT = 0, intro = -1;
const sunTint = new THREE.Color(), sunScreen = new THREE.Vector3(), introFrom = new THREE.Vector3(70, 60, 95), introTo = new THREE.Vector3(18, 22, 28);
window.__tidetown = { life, openPanel, setSpeed, audio, wild, fx, theme, makeVillager, scene, meet, pickVillager, follow, near, unlockIsland, flyTo, frame: d => frame(d), city, world, hl, env, flow, select, ghostAt, tilePos, camera, controls, settings, applyQuality, setTool: k => pickTool(k), setHour: h => { city.s.hour = h; }, begin, render: () => frame(0), terraform: (op, x, z, r, t) => { world.terraform(op, x, z, r, 1, t, world.heightAt(x, z), city.locked); city.settle(); }, plan, plotFor, pickPoint, placeAt: (type, i, j, o) => city.place(type, i, j, o), snapshot: () => snapshot(), renderer, composer };
function frame(dtIn) {
  const raw = dtIn ?? clock3.getDelta(), dt = Math.min(raw, 0.05); frameN++;
  if (dtIn === undefined) keepSmooth(raw);
  if (frameN % 3 === 1) renderer.shadowMap.needsUpdate = true;
  elapsed += dt;
  const gm = started ? dt * speeds[speedI] : dt * 0.4;
  city.update(dt, gm, elapsed);
  env.update({ day: city.s.day, hour: city.s.hour, dtGame: gm / 60, dt, camera, target: controls.target, petals, maple: mapleMat });
  world.focusShadows(controls.target.x, controls.target.z, camera.position.distanceTo(controls.target));
  world.setTime(started ? city.s.hour : 16.9, started ? env.st.cloud : 0); // golden hour behind the title
  world.update(dt, camera);
  flow.setRain(env.st.rain);
  flow.update(dt);
  petals.update(dt);
  near.update(dt); placeChips();
  $('btn-home').classList.toggle('show', started && Math.hypot(controls.target.x, controls.target.z) > HALF * 0.9);
  updatePonds(dt);
  const night = world.state.night;
  setNight(night); lampsOn(night > 0.25); natureStep(dt);
  faces.update(city, elapsed, world.state.day, !document.body.classList.contains('photo'));
  life.update(dt, { time: elapsed, night, rain: env.st.rain, camera, day: world.state.day });
  fx.update(dt, { night, day: world.state.day, hour: city.s.hour, rain: env.st.rain, target: controls.target, cold: theme.id === 'frost' });
  updateLook(camera, world.state.sunDir, sunTint.copy(world.sun.color).multiplyScalar(world.sun.intensity / 4.1), world.state.day, dt);
  updateLights(dt, night);
  hl.update(dt);
  terraformStep(dt);
  env.setLight(0.35 + world.state.day * 0.65);
  audio.update(dt, { rain: env.st.rain, night, wind: 0.3 + env.st.cloud * 0.4 });

  // god rays when the sun is low and the sky is clear
  sunScreen.copy(world.state.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
  const facing = sunScreen.z < 1 ? 1 : 0, low = 1 - THREE.MathUtils.smoothstep(world.state.sunDir.y, 0.25, 0.7);
  rays.uniforms.uSun.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5);
  rays.uniforms.uStrength.value = facing * (0.25 + low * 0.75) * world.state.day * (1 - env.st.cloud) * 0.9;
  rays.uniforms.uAspect.value = innerWidth / innerHeight;
  bloom.strength = 0.22 + night * 0.7;
  cine.uniforms.uTime.value = elapsed; cine.uniforms.uNight.value = night; cine.uniforms.uGrain.value = settings.grain ? 1 : 0;
  cine.uniforms.uFocus.value = 0.5;
  cine.uniforms.uBlur.value = settings.tiltShift ? THREE.MathUtils.clamp((camera.position.distanceTo(controls.target) - 10) / 60, 0.2, 1) : 0;

  if (!started) { // the island turns slowly behind the start screen
const a = 0.7 + elapsed * 0.035; camera.position.set(Math.cos(a) * 40, innerWidth > 900 ? 17 : 27, Math.sin(a) * 40); controls.target.set(0, 0, 0); camera.lookAt(0, 1.5, 0);
    if (innerWidth > 900) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight); else camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.2, innerWidth, innerHeight);
  } else if (intro >= 0 && intro < 1) {
    intro = Math.min(1, intro + dt * 0.45); const e = 1 - Math.pow(1 - intro, 3);
    camera.position.lerpVectors(camera.position.clone(), introTo, e * 0.12 + 0.02); controls.target.lerp(new THREE.Vector3(0, 0.6, 0), 0.08);
    controls.update();
  } else {
    flyStep(dt); cameraKeys(dt); folkStep(dt); if (!fly) clampPan(); controls.update();
  }
  if ((hudT += dt) > 0.25) { hudT = 0; hud(); musicPlace(); }
  thumbStep();
  if (!started && titleCovers) return; // the title pictures cover the island, so there is nothing to draw
  composer.render();
}
if (!params.get('test')) renderer.setAnimationLoop(() => frame());
// draw the wall and roof textures ahead of time, one per idle moment, so the first drag never stalls
['brick', 'siding', 'stucco', 'shingle', 'terracotta', 'ashlar', 'concrete', 'asphalt', 'wood', 'moss'].forEach((n, k) => setTimeout(() => tex(n), 1500 + k * 260));
hud();
titleScreen(); paintFree();
if (saved && newsSeen() < NEWS[0].id && !params.get('test') && sessionStorage.getItem('tidetown.next') !== 'play') setTimeout(() => { if (!started && !sheets().length) showNews(); }, 1400);
{ const next = sessionStorage.getItem('tidetown.next'); sessionStorage.removeItem('tidetown.next'); if (next === 'play' && saved) { $('island-name').value = islandName; begin(); } }
requestAnimationFrame(() => setTimeout(() => $('loader').classList.add('done'), 300));
