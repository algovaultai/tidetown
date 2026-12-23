// Takes a small picture of a building with the game's own light and materials, for the build panel.
import * as THREE from 'three';
import { poolMat } from './buildings.js';
const W = 232, H = 152, cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 400), clear = new THREE.Color(), ball = new THREE.Sphere(), bb = new THREE.Box3();
let rt = null;
const film = x => { x = Math.max(0, x) * 0.62; const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); const c = Math.min(1, y); return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); };
export function thumbnail(renderer, scene, world, obj) {
  rt ??= new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const glowy = []; obj.traverse(o => { if (o.isMesh && o.material.blending === THREE.AdditiveBlending) glowy.push(o); }); glowy.forEach(o => o.removeFromParent());
  obj.traverse(o => { if (o.isMesh && (o.material.name === 'contact' || o.material.blending === THREE.AdditiveBlending || o.material === poolMat)) o.visible = false; if (o.userData.grow?.value !== undefined) o.userData.grow.value = 1; });
  // high above the island, so nothing else is in view; the day light is held still for the picture
  const UP = 700, sun = world.sun, keep = scene.children.map(o => [o, o.visible]), was = [sun.position.clone(), sun.target.position.clone(), sun.intensity, sun.color.clone(), scene.environmentIntensity], sh = renderer.shadowMap.needsUpdate, bg = scene.background;
  for (const o of scene.children) o.visible = !!o.isLight || o === sun.target;
  obj.position.set(0, UP, 0); obj.rotation.y = 0; scene.add(obj); obj.updateMatrixWorld(true); bb.setFromObject(obj); bb.getBoundingSphere(ball);
  sun.target.position.set(0, UP, 0); sun.position.set(60, UP + 90, 70); sun.intensity = 3.6; sun.color.set('#fff0d8'); scene.environmentIntensity = 0.5; scene.background = null; sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  const d = (ball.radius * 1.02) / Math.sin((cam.fov * Math.PI) / 360); cam.position.set(ball.center.x + d * 0.6, ball.center.y + d * 0.46, ball.center.z + d * 0.66); cam.lookAt(ball.center); cam.updateMatrixWorld();
  renderer.getClearColor(clear); const a = renderer.getClearAlpha(), t = renderer.getRenderTarget(); renderer.shadowMap.needsUpdate = false; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint16Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(t); renderer.setClearColor(clear, a); renderer.shadowMap.needsUpdate = sh;
  scene.remove(obj); obj.traverse(o => { if (o.userData.own) o.geometry.dispose(); }); for (const [o, v] of keep) o.visible = v;
  sun.position.copy(was[0]); sun.target.position.copy(was[1]); sun.intensity = was[2]; sun.color.copy(was[3]); scene.environmentIntensity = was[4]; scene.background = bg;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), f = THREE.DataUtils.fromHalfFloat;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, q = (y * W + x) * 4, al = Math.min(1, Math.max(0, f(px[s + 3]))), k = al > 0.01 ? 1 / al : 0; im.data[q] = film(f(px[s]) * k); im.data[q + 1] = film(f(px[s + 1]) * k); im.data[q + 2] = film(f(px[s + 2]) * k); im.data[q + 3] = al * 255; }
  const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d').putImageData(im, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8fb4cc'); sky.addColorStop(0.62, '#c8d8d6'); sky.addColorStop(0.63, '#7f9a66'); sky.addColorStop(1, '#5c7a48'); g.fillStyle = sky; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(20,34,20,.28)'; g.beginPath(); g.ellipse(W / 2, H * 0.8, W * 0.34, H * 0.12, 0, 0, 7); g.fill(); g.drawImage(o, 0, 0);
  return c.toDataURL('image/webp', 0.85);
}
