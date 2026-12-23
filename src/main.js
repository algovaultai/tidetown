// Tidetown: a small island city builder for the browser.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createWorld, worldToTile, tileToWorld, N, TILE, LAND_Y } from './world.js';
import { createCity } from './city.js';
import { TYPES, setNight } from './buildings.js';
import { createHighlighter } from './highlight.js';

const SLOT_KEY = 'tidetown.slot1';
const $ = id => document.getElementById(id);

// ---------- renderer, camera, post ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 6000);
camera.position.set(30, 30, 40);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0, 0);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 14; controls.maxDistance = 150;
controls.maxPolarAngle = Math.PI * 0.44; controls.minPolarAngle = 0.15;
controls.screenSpacePanning = false;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

// ---------- game ----------
let saved = null;
try { saved = JSON.parse(localStorage.getItem(SLOT_KEY) || 'null'); } catch { saved = null; }
const params = new URLSearchParams(location.search);
const seed = saved?.seed ?? (Number(params.get('seed')) || Math.floor(Math.random() * 1e9));
const world = createWorld(renderer, scene, seed);
const city = createCity(scene, world, saved);
const hl = createHighlighter(scene, camera, composer, [world.water, world.sky, city.carGroup, world.grass.mesh]);
hl.passes.forEach(p => composer.addPass(p));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const clampPan = () => { const lim = N * TILE * 0.5; controls.target.x = THREE.MathUtils.clamp(controls.target.x, -lim, lim); controls.target.z = THREE.MathUtils.clamp(controls.target.z, -lim, lim); controls.target.y = 0; };

