// The city: what stands on each tile, the money, the people, the traffic and the boats.
import * as THREE from 'three';
import { N, TILE, LAND_Y, tileToWorld, rng } from './world.js';
import { TYPES, makeBuilding, makeRoad, makeCar, makeBoat } from './buildings.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const idx = (i, j) => j * N + i;
const inside = (i, j) => i >= 0 && j >= 0 && i < N && j < N;

export function createCity(scene, world, saved) {
  const root = new THREE.Group(); root.name = 'city'; scene.add(root);
  const tiles = new Array(N * N).fill(null);   // { type, variant, obj, born }
  const s = {
    money: saved?.money ?? 30000, people: 0, jobs: 0, joy: 0,
    hour: saved?.hour ?? 8.5, day: saved?.day ?? 1,
  };

  const groundY = (i, j) => (world.kinds[idx(i, j)] === 'land' ? LAND_Y : 0);
  const isRoad = (i, j) => inside(i, j) && tiles[idx(i, j)]?.type === 'road';
  const nearRoad = (i, j) => DIRS.some(([dx, dz]) => isRoad(i + dx, j + dz));
  const nearLand = (i, j) => DIRS.some(([dx, dz]) => inside(i + dx, j + dz) && (['land', 'beach'].includes(world.kinds[idx(i + dx, j + dz)]) || tiles[idx(i + dx, j + dz)]?.type === 'pier'));

  // Can this tool go on this tile? Returns null when it can, or the reason it can't.
  function check(type, i, j) {
    if (!inside(i, j)) return 'Off the map';
    const t = TYPES[type], k = world.kinds[idx(i, j)], cur = tiles[idx(i, j)];
    if (t.locked) return 'Comes with the Island Pass';
    if (type === 'bulldoze') return cur ? null : 'Nothing to remove';
    if (cur) return 'Something is already here';
    if (t.cost > s.money) return 'Not enough money';
    if (t.on === 'land' && k !== 'land') return k === 'hill' ? 'Too steep to build' : 'Build on flat land';
    if (t.on === 'water' && !(k === 'shallow' || k === 'beach')) return 'Piers go in shallow water';
    if (t.on === 'water' && !nearLand(i, j)) return 'Piers must touch the coast';
    if (t.road && !nearRoad(i, j)) return 'Needs a road next to it';
    return null;
  }

  function links(i, j) { return DIRS.map(([dx, dz]) => isRoad(i + dx, j + dz)); }
  function faceAngle(i, j) { // which way a building turns to face its road
    for (let k = 0; k < 4; k++) { const [dx, dz] = DIRS[k]; if (isRoad(i + dx, j + dz)) return [Math.PI, Math.PI / 2, 0, -Math.PI / 2][k]; }
    return 0;
  }
  function face(obj, i, j) { obj.rotation.y = faceAngle(i, j); }
  function draw(i, j) {
    const t = tiles[idx(i, j)]; if (!t) return;
    if (t.obj) root.remove(t.obj);
    const obj = t.type === 'road' ? makeRoad(links(i, j), t.variant) : makeBuilding(t.type, t.variant);
    if (TYPES[t.type].road) face(obj, i, j);
    const p = tileToWorld(i, j); obj.position.set(p.x, groundY(i, j), p.z);
    obj.userData.tile = [i, j];
    root.add(obj); t.obj = obj;
    world.grass.setOccupied(i, j, t.type !== 'tree');
  }
  function redrawRoadsAround(i, j) { for (const [dx, dz] of [[0, 0], ...DIRS]) if (isRoad(i + dx, j + dz)) draw(i + dx, j + dz); }

  function place(type, i, j, opts = {}) {
    const why = check(type, i, j); if (why) return why;
    if (type === 'bulldoze') {
      const cur = tiles[idx(i, j)]; root.remove(cur.obj); tiles[idx(i, j)] = null; world.grass.setOccupied(i, j, false);
      s.money += Math.round(TYPES[cur.type].cost * 0.25);
      redrawRoadsAround(i, j); recount(); return null;
    }
    tiles[idx(i, j)] = { type, variant: opts.variant ?? Math.floor(Math.random() * 1e6), born: opts.silent ? -1 : performance.now() };
    if (!opts.free) s.money -= TYPES[type].cost;
    draw(i, j);
    if (type === 'road') redrawRoadsAround(i, j);
    if (!opts.silent) pop(tiles[idx(i, j)].obj);
    recount();
    return null;
  }
  function pop(obj) { obj.scale.setScalar(0.01); obj.userData.grow = 0; }

  // People move in over time; jobs fill from the people.
  let cap = 0;
  function recount() {
    cap = 0; s.jobs = 0; s.joy = 0;
    for (const t of tiles) if (t) { const T = TYPES[t.type]; cap += T.people || 0; s.jobs += T.jobs || 0; s.joy += T.joy || 0; }
    s.people = Math.min(s.people, cap);
  }

  // Traffic: cars drive tile to tile along roads, keeping to the right.
  const cars = [], carGroup = new THREE.Group(); root.add(carGroup);
  const r = rng(99);
  function roadTiles() { const out = []; tiles.forEach((t, k) => t?.type === 'road' && out.push([k % N, Math.floor(k / N)])); return out; }
  function spawnCar() {
    const roads = roadTiles(); if (roads.length < 3) return;
    const [i, j] = roads[Math.floor(Math.random() * roads.length)];
    const nb = DIRS.map(([dx, dz]) => [i + dx, j + dz]).filter(([a, b]) => isRoad(a, b)); if (!nb.length) return;
    const mesh = makeCar(r); carGroup.add(mesh);
    cars.push({ mesh, from: [i, j], to: nb[Math.floor(Math.random() * nb.length)], t: Math.random(), speed: 1.4 + Math.random() * 0.8 });
  }
  function nextTile(c) {
    const [i, j] = c.to, back = c.from;
    let nb = DIRS.map(([dx, dz]) => [i + dx, j + dz]).filter(([a, b]) => isRoad(a, b) && !(a === back[0] && b === back[1]));
    if (!nb.length) nb = isRoad(...back) ? [back] : [];
    return nb.length ? nb[Math.floor(Math.random() * nb.length)] : null;
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), side = new THREE.Vector3();
  function updateCars(dt) {
    const roads = roadTiles().length, want = Math.min(48, Math.floor(roads / 3), Math.floor(s.people / 3) + 2);
    if (cars.length < want && Math.random() < dt * 2) spawnCar();
    while (cars.length > want) { const c = cars.pop(); carGroup.remove(c.mesh); }
    for (let k = cars.length - 1; k >= 0; k--) {
      const c = cars[k];
      if (!isRoad(...c.from) || !isRoad(...c.to)) { carGroup.remove(c.mesh); cars.splice(k, 1); continue; }
      c.t += (dt * c.speed) / TILE * 1.6;
      if (c.t >= 1) { const n = nextTile(c); if (!n) { carGroup.remove(c.mesh); cars.splice(k, 1); continue; } c.from = c.to; c.to = n; c.t -= 1; }
      A.copy(tileToWorld(...c.from)); B.copy(tileToWorld(...c.to));
      side.set(B.z - A.z, 0, -(B.x - A.x)).normalize().multiplyScalar(-0.3);
      c.mesh.position.lerpVectors(A, B, c.t).add(side); c.mesh.position.y = LAND_Y + 0.07;
      c.mesh.rotation.y = Math.atan2(B.x - A.x, B.z - A.z);
    }
  }

  // Boats: a few sail lazy loops around the island, rocking on the waves.
  const boats = [], R = N * TILE * 0.55;
  for (let k = 0; k < 5; k++) { const m = makeBoat(rng(500 + k)); root.add(m); boats.push({ m, a: (k / 5) * Math.PI * 2, rad: R + 6 + k * 3.5, sp: (0.018 + k * 0.004) * (k % 2 ? 1 : -1) }); }
  function updateBoats(dt, time) {
    for (const b of boats) {
      b.a += b.sp * dt;
      const x = Math.cos(b.a) * b.rad, z = Math.sin(b.a) * b.rad * 0.9;
      b.m.position.set(x, Math.sin(time * 1.3 + b.a * 5) * 0.08, z);
      b.m.rotation.set(Math.sin(time * 1.1 + b.a) * 0.05, Math.atan2(-Math.sin(b.a) * Math.sign(b.sp), Math.cos(b.a) * 0.9 * Math.sign(b.sp)) , Math.cos(time * 0.9 + b.a) * 0.06);
    }
  }

  let money_t = 0;
  function update(dt, gameMinutes, time) {
    // new buildings pop up with a little bounce
    for (const t of tiles) if (t?.obj?.userData.grow !== undefined) {
      const g = (t.obj.userData.grow += dt * 2.6), e = g >= 1 ? 1 : 1 + Math.sin(g * Math.PI) * 0.18 * (1 - g) + (g - 1) * Math.exp(-g * 3) * 0;
      t.obj.scale.setScalar(Math.min(1, g < 1 ? 1 - Math.pow(1 - g, 3) : 1) * (g < 1 ? 1 : 1));
      if (g >= 1) { t.obj.scale.setScalar(1); delete t.obj.userData.grow; }
    }
    // time
    s.hour += gameMinutes / 60;
    if (s.hour >= 24) { s.hour -= 24; s.day++; }
    // people move in toward capacity, faster when the town is happy
    if (s.people < cap) s.people = Math.min(cap, s.people + gameMinutes * (0.08 + s.joy * 0.004) * Math.max(1, cap / 40));
    // taxes every game hour: workers pay more, everyone pays a little, roads cost upkeep
    money_t += gameMinutes;
    if (money_t >= 60) { money_t -= 60; s.money += Math.round(Math.min(s.people, s.jobs) * 6 + s.people * 1.5 - roadTiles().length * 0.5); }
    updateCars(Math.min(dt, 0.1) * Math.max(1, gameMinutes / dt / 60));
    updateBoats(dt, time);
  }

  function serialize() {
    const list = []; tiles.forEach((t, k) => t && list.push([k, t.type, t.variant]));
    return { v: 1, money: Math.round(s.money), people: Math.round(s.people), hour: s.hour, day: s.day, tiles: list };
  }
  function load(data) {
    if (!data) return;
    const order = ['road', 'pier', 'park', 'tree', 'house', 'apartment', 'shop', 'office'];
    data.tiles.sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1])).forEach(([k, type, variant]) => {
      tiles[k] = { type, variant, born: -1 };
    });
    tiles.forEach((t, k) => t && draw(k % N, Math.floor(k / N)));
    recount(); s.people = Math.min(cap, data.people ?? 0);
  }
  // A small starter town so a new island never feels empty.
  function starter() {
    const c = Math.floor(N / 2); let best = null;
    for (let d = 0; d < 12 && !best; d++) for (let dj = -d; dj <= d && !best; dj++) for (let di = -d; di <= d; di++) {
      const i = c + di, j = c + dj; let ok = true;
      for (let a = -3; a <= 3 && ok; a++) for (let b = -2; b <= 2; b++) if (world.kinds[idx(i + a, j + b)] !== 'land') { ok = false; break; }
      if (ok) { best = [i, j]; break; }
    }
    if (!best) return;
    const [i, j] = best;
    for (let a = -3; a <= 3; a++) place('road', i + a, j, { free: true, silent: true, variant: a + 9 });
    place('road', i, j + 1, { free: true, silent: true, variant: 3 }); place('road', i, j + 2, { free: true, silent: true, variant: 4 });
    [[-2, -1], [-1, -1], [1, -1], [2, -1], [-2, 1], [2, 1]].forEach(([a, b], n) => place('house', i + a, j + b, { free: true, silent: true, variant: 100 + n }));
    place('shop', i + 1, j + 1, { free: true, silent: true, variant: 7 });
    place('park', i - 1, j + 1, { free: true, silent: true, variant: 3 });
    s.people = 12;
  }

  if (saved?.tiles) load(saved); else starter();
  recount();
  return { s, tiles, root, check, place, update, serialize, get cap() { return cap; }, cars, carGroup, faceAngle, links, groundY };
}
