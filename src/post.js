// The camera's finish: ambient occlusion, god rays through the trees, bloom on lanterns,
// and a cinematic pass (tilt-shift focus, soft grade, vignette, film grain).
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// AO that ignores the ocean, sky, grass blades and anything see-through, so it stays clean and cheap.
class SoftAO extends GTAOPass {
  constructor(scene, camera, w, h, hide) { super(scene, camera, w, h); this.hideList = hide; }
  // shading is soft anyway, so it is worked out at half size
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); }
  overrideVisibility() {
    super.overrideVisibility();
    this.hideList.forEach(o => (o.visible = false));
    this.scene.traverse(o => { if (o.isMesh && (o.material?.transparent || o.material?.isShaderMaterial)) o.visible = false; });
  }
}

export function createAO(scene, camera, hide) {
  const ao = new SoftAO(scene, camera, innerWidth, innerHeight, hide);
  ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 0.9, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  ao.blendIntensity = 0.85;
  return ao;
}

// God rays: bright sky near the sun is smeared toward the viewer, so trees and roofs cut it into shafts of light.
export function createGodRays() {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.8) }, uStrength: { value: 0 }, uColor: { value: new THREE.Color('#ffd7a8') }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStrength; uniform vec3 uColor; uniform float uAspect; varying vec2 vUv;
      void main(){
        vec4 base = texture2D(tDiffuse, vUv);
        if (uStrength < 0.002) { gl_FragColor = base; return; }
        vec2 delta = (uSun - vUv) / 40.0;
        vec2 p = vUv; float decay = 1.0, acc = 0.0;
        for (int i = 0; i < 40; i++) {
          p += delta;
          vec3 s = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb;
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          acc += smoothstep(0.72, 1.05, lum) * decay;
          decay *= 0.955;
        }
        vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
        float near = exp(-dot(d, d) * 1.6);
        gl_FragColor = vec4(base.rgb + uColor * acc / 40.0 * uStrength * (0.35 + near), base.a);
      }`,
  });
}

// Cinematic finish: tilt-shift (the town looks like a miniature in focus), warm highlights, cool shadows,
// a soft vignette, faint chromatic fringe at the edges and fine film grain.
export function createCinematic() {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uFocus: { value: 0.55 }, uBlur: { value: 1 }, uNight: { value: 0 }, uGrain: { value: 1 }, uLow: { value: new THREE.Color('#ffffff') }, uHigh: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uFocus; uniform float uBlur; uniform float uNight; uniform float uGrain; uniform vec3 uLow; uniform vec3 uHigh; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        float band = smoothstep(0.18, 0.55, abs(vUv.y - uFocus)) * uBlur;
        vec2 px = 1.0 / uRes;
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        if (band > 0.01) {
          vec3 acc = col; float w = 1.0;
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 2.39996;
            float r = sqrt(float(i) + 0.5) * 1.6 * band;
            vec2 o = vec2(cos(a), sin(a)) * r * px * 2.2;
            acc += texture2D(tDiffuse, vUv + o).rgb; w += 1.0;
          }
          col = acc / w;
        }
        // faint chromatic fringe toward the corners
        vec2 c = vUv - 0.5; float e = dot(c, c);
        col.r = mix(col.r, texture2D(tDiffuse, vUv - c * e * 0.012).r, 0.6);
        col.b = mix(col.b, texture2D(tDiffuse, vUv + c * e * 0.012).b, 0.6);
        // grade: lift shadows toward soft teal, warm the highlights, keep it gentle
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, col * vec3(0.94, 1.0, 1.04) + vec3(0.0, 0.01, 0.02), (1.0 - l) * 0.5);
        col = mix(col, col * vec3(1.05, 1.0, 0.95), l * 0.5);
        col *= mix(uLow, uHigh, smoothstep(0.1, 0.8, l)); // each island has its own film colour
        col = mix(vec3(l), col, 1.05 - uNight * 0.12);
        // vignette and grain
        col *= 1.0 - smoothstep(0.35, 1.05, length(c * vec2(1.15, 1.0))) * 0.38;
        col += (hash(vUv * uRes + fract(uTime) * 97.0) - 0.5) * 0.022 * uGrain;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
