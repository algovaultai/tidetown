// Cherry blossom trees grown with the space colonization algorithm, and petals drifting on the wind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, pbr } from './textures.js';
import { enhance, look } from './look.js';

// ---- space colonization ----
// Points are scattered inside the crown; branches grow toward them and "eat" them when close.
function colonize(seed) {
  const r = rng(seed);
  const crownY = 1.45 + r() * 0.25, rx = 0.85 + r() * 0.25, ry = 0.5 + r() * 0.15, lean = (r() - 0.5) * 0.35;
  const attractors = [];
  while (attractors.length < 300) {
    const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1;
    if (x * x + y * y + z * z > 1) continue;
    if (y < -0.55 && r() < 0.7) continue; // fewer points low in the crown: an umbrella shape
    attractors.push(new THREE.Vector3(x * rx + lean * 0.6, crownY + y * ry + (1 - x * x - z * z) * 0.18, z * rx));
  }
  const STEP = 0.075, INFL = 0.75, KILL = 0.13;
  const nodes = [{ p: new THREE.Vector3(0, 0, 0), parent: -1, kids: 0, depth: 0 }];
  // trunk rises until it reaches the crown, with a gentle lean and wobble
  while (true) {
    const last = nodes[nodes.length - 1];
    if (attractors.some(a => a.distanceTo(last.p) < INFL) || last.p.y > crownY) break;
    const dir = new THREE.Vector3(lean * 0.35 + (r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25).normalize();
    nodes.push({ p: last.p.clone().addScaledVector(dir, STEP), parent: nodes.length - 1, kids: 0, depth: last.depth + 1 });
    last.kids++;
  }
  for (let it = 0; it < 140 && attractors.length; it++) {
    const pull = new Map();
    for (let a = attractors.length - 1; a >= 0; a--) {
      let best = -1, bd = INFL;
      for (let k = 0; k < nodes.length; k++) { const d = nodes[k].p.distanceTo(attractors[a]); if (d < bd) { bd = d; best = k; } }
      if (best < 0) continue;
      if (bd < KILL) { attractors.splice(a, 1); continue; }
      const v = attractors[a].clone().sub(nodes[best].p).normalize();
      pull.has(best) ? pull.get(best).add(v) : pull.set(best, v);
    }
    if (!pull.size) break;
    for (const [k, v] of pull) {
      v.normalize().add(new THREE.Vector3(0, 0.12, 0)).normalize(); // a little lift: sakura reach outward and up
      const p = nodes[k].p.clone().addScaledVector(v, STEP);
      if (nodes.some(n => n.p.distanceToSquared(p) < 0.0009)) continue;
      nodes.push({ p, parent: k, kids: 0, depth: nodes[k].depth + 1 });
      nodes[k].kids++;
    }
  }
  // pipe model: a branch is as thick as all the twigs it carries
  const rad = new Float32Array(nodes.length).fill(0);
  for (let k = nodes.length - 1; k >= 0; k--) {
    if (!rad[k]) rad[k] = 0.012;
    const p = nodes[k].parent;
    if (p >= 0) rad[p] = Math.pow(Math.pow(rad[p], 2.3) + Math.pow(rad[k], 2.3), 1 / 2.3);
  }
  const maxDepth = Math.max(...nodes.map(n => n.depth));
  return { nodes, rad, maxDepth, r };
}

// Branch tubes: one 6-sided segment per node, with a "grow" value so the tree can grow in when planted.
function branchGeometry(t) {
  const { nodes, rad, maxDepth } = t, parts = [];
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (let k = 1; k < nodes.length; k++) {
    const a = nodes[nodes[k].parent], b = nodes[k];
    const len = a.p.distanceTo(b.p);
    const g = new THREE.CylinderGeometry(Math.max(rad[k], 0.006) * 1.5, Math.max(rad[nodes[k].parent], 0.006) * 1.5, len * 1.08, rad[k] > 0.04 ? 7 : 5, 1, true);
    g.translate(0, len / 2, 0);
    q.setFromUnitVectors(up, b.p.clone().sub(a.p).normalize());
    g.applyQuaternion(q); g.translate(a.p.x, a.p.y, a.p.z);
    const grow = new Float32Array(g.attributes.position.count).fill(a.depth / maxDepth);
    g.setAttribute('grow', new THREE.BufferAttribute(grow, 1));
    // bark texture wraps around each branch and runs along it
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1, uv.getY(i) * len * 3 + a.depth * len * 3);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// A five-petal flower, about 7 cm across in game units.
function flowerGeometry() {
  const shape = new THREE.Shape();
  for (let k = 0; k <= 5; k++) {
    const a0 = (k / 5) * Math.PI * 2, a1 = a0 + Math.PI / 5;
    const notch = 0.75;
    if (k === 0) shape.moveTo(Math.cos(a0) * notch, Math.sin(a0) * notch);
    shape.quadraticCurveTo(Math.cos(a0 + 0.2) * 1.25, Math.sin(a0 + 0.2) * 1.25, Math.cos(a1) * 1.05, Math.sin(a1) * 1.05);
    const a2 = a1 + Math.PI / 5;
    shape.quadraticCurveTo(Math.cos(a2 - 0.2) * 1.25, Math.sin(a2 - 0.2) * 1.25, Math.cos(a2) * notch, Math.sin(a2) * notch);
  }
  const g = new THREE.ShapeGeometry(shape, 3);
  g.scale(0.036, 0.036, 0.036);
  // cup the flower slightly
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i)); p.setZ(i, d * d * 9); }
  g.computeVertexNormals();
  return g;
}

