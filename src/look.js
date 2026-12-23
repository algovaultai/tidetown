// Shared lighting extras for every material in the game: Fresnel rim light, subsurface scattering
// for thin things (petals, leaves, paper), a volumetric-looking height fog that glows toward the sun,
// and the weather on surfaces: wet and glossy in rain, white on top in snow.
import * as THREE from 'three';

export const look = {
  uTime: { value: 0 },
  uSunDirView: { value: new THREE.Vector3(0, 1, 0) },   // sun direction in camera space
  uSunDirWorld: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color('#fff1dd') },
  uRimColor: { value: new THREE.Color('#ffd9b0') },
  uRim: { value: 0.35 },
  uSSSColor: { value: new THREE.Color('#ffb3c6') },
  uFogSun: { value: new THREE.Color('#ffd2a6') },
  uFogHeight: { value: 0.22 },
  uSnow: { value: 0 },        // 0..1 how much snow lies on upward surfaces
  uWet: { value: 0 },         // 0..1 how wet everything is
  uGrassTint: { value: new THREE.Color('#ffffff') },
  uLeafColor: { value: new THREE.Color('#ffffff') },
  uLeafMix: { value: 0 },     // 0 = blossom pink, 1 = leaf color of the season
  uFoliage: { value: 1 },     // 0 = bare branches (winter)
  uBrush: { value: new THREE.Vector4(0, 0, 3, 0) },   // terraform brush: x, z, radius, visible
  uBrushColor: { value: new THREE.Color('#ffe3a0') },
};

/**
 * Upgrades a built-in material. opts:
 *  rim: 0..1   Fresnel edge light, tinted by the sky
 *  sss: 0..1   light passing through thin surfaces when the sun is behind them
 *  sssColor:   tint of that light
 *  snow: 0..1  how much snow can settle on it (0 for lights, water, fish)
 *  patch(sh):  extra shader changes (runs first)
 *  key:        name for the shader program (different patches need different keys)
 */
export function enhance(mat, opts = {}) {
  const { rim = 0.35, sss = 0, sssColor = null, patch = null, snow = 1 } = opts;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev(sh, r);
    if (patch) patch(sh);
    Object.assign(sh.uniforms, look);
    sh.uniforms.uRimAmt = { value: rim };
    sh.uniforms.uSSSAmt = { value: sss };
    sh.uniforms.uSnowAmt = { value: snow };
    sh.uniforms.uSSSTint = { value: sssColor ? new THREE.Color(sssColor) : look.uSSSColor.value };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vWP = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP;
        uniform vec3 uSunDirView; uniform vec3 uSunColor; uniform vec3 uRimColor; uniform float uRim; uniform float uRimAmt;
        uniform float uSSSAmt; uniform vec3 uSSSTint; uniform float uTime; uniform vec3 uSunDirWorld;
        uniform float uSnow; uniform float uWet; uniform float uSnowAmt; uniform vec3 uGrassTint;
        uniform vec3 uFogSun; uniform float uFogHeight;
        float wHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(wHash(i), wHash(i + vec2(1,0)), f.x), mix(wHash(i + vec2(0,1)), wHash(i + vec2(1,1)), f.x), f.y); }`)
      .replace('#include <emissivemap_fragment>', `
        {
          vec3 wN = normalize(transpose(mat3(viewMatrix)) * normal);
          float up = smoothstep(0.25, 0.8, wN.y);
          float n = wNoise(vWP.xz * 2.3) * 0.6 + wNoise(vWP.xz * 9.0) * 0.4;
          float snowK = clamp(uSnow * uSnowAmt * up * smoothstep(0.3, 0.62, n + uSnow * 0.45 - 0.2), 0.0, 1.0) * 0.92;
          diffuseColor.rgb *= 1.0 - uWet * 0.28 * uSnowAmt;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.93), snowK);
          #if defined( STANDARD )
            roughnessFactor = mix(roughnessFactor, 0.12, uWet * up * 0.85 * uSnowAmt * (1.0 - snowK));
            roughnessFactor = mix(roughnessFactor, 0.75, snowK);
          #endif
        }
        #include <emissivemap_fragment>`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 Vd = normalize(vViewPosition);
          vec3 Nn = normalize(normal);
          float fres = pow(1.0 - clamp(abs(dot(Nn, Vd)), 0.0, 1.0), 3.0);
          outgoingLight += uRimColor * fres * uRim * uRimAmt * (0.35 + 0.65 * diffuseColor.rgb);
          if (uSSSAmt > 0.0) {
            float back = pow(clamp(dot(Vd, -uSunDirView), 0.0, 1.0), 3.0);
            float wrap = clamp(dot(-Nn, uSunDirView) * 0.5 + 0.5, 0.0, 1.0);
            outgoingLight += uSSSTint * uSunColor * (back * 0.9 + wrap * 0.18) * uSSSAmt * diffuseColor.rgb;
          }
        }
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          vec3 fogRay = vWP - cameraPosition;
          float fogDist = length(fogRay);
          float hFog = exp(-max(vWP.y + 0.5, 0.0) * uFogHeight);
          float fogF = 1.0 - exp(-fogDensity * fogDensity * fogDist * fogDist * (0.45 + 1.6 * hFog));
          float sunAmt = pow(max(dot(fogRay / max(fogDist, 1e-4), uSunDirWorld), 0.0), 6.0);
          vec3 fogC = mix(fogColor, uFogSun, sunAmt * 0.7);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, clamp(fogF, 0.0, 1.0));
        #endif`);
  };
  mat.customProgramCacheKey = () => 'tt-' + (opts.key ?? 'x') + (sss > 0 ? 's' : '');
  return mat;
}

// Shortcut for the common case.
const store = {};
export function std(key, params, opts) {
  return (store[key] ??= enhance(new THREE.MeshStandardMaterial(params), { key: 'std', ...opts }));
}

// Called once per frame by the game loop.
const tmp = new THREE.Vector3();
export function updateLook(camera, sunDir, sunColor, day, dt) {
  look.uTime.value += dt;
  look.uSunDirWorld.value.copy(sunDir);
  tmp.copy(sunDir).transformDirection(camera.matrixWorldInverse);
  look.uSunDirView.value.copy(tmp);
  look.uSunColor.value.copy(sunColor);
  look.uRimColor.value.copy(sunColor).lerp(new THREE.Color('#9fc4ff'), 1 - day).multiplyScalar(0.9);
  look.uRim.value = 0.25 + (1 - day) * 0.25;
}
