// Little faces above the villagers: green and smiling, yellow and calm, or red and angry.
import * as THREE from 'three';
export function createMoods(root) {
  const M = 24, q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(M * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', at); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uL: { value: 1 } },
    vertexShader: `attribute vec4 at; uniform float uT; varying vec2 vUv; varying float vM; varying float vA; void main(){ vUv = uv * 2.0 - 1.0; vM = at.w; vec4 mv = viewMatrix * vec4(at.xyz + vec3(0.0, sin(uT * 2.0 + at.x * 9.0) * 0.008, 0.0), 1.0); float d = -mv.z; vA = smoothstep(46.0, 30.0, d); mv.xy += position.xy * clamp(d * 0.0125, 0.085, 0.3); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uL; varying vec2 vUv; varying float vM; varying float vA;
      void main(){ vec2 p = vUv * 1.08; float r = length(p); if (r > 1.0 || vA < 0.02) discard; vec3 c = vM > 1.5 ? vec3(0.42, 0.86, 0.36) : vM > 0.5 ? vec3(1.0, 0.82, 0.28) : vec3(0.98, 0.34, 0.24); c *= 1.0 - 0.22 * smoothstep(0.5, 1.0, r) + 0.1 * p.y;
        vec2 e = vec2(abs(p.x) - 0.34, p.y - 0.2); float ink = 1.0 - smoothstep(0.09, 0.13, length(e * vec2(1.0, 0.72)));
        float bend = vM > 1.5 ? 0.62 : vM > 0.5 ? 0.0 : -0.62, y = (vM > 1.5 ? -0.52 : vM > 0.5 ? -0.38 : -0.24) + bend * p.x * p.x * 1.4; ink = max(ink, (1.0 - smoothstep(0.055, 0.095, abs(p.y - y))) * (1.0 - smoothstep(0.42, 0.48, abs(p.x))));
        if (vM < 0.5) ink = max(ink, (1.0 - smoothstep(0.05, 0.09, abs(p.y - 0.36 - abs(p.x) * 0.42 + 0.0))) * step(0.14, abs(p.x)) * (1.0 - smoothstep(0.52, 0.58, abs(p.x))));
        c = mix(c, vec3(0.13, 0.08, 0.06), ink); c = mix(vec3(1.0), c, 1.0 - smoothstep(0.86, 0.9, r)); gl_FragColor = vec4(c * uL, vA * (1.0 - smoothstep(0.94, 1.0, r))); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 9; root.add(mesh);
  const tall = m => (m.userData.tall ??= (m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox)).max.y);
  return { update(city, time, day, show) { m.uniforms.uT.value = time; m.uniforms.uL.value = 0.45 + day * 0.55; mesh.visible = show; if (!show) return; let n = 0; for (const w of city.walkers) { if (n >= M) break; const p = w.mesh.position; at.setXYZW(n++, p.x, p.y + tall(w.mesh) + 0.1, p.z, city.face(city.moodOf(city.homeOf(w)))); } g.instanceCount = n; at.needsUpdate = true; } };
}