const VARIANTS = [];
const flowerGeo = flowerGeometry();
const leafGeo = new THREE.PlaneGeometry(0.05, 0.11).translate(0, 0.05, 0);
function variant(k) {
  if (VARIANTS[k]) return VARIANTS[k];
  const t = colonize(9000 + k * 131);
  const branches = branchGeometry(t);
  // blossoms gather on the thin outer twigs
  const flowers = [], leaves = [], r = t.r;
  const pinks = ['#ffd6e2', '#ffc2d4', '#ffb0c8', '#ffe8ef', '#f7a1bd', '#fff2f5'].map(c => new THREE.Color(c));
  t.nodes.forEach((n, i) => {
    if (t.rad[i] > 0.03 || n.depth < 6) return;
    const count = t.nodes[i].kids === 0 ? 12 : 5;
    for (let c = 0; c < count; c++) {
      const p = n.p.clone().add(new THREE.Vector3((r() - 0.5) * 0.2, (r() - 0.35) * 0.14, (r() - 0.5) * 0.2));
      (r() < 0.06 ? leaves : flowers).push({ p, grow: n.depth / t.maxDepth, col: pinks[Math.floor(r() * pinks.length)], rot: new THREE.Euler(r() * 6.28, r() * 6.28, r() * 6.28), s: 0.75 + r() * 0.6 });
    }
  });
  VARIANTS[k] = { branches, flowers, leaves, top: Math.max(...t.nodes.map(n => n.p.y)) };
  return VARIANTS[k];
}
// Grow the first variants up front so planting is instant.
export function warmSakura() { for (let k = 0; k < 6; k++) variant(k); }

