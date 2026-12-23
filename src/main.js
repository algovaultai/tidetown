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
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- game ----------
let saved = null;
try { saved = JSON.parse(localStorage.getItem(SLOT_KEY) || 'null'); } catch { saved = null; }
const params = new URLSearchParams(location.search);
const seed = saved?.seed ?? (Number(params.get('seed')) || Math.floor(Math.random() * 1e9));
const world = createWorld(renderer, scene, seed);
const city = createCity(scene, world, saved);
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
    setControlMode(); ghostRefresh();
  };
  toolbar.appendChild(b);
}
function setControlMode() {
  const building = tool !== 'look';
  controls.mouseButtons = building ? { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.touches = building ? { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
}
setControlMode();

// ---------- picking and the ghost ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function pick(e) {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const h = ray.intersectObject(world.terrain, false)[0];
  if (h) hit.copy(h.point); else { plane.constant = -LAND_Y; if (!ray.ray.intersectPlane(plane, hit)) return null; }
  const [i, j] = worldToTile(hit.x, hit.z);
  return i >= 0 && j >= 0 && i < N && j < N ? [i, j] : null;
}
const ghost = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.98, 0.12, TILE * 0.98), new THREE.MeshBasicMaterial({ color: 0x7ee2a8, transparent: true, opacity: 0.45, depthWrite: false }));
ghost.visible = false; ghost.renderOrder = 5; scene.add(ghost);
let hover = null;
function ghostAt(t) {
  hover = t;
  if (!t || tool === 'look') { ghost.visible = false; tip(null); return; }
  const why = city.check(tool, ...t), p = tileToWorld(...t), k = world.kinds[t[1] * N + t[0]];
  ghost.position.set(p.x, (k === 'land' ? LAND_Y : 0.45) + 0.1, p.z);
  ghost.material.color.set(why ? 0xff7a6a : tool === 'bulldoze' ? 0xffb46a : 0x7ee2a8);
  ghost.visible = true;
  return why;
}
function ghostRefresh() { if (hover) ghostAt(hover); }

// ---------- input: tap to build, drag to paint roads, trees, piers and removal ----------
let down = null, painting = false, lastTile = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || tool === 'look') return;
  if (e.pointerType === 'touch' && activeTouches() > 1) { down = null; return; }
  down = { x: e.clientX, y: e.clientY, t: pick(e) }; painting = !!TYPES[tool]?.paint; lastTile = null;
  if (painting && down.t) tryPlace(down.t);
});
canvas.addEventListener('pointermove', e => {
  const t = pick(e);
  const why = ghostAt(t);
  if (tool !== 'look' && t) tip(why ? why : `${TYPES[tool].name}${TYPES[tool].cost ? ' · $' + TYPES[tool].cost.toLocaleString() : ''}`, e);
  else tip(null);
  if (down && painting && t && (e.buttons & 1 || e.pointerType === 'touch')) tryPlace(t);
});
canvas.addEventListener('pointerup', e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  if (!painting && moved < 8 && down.t) { const why = tryPlace(down.t); if (why) toast(why); }
  down = null; painting = false;
});
canvas.addEventListener('pointerleave', () => { ghost.visible = false; tip(null); });
const touches = new Set();
canvas.addEventListener('pointerdown', e => e.pointerType === 'touch' && touches.add(e.pointerId), true);
addEventListener('pointerup', e => touches.delete(e.pointerId), true);
addEventListener('pointercancel', e => touches.delete(e.pointerId), true);
const activeTouches = () => touches.size;

function tryPlace(t) {
  if (lastTile && lastTile[0] === t[0] && lastTile[1] === t[1]) return null;
  lastTile = t;
  const why = city.place(tool, ...t);
  if (!why) { sfx(tool === 'bulldoze' ? 180 : 520); hud(); ghostRefresh(); }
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
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight);
});
const clock3 = new THREE.Clock();
let elapsed = 0, hudT = 0;
window.__tidetown = { city, world, camera, controls, setTool: k => document.querySelector(`[data-tool="${k}"]`)?.click(), setHour: h => { city.s.hour = h; }, render: () => frame(0) };
function frame(dtIn) {
  const dt = dtIn ?? Math.min(clock3.getDelta(), 0.05);
  elapsed += dt;
  const gm = dt * speeds[speedI];      // game minutes passed
  city.update(dt, gm, elapsed);
  world.setTime(city.s.hour);
  world.update(dt);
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
