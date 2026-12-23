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
  const HOMES = 48, PUFF = 6, base = new Float32Array(HOMES * PUFF * 4);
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
  const all = [smoke, flies, mist, sparks, plume].filter(Boolean);
  return {
    root,
    setHomes(homes) { // [x, y, z] of each roof
      base.fill(0); homes.slice(0, HOMES).forEach((h, i) => { for (let k = 0; k < PUFF; k++) base.set([h[0], h[1], h[2], 1], (i * PUFF + k) * 4); }); smoke.geometry.attributes.base.needsUpdate = true;
    },
    update(dt, { night, day, hour, rain, target, cold }) {
      for (const m of all) { m.material.uniforms.uTime.value += dt; m.material.uniforms.uLight.value = 0.16 + day * 0.84; } if (lava) lava.material.uniforms.uTime.value += dt;
      mid.value.copy(target); const dawn = Math.max(0, 1 - Math.abs(hour - 6.8) / 2.6), dusk = Math.max(0, 1 - Math.abs(hour - 18.5) / 2);
      smoke.material.uniforms.uAmt.value = Math.min(1, 0.3 + dawn * 0.7 + dusk * 0.7 + (cold ? 0.4 : 0)); flies.material.uniforms.uAmt.value = night * theme.fireflies * (1 - rain); flies.visible = night * theme.fireflies > 0.02;
      const k = theme.mist * Math.min(1, 0.32 + dawn + rain * 0.5); mist.material.uniforms.uAmt.value = k; mist.visible = k > 0.04;
    },
  };
}
