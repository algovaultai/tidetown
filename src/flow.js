// Flowing water: a shallow-water simulation (the "virtual pipes" method) on a grid over the island.
// Springs and rain add water, it runs downhill, pools in hollows and drains to the sea.
// Ground below sea level that touches the sea floods in, because sea cells hold the water at level 0.
import * as THREE from 'three';
import { G, SEG, SIZE, STEP } from './world.js';
import { enhance } from './look.js';

export function createFlow(scene, world, normals) {
  const S = 2, W = Math.floor(SEG / S) + 1, L = STEP * S, A = L * L, n = W * W;
  const b = new Float32Array(n), d = new Float32Array(n), fl = new Float32Array(n), fr = new Float32Array(n), fu = new Float32Array(n), fd = new Float32Array(n);
  const sea = new Uint8Array(n);
  function syncGround() {
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, h = world.H[Math.min(G - 1, j * S) * G + Math.min(G - 1, i * S)];
      b[k] = h; sea[k] = h < -0.08 || i === 0 || j === 0 || i === W - 1 || j === W - 1 ? 1 : 0;
      if (sea[k]) d[k] = Math.max(0, -h);
    }
  }
  syncGround();

  // the visible surface: one vertex per cell
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, W - 1, W - 1); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const ripple = normals.clone(); ripple.repeat.set(SIZE / 6, SIZE / 6);
  const mat = enhance(new THREE.MeshStandardMaterial({ color: '#2f7f86', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.78, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4, depthWrite: false }), { key: 'flow', rim: 0.8, snow: 0 });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 3; mesh.receiveShadow = true; mesh.name = 'flow'; mesh.frustumCulled = false;
  scene.add(mesh);

  let springs = [], rain = 0, active = 0, acc = 0;
  const g = 9.8, DT = 1 / 30;
  function step() {
    const k0 = DT * g * L * 0.5;
    // 1. outflow from each cell to its four neighbors, from the difference in water surface height
    for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = j * W + i;
      if (sea[k]) { fl[k] = fr[k] = fu[k] = fd[k] = 0; continue; }
      const h = b[k] + d[k];
      fl[k] = Math.max(0, fl[k] * 0.995 + k0 * (h - b[k - 1] - d[k - 1]));
      fr[k] = Math.max(0, fr[k] * 0.995 + k0 * (h - b[k + 1] - d[k + 1]));
      fu[k] = Math.max(0, fu[k] * 0.995 + k0 * (h - b[k - W] - d[k - W]));
      fd[k] = Math.max(0, fd[k] * 0.995 + k0 * (h - b[k + W] - d[k + W]));
      const out = (fl[k] + fr[k] + fu[k] + fd[k]) * DT;
      if (out > d[k] * A && out > 0) { const K = (d[k] * A) / out; fl[k] *= K; fr[k] *= K; fu[k] *= K; fd[k] *= K; }
    }
    // 2. move the water; sea cells stay at sea level
    let total = 0;
    for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = j * W + i;
      if (sea[k]) { d[k] = Math.max(0, -b[k]); continue; }
      const inflow = fr[k - 1] + fl[k + 1] + fd[k - W] + fu[k + W], outflow = fl[k] + fr[k] + fu[k] + fd[k];
      let nd = d[k] + (DT * (inflow - outflow)) / A;
      // sea next door: water that reaches it flows away (and the sea flows in where the ground is below sea level)
      if (sea[k - 1] || sea[k + 1] || sea[k - W] || sea[k + W]) { if (b[k] < 0) nd = Math.max(nd, -b[k]); else nd *= 0.9; }
      nd += rain * DT * 0.0035 - DT * 0.0012;
      d[k] = Math.max(0, nd);
      total += d[k] * (b[k] > 0 ? 1 : 0);
    }
    for (const s of springs) { const k = s.k; if (k > 0) d[k] += (s.rate * DT) / A; }
    return total;
  }
  function draw() {
    for (let k = 0; k < n; k++) {
      const wet = !sea[k] && d[k] > 0.02 && b[k] + d[k] > 0.02;
      pos.setY(k, wet ? b[k] + d[k] : b[k] - 0.4);
    }
    pos.needsUpdate = true;
  }

  return {
    mesh,
    syncGround,
    setSprings(list) { // list of {x, z}
      springs = list.map(p => { const i = Math.round((p.x + SIZE / 2) / L), j = Math.round((p.z + SIZE / 2) / L); return { k: j * W + i, rate: 1.4 }; });
      if (springs.length) active = 1;
    },
    setRain(v) { rain = v; if (v > 0.05) active = 1; },
    depthAt(x, z) { const i = Math.round((x + SIZE / 2) / L), j = Math.round((z + SIZE / 2) / L); const k = j * W + i; return k >= 0 && k < n && !sea[k] ? d[k] : 0; },
    poke() { active = 1; },
    update(dt) {
      ripple.offset.x += dt * 0.02; ripple.offset.y += dt * 0.013;
      if (!active) { mesh.visible = false; return; }
      mesh.visible = true;
      acc += Math.min(dt, 0.1);
      let total = 1, steps = 0;
      while (acc >= DT && steps < 3) { total = step(); acc -= DT; steps++; }
      if (steps) draw();
      if (total < 0.01 && !springs.length && rain < 0.05) { active = 0; draw(); }
    },
  };
}
