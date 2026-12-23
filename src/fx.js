// Soft particles drawn on the GPU: chimney smoke, fireflies, valley mist, embers and lava for the volcano.
import * as THREE from 'three';
import { theme } from './themes.js';
import { HALF, SIZE, rng } from './world.js';

const quad = new THREE.PlaneGeometry(1, 1);
function sprites(count, attrs, uniforms, place, shade, blending = THREE.NormalBlending) {
  const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.attributes.position = quad.attributes.position; g.attributes.uv = quad.attributes.uv; g.instanceCount = count;
  for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, a.length / count));
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uAmt: { value: 0 }, uLight: { value: 1 }, ...uniforms }, transparent: true, depthWrite: false, blending,
    vertexShader: `uniform float uTime; uniform float uAmt; ${Object.entries(attrs).map(([k, a]) => `attribute ${a.length / count === 4 ? 'vec4' : 'vec3'} ${k};`).join('')} ${Object.keys(uniforms).map(k => `uniform ${uniforms[k].glsl} ${k};`).join('')} varying vec2 vUv; varying float vA; varying float vT;
      void main(){ vec3 p; float size; float turn = 0.0; vA = 1.0; vT = 0.0; ${place} vUv = uv; vec2 q = position.xy * size; float c = cos(turn), s = sin(turn); vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uLight; varying vec2 vUv; varying float vA; varying float vT; void main(){ float d = length(vUv - 0.5) * 2.0; ${shade} }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; return mesh;
}

export function createFx(scene, world, seed) {
  const r = rng(seed + 5), seeds = n => Float32Array.from({ length: n * 4 }, () => r()), root = new THREE.Group(); root.name = 'fx'; scene.add(root);
  const HOMES = 72, PUFF = 6, base = new Float32Array(HOMES * PUFF * 4);
  const smoke = sprites(HOMES * PUFF, { seed: seeds(HOMES * PUFF), base }, {}, `
      float t = fract(uTime * 0.11 + seed.x + floor(seed.w * 6.0) / 6.0); vT = t; p = base.xyz + vec3(0.35 * t + sin(uTime * 0.6 + seed.y * 9.0) * 0.1 * t, t * 1.7, 0.18 * t); size = (0.1 + t * 0.55) * base.w; turn = seed.z * 6.28 + uTime * 0.2; vA = sin(3.1416 * min(1.0, t * 1.4 + 0.04)) * (1.0 - t) * uAmt * step(0.01, base.w);`,
  'float a = smoothstep(1.0, 0.1, d) * vA * 0.42; gl_FragColor = vec4(mix(vec3(0.62, 0.62, 0.65), vec3(0.9, 0.91, 0.94), vT) * uLight, a);');
  const hTex = { value: world.heightTex, glsl: 'sampler2D' }, mid = { value: new THREE.Vector3(), glsl: 'vec3' }, ground = `texture2D(uH, (p.xz + ${(SIZE / 2).toFixed(1)}) / ${SIZE.toFixed(1)}).r`;
  const flies = sprites(260, { seed: seeds(260) }, { uH: hTex, uMid: mid }, `
      vec3 b = vec3(46.0, 1.0, 46.0); p = seed.xyz * b; p.xz += vec2(sin(uTime * 0.35 + seed.w * 40.0), cos(uTime * 0.28 + seed.y * 50.0)) * 1.4; p.xz = mod(p.xz - uMid.xz + 23.0, 46.0) - 23.0 + uMid.xz;
      float g = ${ground}; p.y = max(g, 0.0) + 0.25 + seed.y * 1.6 + sin(uTime * 0.7 + seed.x * 30.0) * 0.25; float blink = pow(0.5 + 0.5 * sin(uTime * (0.9 + seed.z) + seed.w * 30.0), 3.0); size = 0.13; vA = uAmt * blink * step(0.2, g);`,
  'float a = (smoothstep(0.35, 0.0, d) + smoothstep(1.0, 0.0, d) * 0.35) * vA; gl_FragColor = vec4(vec3(1.0, 0.86, 0.38) * 2.2, a);', THREE.AdditiveBlending);
  const mistN = 90, ms = seeds(mistN), mist = sprites(mistN, { seed: ms }, { uH: hTex }, `
      p = vec3((seed.x * 2.0 - 1.0) * ${(HALF * 0.95).toFixed(1)} + sin(uTime * 0.03 + seed.w * 9.0) * 7.0, 0.0, (seed.y * 2.0 - 1.0) * ${(HALF * 0.95).toFixed(1)} + cos(uTime * 0.025 + seed.z * 9.0) * 7.0);
      float g = ${ground}; p.y = max(g, 0.0) + 1.3 + seed.z * 2.2; size = 9.0 + seed.w * 11.0; turn = seed.z * 6.28; float far = distance(cameraPosition, p); vA = uAmt * smoothstep(7.0, 26.0, far) * (0.55 + 0.45 * seed.x);`,
  'float a = pow(smoothstep(1.0, 0.0, d), 1.6) * vA * 0.17; gl_FragColor = vec4(vec3(0.88, 0.93, 0.96) * uLight, a);');
  root.add(smoke, flies, mist);

  // the volcano: glowing lava, sparks and a slow plume
  let lava = null, sparks = null, plume = null;
  if (world.volcano) {
    const { x, z, y, r: R } = world.volcano;
    lava = new THREE.Mesh(new THREE.CircleGeometry(R * 1.25, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vP; vec2 h(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5); }
        void main(){ vec2 p = vP * 1.5 + vec2(sin(uTime * 0.13), cos(uTime * 0.11)) * 0.4, i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = 0.5 + 0.4 * sin(uTime * 0.4 + 6.28 * h(i + g)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
          float crack = 1.0 - smoothstep(0.0, 0.22, b - a); vec3 c = mix(vec3(0.16, 0.03, 0.02), vec3(3.2, 0.85, 0.12), crack) + vec3(0.5, 0.08, 0.0) * (0.6 + 0.4 * sin(uTime * 1.1)); gl_FragColor = vec4(c, 1.0); }` })); lava.position.set(x, y, z); root.add(lava);
    const at = { value: new THREE.Vector3(x, y, z), glsl: 'vec3' };
    sparks = sprites(120, { seed: seeds(120) }, { uAt: at }, `float t = fract(uTime * (0.12 + seed.w * 0.14) + seed.x); vT = t; p = uAt + vec3((seed.y - 0.5) * ${(R * 1.6).toFixed(2)} + sin(uTime + seed.z * 20.0) * t * 1.5 + t * 1.5, t * 7.0, (seed.z - 0.5) * ${(R * 1.6).toFixed(2)} + cos(uTime * 0.8 + seed.x * 20.0) * t * 1.5); size = 0.1 * (1.0 - t * 0.6); vA = (1.0 - t) * uAmt;`, 'gl_FragColor = vec4(vec3(3.0, 0.9, 0.2), smoothstep(1.0, 0.0, d) * vA);', THREE.AdditiveBlending); sparks.material.uniforms.uAmt.value = 1;
    plume = sprites(26, { seed: seeds(26) }, { uAt: at }, `float t = fract(uTime * 0.035 + seed.x); vT = t; p = uAt + vec3(t * t * 9.0 + (seed.y - 0.5) * 1.6, t * 15.0, (seed.z - 0.5) * 1.6 + t * 2.0); size = 1.8 + t * 8.0; turn = seed.w * 6.28 + uTime * 0.05; vA = smoothstep(0.0, 0.1, t) * (1.0 - t) * uAmt;`, 'float a = smoothstep(1.0, 0.0, d) * vA * 0.4; gl_FragColor = vec4(mix(vec3(0.75, 0.38, 0.22), vec3(0.45, 0.42, 0.43), smoothstep(0.0, 0.25, vT)) * uLight, a);'); plume.material.uniforms.uAmt.value = 1; root.add(sparks, plume);
  }
  // lava runs down the cone: each stream starts at the rim and always takes the steepest way down
  if (world.volcano) for (let k = 0; k < 4; k++) {
    const v = world.volcano; let a = k * 1.57 + r() * 0.9, x = v.x + Math.cos(a) * v.r * 1.75, z = v.z + Math.sin(a) * v.r * 1.75; const pts = [];
    for (let n = 0; n < 60; n++) { const y = world.heightAt(x, z); if (y < 1.3) break; pts.push([x, y, z]); let gx = world.heightAt(x + 0.6, z) - world.heightAt(x - 0.6, z), gz = world.heightAt(x, z + 0.6) - world.heightAt(x, z - 0.6); const ox = x - v.x, oz = z - v.z, L = Math.hypot(ox, oz); let dx = -gx + (ox / L) * 0.9, dz = -gz + (oz / L) * 0.9; const q = Math.hypot(dx, dz); x += (dx / q) * 0.42 + Math.sin(n * 0.6 + k) * 0.07; z += (dz / q) * 0.42 + Math.cos(n * 0.5 + k) * 0.07; }
    if (pts.length < 6) continue; const pos = [], uv = [], idx = [], W = 5;
    pts.forEach((p, n) => { const q = pts[Math.min(pts.length - 1, n + 1)], o = pts[Math.max(0, n - 1)], dx = q[0] - o[0], dz = q[2] - o[2], L = Math.hypot(dx, dz) || 1, w = (0.34 + 0.2 * Math.sin(n * 0.7 + k * 2)) * (1 - 0.55 * (n / pts.length)); for (let j = 0; j < W; j++) { const s = (j / (W - 1) - 0.5) * 2, px = p[0] + (-dz / L) * s * w, pz = p[2] + (dx / L) * s * w; pos.push(px, world.heightAt(px, pz) + 0.16 - Math.abs(s) * 0.05, pz); uv.push(s, n * 0.42); } if (n) for (let j = 0; j < W - 1; j++) { const c = n * W + j, d = c - W; idx.push(d, c, d + 1, d + 1, c, c + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { uTime: lava.material.uniforms.uTime, uEnd: { value: pts.length * 0.42 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform float uEnd; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float t = vUv.y / uEnd, a = n(vec2(vUv.x * 2.2, vUv.y * 1.3 - uTime * 0.35)) * 0.6 + n(vec2(vUv.x * 5.0, vUv.y * 3.0 - uTime * 0.5)) * 0.4, core = 1.0 - abs(vUv.x); float heat = smoothstep(0.32, 0.75, a + core * 0.35 - t * 0.25); vec3 c = mix(vec3(0.10, 0.03, 0.02), mix(vec3(1.6, 0.22, 0.03), vec3(3.4, 1.3, 0.25), heat), smoothstep(0.1, 0.6, heat + core * 0.25)); gl_FragColor = vec4(c, smoothstep(0.0, 0.22, core) * (1.0 - smoothstep(0.88, 1.0, t))); }` })); m.renderOrder = 2; root.add(m);
  }
  const all = [smoke, flies, mist, sparks, plume].filter(Boolean);
  return {
    root,
    setHomes(homes, steam = []) { // [x, y, z] of each roof
      base.fill(0); [...steam.slice(0, 24).map(p => [...p, 1.7]), ...homes.slice(0, HOMES - 24)].forEach((h, i) => { for (let k = 0; k < PUFF; k++) base.set([h[0], h[1], h[2], h[3] || 1], (i * PUFF + k) * 4); }); smoke.geometry.attributes.base.needsUpdate = true;
    },
    update(dt, { night, day, hour, rain, target, cold }) {
      for (const m of all) { m.material.uniforms.uTime.value += dt; m.material.uniforms.uLight.value = 0.16 + day * 0.84; } if (lava) lava.material.uniforms.uTime.value += dt;
      mid.value.copy(target); const dawn = Math.max(0, 1 - Math.abs(hour - 6.8) / 2.6), dusk = Math.max(0, 1 - Math.abs(hour - 18.5) / 2);
      smoke.material.uniforms.uAmt.value = Math.min(1, 0.3 + dawn * 0.7 + dusk * 0.7 + (cold ? 0.4 : 0)); flies.material.uniforms.uAmt.value = night * theme.fireflies * (1 - rain); flies.visible = night * theme.fireflies > 0.02;
      const k = theme.mist * Math.min(1, 0.32 + dawn + rain * 0.5); mist.material.uniforms.uAmt.value = k; mist.visible = k > 0.04;
    },
  };
}