// ---------- tools ----------
let tool = 'look';
const order = ['look', 'road', 'house', 'apartment', 'shop', 'office', 'park', 'tree', 'pier', 'bulldoze', 'lighthouse', 'ferris'];
const toolbar = $('toolbar');
for (const key of order) {
  const T = key === 'look' ? { name: 'Look', icon: '✋', cost: 0, color: '#9fb3c8' } : TYPES[key];
  const b = document.createElement('button');
  b.className = 'tool' + (T.locked ? ' locked' : '') + (key === tool ? ' active' : '');
  b.dataset.tool = key;
  b.innerHTML = `<span class="ico" style="background:${T.color}33">${T.icon}</span><span class="name">${T.name}</span><span class="price">${key === 'look' || key === 'bulldoze' ? '&nbsp;' : '$' + T.cost.toLocaleString()}</span>${T.locked ? '<span class="lock">PASS</span>' : ''}`;
  b.title = T.tip || 'Rotate and look around';
  b.onclick = () => {
    if (T.locked) return toast('Landmarks come with the Island Pass, coming soon');
    tool = key; document.querySelectorAll('.tool').forEach(x => x.classList.toggle('active', x.dataset.tool === key));
    setControlMode(); if (key !== 'look') select(null); ghostRefresh();
  };
  toolbar.appendChild(b);
}
function setControlMode() {
  const building = tool !== 'look';
  controls.mouseButtons = building ? { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.touches = building ? { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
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
function pick(e) {
  aim(e);
  const h = ray.intersectObject(world.terrain, false)[0];
  if (h) hit.copy(h.point); else { plane.constant = -LAND_Y; if (!ray.ray.intersectPlane(plane, hit)) return null; }
  const [i, j] = worldToTile(hit.x, hit.z);
  return inGrid(i, j) ? [i, j] : null;
}
// The building under the cursor, found on its real shape so tall towers are easy to point at.
function pickBuilding(e) {
  aim(e);
  const list = city.root.children.filter(o => o.userData.tile && city.tiles[o.userData.tile[1] * N + o.userData.tile[0]]?.type !== 'road');
  const h = ray.intersectObjects(list, true)[0];
  if (h) { let o = h.object; while (o && !o.userData.tile) o = o.parent; if (o) return o; }
  const t = pick(e); if (!t) return null;
  const cur = city.tiles[t[1] * N + t[0]];
  return cur && cur.type !== 'road' ? cur.obj : null;
}
const tilePos = (i, j) => { const p = tileToWorld(i, j); p.y = city.groundY(i, j); return p; };

let hover = null, lastEvent = null;
function ghostAt(t, e) {
  hover = t;
  if (tool === 'look') { hl.hover(e ? pickBuilding(e) : null); return null; }
  if (!t) { hl.clearCursor(); return null; }
  const why = city.check(tool, ...t), pos = tilePos(...t);
  if (tool === 'bulldoze') hl.remove({ pos, obj: city.tiles[t[1] * N + t[0]]?.obj || null });
  else hl.build({ type: tool, pos, ok: !why, rotY: TYPES[tool].road ? city.faceAngle(...t) : 0 });
  return why;
}
function ghostRefresh() { if (lastEvent) ghostAt(hover, lastEvent); }

// ---------- selection card ----------
const card = $('selcard');
let selected = null;
function select(obj) {
  selected = obj;
  if (!obj) { hl.select(null); card.classList.remove('show'); return; }
  const [i, j] = obj.userData.tile, t = city.tiles[j * N + i], T = TYPES[t.type];
  hl.select(obj, tilePos(i, j));
  card.querySelector('.ico').textContent = T.icon;
  card.querySelector('.ico').style.background = T.color + '33';
  card.querySelector('.name').textContent = T.name;
  card.querySelector('.meta').textContent = [T.people && `Home for ${T.people}`, T.jobs && `${T.jobs} jobs`, T.joy && 'Makes people happier', `Worth $${T.cost.toLocaleString()}`].filter(Boolean).join(' · ');
  card.classList.add('show');
  sfx(760);
}
$('sel-remove').onclick = () => {
  if (!selected) return;
  const [i, j] = selected.userData.tile; const p = tilePos(i, j);
  city.place('bulldoze', i, j); hl.ripple(p, hl.colors.remove); sfx(180); select(null); hud();
};
$('sel-close').onclick = () => select(null);
addEventListener('keydown', e => { if (e.key === 'Escape') { select(null); document.querySelector('[data-tool="look"]').click(); } });

// ---------- input: tap to build, drag to paint roads, trees, piers and removal ----------
let down = null, painting = false, lastTile = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  if (e.pointerType === 'touch' && activeTouches() > 1) { down = null; return; }
  down = { x: e.clientX, y: e.clientY, t: pick(e) }; lastTile = null;
  painting = tool !== 'look' && !!TYPES[tool]?.paint;
  if (painting && down.t) tryPlace(down.t);
});
canvas.addEventListener('pointermove', e => {
  lastEvent = e;
  const t = pick(e);
  const why = ghostAt(t, e);
  if (tool !== 'look' && t) tip(why ? why : `${TYPES[tool].name}${TYPES[tool].cost ? ' · $' + TYPES[tool].cost.toLocaleString() : ''}`, e);
  else tip(null);
  if (down && painting && t && (e.buttons & 1 || e.pointerType === 'touch')) tryPlace(t);
});
canvas.addEventListener('pointerup', e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (tool === 'look') { if (moved < 6) select(pickBuilding(e)); }
  else if (!painting && moved < 8 && down.t) { const why = tryPlace(down.t); if (why) toast(why); }
  down = null; painting = false;
});
canvas.addEventListener('pointerleave', () => { hl.clearCursor(); tip(null); lastEvent = null; });
const touches = new Set();
canvas.addEventListener('pointerdown', e => e.pointerType === 'touch' && touches.add(e.pointerId), true);
addEventListener('pointerup', e => touches.delete(e.pointerId), true);
addEventListener('pointercancel', e => touches.delete(e.pointerId), true);
const activeTouches = () => touches.size;

function tryPlace(t) {
  if (lastTile && lastTile[0] === t[0] && lastTile[1] === t[1]) return null;
  lastTile = t;
  const why = city.place(tool, ...t);
  if (!why) {
    sfx(tool === 'bulldoze' ? 180 : 520); hud();
    hl.ripple(tilePos(...t), tool === 'bulldoze' ? hl.colors.remove : hl.colors.ok);
    if (selected && !selected.parent) select(null);
    ghostRefresh();
  }
  return why;
}

