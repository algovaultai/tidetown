// Koi pond: refractive water you can see into, caustic light dancing on the pebbles, lily pads and swimming koi.
import * as THREE from 'three';
import { pbr, rng } from './textures.js';
import { enhance, look } from './look.js';
import { M, stoneLantern } from './temple.js';

const causticGLSL = `
  float caustic(vec2 p, float t) {
    vec2 i = p; float c = 1.0; float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1.0 - (3.5 / float(n + 1)));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.0; c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 8.0);
  }`;
export { causticGLSL };

let bedMat = null, waterMat = null, ripple = null;
function materials(normals) {
  if (bedMat) return;
  bedMat = enhance(new THREE.MeshStandardMaterial({ ...pbr('pebbles', 3), color: '#ffffff' }), {
    key: 'pondbed', rim: 0,
    patch: sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBedW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvBedW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBedW;' + causticGLSL)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float cs = caustic(vBedW.xz * 4.2 + 30.0, uTime * 0.55) + caustic(vBedW.xz * 3.1 - 12.0, uTime * 0.4 + 2.0) * 0.6;
          totalEmissiveRadiance += uSunColor * min(cs, 1.6) * 0.32 * max(uSunDirWorld.y + 0.15, 0.0) * vec3(0.85, 1.0, 1.05);
          diffuseColor.rgb *= vec3(0.62, 0.78, 0.72);`);
    },
  });
  ripple = normals.clone(); ripple.repeat.set(1.6, 1.6);
  waterMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.35, ior: 1.33,
    attenuationColor: new THREE.Color('#5fa39a'), attenuationDistance: 0.9, normalMap: ripple, normalScale: new THREE.Vector2(0.25, 0.25),
    specularIntensity: 1, envMapIntensity: 1.2, clearcoat: 0.2,
  });
  enhance(waterMat, { key: 'pondwater', rim: 0.6, snow: 0 });
  setPondQuality(pondHigh);
}

// A koi: a tapered body with a waving tail, in classic kohaku, showa or yamabuki colors.
function koi(r) {
  const g = new THREE.Group();
  const styles = [['#f4f1ea', '#e2481c'], ['#ef7a1a', '#f6d7a0'], ['#1e1e22', '#e3531f'], ['#f2c335', '#fff1c0'], ['#f6f6f2', '#f6f6f2']];
  const [a, b] = styles[Math.floor(r() * styles.length)];
  const body = new THREE.SphereGeometry(0.05, 14, 10); body.scale(0.55, 0.42, 1.6);
  const col = [], ca = new THREE.Color(a), cb = new THREE.Color(b), p = body.attributes.position, seed = r() * 40;
  for (let i = 0; i < p.count; i++) { const k = Math.sin(p.getZ(i) * 90 + seed) * Math.cos(p.getX(i) * 120 + seed * 0.7) > 0.1 && p.getY(i) > -0.005; const c = k ? cb : ca; col.push(c.r, c.g, c.b); }
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 }), { key: 'koi', rim: 0.3 });
  g.add(new THREE.Mesh(body, mat));
  const tailG = new THREE.PlaneGeometry(0.07, 0.07).rotateX(-Math.PI / 2).translate(0, 0, -0.035);
  const tail = new THREE.Mesh(tailG, enhance(new THREE.MeshStandardMaterial({ color: a, side: THREE.DoubleSide, transparent: true, opacity: 0.85, roughness: 0.5 }), { key: 'koitail', sss: 0.5 }));
  tail.position.z = -0.075; g.add(tail);
  for (const s of [-1, 1]) { const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.025).rotateX(-Math.PI / 2), tail.material); fin.position.set(s * 0.03, -0.005, 0.02); fin.rotation.y = s * 0.6; g.add(fin); }
  g.userData.tail = tail;
  return g;
}

export function makePond(variant, normals) {
  materials(normals);
  const r = rng(variant * 7 + 3), g = new THREE.Group();
  // organic outline
  const pts = [], n = 28, R = 0.78;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, rr = R * (0.86 + Math.sin(a * 2 + variant) * 0.08 + Math.sin(a * 3 + variant * 2) * 0.05); pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr)); }
  const shape = new THREE.Shape(pts);
  const bed = new THREE.Mesh(new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2), bedMat); bed.position.y = 0.025; bed.receiveShadow = true; g.add(bed);
  // stone rim: rocks around the edge
  const rockMat = M.stone();
  for (let k = 0; k < n; k += 1) {
    const p = pts[k], s = 0.07 + r() * 0.06;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    rock.position.set(p.x * 1.04, 0.06 + r() * 0.03, -p.y * 1.04); rock.scale.set(1.3, 0.7 + r() * 0.4, 1); rock.rotation.set(r(), r() * 6, r());
    rock.castShadow = rock.receiveShadow = true; g.add(rock);
  }
  const water = new THREE.Mesh(new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2), waterMat); water.position.y = 0.17; water.receiveShadow = true; g.add(water);
  // lily pads with a lotus or two
  const padMat = enhance(new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.6, side: THREE.DoubleSide }), { key: 'pad', sss: 0.5, sssColor: '#a8d86a' });
  for (let k = 0; k < 4; k++) {
    const a = r() * 6.28, d = 0.25 + r() * 0.35;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.06 + r() * 0.04, 14, 0.2, Math.PI * 1.85).rotateX(-Math.PI / 2), padMat);
    pad.position.set(Math.cos(a) * d, 0.175, Math.sin(a) * d); pad.rotation.y = r() * 6; g.add(pad);
    if (k === 0) { const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 6, 0, 6.3, 0, 1.4), enhance(new THREE.MeshStandardMaterial({ color: '#ffc3d6', roughness: 0.6, side: THREE.DoubleSide }), { key: 'lotus', sss: 0.9 })); lotus.position.copy(pad.position).setY(0.19); g.add(lotus); }
  }
  // koi swim lazy figure-eights below the surface
  const fish = [];
  for (let k = 0; k < 4; k++) { const f = koi(r); f.position.y = 0.09; g.add(f); fish.push({ f, ph: r() * 6.28, sp: 0.25 + r() * 0.2, rx: 0.3 + r() * 0.2, rz: 0.25 + r() * 0.2, dir: r() < 0.5 ? 1 : -1 }); }
  // a stone lantern on the bank
  const l = stoneLantern(0.9); l.position.set(0.72, 0, 0.62); g.add(l);
  g.userData.lanterns = [l.position.clone().setY(0)];
  let t = r() * 10;
  g.userData.tick = dt => {
    t += dt;
    for (const k of fish) {
      const a = t * k.sp * k.dir + k.ph;
      const x = Math.sin(a) * k.rx, z = Math.sin(a * 2) * k.rz;
      const nx = Math.sin(a + 0.05 * k.dir) * k.rx - x, nz = Math.sin((a + 0.05 * k.dir) * 2) * k.rz - z;
      k.f.position.x = x; k.f.position.z = z; k.f.position.y = 0.09 + Math.sin(t * 0.7 + k.ph) * 0.015;
      k.f.rotation.y = Math.atan2(nx, nz);
      k.f.userData.tail.rotation.y = Math.sin(t * 7 + k.ph) * 0.5;
    }
  };
  return g;
}

export function setPondQuality(high) { if (waterMat) { waterMat.transmission = high ? 1 : 0; waterMat.opacity = high ? 1 : 0.72; waterMat.transparent = !high; waterMat.color.set(high ? '#ffffff' : '#4f8f8a'); waterMat.needsUpdate = true; } pondHigh = high; }
let pondHigh = true;
export function updatePonds(dt) {
  if (ripple) { ripple.offset.x += dt * 0.012; ripple.offset.y += dt * 0.008; }
}
