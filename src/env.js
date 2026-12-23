// Seasons and weather: spring blossom, green summer, red autumn, snowy winter; clear days, clouds, rain and snow.
// Rain makes surfaces wet and glossy and fills hollows with water; snow settles on roofs and fields and melts in spring.
import * as THREE from 'three';
import { look } from './look.js';
import { rng } from './textures.js';
import { theme } from './themes.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const DAYS_PER_SEASON = 3;
const SEASON_LOOK = [
  { grass: '#ffffff', leaf: '#ffffff', leafMix: 0, foliage: 1, petal: '#ffc6d6', petals: 1, maple: '#7aa040' },
  { grass: '#dcefc8', leaf: '#5f9a3a', leafMix: 1, foliage: 1, petal: '#7fae4a', petals: 0.06, maple: '#4f8a3a' },
  { grass: '#f2dd9a', leaf: '#e0622a', leafMix: 1, foliage: 0.85, petal: '#e0702a', petals: 0.75, maple: '#c0392b' },
  { grass: '#d8cfb6', leaf: '#8a6a4a', leafMix: 1, foliage: 0, petal: '#ffffff', petals: 0, maple: '#7a5a3a' },
];
const WEATHER = { clear: { cloud: 0, rain: 0, snow: 0 }, cloudy: { cloud: 0.55, rain: 0, snow: 0 }, rain: { cloud: 0.92, rain: 1, snow: 0 }, snow: { cloud: 0.78, rain: 0, snow: 1 } };

