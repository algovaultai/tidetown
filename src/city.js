// The town: what stands where, coins, people, harmony, services, deliveries, levels, villagers and boats.
import * as THREE from 'three';
import { N, TILE, tileToWorld, rng } from './world.js';
import { openAll } from './pass.js';
import { FOLK, makeVillager, standStill } from './folk.js';
import { theme } from './themes.js';
import { TYPES, REACH, STYLES, TIER_NAME, tierOf, specOf, makeBuilding, makeRoad, makeBoat, bake } from './buildings.js';
import { dispose } from './arch.js';
import { createTraffic, spread } from './traffic.js';
import { levelOf, reward } from './levels.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const FACE = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
const idx = (i, j) => j * N + i;
const inside = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
const isNet = type => type === 'road' || type === 'street' || type === 'rail';
export const SERVICES = { school: '🏫 school', police: '🚓 police', fire: '🚒 fire', hospital: '🏥 hospital', post: '📮 mail' };

export function createCity(scene, world, saved, hooks = {}) {
  const root = new THREE.Group(); root.name = 'city'; scene.add(root);
  // A building covers one or more cells; every cell it covers points to the same record.
  const tiles = new Array(N * N).fill(null), blds = new Set();
  const s = { money: saved?.money ?? 25000, people: 0, jobs: 0, harmony: 0, best: saved?.best ?? 0, food: saved?.food ?? 150, stone: saved?.stone ?? 80, hungry: false, hour: saved?.hour ?? 8.5, day: saved?.day ?? 1, xp: saved?.xp ?? 0, income: 0, free: !!saved?.free, seen: saved?.seen || [] };
  let flow = null, level = 1, dirty = true, quiet = true;

  const kindAt = (i, j) => (inside(i, j) ? world.kinds[idx(i, j)] : 'deep');
  const at = (i, j) => (inside(i, j) ? tiles[idx(i, j)] : null);
  const isRoadK = k => tiles[k]?.type === 'road' || tiles[k]?.type === 'street', isStreetK = k => tiles[k]?.type === 'street', isRailK = k => tiles[k]?.type === 'rail' || !!tiles[k]?.rail;
  const isRoad = (i, j) => inside(i, j) && isRoadK(idx(i, j)), isRail = (i, j) => inside(i, j) && isRailK(idx(i, j));
  const unlocked = type => openAll || s.free || !TYPES[type].lvl || level >= TYPES[type].lvl;
  const occupied = (i, j) => !!at(i, j);
  // lowest and highest ground under a block of cells
  function ground(i, j, w = 1, d = 1) { let lo = 1e9, hi = -1e9, m = 0, n = 0; const a = tileToWorld(i, j); for (let z = 0; z <= d * 3; z++) for (let x = 0; x <= w * 3; x++) { const h = world.heightAt(a.x - 0.95 + x * (w * TILE - 0.1) / (w * 3), a.z - 0.95 + z * (d * TILE - 0.1) / (d * 3)); lo = Math.min(lo, h); hi = Math.max(hi, h); m += h; n++; } return { lo, hi, mean: m / n, range: hi - lo }; }
  const groundY = (i, j) => { const t = at(i, j); if (t && !isNet(t.type)) return t.y; return ['shallow', 'deep', 'beach'].includes(kindAt(i, j)) ? 0 : ground(i, j).mean; };
  const centre = (i, j, w, d) => { const p = tileToWorld(i, j); p.x += (w - 1) * TILE / 2; p.z += (d - 1) * TILE / 2; return p; };
  function* ring(i, j, w, d) { for (let x = 0; x < w; x++) { yield [i + x, j - 1, 0]; yield [i + x, j + d, 2]; } for (let z = 0; z < d; z++) { yield [i + w, j + z, 1]; yield [i - 1, j + z, 3]; } }
  const roadsBeside = t => { const o = []; for (const [a, b] of ring(t.i, t.j, t.w, t.d)) if (isRoad(a, b)) o.push(idx(a, b)); return o; };
  const railsBeside = t => { const o = []; for (const [a, b] of ring(t.i, t.j, t.w, t.d)) if (isRail(a, b)) o.push(idx(a, b)); return o; };
  // Which side faces a road: the side with the most road beside it.
  function autoRot(i, j, w, d) { const c = [0, 0, 0, 0]; for (const [a, b, q] of ring(i, j, w, d)) if (isRoad(a, b)) c[q]++; const m = Math.max(...c); return m ? c.indexOf(m) : 2; }
  const nearLand = (i, j) => DIRS.some(([x, z]) => ['land', 'beach', 'hill'].includes(kindAt(i + x, j + z)) || ['pier', 'stilt', 'floating'].includes(at(i + x, j + z)?.type));
  function nearWater(i, j) {
    for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { if (!inside(i + x, j + z)) continue; const k = kindAt(i + x, j + z), t = at(i + x, j + z); if (['shallow', 'beach', 'deep'].includes(k) || t?.type === 'pond' || t?.type === 'spring') return true; if (flow) { const p = tileToWorld(i + x, j + z); if (flow.depthAt(p.x, p.z) > 0.05) return true; } }
    return false;
  }

  // Can this go here? Returns null when it can, or the reason it can't. o: { w, d, floors }
  function check(type, i, j, o = {}) {
    const T = TYPES[type], w = o.w || T.fix?.[0] || 1, d = o.d || T.fix?.[1] || 1;
    if (T.locked) return 'Comes with the Island Pass';
    if (!unlocked(type)) return `Opens at town level ${T.lvl}`;
    if (type === 'bulldoze') return at(i, j) ? null : 'Nothing to remove';
    if (!inside(i, j) || !inside(i + w - 1, j + d - 1)) return 'Off the map';
    const c = s.free ? { cost: 0, stone: 0 } : specOf(type, w, d, o.floors);
    if (isNet(type)) { const t = at(i, j); if (t) { if (type === 'street' && t.type === 'road') return c.cost > s.money ? 'Not enough coins' : null; const straight = l => (l[0] || l[2]) !== (l[1] || l[3]) || !l.some(Boolean); if (type === 'rail' && isRoadK(idx(i, j)) && !t.rail) return straight(links(i, j, isRoad)) ? (c.cost > s.money ? 'Not enough coins' : null) : 'Track can only cross a straight road'; if (type !== 'rail' && t.type === 'rail') return straight(links(i, j, isRail)) ? (c.cost > s.money ? 'Not enough coins' : null) : 'Roads can only cross straight track'; return 'Something is already here'; } }
    else for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (at(i + x, j + z)) return 'Something is already here';
    if (c.cost > s.money) return `Costs ${c.cost.toLocaleString()} coins`;
    if (c.stone > s.stone) return `Needs ${c.stone} stone. Build a mine on a hill`;
    if (T.on === 'water') { const k = kindAt(i, j); return !(k === 'shallow' || k === 'beach') ? 'Build this in shallow water by the coast' : !nearLand(i, j) ? 'This must touch the coast' : null; }
    const g = ground(i, j, w, d);
    if (g.lo < 0.28) return 'Too close to the water';
    if (T.on === 'hill') return g.range < 0.7 ? 'Mines need a steep hillside' : null;
    if (type !== 'tree' && T.on !== 'any') { const lim = isNet(type) ? (type === 'rail' ? 1 : 1.5) : 1.5 + 0.35 * (w + d); if (g.range > lim) return 'Too steep. Use Level or Smooth first'; }
    if (flow) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const p = tileToWorld(i + x, j + z); if (flow.depthAt(p.x, p.z) > 0.12) return 'There is water here'; }
    if (T.water && !nearWater(i, j)) return 'Needs water within 2 tiles';
    if (T.road) { let ok = false; for (const [a, b] of ring(i, j, w, d)) if (isRoad(a, b)) { ok = true; break; } if (!ok) return 'Needs a road or path beside it'; }
    return null;
  }

  function links(i, j, test = isRoad) { return DIRS.map(([x, z]) => test(i + x, j + z)); }
  function downhill(i, j) { const p = tileToWorld(i, j); return Math.atan2(world.heightAt(p.x - 1, p.z) - world.heightAt(p.x + 1, p.z), world.heightAt(p.x, p.z - 1) - world.heightAt(p.x, p.z + 1)); }
  function draw(t, grown) {
    if (t.obj) { root.remove(t.obj); dispose(t.obj); }
    const p = centre(t.i, t.j, t.w, t.d); let o;
    if (isNet(t.type)) { t.y = ground(t.i, t.j).mean; const c = { x: p.x, y: t.y, z: p.z }; o = makeRoad(t.type, links(t.i, t.j, t.type === 'rail' ? isRail : isRoad), t.variant, c, world.heightAt, t.rail ? links(t.i, t.j, isRail) : null); }
    else { const side = t.rot % 2; o = makeBuilding(t.type, { variant: t.variant, w: side ? t.d : t.w, d: side ? t.w : t.d, style: t.style, floors: t.floors, lv: t.lv || 1 }); if (TYPES[t.type].road || TYPES[t.type].locked !== undefined || t.type === 'torii') o.rotation.y = FACE[t.rot]; if (t.type === 'mine') o.rotation.y = downhill(t.i, t.j); }
    if (o.userData.crops) o.userData.crops.userData.setGrowth(t.g ?? 0.2);
    o.position.set(p.x, t.y, p.z); o.userData.tile = [t.i, t.j]; if (grown && o.userData.sakura) o.userData.sakura.userData.grow.value = 1;
    root.add(o); t.obj = o; for (let z = 0; z < t.d; z++) for (let x = 0; x < t.w; x++) world.grass.setOccupied(t.i + x, t.j + z, t.type !== 'tree');
  }
  const redrawNet = (i, j) => { for (const [x, z] of [[0, 0], ...DIRS]) { const t = at(i + x, j + z); if (t && isNet(t.type)) draw(t, true); } };
  function put(t) { t.w ??= 1; t.d ??= 1; t.k = idx(t.i, t.j); for (let z = 0; z < t.d; z++) for (let x = 0; x < t.w; x++) tiles[idx(t.i + x, t.j + z)] = t; blds.add(t); }
  function settle() { const list = world.commitTerrain(); if (!list) return; hooks.onTerrain?.(); const seen = new Set(); for (const [i, j] of list) { const t = at(i, j); if (t && !seen.has(t)) { seen.add(t); if (isNet(t.type)) draw(t, true); else if (t.type === 'tree' || t.type === 'spring') { t.y = ground(t.i, t.j).mean; if (t.obj) t.obj.position.y = t.y; } } } }

  function place(type, i, j, o = {}) {
    if (type === 'road' && at(i, j)?.type === 'street') return 'Something is already here';
    if (TYPES[type].fix && !o.w) o = { ...o, w: TYPES[type].fix[0], d: TYPES[type].fix[1] };
    const why = check(type, i, j, o); if (why && !(o.free && /coins|stone|level/.test(why))) return why;
    if (type === 'bulldoze') return remove(at(i, j));
    const T = TYPES[type], c = specOf(type, o.w || 1, o.d || 1, o.floors), old = at(i, j);
    if (!o.free && !s.free) { s.money -= c.cost; s.stone -= c.stone; gain(Math.max(1, Math.round(c.cost / 60))); }
    if (old && isNet(type)) { if (type === 'rail') old.rail = true; else if (old.type === 'rail') { old.type = type; old.rail = true; } else old.type = type; redrawNet(i, j); changed(); return null; }
    const t = { type, i, j, w: o.w || 1, d: o.d || 1, variant: o.variant ?? Math.floor(Math.random() * 1e6), g: 0.05, lv: 1, stock: 0.4 };
    if (T.styled) t.style = o.style || 'japan'; if (T.floors) t.floors = o.floors || T.floors[0]; t.rot = o.rot ?? autoRot(i, j, t.w, t.d);
    const g = ground(i, j, t.w, t.d); t.y = T.on === 'water' ? 0 : g.mean;
    if (T.on === 'land' && type !== 'tree' && !isNet(type) && g.range > 0.05) { const p = centre(i, j, t.w, t.d); world.flatten(p.x - t.w, p.z - t.d, p.x + t.w, p.z + t.d, t.y, occupied); settle(); }
    put(t); draw(t, o.silent); if (isNet(type)) redrawNet(i, j);
    if (!o.silent && !isNet(type)) { t.obj.scale.setScalar(0.01); t.obj.userData.grow = 0; }
    changed(); return null;
  }
  function remove(t) {
    if (!t) return 'Nothing to remove'; const c = specOf(t.type, t.w, t.d, t.floors);
    root.remove(t.obj); dispose(t.obj); blds.delete(t); for (let z = 0; z < t.d; z++) for (let x = 0; x < t.w; x++) { tiles[idx(t.i + x, t.j + z)] = null; world.grass.setOccupied(t.i + x, t.j + z, false); }
    if (!s.free) { s.money += Math.round(c.cost * 0.4); s.stone += Math.round(c.stone * 0.5); s.xp = Math.max(0, s.xp - Math.round(c.cost / 60)); } // no farming levels by building and removing
    if (isNet(t.type)) redrawNet(t.i, t.j); changed(); return null;
  }
  function changed() { dirty = true; hooks.onChange?.(); }

  // ---- levels ----
  function gain(xp) { s.xp += xp; const l = levelOf(s.xp); while (level < l) { level++; if (!quiet) { s.money += reward(level); hooks.onLevel?.(level, Object.keys(TYPES).filter(k => TYPES[k].lvl === level)); } } }

  // ---- harmony, services and homes ----
  function harmonyAt(t) { let h = 0; const seen = new Set(); for (let z = -3; z < t.d + 3; z++) for (let x = -3; x < t.w + 3; x++) { const o = at(t.i + x, t.j + z); if (!o || o === t || seen.has(o)) continue; const reach = REACH[o.type], dx = Math.max(-x, x - t.w + 1, 0), dz = Math.max(-z, z - t.d + 1, 0); if (!reach || Math.max(dx, dz) > reach) continue; seen.add(o); h += TYPES[o.type].joy || 0; } if (t.style && t.type === 'house') h += tierOf(t.w * t.d) - 1; t.sour = 0; for (const o of seen) if ((TYPES[o.type].joy || 0) < 0) t.sour -= TYPES[o.type].joy; return Math.max(0, h); }
  let cap = 0, fleet = [], homes = [], shops = [], farms = [], net = { road: 0, street: 0, rail: 0 };
  function recount() {
    dirty = false; cap = 0; s.jobs = 0; homes = []; shops = []; farms = []; fleet = []; net = { road: 0, street: 0, rail: 0 }; let hs = 0; const stations = [], cover = {};
    for (const t of blds) { const T = TYPES[t.type]; if (isNet(t.type)) net[t.type]++; t.spec = specOf(t.type, t.w, t.d, t.floors, t.lv); s.jobs += t.spec.jobs; if (T.home) homes.push(t); if (T.shop) shops.push(t); if (T.farm || T.mine || t.type === 'pier') farms.push(t); if ((T.serve && !T.as) || t.type === 'station' || t.type === 'airport') { fleet.push(t); t.next ??= 2 + Math.random() * 6; } if (t.type === 'station') stations.push(t); if (T.serve) { const m = (cover[T.as || t.type] ??= new Set()); for (const k of spread(roadsBeside(t), isRoadK, T.serve).keys()) m.add(k); } }
    for (const t of homes) { t.h = Math.min(1, harmonyAt(t) / 6); hs += t.h; t.roads = roadsBeside(t); t.has = {}; for (const q of ['school', 'police', 'fire', 'hospital', 'post']) t.has[q] = !!cover[q] && t.roads.some(k => cover[q].has(k)); cap += t.spec.people * (0.65 + 0.35 * t.h); }
    cap = Math.round(cap); s.harmony = homes.length ? Math.round((hs / homes.length) * 100) : 0; s.people = Math.min(s.people, cap); traffic.planTrains(stations);
  }
  const served = t => Object.keys(SERVICES).filter(q => (q === 'post' ? t.has?.post && (t.mail || 0) > 0 : t.has?.[q]));
  // What a home still needs for its next star.
  function wish(t) { const n = served(t).length, L = t.lv || 1; if (L >= 3) return null; const [h, q] = L === 1 ? [0.3, 2] : [0.6, 4], out = []; if (t.h < h) out.push(`${Math.round(h * 100)}% harmony`); if (n < q) out.push(`${q - n} more service${q - n > 1 ? 's' : ''}`); return out; }
  // How people feel, from their own home and the town around it: 0 angry .. 1 happy.
  function moodOf(t) { if (!t) return 0.5; let m = 0.24 + (t.h || 0) * 0.42 + Math.min(4, served(t).length) * 0.075 + (shops.length ? 0.08 : 0) - (t.sour || 0) * 0.075; if (s.hungry) m -= 0.4; else if (s.food < s.people * 0.3) m -= 0.12; if (s.jobs < s.people * 0.5) m -= 0.1; return Math.max(0, Math.min(1, m)); }
  const face = m => (m > 0.55 ? 2 : m < 0.3 ? 0 : 1);
  function moods() { const n = [0, 0, 0]; let all = 0, w = 0; for (const t of homes) { const p = t.spec?.people || 1, m = moodOf(t); t.mood = m; n[face(m)] += p; all += m * p; w += p; } const live = Math.floor(s.people), k = w ? live / w : 0; const a = Math.round(n[0] * k), h = Math.round(n[2] * k); return { angry: a, happy: h, ok: Math.max(0, live - a - h), avg: w ? all / w : 0.5 }; }
  const homeOf = w => homes[(w.id * 7 + (w.seed ??= Math.floor(Math.random() * 97))) % Math.max(1, homes.length)];
  function whyMood(t) { if (s.hungry) return 'There is not enough to eat. Please build a farm.'; if (!t) return ''; const m = moodOf(t); if (m >= 0.55) return ''; const bad = t.sour > 0 ? [...blds].filter(o => (TYPES[o.type].joy || 0) < 0 && Math.abs(o.i + o.w / 2 - t.i - t.w / 2) < 3 + (o.w + t.w) / 2 && Math.abs(o.j + o.d / 2 - t.j - t.d / 2) < 3 + (o.d + t.d) / 2)[0] : null; if (bad) return `I live right beside the ${TYPES[bad.type].name.toLowerCase()}. The noise never stops.`; if ((t.h || 0) < 0.35) return 'My street is so grey. A garden, a playground or a few trees would help.'; const miss = Object.keys(SERVICES).find(q => !t.has?.[q]); return miss ? `We have no ${SERVICES[miss].split(' ')[1]} near my home.` : ''; }
  function describe(t) {
    const T = TYPES[t.type], c = t.spec || specOf(t.type, t.w, t.d, t.floors, t.lv), size = t.w * t.d > 1 ? `${t.w} by ${t.d} · ` : ''; let name = T.name, meta = T.tip;
    if (t.type === 'house') name = `${STYLES[t.style].name} ${TIER_NAME[tierOf(t.w * t.d)].toLowerCase()}`; else if (t.type === 'tower') name = `${STYLES[t.style].name} penthouse tower`;
    if (T.home) { const w = wish(t), got = served(t).map(q => SERVICES[q].split(' ')[0]).join(' '); meta = `${size}${t.floors ? t.floors + ' floors · ' : ''}home for ${Math.round(c.people * (0.65 + 0.35 * (t.h || 0)))} · harmony ${Math.round((t.h || 0) * 100)}% ${got}`; meta = ['😠 Angry', '😐 Neutral', '😊 Happy'][face(moodOf(t))] + ' · ' + meta; const wm = whyMood(t); if (wm) meta += `\n“${wm}”`; meta += w === null ? '\nTop grade home' : w.length ? `\nNext star: ${w.join(' and ')}` : '\nUpgrading soon'; }
    else if (T.shop) meta = `${size}${c.jobs} jobs · stock ${Math.round((t.stock || 0) * 100)}%\n${(t.stock || 0) < 0.25 ? 'Low stock. Vans from a depot, station or airport refill it' : 'Well stocked shops earn more'}`;
    else if (T.farm) meta = `${Math.round((t.g ?? 0) * 100)}% grown · harvest gives ${T.farm} food${T.water && !nearWater(t.i, t.j) ? ' · needs water nearby' : ''}${hooks.season?.() === 3 ? ' · resting for winter' : ''}`;
    else if (T.mine) meta = `${T.jobs} jobs · digs about 1.6 stone an hour`;
    else if (t.type === 'station') { const n = traffic.trains.filter(x => x.key.split('-').includes(String(t.k))).length; meta = `${c.jobs} jobs · running cost ${T.up} an hour\n${n ? `${n} train line${n > 1 ? 's' : ''} running` : railsBeside(t).length ? 'Join this track to another station to run a train' : 'Lay railway track beside this station'}`; }
    else if (T.serve) meta = `${c.jobs} jobs · running cost ${T.up} an hour\nServes ${t.type === 'depot' ? shops.length + ' shops' : homes.filter(h => h.has?.[t.type]).length + ' of ' + homes.length + ' homes'} along the roads`;
    else if (t.type === 'airport') meta = `${c.jobs} jobs · running cost ${T.up} an hour\nEach landing brings visitors and goods`;
    else if (T.floors) meta = `${size}${t.floors} floors · ${c.jobs} jobs`;
    else if (T.lib) meta = T.tip; else if (REACH[t.type] && T.joy > 0) meta = `Adds harmony to homes within ${REACH[t.type]} tile${REACH[t.type] > 1 ? 's' : ''}`; else if (t.type === 'spring') meta = 'Water flows from here and runs downhill';
    return { name, meta, stars: T.home ? t.lv || 1 : 0, icon: T.icon, color: T.color };
  }

  // ---- villagers walk the paths ----
  const walkers = [], walkGroup = new THREE.Group(); root.add(walkGroup); const r = rng(99);
  const traffic = createTraffic(walkGroup, world, { roadsBeside, railsBeside, isRoadK, isStreetK, isRailK, trainArrived: () => { const v = 90 + Math.min(160, s.people); s.money += v; gain(4); hooks.onTrip?.('train', v); } });
  let roadList = [], roadT = 0, walkT = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), side = new THREE.Vector3(), rand = a => a[Math.floor(Math.random() * a.length)];
  const nextTo = ([i, j], not) => { const a = DIRS.map(([x, z]) => [i + x, j + z]).filter(([x, z]) => isRoad(x, z)), b = not ? a.filter(([x, z]) => x !== not[0] || z !== not[1]) : a; return rand(b.length ? b : a); };
  function updateWalkers(dt, realDt) {
    walkT += dt; if ((roadT -= dt) < 0) { roadT = 1; roadList = []; for (const t of blds) if (isRoadK(t.k)) roadList.push([t.i, t.j]); }
    const want = roadList.length < 3 ? 0 : Math.min(FOLK.length, Math.floor(roadList.length / 2), Math.floor(s.people / 3) + 2);
    if (walkers.length < want && Math.random() < dt * 1.5) { const f = rand(roadList), to = isRoad(...f) && nextTo(f); if (to) { const id = rand(FOLK.map((_, n) => n).filter(n => !walkers.some(w => w.id === n))), mesh = makeVillager(id); walkGroup.add(mesh); walkers.push({ id, mesh, from: f, to, t: Math.random(), speed: 0.32 + Math.random() * 0.22, side: Math.random() < 0.5 ? -1 : 1, ph: Math.random() * 6 }); } }
    const kill = k => { walkGroup.remove(walkers[k].mesh); walkers[k].gone = true; walkers.splice(k, 1); }; while (walkers.length > want) kill(walkers.length - 1);
    for (let k = walkers.length - 1; k >= 0; k--) {
      const c = walkers[k]; if (c.hold !== undefined) { c.mesh.rotation.y += Math.atan2(Math.sin(c.hold - c.mesh.rotation.y), Math.cos(c.hold - c.mesh.rotation.y)) * Math.min(1, realDt * 7); continue; } if (!isRoad(...c.from) || !isRoad(...c.to)) { kill(k); continue; } c.t += (dt * c.speed) / TILE; if (c.t >= 1) { const n = nextTo(c.to, c.from); if (!n) { kill(k); continue; } c.from = c.to; c.to = n; c.t -= 1; }
      A.copy(tileToWorld(...c.from)); B.copy(tileToWorld(...c.to)); side.set(B.z - A.z, 0, A.x - B.x).normalize().multiplyScalar((isStreetK(idx(...c.to)) ? 0.84 : 0.5) * c.side); const m = c.mesh; m.position.lerpVectors(A, B, c.t).add(side); m.position.y = world.heightAt(m.position.x, m.position.z) + 0.06 + Math.abs(Math.sin(walkT * 21 * c.speed + c.ph)) * 0.012; m.rotation.y = Math.atan2(B.x - A.x, B.z - A.z);
    }
  }
  const boats = [], R = N * TILE * 0.55; for (let k = 0; k < 4; k++) { const m = bake(makeBoat(rng(500 + k))); root.add(m); boats.push({ m, a: (k / 4) * Math.PI * 2, rad: R + 6 + k * 4, sp: (0.012 + k * 0.003) * (k % 2 ? 1 : -1) }); }
  function updateBoats(dt, time) { for (const b of boats) { b.a += b.sp * dt; b.m.position.set(Math.cos(b.a) * b.rad, Math.sin(time * 1.1 + b.a * 5) * 0.06 - 0.05, Math.sin(b.a) * b.rad * 0.9); b.m.rotation.set(Math.sin(time * 0.9 + b.a) * 0.04, Math.atan2(-Math.sin(b.a) * Math.sign(b.sp), Math.cos(b.a) * 0.9 * Math.sign(b.sp)), Math.cos(time * 0.8 + b.a) * 0.05); } }

  // ---- vans, patrols and commuters ----
  const reachable = (t, list) => { const m = new Set(spread(roadsBeside(t), isRoadK, TYPES[t.type].serve || 80).keys()); return list.filter(h => (h.roads || roadsBeside(h)).some(k => m.has(k))); };
  const KIND = { post: 'post', depot: 'van', station: 'van', airport: 'van', police: 'police', fire: 'fire', hospital: 'ambulance', school: 'bus' };
  let carT = 3;
  function dispatch(dt) {
    for (const t of fleet) {
      t.next -= dt; if (t.next > 0) continue; const goods = KIND[t.type] === 'van'; t.next = t.type === 'post' ? 4 + Math.random() * 3 : goods ? 5 + Math.random() * 4 : 14 + Math.random() * 16;
      if (goods) { const l = reachable(t, shops).sort((a, b) => (a.stock || 0) - (b.stock || 0)); if (l[0] && (l[0].stock || 0) < 0.8) { const to = l[0]; to.stock = Math.min(1, (to.stock || 0) + 0.1); traffic.send('van', t, to, () => { to.stock = 1; s.money += 25; gain(2); hooks.onTrip?.('goods', 25); }); } }
      else if (t.type === 'post') { const l = reachable(t, homes).sort((a, b) => (a.mail || 0) - (b.mail || 0)); if (l[0] && (l[0].mail || 0) < 30) { const to = l[0]; to.mail = Math.max(to.mail || 0, 0.5); traffic.send('post', t, to, () => { to.mail = 48; gain(1); }); } }
      else { const l = reachable(t, homes); if (l.length) traffic.send(KIND[t.type], t, rand(l)); }
    }
    if ((carT -= dt) < 0) { carT = 1.6 + Math.random() * 2; const own = traffic.vehicles.filter(v => v.kind === 'car').length, work = [...shops, ...fleet]; if (net.street > 3 && homes.length && work.length && own < Math.min(26, net.street / 4, s.people / 6)) traffic.send('car', rand(homes), rand(work)); }
  }

  const wet = new Map(); let wetT = 0, hourT = 0, upT = 0;
  const watered = t => { if (!wet.has(t.k)) wet.set(t.k, nearWater(t.i, t.j)); return wet.get(t.k); };
  function update(dt, gameMinutes, time) {
    if (dirty) recount(); if ((wetT += dt) > 3) { wetT = 0; wet.clear(); }
    const gh = gameMinutes / 60, sp = Math.min(4, gameMinutes ? Math.max(1, gameMinutes / Math.max(dt, 1e-3)) : 0), mdt = Math.min(dt, 0.1) * sp;
    for (const t of blds) {
      const u = t.obj.userData; if (u.grow !== undefined) { const g = (u.grow += dt * 2.4); t.obj.scale.setScalar(g < 1 ? 1 - Math.pow(1 - g, 3) + Math.sin(g * Math.PI) * 0.08 : 1); if (g >= 1) { t.obj.scale.setScalar(1); delete u.grow; } }
      if (u.sakura) { const v = u.sakura.userData.grow; if (v.value < 1) v.value = Math.min(1, v.value + dt * 0.16); }
      if (u.tick) u.tick(t.type === 'airport' ? mdt : dt, () => { const v = 260 + Math.min(500, s.people * 1.5); s.money += v; s.food += 40; gain(8); for (const q of shops) q.stock = Math.min(1, (q.stock || 0) + 0.15); hooks.onTrip?.('plane', Math.round(v)); }, s.hour);
    }
    s.hour += gh; if (s.hour >= 24) { s.hour -= 24; s.day++; }
    const employed = Math.min(s.people, s.jobs), work = s.jobs ? employed / s.jobs : 0, seasonF = [1, 1.15, 0.9, 0][hooks.season?.() ?? 0];
    for (const t of farms) { const T = TYPES[t.type]; if (T.farm) { t.g = Math.min(1, (t.g ?? 0) + (gh / 30) * work * seasonF * (!T.water || watered(t) ? 1 : 0)); if (t.g >= 1) { s.food += T.farm; t.g = 0; gain(2); hooks.onHarvest?.(t, T.farm); } if (Math.abs(t.g - (t.shown ?? -1)) > 0.04) { t.shown = t.g; t.obj.userData.crops?.userData.setGrowth(t.g); } } else if (T.mine) s.stone += gh * 1.6 * work; else s.food += gh * 0.35; }
    for (const t of shops) t.stock = Math.max(0, (t.stock || 0) - gh * 0.03); for (const t of homes) if (t.mail > 0) t.mail -= gh;
    s.food -= s.people * 0.03 * gh;
    if (s.food < s.people * 0.25 && s.money > 400 && fleet.some(t => t.type === 'depot' || t.type === 'station')) { const b = Math.min(20, s.people * 0.06 * gh); s.food += b; s.money -= b * 5; } // the depot buys food in
    if (s.food <= 0) { s.food = 0; if (!s.hungry) { s.hungry = true; hooks.onHungry?.(); } } else if (s.food > 5) s.hungry = false;
    if (s.hungry) s.people = Math.max(0, s.people - gameMinutes * 0.02); else if (s.people < cap) s.people = Math.min(cap, s.people + gameMinutes * (0.06 + s.harmony * 0.0012) * Math.max(1, cap / 40));
    const top = Math.floor(s.people); if (top > s.best) { gain((top - s.best) * 3); s.best = top; }
    // taxes and wages once an hour, minus what roads and services cost to run
    if ((hourT += gameMinutes) >= 60) { hourT -= 60; const stock = shops.length ? shops.reduce((a, t) => a + (0.7 + 0.8 * (t.stock || 0)), 0) / shops.length : 1, full = cap ? s.people / cap : 0; let tax = 0; for (const t of homes) tax += t.spec.people * (0.65 + 0.35 * t.h) * full * t.spec.tax * (1 + 0.25 * (t.lv - 1)); let up = net.road * 0.3 + net.street * 0.6 + net.rail * 0.5; for (const t of blds) up += (TYPES[t.type].up || 0) - (TYPES[t.type].earn || 0); s.income = Math.round(employed * 5 * stock + tax * 1.2 * (1 + s.harmony / 100) - up); s.money += s.income; }
    // homes that are well served earn a star: more people, more tax, a nicer garden
    if ((upT += gh) > 0.5) { for (const t of homes) if ((t.lv || 1) < 3 && !wish(t).length) { t.joy = (t.joy || 0) + upT; if (t.joy > 6) { t.joy = 0; t.lv = (t.lv || 1) + 1; draw(t); dirty = true; gain(12); hooks.onUpgrade?.(t); break; } } else t.joy = 0; upT = 0; }
    dispatch(mdt); traffic.update(mdt); updateWalkers(mdt, dt); updateBoats(dt, time);
  }

  function serialize() { const list = []; for (const t of blds) list.push([t.k, t.type, t.variant, Math.round((t.g ?? 0) * 100) / 100, t.w, t.d, t.rot, t.style || 0, t.floors || 0, t.lv || 1, Math.round((t.stock || 0) * 100) / 100, t.rail ? 1 : 0, Math.round(t.y * 1000) / 1000]); return { v: 4, n: N, free: s.free || undefined, seen: s.seen, money: Math.round(s.money), people: Math.round(s.people), best: s.best, food: Math.round(s.food), stone: Math.round(s.stone), xp: Math.round(s.xp), hour: s.hour, day: s.day, tiles: list }; }
  function load(data) {
    for (const [k, type, variant, g, w, d, rot, style, floors, lv, stock, rail, y] of data.tiles) { if (!TYPES[type] || tiles[k]) continue; const i = k % N, j = (k / N) | 0; put({ type, i, j, variant, g: g ?? 0.1, w: w || 1, d: d || 1, rot, style: style || (TYPES[type].styled ? 'japan' : undefined), floors: floors || undefined, lv: lv || 1, stock: stock ?? 0.4, rail: !!rail, y }); }
    for (const t of blds) { t.rot ??= autoRot(t.i, t.j, t.w, t.d); t.y ??= TYPES[t.type].on === 'water' ? 0 : ground(t.i, t.j, t.w, t.d).mean; draw(t, true); }
    if (data.xp === undefined) { let x = (data.best || 0) * 3; for (const t of blds) x += Math.round(specOf(t.type, t.w, t.d, t.floors).cost / 60); s.xp = x; } // saves from before levels
    recount(); s.people = Math.min(cap, data.people ?? 0);
  }
  // A first few homes from around the world, so a new island never feels empty.
  function starter() {
    const c = Math.floor(N / 2); let best = null;
    for (let q = 0; q < 14 && !best; q++) for (let z = -q; z <= q && !best; z++) for (let x = -q; x <= q; x++) if (kindAt(c + x, c + z) === 'land' && ground(c + x - 4, c + z - 3, 9, 7).range < 0.12) { best = [c + x, c + z]; break; }
    if (!best) return; const [i, j] = best, P = (t, a, b, o) => place(t, i + a, j + b, { free: true, silent: true, ...o });
    for (let a = -3; a <= 3; a++) P('road', a, 0, { variant: a + 9 }); P('road', 0, 1, { variant: 3 }); P('road', 0, 2, { variant: 4 });
const S = k => theme.styles[k % theme.styles.length]; [[-2, -1], [1, -1], [2, -1], [-2, 1], [2, 1]].forEach(([a, b], n) => P('house', a, b, { variant: 100 + n, style: S(n) }));
    P('shop', 1, 1, { variant: 7 }); P('park', -1, 1, { variant: 3 }); P('farm', -3, -1, { variant: 5 }); P('farm', -3, 1, { variant: 6 }); [[-1, -1], [0, -1], [3, -1], [3, 1], [-1, 2], [1, 2]].forEach(([a, b], n) => P('tree', a, b, { variant: n })); s.people = 10; s.best = Math.max(s.best, 10);
  }

  if (saved?.tiles) load(saved); else starter(); level = levelOf(s.xp); recount(); quiet = false;
  return {
    walkers, holdWalker(w, yaw) { w.hold = yaw; standStill(w.mesh, yaw !== undefined); },
    moodOf, moods, face, homeOf, whyMood, s, tiles, blds, root, check, place, remove, update, serialize, carGroup: walkGroup, traffic, groundY, unlocked, describe, nearWater, autoRot, centre, isRoad, isRail, gain, recount, roadsBeside, reachable, served, wish, ground,
    get cap() { return cap; }, get level() { return level; }, get homes() { return homes; }, get shops() { return shops; }, FACE,
    treeList() { const o = []; for (const t of blds) if (t.type === 'tree') { const p = t.obj.position; o.push({ x: p.x, y: p.y, z: p.z, h: (t.obj.userData.sakura?.userData.top ?? 2) * 0.95 }); } return o; },
    lanterns() { const o = [], v = new THREE.Vector3(); for (const t of blds) t.obj.traverse(q => { if (q.userData.light !== undefined) { q.getWorldPosition(v); o.push(v.clone().setY(v.y + q.userData.light * 0.9)); } }); return o; },
    springList() { const o = []; for (const t of blds) if (t.type === 'spring') o.push(tileToWorld(t.i, t.j)); return o; },
    setFlow(f) { flow = f; }, locked: occupied, settle() { settle(); wet.clear(); },
  };
}
