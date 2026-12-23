// Selection and placement highlights: a glowing tile marker, a hologram preview of what you are about to build,
// soft glowing outlines around buildings, and a ripple when something is placed.
import * as THREE from 'three';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { TILE } from './world.js';
import { dispose } from './arch.js';

const COLORS = { ok: new THREE.Color('#6dffb0'), bad: new THREE.Color('#ff5d52'), remove: new THREE.Color('#ff8a4c'), select: new THREE.Color('#7fd8ff'), hover: new THREE.Color('#ffffff') };

// An outline that skips the ocean and sky, so it costs little and never redraws the reflections.
class SoftOutline extends OutlinePass {
  constructor(size, scene, camera, hide) { super(size, scene, camera); this.hideDuring = hide; }
  render(...a) {
    const was = this.hideDuring.map(o => o.visible); this.hideDuring.forEach(o => (o.visible = false));
    super.render(...a);
    this.hideDuring.forEach((o, k) => (o.visible = was[k]));
  }
}

// The tile marker: a soft fill, a thin glowing border and bright corner brackets.
const markerShader = {
  uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uStrength: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform vec3 uColor; uniform float uTime; uniform float uStrength; varying vec2 vUv;
    void main(){
      vec2 d = abs(vUv - 0.5) * 2.0;
      float edge = max(d.x, d.y);
      float pulse = 0.5 + 0.5 * sin(uTime * 3.2);
      float fill = (0.07 + 0.05 * pulse) * smoothstep(1.0, 0.2, edge) + 0.10 * smoothstep(0.7, 0.98, edge);
      float border = smoothstep(0.90, 0.955, edge) * (1.0 - smoothstep(0.975, 1.0, edge));
      float corner = step(0.62, min(d.x, d.y)) * smoothstep(0.86, 0.9, edge) * (1.0 - smoothstep(0.985, 1.0, edge));
      float a = (fill + border * 0.55 + corner * (0.85 + 0.15 * pulse)) * uStrength;
      gl_FragColor = vec4(uColor * (1.0 + corner * 0.6), a);
    }`,
};

// A short soft column of light rising from the marked tile.
const beamShader = {
  uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uStrength: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform vec3 uColor; uniform float uTime; uniform float uStrength; varying vec2 vUv;
    void main(){
      float fade = pow(1.0 - vUv.y, 2.2);
      float shimmer = 0.85 + 0.15 * sin(vUv.y * 30.0 - uTime * 4.0);
      gl_FragColor = vec4(uColor, fade * 0.16 * shimmer * uStrength);
    }`,
};

// The hologram look for the building preview: clear glass with bright edges and slow scan lines.
function holoMaterial(color, time) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uTime: time },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0); vY = wp.y;
        vec4 mv = viewMatrix * wp; vV = -mv.xyz;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float scan = smoothstep(0.82, 1.0, sin(vY * 22.0 - uTime * 5.0));
        float a = 0.16 + f * 0.62 + scan * 0.10;
        gl_FragColor = vec4(uColor * (0.55 + f * 1.1 + scan * 0.4), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  });
}