// ---------- HUD ----------
const money = $('money'), popEl = $('pop'), jobs = $('jobs'), clock = $('clock');
function hud() {
  const s = city.s;
  money.textContent = '$' + Math.round(s.money).toLocaleString();
  money.style.color = s.money < 0 ? 'var(--bad)' : '';
  popEl.textContent = Math.floor(s.people).toLocaleString();
  jobs.textContent = s.jobs.toLocaleString();
  const h = Math.floor(s.hour), m = Math.floor((s.hour % 1) * 60);
  clock.textContent = `Day ${s.day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
const tipEl = $('tooltip');
function tip(text, e) { if (!text || matchMedia('(pointer: coarse)').matches) { tipEl.style.opacity = 0; return; } tipEl.textContent = text; tipEl.style.left = e.clientX + 'px'; tipEl.style.top = e.clientY + 'px'; tipEl.style.opacity = 1; }
let toastT = 0;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }

// speed: 1 real second = 1 game minute at 1x
const speeds = [1, 3, 8]; let speedI = 0;
$('btn-speed').onclick = () => { speedI = (speedI + 1) % speeds.length; $('btn-speed').textContent = speeds[speedI] + 'x'; };

// ---------- saving ----------
function save(silent) {
  try { localStorage.setItem(SLOT_KEY, JSON.stringify({ seed, savedAt: Date.now(), ...city.serialize() })); if (!silent) toast('Saved'); }
  catch { toast('Could not save in this browser'); }
}
$('btn-save').onclick = () => save(false);
setInterval(() => save(true), 45000);
addEventListener('beforeunload', () => save(true));

function slots() {
  const el = $('slots'); el.innerHTML = '';
  let d = null; try { d = JSON.parse(localStorage.getItem(SLOT_KEY) || 'null'); } catch {}
  const row = document.createElement('div'); row.className = 'slot';
  row.innerHTML = `<div class="meta">Slot 1 · this island<small>${d ? `Day ${d.day} · ${d.people} people · saved ${new Date(d.savedAt).toLocaleString()}` : 'Not saved yet'}</small></div>`;
  const b = document.createElement('button'); b.className = 'btn small'; b.textContent = 'Save'; b.onclick = () => { save(false); slots(); };
  row.appendChild(b); el.appendChild(row);
  for (const n of [2, 3]) { const l = document.createElement('div'); l.className = 'slot locked'; l.innerHTML = `<div class="meta">Slot ${n}<small>More save slots with the Island Pass</small></div>`; el.appendChild(l); }
}
$('btn-menu').onclick = () => { slots(); $('menu').classList.remove('hidden'); };
$('btn-close').onclick = () => $('menu').classList.add('hidden');
$('btn-new').onclick = () => { if (confirm('Start a new island? This island in slot 1 will be replaced.')) { localStorage.removeItem(SLOT_KEY); removeEventListener('beforeunload', save); location.href = location.pathname + '?seed=' + Math.floor(Math.random() * 1e9); } };

// ---------- sound: tiny clicks made in code ----------
let ac = null;
function sfx(f) {
  try {
    ac ??= new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f, ac.currentTime); o.frequency.exponentialRampToValueAtTime(f * 1.6, ac.currentTime + 0.06);
    g.gain.setValueAtTime(0.06, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.14);
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.15);
  } catch {}
}

// ---------- loop ----------
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight); hl.setSize(innerWidth, innerHeight);
});
const clock3 = new THREE.Clock();
let elapsed = 0, hudT = 0;
window.__tidetown = { city, world, hl, select, ghostAt, tilePos, camera, controls, setTool: k => document.querySelector(`[data-tool="${k}"]`)?.click(), setHour: h => { city.s.hour = h; }, render: () => frame(0) };
function frame(dtIn) {
  const dt = dtIn ?? Math.min(clock3.getDelta(), 0.05);
  elapsed += dt;
  const gm = dt * speeds[speedI];      // game minutes passed
  city.update(dt, gm, elapsed);
  world.setTime(city.s.hour);
  world.update(dt);
  hl.update(dt);
  setNight(world.state.night);
  bloom.strength = 0.25 + world.state.night * 0.75;
  clampPan(); controls.update();
  if ((hudT += dt) > 0.2) { hudT = 0; hud(); }
  composer.render();
}
renderer.setAnimationLoop(() => frame());
hud();
requestAnimationFrame(() => setTimeout(() => $('loader').classList.add('done'), 300));
if (!saved) setTimeout(() => toast('Pick a tool below and tap the island to build'), 1200);
