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
  const vel = new Float32Array(n * 3); geo.setAttribute('vel', new THREE.BufferAttribute(vel, 3)); // x, z: which way it runs. third: how steeply it falls
  const ripple = normals.clone(); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; ripple.needsUpdate = true;
  const uni = { tRip: { value: ripple }, uH: { value: world.heightTex }, uFlowT: { value: 0 }, uDayF: { value: 1 }, uTint: { value: new THREE.Color('#2a8c94') } };
  // The surface is cut by the real ground in the shader, so shores are soft. Ripples and foam travel with the current.
  const mat = enhance(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.05, transparent: true, envMapIntensity: 1.2, depthWrite: false }), { key: 'flow2', rim: 0.3, snow: 0, patch: sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 vel; varying vec3 vVel; varying vec3 vPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvVel = vel; vPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vVel; varying vec3 vPos; uniform sampler2D tRip; uniform sampler2D uH; uniform float uFlowT; uniform vec3 uTint; float wFoam = 0.0;
        vec3 rip(vec2 p, vec2 v){ float a = fract(uFlowT * 0.5), b = fract(uFlowT * 0.5 + 0.5); vec3 n1 = texture2D(tRip, (p - v * a) * 0.42).xyz * 2.0 - 1.0, n2 = texture2D(tRip, (p - v * b) * 0.42 + 0.37).xyz * 2.0 - 1.0; return mix(n1, n2, abs(a * 2.0 - 1.0)); }
        float streak(vec2 p, vec2 v){ float sp = length(v); vec2 d = sp > 0.02 ? v / sp : vec2(1.0, 0.0); vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x))); float a = texture2D(tRip, vec2(q.x * 0.22 - uFlowT * (0.12 + sp * 0.5), q.y * 1.5)).r, b = texture2D(tRip, vec2(q.x * 0.5 - uFlowT * (0.2 + sp * 0.8), q.y * 2.6 + 0.3)).g; return a * b; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gy = texture2D(uH, (vPos.xz + ${(SIZE / 2).toFixed(1)}) / ${SIZE.toFixed(1)}).r, deep = vPos.y - gy; if (deep < 0.004) discard;
        float sp = length(vVel.xy), fall = clamp(vVel.z, 0.0, 1.0), st = streak(vPos.xz, vVel.xy);
        wFoam = clamp(smoothstep(0.2, 0.42, st) * smoothstep(0.25, 1.4, sp) * 0.75 + fall * (0.45 + st * 1.6) + (1.0 - smoothstep(0.0, 0.07, deep)) * smoothstep(0.1, 0.8, sp) * 0.4, 0.0, 1.0);
        diffuseColor.rgb = mix(mix(uTint * 1.5, uTint * 0.55, smoothstep(0.05, 0.9, deep)), vec3(0.95, 0.98, 1.0), wFoam);
        diffuseColor.a = max(smoothstep(0.0, 0.16, deep) * mix(0.5, 0.86, smoothstep(0.05, 0.8, deep)), wFoam * smoothstep(0.0, 0.05, deep) * 0.9);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 r = rip(vPos.xz, vVel.xy * 1.2 + vec2(0.12, 0.08)); normal = normalize(normal + (viewMatrix * vec4(r.x, 0.0, r.y, 0.0)).xyz * (0.22 + min(sp, 1.5) * 0.18)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, wFoam);');
  } });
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
      nd += rain * DT * 0.0018 - DT * Math.min(rain > 0.05 ? 0.0022 : 0.0035, d[k] * 0.06); // flat ground only gets damp; water gathers in hollows
      d[k] = Math.max(0, nd);
      total += d[k] * (b[k] > 0 ? 1 : 0);
    }
    for (const s of springs) { const k = s.k; if (k > 0) d[k] += (s.rate * DT) / A; }
    return total;
  }
  // Dry cells beside water take the water's level, so the surface runs flat into the bank instead of climbing it.
  const SEEN = 0.035;
  function draw() {
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, steep = i > 0 && j > 0 && i < W - 1 && j < W - 1 && b[k] - Math.min(b[k - 1], b[k + 1], b[k - W], b[k + W]) > L * 0.5, on = !sea[k] && d[k] > (steep ? 0.006 : SEEN); let y = b[k] - 0.4, vx = 0, vz = 0, drop = 0;
      if (i > 0 && j > 0 && i < W - 1 && j < W - 1) {
        if (on) {
          y = b[k] + (steep ? Math.max(0.2, d[k]) : d[k]); const c = 1 / Math.max(0.06, d[k]) / L; vx = (fr[k] - fl[k] + fr[k - 1] - fl[k + 1]) * 0.5 * c; vz = (fd[k] - fu[k] + fd[k - W] - fu[k + W]) * 0.5 * c; const q = Math.hypot(vx, vz), m = q > 2.4 ? 2.4 / q : 1; vx *= m; vz *= m;
          let low = y; for (const o of [k - 1, k + 1, k - W, k + W]) low = Math.min(low, sea[o] ? 0 : b[o] + d[o]); drop = steep ? Math.min(1, Math.max(0, Math.abs(fr[k]) + Math.abs(fl[k]) + Math.abs(fd[k]) + Math.abs(fu[k]) - 0.004) * 40) : Math.max(0, Math.min(1, ((y - low) / L - 0.5) * 1.3)) * Math.min(1, q * 1.2);
        } else {
          let lv = 1e9; for (const o of [k - 1, k + 1, k - W, k + W, k - W - 1, k - W + 1, k + W - 1, k + W + 1]) if (!sea[o] && d[o] > SEEN) lv = Math.min(lv, b[o] + d[o]);
          if (lv < 1e8) y = sea[k] ? Math.min(lv, -0.02) : Math.min(lv, b[k] - 0.03);
        }
      }
      pos.setY(k, y); vel[k * 3] = on ? vel[k * 3] * 0.8 + vx * 0.2 : vx; vel[k * 3 + 1] = on ? vel[k * 3 + 1] * 0.8 + vz * 0.2 : vz; vel[k * 3 + 2] = on ? vel[k * 3 + 2] * 0.8 + drop * 0.2 : 0;
    }
    pos.needsUpdate = true; geo.attributes.vel.needsUpdate = true;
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
      uni.uFlowT.value += dt;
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
