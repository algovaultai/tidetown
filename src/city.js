// The village: what stands on each tile, coins, people, harmony, villagers on the paths and boats at sea.
import * as THREE from 'three';
import { N, TILE, LAND_Y, tileToWorld, rng } from './world.js';
import { TYPES, REACH, makeBuilding, makeRoad, makeCar, makeBoat } from './buildings.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const idx = (i, j) => j * N + i;
const inside = (i, j) => i >= 0 && j >= 0 && i < N && j < N;

export function createCity(scene, world, saved, hooks = {}) {
  const root = new THREE.Group(); root.name = 'city'; scene.add(root);
  const tiles = new Array(N * N).fill(null);   // { type, variant, obj }
  const s = {
    money: saved?.money ?? 25000, people: 0, jobs: 0, harmony: 0, best: saved?.best ?? 0,
    food: saved?.food ?? 150, stone: saved?.stone ?? 80, hungry: false,
    hour: saved?.hour ?? 8.5, day: saved?.day ?? 1,
  };

  const groundY = (i, j) => (['land', 'hill'].includes(world.kinds[idx(i, j)]) ? world.tileY[idx(i, j)] : 0);
  const isRoad = (i, j) => inside(i, j) && tiles[idx(i, j)]?.type === 'road';
  const nearRoad = (i, j) => DIRS.some(([dx, dz]) => isRoad(i + dx, j + dz));
  const nearLand = (i, j) => DIRS.some(([dx, dz]) => inside(i + dx, j + dz) && (['land', 'beach'].includes(world.kinds[idx(i + dx, j + dz)]) || tiles[idx(i + dx, j + dz)]?.type === 'pier'));
  const unlocked = type => !TYPES[type].unlock || s.best >= TYPES[type].unlock;

  // Can this tool go on this tile? Returns null when it can, or the reason it can't.
  function check(type, i, j) {
    if (!inside(i, j)) return 'Off the map';
    const t = TYPES[type], k = world.kinds[idx(i, j)], cur = tiles[idx(i, j)];
    if (t.locked) return 'Comes with the Island Pass';
    if (!unlocked(type)) return `Opens when ${t.unlock} people live here`;
    if (type === 'bulldoze') return cur ? null : 'Nothing to remove';
    if (cur) return 'Something is already here';
    if (t.cost > s.money) return 'Not enough coins';
    if ((t.stone || 0) > s.stone) return `Needs ${t.stone} stone. Build a mine on a hill`;
    if (t.on === 'land' && k !== 'land') return k === 'hill' ? 'Too steep. Level the ground first' : 'Build on flat land';
    if (t.on === 'hill' && k !== 'hill') return 'Mines go on a hillside';
    if (t.on === 'any' && k !== 'land' && k !== 'hill') return 'Springs go on land';
    if (flow && flow.depthAt(tileToWorld(i, j).x, tileToWorld(i, j).z) > 0.12 && t.on !== 'water') return 'There is water here';
    if (t.water && !nearWater(i, j)) return 'Needs water within 2 tiles';
    if (t.on === 'water' && !(k === 'shallow' || k === 'beach')) return 'Docks go in shallow water';
    if (t.on === 'water' && !nearLand(i, j)) return 'Docks must touch the coast';
    if (t.road && !nearRoad(i, j)) return 'Needs a path next to it';
    return null;
  }

  let flow = null;
  function nearWater(i, j) {
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const a = i + di, b = j + dj; if (!inside(a, b)) continue;
      const k = world.kinds[idx(a, b)], t = tiles[idx(a, b)];
      if (k === 'shallow' || k === 'beach' || k === 'deep' || t?.type === 'pond' || t?.type === 'spring') return true;
      if (flow) { const p = tileToWorld(a, b); if (flow.depthAt(p.x, p.z) > 0.05) return true; }
    }
    return false;
  }
  function downhill(i, j) { const p = tileToWorld(i, j); const dx = world.heightAt(p.x + 1, p.z) - world.heightAt(p.x - 1, p.z), dz = world.heightAt(p.x, p.z + 1) - world.heightAt(p.x, p.z - 1); return Math.atan2(-dx, -dz); }
  function links(i, j) { return DIRS.map(([dx, dz]) => isRoad(i + dx, j + dz)); }
  function faceAngle(i, j) { // which way a building turns to face its path
    for (let k = 0; k < 4; k++) { const [dx, dz] = DIRS[k]; if (isRoad(i + dx, j + dz)) return [Math.PI, Math.PI / 2, 0, -Math.PI / 2][k]; }
    return 0;
  }
  function draw(i, j, grown) {
    const t = tiles[idx(i, j)]; if (!t) return;
    if (t.obj) root.remove(t.obj);
    const obj = t.type === 'road' ? makeRoad(links(i, j), t.variant) : makeBuilding(t.type, t.variant);
    if (TYPES[t.type].road || t.type === 'torii') obj.rotation.y = faceAngle(i, j);
    if (t.type === 'mine') obj.rotation.y = downhill(i, j);
    if (obj.userData.crops) obj.userData.crops.userData.setGrowth(t.g ?? 0.2);
    const p = tileToWorld(i, j); obj.position.set(p.x, groundY(i, j), p.z);
    obj.userData.tile = [i, j];
    if (grown && obj.userData.sakura) obj.userData.sakura.userData.grow.value = 1;
    root.add(obj); t.obj = obj;
    world.grass.setOccupied(i, j, t.type !== 'tree');
  }
  function redrawRoadsAround(i, j) { for (const [dx, dz] of [[0, 0], ...DIRS]) if (isRoad(i + dx, j + dz)) draw(i + dx, j + dz, true); }

  function place(type, i, j, opts = {}) {
    const why = check(type, i, j); if (why) return why;
    if (type === 'bulldoze') {
      const cur = tiles[idx(i, j)]; root.remove(cur.obj); tiles[idx(i, j)] = null; world.grass.setOccupied(i, j, false);
      s.money += Math.round(TYPES[cur.type].cost * 0.4); s.stone += Math.round((TYPES[cur.type].stone || 0) * 0.5);
      redrawRoadsAround(i, j); recount(); changed(); return null;
    }
    tiles[idx(i, j)] = { type, variant: opts.variant ?? Math.floor(Math.random() * 1e6), g: 0.05 };
    if (!opts.free) { s.money -= TYPES[type].cost; s.stone -= TYPES[type].stone || 0; }
    draw(i, j, opts.silent);
    if (type === 'road') redrawRoadsAround(i, j);
    if (!opts.silent) pop(tiles[idx(i, j)].obj);
    recount(); changed();
    return null;
  }
  function pop(obj) { obj.scale.setScalar(0.01); obj.userData.grow = 0; }
  function changed() { hooks.onChange?.(); }
  // where lanterns stand, for real lights at night
  function lanterns() {
    const out = [], v = new THREE.Vector3();
    tiles.forEach(t => t?.obj?.traverse(o => { if (o.userData.light !== undefined) { o.getWorldPosition(v); out.push(v.clone().setY(v.y + o.userData.light * 0.9)); } }));
    return out;
  }
  function springList() { const out = []; tiles.forEach((t, k) => t?.type === 'spring' && out.push(tileToWorld(k % N, Math.floor(k / N)))); return out; }

  // ---- harmony ----
  // Homes near sakura, gardens, ponds and temples are calmer, so more people want to live there.
  function harmonyAt(i, j) {
    let h = 0;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const a = i + di, b = j + dj; if (!inside(a, b) || (!di && !dj)) continue;
      const t = tiles[idx(a, b)]; if (!t) continue;
      const reach = REACH[t.type]; if (!reach || Math.max(Math.abs(di), Math.abs(dj)) > reach) continue;
      h += TYPES[t.type].joy || 0;
    }
    return h;
  }
  let cap = 0;
  function recount() {
    cap = 0; s.jobs = 0;
    let homes = 0, hsum = 0;
    tiles.forEach((t, k) => {
      if (!t) return;
      const T = TYPES[t.type];
      s.jobs += T.jobs || 0;
      if (T.people) {
        const h = Math.min(1, harmonyAt(k % N, Math.floor(k / N)) / 6);
        cap += T.people * (0.6 + 0.4 * h);
        homes++; hsum += h;
      }
    });
    cap = Math.round(cap);
    s.harmony = homes ? Math.round((hsum / homes) * 100) : 0;
    s.people = Math.min(s.people, cap);
  }
  function describe(i, j) { // for the selection card
    const t = tiles[idx(i, j)]; if (!t) return '';
    const T = TYPES[t.type];
    if (T.people) { const h = Math.min(1, harmonyAt(i, j) / 6); return `Home for ${Math.round(T.people * (0.6 + 0.4 * h))} of ${T.people} · harmony ${Math.round(h * 100)}%`; }
    if (T.farm) return `${Math.round((t.g ?? 0) * 100)}% grown · harvest gives ${T.farm} food${T.water && !nearWater(i, j) ? ' · needs water nearby' : ''}${hooks.season?.() === 3 ? ' · resting for winter' : ''}`;
    if (T.mine) return `${T.jobs} jobs · digs about 1.6 stone an hour`;
    if (t.type === 'spring') return 'Water flows from here and runs downhill';
    if (T.jobs) return `${T.jobs} jobs`;
    if (REACH[t.type]) return `Adds harmony to homes within ${REACH[t.type]} tile${REACH[t.type] > 1 ? 's' : ''}`;
    return T.tip;
  }

  // ---- villagers walk the paths ----
  const walkers = [], walkGroup = new THREE.Group(); root.add(walkGroup);
  const r = rng(99);
  function roadTiles() { const out = []; tiles.forEach((t, k) => t?.type === 'road' && out.push([k % N, Math.floor(k / N)])); return out; }
  function spawn() {
    const roads = roadTiles(); if (roads.length < 3) return;
    const [i, j] = roads[Math.floor(Math.random() * roads.length)];
    const nb = DIRS.map(([dx, dz]) => [i + dx, j + dz]).filter(([a, b]) => isRoad(a, b)); if (!nb.length) return;
    const mesh = makeCar(r); walkGroup.add(mesh);
    walkers.push({ mesh, from: [i, j], to: nb[Math.floor(Math.random() * nb.length)], t: Math.random(), speed: 0.32 + Math.random() * 0.22, side: Math.random() < 0.5 ? -1 : 1, ph: Math.random() * 6 });
  }
  function nextTile(c) {
    const [i, j] = c.to, back = c.from;
    let nb = DIRS.map(([dx, dz]) => [i + dx, j + dz]).filter(([a, b]) => isRoad(a, b) && !(a === back[0] && b === back[1]));
    if (!nb.length) nb = isRoad(...back) ? [back] : [];
    return nb.length ? nb[Math.floor(Math.random() * nb.length)] : null;
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), side = new THREE.Vector3();
  let walkT = 0;
  function updateWalkers(dt) {
    walkT += dt;
    const want = Math.min(40, Math.floor(roadTiles().length / 2), Math.floor(s.people / 3) + 2);
    if (walkers.length < want && Math.random() < dt * 1.5) spawn();
    while (walkers.length > want) { const c = walkers.pop(); walkGroup.remove(c.mesh); }
    for (let k = walkers.length - 1; k >= 0; k--) {
      const c = walkers[k];
      if (!isRoad(...c.from) || !isRoad(...c.to)) { walkGroup.remove(c.mesh); walkers.splice(k, 1); continue; }
      c.t += (dt * c.speed) / TILE;
      if (c.t >= 1) { const n = nextTile(c); if (!n) { walkGroup.remove(c.mesh); walkers.splice(k, 1); continue; } c.from = c.to; c.to = n; c.t -= 1; }
      A.copy(tileToWorld(...c.from)); B.copy(tileToWorld(...c.to));
      side.set(B.z - A.z, 0, -(B.x - A.x)).normalize().multiplyScalar(0.28 * c.side);
      c.mesh.position.lerpVectors(A, B, c.t).add(side);
      c.mesh.position.y = THREE.MathUtils.lerp(groundY(...c.from), groundY(...c.to), c.t) + 0.05 + Math.abs(Math.sin(walkT * 7 * c.speed * 3 + c.ph)) * 0.012;
      c.mesh.rotation.y = Math.atan2(B.x - A.x, B.z - A.z);
    }
  }

  // ---- boats drift around the island ----
  const boats = [], R = N * TILE * 0.55;
  for (let k = 0; k < 4; k++) { const m = makeBoat(rng(500 + k)); root.add(m); boats.push({ m, a: (k / 4) * Math.PI * 2, rad: R + 6 + k * 4, sp: (0.012 + k * 0.003) * (k % 2 ? 1 : -1) }); }
  function updateBoats(dt, time) {
    for (const b of boats) {
      b.a += b.sp * dt;
      const x = Math.cos(b.a) * b.rad, z = Math.sin(b.a) * b.rad * 0.9;
      b.m.position.set(x, Math.sin(time * 1.1 + b.a * 5) * 0.06 - 0.05, z);
      b.m.rotation.set(Math.sin(time * 0.9 + b.a) * 0.04, Math.atan2(-Math.sin(b.a) * Math.sign(b.sp), Math.cos(b.a) * 0.9 * Math.sign(b.sp)), Math.cos(time * 0.8 + b.a) * 0.05);
    }
  }

  // ---- milestones ----
  const opened = new Set(Object.keys(TYPES).filter(k => TYPES[k].unlock && s.best >= TYPES[k].unlock));
  function checkUnlocks() {
    for (const k of Object.keys(TYPES)) if (TYPES[k].unlock && s.best >= TYPES[k].unlock && !opened.has(k)) { opened.add(k); hooks.onUnlock?.(k); }
  }

  const wetCache = new Map(); let wetT = 0;
  function nearWaterCache(k) { if (!wetCache.has(k)) wetCache.set(k, nearWater(k % N, Math.floor(k / N))); return wetCache.get(k); }
  let money_t = 0;
  function update(dt, gameMinutes, time) {
    wetT += dt; if (wetT > 3) { wetT = 0; wetCache.clear(); }
    for (const t of tiles) {
      if (!t?.obj) continue;
      const u = t.obj.userData;
      if (u.grow !== undefined) {
        const g = (u.grow += dt * 2.4);
        t.obj.scale.setScalar(g < 1 ? 1 - Math.pow(1 - g, 3) + Math.sin(g * Math.PI) * 0.08 : 1);
        if (g >= 1) { t.obj.scale.setScalar(1); delete u.grow; }
      }
      if (u.sakura) { const gv = u.sakura.userData.grow; if (gv.value < 1) gv.value = Math.min(1, gv.value + dt * 0.16); }
      if (u.tick) u.tick(dt);
    }
    s.hour += gameMinutes / 60;
    if (s.hour >= 24) { s.hour -= 24; s.day++; }
    // farms grow, mines dig, people eat
    const gh = gameMinutes / 60, employed = Math.min(s.people, s.jobs), work = s.jobs ? employed / s.jobs : 0;
    const seasonF = [1, 1.15, 0.9, 0][hooks.season?.() ?? 0];
    tiles.forEach((t, k) => {
      if (!t) return;
      const T = TYPES[t.type];
      if (T.farm) {
        const wet = !T.water || nearWaterCache(k);
        const before = t.g ?? 0;
        t.g = Math.min(1, before + gh / 30 * work * seasonF * (wet ? 1 : 0));
        if (t.g >= 1) { s.food += T.farm; t.g = 0; hooks.onHarvest?.(k % N, Math.floor(k / N), T.farm); }
        if (Math.abs((t.g ?? 0) - (t.shown ?? -1)) > 0.04 || t.g === 0) { t.shown = t.g; t.obj?.userData.crops?.userData.setGrowth(t.g); }
      } else if (T.mine) s.stone += gh * 1.6 * work;
      else if (t.type === 'pier') s.food += gh * 0.35;
    });
    s.food -= s.people * 0.03 * gh;
    if (s.food <= 0) { s.food = 0; if (!s.hungry) { s.hungry = true; hooks.onHungry?.(); } } else if (s.food > 5) s.hungry = false;
    if (s.hungry) s.people = Math.max(0, s.people - gameMinutes * 0.02);
    else if (s.people < cap) s.people = Math.min(cap, s.people + gameMinutes * (0.06 + s.harmony * 0.0012) * Math.max(1, cap / 40));
    if (s.people > s.best) { s.best = Math.floor(s.people); checkUnlocks(); }
    money_t += gameMinutes;
    if (money_t >= 60) { money_t -= 60; s.money += Math.round(Math.min(s.people, s.jobs) * 5 + s.people * 1.2 * (1 + s.harmony / 100) - roadTiles().length * 0.3); }
    updateWalkers(Math.min(dt, 0.1) * Math.min(4, Math.max(1, gameMinutes / Math.max(dt, 1e-3) / 60)));
    updateBoats(dt, time);
  }

  function serialize() {
    const list = []; tiles.forEach((t, k) => t && list.push([k, t.type, t.variant, t.g !== undefined ? Math.round(t.g * 100) / 100 : undefined]));
    return { v: 3, n: N, money: Math.round(s.money), people: Math.round(s.people), best: s.best, food: Math.round(s.food), stone: Math.round(s.stone), hour: s.hour, day: s.day, tiles: list };
  }
  function load(data) {
    if (!data) return;
    data.tiles.forEach(([k, type, variant, g]) => { if (TYPES[type] && !TYPES[type].locked) tiles[k] = { type, variant, g: g ?? 0.1 }; });
    tiles.forEach((t, k) => t && draw(k % N, Math.floor(k / N), true));
    recount(); s.people = Math.min(cap, data.people ?? 0);
  }
  // A small starter village so a new island never feels empty.
  function starter() {
    const c = Math.floor(N / 2); let best = null;
    for (let d = 0; d < 12 && !best; d++) for (let dj = -d; dj <= d && !best; dj++) for (let di = -d; di <= d; di++) {
      const i = c + di, j = c + dj; let ok = true;
      for (let a = -3; a <= 3 && ok; a++) for (let b = -2; b <= 2; b++) if (world.kinds[idx(i + a, j + b)] !== 'land') { ok = false; break; }
      if (ok) { best = [i, j]; break; }
    }
    if (!best) return;
    const [i, j] = best, o = { free: true, silent: true };
    for (let a = -3; a <= 3; a++) place('road', i + a, j, { ...o, variant: a + 9 });
    place('road', i, j + 1, { ...o, variant: 3 }); place('road', i, j + 2, { ...o, variant: 4 });
    [[-2, -1], [1, -1], [2, -1], [-2, 1], [2, 1]].forEach(([a, b], n) => place('house', i + a, j + b, { ...o, variant: 100 + n }));
    place('shop', i + 1, j + 1, { ...o, variant: 7 });
    place('park', i - 1, j + 1, { ...o, variant: 3 });
    place('torii', i, j + 3, { ...o, variant: 1 });
    place('farm', i - 3, j - 1, { ...o, variant: 5 }); place('farm', i - 3, j + 1, { ...o, variant: 6 });
    [[-1, -1], [0, -1], [3, -1], [-3, 1], [3, 1], [-1, 2]].forEach(([a, b], n) => place('tree', i + a, j + b, { ...o, variant: n }));
    s.people = 10;
  }

  function treeList() {
    const out = [];
    tiles.forEach((t, k) => { if (t?.type === 'tree' && t.obj) { const p = t.obj.position; out.push({ x: p.x, y: p.y, z: p.z, h: (t.obj.userData.sakura?.userData.top ?? 2) * 0.95 }); } });
    return out;
  }

  if (saved?.tiles) load(saved); else starter();
  recount();
  return { s, tiles, root, check, place, update, serialize, get cap() { return cap; }, carGroup: walkGroup, faceAngle, links, groundY, unlocked, describe, treeList, harmonyAt, lanterns, springList, nearWater,
    setFlow(f) { flow = f; },
    locked: (i, j) => inside(i, j) && !!tiles[idx(i, j)],
    terrainChanged(list) { for (const [i, j] of list) { const t = tiles[idx(i, j)]; if (t?.obj) { t.obj.position.y = groundY(i, j); } } wetCache.clear(); },
  };
}