// growth: 0 = seedling, 1 = full tree. Branches appear from the trunk out, then the flowers open.
function growPatch(sh, u, kind) {
  sh.uniforms.uGrow = u;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    uniform float uGrow; ${kind === 'branch' ? 'attribute float grow;' : 'attribute float iGrow; uniform float uTime;'}`);
  if (kind === 'branch') sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
    vec3 transformed = position;
    float gk = clamp((uGrow * 1.25 - grow) * 6.0, 0.0, 1.0);
    transformed *= mix(0.0, 1.0, gk) * 0.25 + 0.75 * gk;
    transformed *= 0.55 + 0.45 * uGrow;`);
  else {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFoliage;').replace('#include <begin_vertex>', `
    float gk = clamp((uGrow * 1.5 - 0.5 - iGrow * 0.5) * 4.0, 0.0, 1.0) * smoothstep(iGrow * 0.6, iGrow * 0.6 + 0.4, uFoliage);
    vec3 transformed = position * gk;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLeafColor; uniform float uLeafMix;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, uLeafColor * (0.8 + diffuseColor.g * 0.3), uLeafMix);');
    sh.vertexShader = sh.vertexShader
    .replace('#include <project_vertex>', `
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition.xyz *= 0.55 + 0.45 * uGrow;
      // gentle sway of the blossoms in the wind
      vec4 wp0 = modelMatrix * mvPosition;
      float sway = sin(uTime * 1.3 + wp0.x * 0.8 + wp0.z * 0.6) * 0.012 * mvPosition.y;
      mvPosition.x += sway; mvPosition.z += sway * 0.6;
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  }
}

const barkSet = pbr('bark', 1);
export function makeSakura(seed, grownAlready) {
  const v = variant(Math.abs(seed) % 6);
  const g = new THREE.Group();
  const u = { value: grownAlready ? 1 : 0.02 };
  const barkMat = enhance(new THREE.MeshStandardMaterial({ ...barkSet, roughness: 1, color: '#ffffff' }), { key: 'bark', rim: 0.25, patch: sh => growPatch(sh, u, 'branch') });
  const branches = new THREE.Mesh(v.branches, barkMat);
  branches.castShadow = true; branches.receiveShadow = true;
  g.add(branches);
  const mk = (list, geo, matOpts, key) => {
    const m = enhance(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, ...matOpts }), { key, rim: 0.5, sss: 0.9, sssColor: key === 'leaf' ? '#b8e07a' : '#ffb7cb', patch: sh => { sh.uniforms.uTime = look.uTime; growPatch(sh, u, 'flower'); } });
    const im = new THREE.InstancedMesh(geo, m, list.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const growAttr = new Float32Array(list.length);
    list.forEach((f, i) => { q.setFromEuler(f.rot); s.setScalar(f.s); mtx.compose(f.p, q, s); im.setMatrixAt(i, mtx); if (f.col) im.setColorAt(i, f.col); growAttr[i] = f.grow; });
    im.geometry = geo.clone(); im.geometry.setAttribute('iGrow', new THREE.InstancedBufferAttribute(growAttr, 1));
    im.castShadow = true; im.receiveShadow = true;
    return im;
  };
  g.add(mk(v.flowers, flowerGeo, { color: '#ffffff' }, 'flower'));
  if (v.leaves.length) g.add(mk(v.leaves, leafGeo, { color: '#7fb04a' }, 'leaf'));
  g.userData.grow = u;
  g.userData.sakura = true;
  g.userData.top = v.top;
  return g;
}

// ---- falling petals ----
// Each petal belongs to one of the trees, falls from its crown and drifts with the wind, then starts again.
export function createPetals(scene, count = 1600) {
  const geo = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(0.05, 0.035);
  geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.normal = base.attributes.normal; geo.attributes.uv = base.attributes.uv;
  const r = rng(5), seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { seeds[i * 4] = r(); seeds[i * 4 + 1] = r(); seeds[i * 4 + 2] = r(); seeds[i * 4 + 3] = r(); }
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;
  const MAX = 64, trees = Array.from({ length: MAX }, () => new THREE.Vector4());
  const uni = { uTrees: { value: trees }, uCount: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0.4) }, uAmount: { value: 1 } };
  const mat = enhance(new THREE.MeshStandardMaterial({ color: '#ffc6d6', roughness: 0.7, side: THREE.DoubleSide }), {
    key: 'petal', rim: 0.6, sss: 1.0, sssColor: '#ffb0c6',
    patch: sh => {
      Object.assign(sh.uniforms, uni); sh.uniforms.uTime = look.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 seed; uniform float uTime; uniform vec4 uTrees[${MAX}]; uniform float uCount; uniform vec2 uWind; uniform float uAmount;
        mat3 rotAxis(vec3 a, float t){ a = normalize(a); float s = sin(t), c = cos(t), oc = 1.0 - c;
          return mat3(oc*a.x*a.x+c, oc*a.x*a.y+a.z*s, oc*a.z*a.x-a.y*s, oc*a.x*a.y-a.z*s, oc*a.y*a.y+c, oc*a.y*a.z+a.x*s, oc*a.z*a.x+a.y*s, oc*a.y*a.z-a.x*s, oc*a.z*a.z+c); }`)
        .replace('#include <beginnormal_vertex>', `
          float life = fract(uTime * (0.045 + seed.y * 0.03) + seed.x);
          mat3 spin = rotAxis(vec3(seed.z - 0.5, 1.0, seed.w - 0.5), uTime * (1.5 + seed.w * 2.0) + seed.x * 30.0);
          vec3 objectNormal = spin * normal;`)
        .replace('#include <begin_vertex>', `
          int ti = int(mod(floor(seed.x * 977.0 + seed.y * 131.0), max(uCount, 1.0)));
          vec4 tr = uTrees[ti];
          float ang = seed.z * 6.2832, rr = sqrt(seed.w) * 0.9;
          vec3 start = vec3(tr.x + cos(ang) * rr, tr.y + tr.w * (0.75 + seed.y * 0.3), tr.z + sin(ang) * rr);
          float fallT = life * (2.0 + seed.y);
          vec3 drift = vec3(uWind.x, 0.0, uWind.y) * fallT * 1.2 + vec3(sin(uTime * 1.7 + seed.x * 20.0), 0.0, cos(uTime * 1.3 + seed.y * 20.0)) * 0.18;
          vec3 pos = start + drift; pos.y -= life * tr.w * 1.05;
          pos.y = max(pos.y, tr.y + 0.02);
          float alive = step(0.5, uCount) * step(seed.w, uAmount) * smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.9, 1.0, life));
          vec3 transformed = spin * position * alive + pos;`);
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.name = 'petals';
  scene.add(mesh);
  let t = 0;
  return {
    mesh,
    setTrees(list) { // [{x, y, z, h}]
      const n = Math.min(MAX, list.length);
      for (let i = 0; i < n; i++) { const p = list[Math.floor(i * list.length / n)]; trees[i].set(p.x, p.y, p.z, p.h); }
      uni.uCount.value = n;
    },
    setSeason(color, amount) { mat.color.set(color); uni.uAmount.value = amount; },
    update(dt) { t += dt; uni.uWind.value.set(Math.cos(t * 0.03) * 0.9 + 0.4, Math.sin(t * 0.05) * 0.6 + 0.3); },
  };
}