// Falling rain and snow around the camera; drawn on the GPU, wrapping around so there is always weather in view.
function particles(scene, count, kind) {
  const geo = new THREE.InstancedBufferGeometry();
  const base = kind === 'rain' ? new THREE.PlaneGeometry(0.018, 0.6) : new THREE.PlaneGeometry(0.06, 0.06);
  geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
  const r = rng(kind === 'rain' ? 7 : 8), seeds = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) seeds[i] = r();
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uWind: { value: new THREE.Vector2(0.6, 0.2) }, uLight: { value: 1 } },
    vertexShader: `
      attribute vec4 seed; uniform float uTime; uniform vec3 uCenter; uniform float uAmt; uniform vec2 uWind;
      varying float vA; varying vec2 vUv;
      void main(){
        vec3 box = vec3(70.0, 36.0, 70.0);
        float speed = ${kind === 'rain' ? '22.0 + seed.w * 8.0' : '1.1 + seed.w * 0.8'};
        vec3 p = seed.xyz * box;
        p.y -= uTime * speed;
        p.xz += vec2(uWind.x, uWind.y) * uTime * ${kind === 'rain' ? '5.0' : '1.2'};
        ${kind === 'snow' ? 'p.x += sin(uTime * 1.3 + seed.w * 20.0) * 0.6; p.z += cos(uTime * 1.1 + seed.x * 20.0) * 0.6;' : ''}
        p = mod(p - uCenter + box * 0.5, box) + uCenter - box * 0.5;
        vA = step(seed.w, uAmt) * smoothstep(0.0, 4.0, p.y - uCenter.y + box.y * 0.5);
        vUv = uv;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        ${kind === 'rain'
          ? 'vec3 vel = normalize(vec3(uWind.x * 5.0, -speed, uWind.y * 5.0)); vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz; vec2 dir = normalize(vv.xy + 1e-4); mv.xy += dir * position.y + vec2(-dir.y, dir.x) * position.x;'
          : 'mv.xy += position.xy * (0.7 + seed.z * 0.8);'}
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uLight; varying float vA; varying vec2 vUv;
      void main(){
        ${kind === 'rain'
          ? 'float a = smoothstep(0.0, 0.5, vUv.y) * (1.0 - smoothstep(0.5, 1.0, vUv.y)) * 0.6; gl_FragColor = vec4(vec3(0.75, 0.82, 0.9) * uLight, a * vA);'
          : 'float d = length(vUv - 0.5); float a = smoothstep(0.5, 0.15, d) * 0.9; gl_FragColor = vec4(vec3(1.0) * uLight, a * vA);'}
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.name = kind;
  scene.add(mesh);
  return { mesh, mat };
}

export function createEnv(scene) {
  const rain = particles(scene, 9000, 'rain'), snow = particles(scene, 6000, 'snow');
  const st = { season: 0, seasonF: 0, weather: 'clear', cloud: 0, rain: 0, snowFall: 0, wet: 0, snowCover: 0, nextRoll: 8, override: { season: 'auto', weather: 'auto' } };
  const cg = new THREE.Color(), cl = new THREE.Color(), tmp = new THREE.Color();
  const roll = season => {
    const x = Math.random();
    if (theme.weather) { let a = 0; for (const [k, v] of Object.entries(theme.weather)) if (x < (a += v)) return k; return 'clear'; }
    if (season === 3) return x < 0.35 ? 'clear' : x < 0.55 ? 'cloudy' : 'snow';
    if (season === 1) return x < 0.65 ? 'clear' : x < 0.78 ? 'cloudy' : 'rain';
    return x < 0.55 ? 'clear' : x < 0.77 ? 'cloudy' : 'rain';
  };
  return {
    st,
    // day: game day number, hour 0..24, dtGame in game hours, dt in seconds
    update({ day, hour, dtGame, dt, camera, target, petals, maple }) {
      // season (with a soft blend in the last part of each season)
      let sf;
      if (st.override.season !== 'auto') sf = SEASONS.indexOf(st.override.season);
      else if (theme.season !== null) sf = theme.season;
      else sf = (((day - 1) + hour / 24) / DAYS_PER_SEASON) % 4;
      const s0 = Math.floor(sf) % 4, s1 = (s0 + 1) % 4, blend = THREE.MathUtils.smoothstep(sf - Math.floor(sf), 0.8, 1);
      st.season = s0; st.seasonF = sf;
      const A = SEASON_LOOK[s0], B = SEASON_LOOK[s1];
      look.uGrassTint.value.copy(cg.set(A.grass).lerp(tmp.set(B.grass), blend));
      look.uLeafColor.value.copy(cl.set(A.leaf).lerp(tmp.set(B.leaf), blend));
      look.uLeafMix.value = THREE.MathUtils.lerp(A.leafMix, B.leafMix, blend);
      look.uFoliage.value = THREE.MathUtils.lerp(A.foliage, B.foliage, blend);
      if (petals) petals.setSeason(tmp.set(A.petal).lerp(cl.set(B.petal), blend).getStyle(), THREE.MathUtils.lerp(A.petals, B.petals, blend) * (1 - st.rain * 0.5) * theme.petals);
      if (maple) maple.color.set(A.maple).lerp(tmp.set(B.maple), blend);

      // weather
      st.nextRoll -= dtGame;
      if (st.override.weather !== 'auto') st.weather = st.override.weather;
      else if (st.nextRoll <= 0) { st.weather = roll(s0); st.nextRoll = 4 + Math.random() * 8; }
      if (st.weather === 'snow' && s0 !== 3 && st.override.weather === 'auto') st.weather = 'rain';
      const W = WEATHER[st.weather] || WEATHER.clear;
      const k = Math.min(1, dt * 0.35);
      st.cloud += (W.cloud - st.cloud) * k;
      st.rain += (W.rain - st.rain) * k;
      st.snowFall += (W.snow - st.snowFall) * k;
      // surfaces get wet in rain and dry in the sun; snow builds up while it snows and melts outside winter
      st.wet = THREE.MathUtils.clamp(st.wet + (st.rain > 0.3 ? dtGame * 0.9 : -dtGame * 0.18), 0, 1);
      const melt = s0 === 3 ? 0.04 : 0.5;
      st.snowCover = THREE.MathUtils.clamp(st.snowCover + (st.snowFall > 0.3 ? dtGame * 0.55 : -dtGame * melt), st.override.season === 'auto' || st.override.season === 'Winter' ? theme.snow || 0 : 0, 1);
      look.uWet.value = st.wet; look.uSnow.value = st.snowCover;

      for (const [p, amt] of [[rain, st.rain], [snow, st.snowFall]]) {
        p.mat.uniforms.uTime.value += dt; p.mat.uniforms.uAmt.value = amt; p.mat.uniforms.uCenter.value.copy(target).setY(target.y + 10);
        p.mesh.visible = amt > 0.01;
      }
      rain.mat.uniforms.uCenter.value.lerp(camera.position, 0.5);
      snow.mat.uniforms.uCenter.value.lerp(camera.position, 0.5);
    },
    setLight(v) { rain.mat.uniforms.uLight.value = v; snow.mat.uniforms.uLight.value = v; },
  };
}
