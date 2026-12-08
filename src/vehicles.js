// Textured vehicles: civilian cars (box body + cab, wheels), tank wrecks and armour, built from pixeltex art.
import { THREE, rand } from './core.js';
import { pxCarSide, pxCarFront, pxCarBack, pxCarTop, pxTire, pxRim, pxArmor, pxTracks } from './pixeltex.js';

const MATS = {};
function carMats(hex, wreck) {
  const k = hex + wreck; if (MATS[k]) return MATS[k];
  const M = t => new THREE.MeshStandardMaterial({ map: t, roughness: wreck ? 1 : 0.45, metalness: wreck ? 0.1 : 0.35 });
  const side = M(pxCarSide(hex, wreck)), front = M(pxCarFront(hex, wreck)), back = M(pxCarBack(hex, wreck)), top = M(pxCarTop(hex, wreck)), under = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 1 });
  // BoxGeometry face order: +x, -x, +y, -y, +z (front), -z (back)
  return (MATS[k] = { body: [side, side, top, under, front, back], tire: new THREE.MeshStandardMaterial({ map: pxTire(), roughness: 1 }), rim: new THREE.MeshStandardMaterial({ map: pxRim(), roughness: 0.6, metalness: 0.4 }) });
}
const hexStr = c => '#' + new THREE.Color(c).getHexString();

// sedan about 2 x 1.5 x 4.2 m, origin on the ground, nose toward +z
export function buildCar(color, wreck = false) {
  const g = new THREE.Group(); const m = carMats(hexStr(color), wreck);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.75, 4.2), m.body); body.position.y = 0.72; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 2.2), m.body); cab.position.set(0, 1.38, -0.25); g.add(cab);
  const wg = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14); wg.rotateZ(Math.PI / 2);
  for (const x of [-0.95, 0.95]) for (const z of [-1.35, 1.35]) {
    const w = new THREE.Mesh(wg, [m.tire, m.rim, m.rim]); w.position.set(x, 0.38, z); if (wreck && Math.random() < 0.3) { w.position.y = 0.2; w.rotation.x = rand(-0.4, 0.4); } g.add(w);
  }
  if (wreck) { g.rotation.z = rand(-0.08, 0.08); body.rotation.x = rand(-0.05, 0.05); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// burnt-out tank hull with tracks, turret and a drooping barrel (about 3.6 x 1.8 x 6 m)
export function buildTank(wreck = true, hex = '#5a6a3a') {
  const g = new THREE.Group(); const plate = new THREE.MeshStandardMaterial({ map: pxArmor(hex, wreck), roughness: 0.9, metalness: 0.25 });
  const trk = new THREE.MeshStandardMaterial({ map: pxTracks(), roughness: 1 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 5.6), plate); hull.position.y = 1.15; g.add(hull);
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.8, 1.2), plate); glacis.position.set(0, 1.1, 3.0); glacis.rotation.x = -0.6; g.add(glacis);
  for (const x of [-1.65, 1.65]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.0, 6.2), trk); t.position.set(x, 0.5, 0); g.add(t); }
  const tur = new THREE.Group(); tur.position.set(0, 1.95, -0.3); tur.rotation.y = wreck ? rand(-0.8, 0.8) : 0; g.add(tur);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.8, 10), plate); tur.add(dome);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 8), plate); barrel.rotation.x = Math.PI / 2 + (wreck ? 0.25 : 0); barrel.position.set(0, 0, 2.2); tur.add(barrel);
  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 10), plate); hatch.position.set(0.35, 0.46, -0.2); if (wreck) hatch.rotation.z = 1.1; tur.add(hatch);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
