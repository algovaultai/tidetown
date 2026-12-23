// Everything that moves on roads and rails. Vehicles make real trips: each one follows the shortest way
// along the roads to a real building, and its arrival is what delivers mail and goods.
import * as THREE from 'three';
import { N, tileToWorld } from './world.js';
import { car } from './buildings.js';
import { bake } from './arch.js';
import { makeTrain } from './civic.js';
import { rng } from './textures.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const idx = (i, j) => j * N + i;

// Shortest way between two sets of cells over cells that pass ok(k). Returns a list of cells.
export function route(from, isGoal, ok, max = 1e9) {
  const prev = new Map(), q = []; for (const k of from) if (ok(k)) { prev.set(k, -1); q.push(k); }
  for (let a = 0; a < q.length && a < max; a++) {
    const k = q[a]; if (isGoal(k)) { const out = []; for (let c = k; c !== -1; c = prev.get(c)) out.push(c); return out.reverse(); }
    const i = k % N, j = (k / N) | 0; for (const [dx, dz] of DIRS) { const x = i + dx, z = j + dz, n = idx(x, z); if (x < 0 || z < 0 || x >= N || z >= N || prev.has(n) || !ok(n)) continue; prev.set(n, k); q.push(n); }
  }
  return null;
}
// How far along the roads each cell is from the start cells, up to a limit.
export function spread(from, ok, limit) {
  const dist = new Map(), q = []; for (const k of from) if (ok(k)) { dist.set(k, 0); q.push(k); }
  for (let a = 0; a < q.length; a++) { const k = q[a], d = dist.get(k); if (d >= limit) continue; const i = k % N, j = (k / N) | 0; for (const [dx, dz] of DIRS) { const x = i + dx, z = j + dz, n = idx(x, z); if (x < 0 || z < 0 || x >= N || z >= N || dist.has(n) || !ok(n)) continue; dist.set(n, d + 1); q.push(n); } }
  return dist;
}

const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), T = new THREE.Vector3();
const centre = (k, v) => { const p = tileToWorld(k % N, (k / N) | 0); return v.set(p.x, 0, p.z); };
// A point on a smooth line through the cell centres; corners are rounded. s runs from 0 to cells - 1.
export function along(cells, s, out, tan) {
  const n = cells.length - 1; s = THREE.MathUtils.clamp(s, 0, n); const k = Math.min(n, Math.round(s)), u = s - (k - 0.5);
  centre(cells[k], P1); if (k > 0) centre(cells[k - 1], P0).lerp(P1, 0.5); else P0.copy(P1).multiplyScalar(2).sub(n ? centre(cells[1], P2).lerp(P1, 0.5) : P1); if (k < n) centre(cells[k + 1], P2).lerp(P1, 0.5); else P2.copy(P1).multiplyScalar(2).sub(P0);
  out.set(0, 0, 0).addScaledVector(P0, (1 - u) ** 2).addScaledVector(P1, 2 * u * (1 - u)).addScaledVector(P2, u * u);
  tan.copy(P1).sub(P0).multiplyScalar(1 - u).add(T.copy(P2).sub(P1).multiplyScalar(u)).normalize(); return out;
}