const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), q1 = new THREE.Quaternion(), p1 = new THREE.Vector3();
export function createHighlighter(scene, camera, composer, hide) {
  const time = { value: 0 };
  const size = new THREE.Vector2(innerWidth, innerHeight);

  // two outline layers: one for what the cursor points at, one for the selected building
  const cursorOutline = new SoftOutline(size, scene, camera, hide);
  Object.assign(cursorOutline, { edgeStrength: 4, edgeGlow: 0.9, edgeThickness: 1.6, pulsePeriod: 0 });
  const selectOutline = new SoftOutline(size, scene, camera, hide);
  Object.assign(selectOutline, { edgeStrength: 9, edgeGlow: 2.2, edgeThickness: 2.6, pulsePeriod: 2.4 });
  selectOutline.visibleEdgeColor.copy(COLORS.select); selectOutline.hiddenEdgeColor.set('#2a7fa6');
  cursorOutline.enabled = selectOutline.enabled = false;

  // marker group for the cursor, and one for the selection
  function makeMarker() {
    const g = new THREE.Group();
    const m = new THREE.ShaderMaterial({ ...markerShader, uniforms: THREE.UniformsUtils.clone(markerShader.uniforms), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(TILE * 1.02, TILE * 1.02).rotateX(-Math.PI / 2), m);
    plate.position.y = 0.04; plate.renderOrder = 6;
    const b = new THREE.ShaderMaterial({ ...beamShader, uniforms: THREE.UniformsUtils.clone(beamShader.uniforms), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(TILE * 0.5, TILE * 0.5, 2.6, 4, 1, true).rotateY(Math.PI / 4).translate(0, 1.3, 0), b);
    beam.scale.set(1.41, 1, 1.41); beam.renderOrder = 7;
    g.add(plate, beam); g.visible = false; scene.add(g);
    g.userData = { plate: m, beam: b, target: new THREE.Vector3(), alpha: 0 };
    return g;
  }
  const cursor = makeMarker(), selection = makeMarker();

  // a line of tile markers, shown while dragging out a path
  const lineMat = new THREE.ShaderMaterial({
    uniforms: { uTime: time },
    vertexShader: `varying vec2 vUv; varying vec3 vCol; void main(){ vUv = uv; vCol = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vCol; void main(){ vec2 d = abs(vUv - 0.5) * 2.0; float e = max(d.x, d.y);
      float a = 0.16 + 0.5 * smoothstep(0.86, 0.95, e) * (1.0 - smoothstep(0.97, 1.0, e)) + 0.05 * sin(uTime * 4.0 - vUv.x * 3.0);
      gl_FragColor = vec4(vCol, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4,
  });
  const lineMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(TILE * 0.98, TILE * 0.98).rotateX(-Math.PI / 2), lineMat, 200);
  lineMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600), 3);
  lineMesh.count = 0; lineMesh.renderOrder = 6; lineMesh.frustumCulled = false; scene.add(lineMesh);

  // hologram previews, built once per tool
  const holo = { ok: holoMaterial(COLORS.ok, time), bad: holoMaterial(COLORS.bad, time), remove: holoMaterial(COLORS.remove, time) };
  const cache = new Map(); let preview = null, overlay = null;
  function skin(obj, mat) {
    obj.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = o.receiveShadow = false; o.renderOrder = 8; } });
    return obj;
  }
  // holograms are built once per type, size and style; only the latest few are kept
  function previewFor(key, make) {
    if (!cache.has(key)) {
      const o = skin(make(), holo.ok); o.visible = false; scene.add(o); cache.set(key, o);
      if (cache.size > 14) { const [k, old] = cache.entries().next().value; cache.delete(k); scene.remove(old); dispose(old); }
    }
    return cache.get(key);
  }

  const ripples = [];
  function ripple(pos, color, size = 1) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color.clone() }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uT; varying vec2 vUv;
        void main(){ float r = length(vUv - 0.5) * 2.0; float ring = smoothstep(uT - 0.18, uT, r) * (1.0 - smoothstep(uT, uT + 0.04, r));
          gl_FragColor = vec4(uColor, ring * (1.0 - uT) * 0.9); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(TILE * (size + 2), TILE * (size + 2)).rotateX(-Math.PI / 2), m);
    mesh.position.copy(pos).setY(pos.y + 0.06); mesh.renderOrder = 9;
    scene.add(mesh); ripples.push(mesh);
  }

  function showMarker(g, pos, color, strength = 1, w = 1, d = 1) {
    g.scale.set(w, 1, d);
    if (!g.visible) { g.position.copy(pos); g.userData.alpha = 0; }
    g.visible = true; g.userData.target.copy(pos); g.userData.goal = strength;
    g.userData.plate.uniforms.uColor.value.copy(color); g.userData.beam.uniforms.uColor.value.copy(color);
  }
  function hideMarker(g) { g.userData.goal = 0; }

  function clearPreview() {
    if (preview) preview.visible = false; preview = null;
    if (overlay) { scene.remove(overlay); overlay = null; }
  }

  return {
    passes: [selectOutline, cursorOutline],
    setSize(w, h) { cursorOutline.setSize(w, h); selectOutline.setSize(w, h); },
    ripple,
    colors: COLORS,

    // Building tools: marker + hologram of the building, green if it fits, red if not.
    build({ key, make, pos, ok, rotY, w = 1, d = 1 }) {
      clearPreview();
      const c = ok ? COLORS.ok : COLORS.bad;
      showMarker(cursor, pos, c, 1, w, d);
      if (!make) { cursorOutline.enabled = false; return; }
      preview = skin(previewFor(key, make), ok ? holo.ok : holo.bad);
      preview.visible = true; preview.position.copy(pos); preview.rotation.y = rotY || 0; preview.position.y += 0.02;
      cursorOutline.selectedObjects = [preview];
      cursorOutline.visibleEdgeColor.copy(c); cursorOutline.hiddenEdgeColor.copy(c).multiplyScalar(0.25);
      cursorOutline.enabled = true;
    },
    // Remove tool: the building under the cursor glows orange-red.
    remove({ pos, obj, w = 1, d = 1 }) {
      clearPreview();
      showMarker(cursor, pos, obj ? COLORS.remove : COLORS.bad, obj ? 1 : 0.6, w, d);
      if (obj) {
        overlay = skin(obj.clone(true), holo.remove); overlay.scale.multiplyScalar(1.015); scene.add(overlay);
        cursorOutline.selectedObjects = [obj];
        cursorOutline.visibleEdgeColor.copy(COLORS.remove); cursorOutline.hiddenEdgeColor.copy(COLORS.remove).multiplyScalar(0.25);
        cursorOutline.enabled = true;
      } else cursorOutline.enabled = false;
    },
    // Look mode: a light white outline on whatever the cursor rests on.
    hover(obj) {
      clearPreview(); hideMarker(cursor);
      cursorOutline.selectedObjects = obj ? [obj] : [];
      cursorOutline.visibleEdgeColor.copy(COLORS.hover); cursorOutline.hiddenEdgeColor.set('#555555');
      cursorOutline.enabled = !!obj;
    },
    // list of {pos, ok}
    line(list) {
      const m = new THREE.Matrix4();
      lineMesh.count = Math.min(200, list.length);
      for (let k = 0; k < lineMesh.count; k++) { const n = list[k].n; q1.setFromUnitVectors(UP, n || UP); p1.copy(list[k].pos).addScaledVector(n || UP, 0.1); m.compose(p1, q1, ONE); lineMesh.setMatrixAt(k, m); lineMesh.setColorAt(k, list[k].ok ? COLORS.ok : COLORS.bad); }
      lineMesh.instanceMatrix.needsUpdate = true; lineMesh.instanceColor.needsUpdate = true;
    },
    clearCursor() { clearPreview(); hideMarker(cursor); cursorOutline.enabled = false; cursorOutline.selectedObjects = []; },
    select(obj, pos, w = 1, d = 1) {
      if (!obj) { hideMarker(selection); selectOutline.enabled = false; selectOutline.selectedObjects = []; return; }
      selectOutline.selectedObjects = [obj]; selectOutline.enabled = true;
      showMarker(selection, pos, COLORS.select, 0.9, w, d);
    },
    update(dt) {
      time.value += dt;
      for (const g of [cursor, selection]) {
        const u = g.userData;
        u.alpha += ((u.goal ?? 0) - u.alpha) * Math.min(1, dt * 14);
        g.position.lerp(u.target, Math.min(1, dt * 22));
        u.plate.uniforms.uTime.value = time.value; u.beam.uniforms.uTime.value = time.value;
        u.plate.uniforms.uStrength.value = u.alpha; u.beam.uniforms.uStrength.value = u.alpha;
        if (u.alpha < 0.01 && !u.goal) g.visible = false;
      }
      if (preview) { preview.position.x = cursor.position.x; preview.position.z = cursor.position.z; }
      for (let k = ripples.length - 1; k >= 0; k--) {
        const r = ripples[k], u = r.material.uniforms.uT; u.value += dt * 1.6;
        if (u.value >= 1) { scene.remove(r); r.material.dispose(); r.geometry.dispose(); ripples.splice(k, 1); }
      }
    },
  };
}
