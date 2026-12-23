// Realistic ground: a detailed grass and sand texture drawn in code, plus real grass blades that sway in the wind.
import * as THREE from 'three';
import { enhance } from './look.js';
import { causticGLSL } from './pond.js';
import { tex } from './textures.js';
import { N, TILE, HALF, SIZE, STEP } from './world.js';
import { look } from './look.js';
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Grass seen from above: thousands of tiny blades in many greens, around a mid value so it can tint the ground colors.
function grassDetail() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(77);
  g.fillStyle = 'rgb(122,128,112)'; g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  for (let k = 0; k < 26000; k++) {
    const x = r() * S, y = r() * S, a = r() * Math.PI * 2, len = 2 + r() * 7;
    const l = 70 + r() * 110, hue = r();
    g.strokeStyle = `rgb(${Math.round(l * (0.72 + hue * 0.25))},${Math.round(l * (1.0 + hue * 0.08))},${Math.round(l * (0.55 + hue * 0.12))})`;
    g.lineWidth = 0.6 + r() * 1.3;
    g.globalAlpha = 0.35 + r() * 0.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    // wrap the edges so the texture tiles without seams
    for (const [ox, oy] of [[S, 0], [-S, 0], [0, S], [0, -S]]) if (x + ox > -10 && x + ox < S + 10 && y + oy > -10 && y + oy < S + 10) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len); g.stroke(); }
  }
  // a few darker clover spots and bare specks
  for (let k = 0; k < 900; k++) {
    const x = r() * S, y = r() * S, dark = r() < 0.75;
    g.globalAlpha = 0.18 + r() * 0.25;
    g.fillStyle = dark ? 'rgb(50,72,38)' : 'rgb(170,160,120)';
    g.beginPath(); g.arc(x, y, dark ? 1.5 + r() * 3 : 0.8 + r() * 1.4, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

// Sand grain: fine gray noise around a mid value.
function sandDetail() {
  const S = 256, data = new Uint8Array(S * S * 4), r = rng(91);
  for (let k = 0; k < S * S; k++) { const v = 112 + (r() + r() + r() - 1.5) * 40; data[k * 4] = data[k * 4 + 1] = data[k * 4 + 2] = v; data[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

// Adds the detail textures to the terrain material. The terrain geometry carries a "grassy" attribute (0 sand .. 1 grass).
export function detailTerrain(material, size) {
  const grass = grassDetail(), sand = sandDetail();
  const nm = tex('moss').normalMap.clone(); nm.repeat.set(size / 2.5, size / 2.5); nm.needsUpdate = true;
  material.normalMap = nm; material.normalScale = new THREE.Vector2(0.55, 0.55);
  enhance(material, {
    key: 'terrain', rim: 0.15,
    patch: sh => {
      sh.uniforms.tGrass = { value: grass }; sh.uniforms.tSand = { value: sand };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float grassy; varying float vGrassy; varying vec3 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrassy = grassy; vGround = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tGrass; uniform sampler2D tSand; varying float vGrassy; varying vec3 vGround; uniform vec4 uBrush; uniform vec3 uBrushColor;' + causticGLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 g1 = texture2D(tGrass, vGround.xz / 3.6).rgb;
          vec3 g2 = texture2D(tGrass, vGround.xz / 13.0 + 0.37).rgb;
          vec3 grassTex = g1 * g2 * 4.0 * vec3(1.0, 0.97, 1.05) * uGrassTint;
          float s = texture2D(tSand, vGround.xz / 1.7).r * 2.15; s = mix(s, 1.0 + (s - 1.0) * 0.3, smoothstep(0.5, 0.8, vGround.y));
          diffuseColor.rgb *= mix(vec3(s), grassTex, vGrassy);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (vGround.y < 0.05) {
            float depthK = smoothstep(0.05, -0.5, vGround.y) * exp(vGround.y * 0.35);
            float cs = caustic(vGround.xz * 0.9 + 40.0, uTime * 0.45) + caustic(vGround.xz * 0.6 - 7.0, uTime * 0.33 + 3.0) * 0.7;
            totalEmissiveRadiance += uSunColor * min(cs, 1.8) * 0.28 * depthK * max(uSunDirWorld.y + 0.1, 0.0) * vec3(0.8, 1.0, 1.0);
          }
          if (uBrush.w > 0.5) {
            float bd = length(vGround.xz - uBrush.xy) / uBrush.z;
            float ring = smoothstep(0.92, 0.97, bd) * (1.0 - smoothstep(0.99, 1.03, bd));
            float fillB = (1.0 - smoothstep(0.0, 1.0, bd)) * 0.12;
            float grid = (1.0 - smoothstep(0.0, 0.04, abs(fract(vGround.y * 2.0) - 0.5) - 0.46)) * step(bd, 1.0) * 0.25;
            totalEmissiveRadiance += uBrushColor * (ring * 1.4 + fillB + grid);
          }`);
    },
  });
}

// Grass blades. Each blade is 3 triangles; tens of thousands are drawn in one call.
// They read the ground height from a texture, so they follow the land as you terraform it.
export function createGrass(scene, heightTex) {
  const r = rng(1234);
  const blade = new THREE.BufferGeometry();
  const w = 0.5;
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.62, 0.5, 0, w * 0.62, 0.5, 0, 0, 1, 0], 3));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const base = new THREE.Color('#6e9e3c'), tip = new THREE.Color('#d6ec9a');
  const cols = []; for (const y of [0, 0, 0.5, 0.5, 1]) { const c = base.clone().lerp(tip, y); cols.push(c.r, c.g, c.b); }
  blade.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));

  const COUNT = 120000, pos = new Float32Array(COUNT * 2), data = new Float32Array(COUNT * 4);
  const ext = HALF * 0.95;
  for (let k = 0; k < COUNT; k++) {
    let x, z;
    do { x = (r() * 2 - 1) * ext; z = (r() * 2 - 1) * ext; } while (Math.hypot(x, z) > ext * 1.05);
    pos[k * 2] = x; pos[k * 2 + 1] = z;
    const tall = r();
    data.set([r() * Math.PI, 0.13 + tall * tall * 0.26, r() * 6.28, r()], k * 4);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = blade.index; geo.attributes.position = blade.attributes.position; geo.attributes.color = blade.attributes.color;
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 2));
  geo.setAttribute('iData', new THREE.InstancedBufferAttribute(data, 4));
  geo.instanceCount = COUNT;

  // Which tiles have something built on them: grass under buildings and paths is hidden.
  const occData = new Uint8Array(N * N * 4);
  const occ = new THREE.DataTexture(occData, N, N); occ.magFilter = occ.minFilter = THREE.NearestFilter; occ.needsUpdate = true;
  const uniforms = { uOcc: { value: occ }, uHalf: { value: HALF }, uWorld: { value: N * TILE }, uHeight: { value: heightTex }, uSize: { value: SIZE }, uStep: { value: STEP } };

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const grassPatch = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 iPos; attribute vec4 iData;
        uniform float uTime; uniform sampler2D uOcc; uniform float uHalf; uniform float uWorld;
        uniform sampler2D uHeight; uniform float uSize; uniform float uStep; uniform float uSnow; uniform vec3 uGrassTint;
        float hAt(vec2 p){ return texture2D(uHeight, (p + uSize * 0.5) / uSize).r; }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        float gy = hAt(iPos);
        float sl = length(vec2(hAt(iPos + vec2(uStep, 0.0)) - hAt(iPos - vec2(uStep, 0.0)), hAt(iPos + vec2(0.0, uStep)) - hAt(iPos - vec2(0.0, uStep)))) / (2.0 * uStep);
        vec3 p = position;
        float h = iData.y * (1.0 - uSnow * 0.75);
        p.x *= 0.07 * (0.7 + iData.w * 0.6);
        p.y *= h;
        float c = cos(iData.x), s = sin(iData.x);
        p = vec3(c * p.x, p.y, s * p.x);
        float gust = sin(uTime * 1.6 + iPos.x * 0.32 + iPos.y * 0.21 + iData.z) * 0.55 + sin(uTime * 0.7 + iPos.x * 0.09 - iPos.y * 0.05) * 0.45;
        float bend = position.y * position.y * h * (0.35 + 0.45 * gust);
        p.x += bend * 0.8; p.z += bend * 0.45; p.y -= bend * bend * 0.6;
        float occ = texture2D(uOcc, (iPos + uHalf) / uWorld).r;
        float camD = length(cameraPosition.xz - iPos);
        float keep = (1.0 - smoothstep(38.0, 62.0, camD)) * (1.0 - occ) * step(0.55, gy) * (1.0 - smoothstep(0.55, 0.8, sl)) * (1.0 - smoothstep(6.0, 7.0, gy));
        p *= keep;
        vec3 transformed = p + vec3(iPos.x, gy - 0.01, iPos.y);`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= (0.78 + iData.w * 0.42) * uGrassTint;');
    // light every blade like the ground it grows from, from both sides
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  enhance(mat, { key: 'grass', rim: 0.2, sss: 0.35, sssColor: '#c8f08a', snow: 0, patch: grassPatch });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'grass';
  scene.add(mesh);

  return {
    mesh,
    setDensity(f) { geo.instanceCount = Math.floor(COUNT * f); },
    setOccupied(i, j, on) { occData[(j * N + i) * 4] = on ? 255 : 0; occ.needsUpdate = true; },
    update() {},
  };
}