export function createTraffic(group, world, city) {
  const vehicles = [], trains = [], r = rng(321), pos = new THREE.Vector3(), tan = new THREE.Vector3(), pool = {};
  const take = kind => { const m = pool[kind]?.pop() || bake(car(r, kind)); group.add(m); return m; };
  const drop = v => { group.remove(v.mesh); (pool[v.kind] ??= []).push(v.mesh); };
  // Sends a vehicle from one building to another; onArrive runs when it gets there, then it drives home.
  function send(kind, from, to, onArrive, back = true) {
    if (vehicles.length > 70) return false;
    const goal = new Set(city.roadsBeside(to)), cells = goal.size && route(city.roadsBeside(from), k => goal.has(k), city.isRoadK); if (!cells || cells.length < 2) return false;
    vehicles.push({ kind, mesh: take(kind), cells, s: 0, wait: 0, onArrive, back, home: false, sp: 0.85 + r() * 0.3, v: 0, from }); return true;
  }
  function update(dt) {
    for (let a = vehicles.length - 1; a >= 0; a--) {
      const v = vehicles[a];
      if (v.wait > 0) { v.wait -= dt; if (v.wait <= 0) { if (v.back && !v.home) { v.cells = v.cells.slice().reverse(); v.s = 0; v.home = true; } else { drop(v); vehicles.splice(a, 1); } } continue; }
      const k = v.cells[Math.round(v.s)]; if (!city.isRoadK(k)) { drop(v); vehicles.splice(a, 1); continue; }
      // slow down behind another car, and on corners
      let lim = (city.isStreetK(k) ? 1.25 : 0.62) * v.sp; const n = v.cells.length - 1, c = Math.round(v.s); if (c > 0 && c < n) { const A = v.cells[c - 1], B = v.cells[c + 1]; if (Math.abs(A - B) !== 2 && Math.abs(A - B) !== 2 * N) lim *= 0.6; }
      for (const o of vehicles) if (o !== v && !(o.wait > 0) && o.mesh.position.distanceToSquared(v.mesh.position) < 0.75) { T.copy(o.mesh.position).sub(v.mesh.position); const h = v.mesh.rotation.y; if (T.x * Math.sin(h) + T.z * Math.cos(h) > 0.2 && Math.cos(o.mesh.rotation.y - h) > 0.5) lim = 0.05; }
      v.v += (lim - v.v) * Math.min(1, dt * 3); v.s += v.v * dt;
      along(v.cells, v.s, pos, tan); const lane = city.isStreetK(k) ? 0.32 : 0.24; pos.x -= tan.z * lane; pos.z += tan.x * lane; // keep to one side
      const y = world.heightAt(pos.x, pos.z), y2 = world.heightAt(pos.x + tan.x * 0.3, pos.z + tan.z * 0.3);
      v.mesh.position.set(pos.x, y + 0.08, pos.z); v.mesh.rotation.order = 'YXZ'; v.mesh.rotation.set(-Math.atan2(y2 - y, 0.3), Math.atan2(tan.x, tan.z), 0);
      if (v.s >= n) { if (!v.home) v.onArrive?.(); v.wait = v.home ? 0.01 : 1.6; }
    }
    for (const t of trains) {
      if (t.wait > 0) { t.wait -= dt; continue; }
      const n = t.cells.length - 1, len = 2.4, end = n - 0.2, left = end - t.s; const lim = Math.min(1.9, 0.12 + Math.min(left, Math.max(0.2, t.s - len + 0.3)) * 0.9); t.v += (lim - t.v) * Math.min(1, dt * 2); t.s = Math.min(end, t.s + t.v * dt);
      t.cars.forEach((m, q) => { along(t.cells, t.s - q * 0.76 - 0.36, pos, tan); const y = world.heightAt(pos.x, pos.z), y2 = world.heightAt(pos.x + tan.x * 0.5, pos.z + tan.z * 0.5), y0 = world.heightAt(pos.x - tan.x * 0.5, pos.z - tan.z * 0.5); m.position.set(pos.x, (y + y2 + y0) / 3 + 0.12, pos.z); m.rotation.order = 'YXZ'; m.rotation.set(-Math.atan2(y2 - y0, 1), Math.atan2(tan.x, tan.z), 0); });
      if (left < 0.03) { t.cells = t.cells.slice().reverse(); t.cars.reverse(); t.s = Math.min(len + 0.4, n - 0.3); t.v = 0; t.wait = 5; city.trainArrived(t); }
    }
  }
  // Works out which stations are joined by track and puts one train on each line.
  function planTrains(stations) {
    const want = new Map(); for (let a = 0; a < stations.length; a++) for (let b = a + 1; b < stations.length; b++) { const goal = new Set(city.railsBeside(stations[b])), cells = goal.size && route(city.railsBeside(stations[a]), k => goal.has(k), city.isRailK); if (cells && cells.length >= 5 && want.size < 5) want.set(`${stations[a].k}-${stations[b].k}`, cells); }
    for (let a = trains.length - 1; a >= 0; a--) { const t = trains[a], w = want.get(t.key); if (w && w.join() === t.id) want.delete(t.key); else { t.cars.forEach(c => group.remove(c)); trains.splice(a, 1); } }
    for (const [key, cells] of want) { const cars = makeTrain(); cars.forEach(c => group.add(c)); trains.push({ key, id: cells.join(), cells, cars, s: Math.min(2.8, cells.length - 1.3), v: 0, wait: 2 }); }
  }
  return { vehicles, trains, send, update, planTrains };
}
