import * as THREE from './three.js';

// 乗り物や人などの 3D モデル。今は箱と円柱の組み合わせ。
// あとで本物のモデル（glTF）に差し替えるときは、この関数の中身だけ変えればよい

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts }));
  return matCache.get(key);
}
export function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true;
  return me;
}
const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 18); wheelGeo.rotateZ(Math.PI / 2);
export function wheel(r, w, x, y, z) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(wheelGeo, mat('#1c1f22', { roughness: 0.95 })); tire.scale.set(w, r, r); tire.castShadow = true;
  const hub = new THREE.Mesh(wheelGeo, mat('#b8bec5', { metalness: 0.8, roughness: 0.3 })); hub.scale.set(w * 1.06, r * 0.55, r * 0.55);
  const spoke = box(w * 1.1, r * 1.5, 0.06, mat('#8a9096', { metalness: 0.6 })); spoke.castShadow = false;
  g.add(tire, hub, spoke); g.position.set(x, y, z);
  return g;
}

export const glassMat = () => mat('#1d2a36', { roughness: 0.08, metalness: 0.6 });
export const paintMat = c => mat(c, { roughness: 0.32, metalness: 0.45 });
export const lampMat = (c, i = 1) => mat(c, { emissive: c, emissiveIntensity: i });

// 人。手足をぶらぶらさせるために関節ごとにグループを分ける
export function makePerson({ shirt = '#f4a259', pants = '#33475b', skin = '#f1d3b3', hat = null, scale = 1 } = {}) {
  const g = new THREE.Group();
  const legs = [], arms = [];
  for (const x of [-0.11, 0.11]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.82, 0);
    hip.add(box(0.17, 0.82, 0.2, mat(pants), 0, -0.41, 0)); g.add(hip); legs.push(hip);
  }
  g.add(box(0.46, 0.62, 0.26, mat(shirt), 0, 1.12, 0));
  for (const x of [-0.31, 0.31]) {
    const sh = new THREE.Group(); sh.position.set(x, 1.4, 0);
    sh.add(box(0.13, 0.58, 0.15, mat(shirt), 0, -0.27, 0)); sh.add(box(0.12, 0.12, 0.12, mat(skin), 0, -0.6, 0));
    g.add(sh); arms.push(sh);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), mat(skin)); head.position.y = 1.62; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), mat('#2b2420')); hair.position.y = 1.64; g.add(hair);
  if (hat) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 14), mat(hat)); h.position.y = 1.8; g.add(h); }
  g.scale.setScalar(scale);
  g.userData = { legs, arms };
  return g;
}
export function animatePerson(p, phase, amount) {
  const s = Math.sin(phase) * amount;
  const { legs, arms } = p.userData;
  legs[0].rotation.x = s; legs[1].rotation.x = -s;
  if (arms.length === 2 && arms[0] !== legs[0]) { arms[0].rotation.x = -s * 0.8; arms[1].rotation.x = s * 0.8; }
}
// 座らせる（自転車・バイク用）
function seat(p, legAngle = -1.2, armAngle = -1.0) {
  p.userData.legs.forEach(l => l.rotation.x = legAngle);
  p.userData.arms.forEach(a => a.rotation.x = armAngle);
}

export function makeBike() {
  const root = new THREE.Group(), lean = new THREE.Group(); root.add(lean);
  const frameMat = paintMat('#2a9d8f');
  const wheels = [wheel(0.34, 0.05, 0, 0.34, 0.55), wheel(0.34, 0.05, 0, 0.34, -0.55)];
  wheels.forEach(w => lean.add(w));
  const top = box(0.05, 0.05, 0.75, frameMat, 0, 0.78, 0.02); lean.add(top);
  const down = box(0.05, 0.05, 0.7, frameMat, 0, 0.56, 0.2); down.rotation.x = 0.75; lean.add(down);
  const seatTube = box(0.05, 0.55, 0.05, frameMat, 0, 0.58, -0.25); seatTube.rotation.x = -0.25; lean.add(seatTube);
  lean.add(box(0.5, 0.04, 0.04, mat('#333'), 0, 1.0, 0.45));
  lean.add(box(0.14, 0.05, 0.24, mat('#222'), 0, 0.88, -0.3));
  const rider = makePerson({ shirt: '#f4a259', hat: null });
  rider.position.set(0, 0.05, -0.2); rider.rotation.x = 0.25; seat(rider, -0.9, -1.1); lean.add(rider);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), paintMat('#e2572b'));
  helmet.position.y = 1.68; rider.add(helmet);
  root.userData = { lean, wheels, wheelR: 0.34, rider, pedal: true };
  return root;
}

export function makeMoto() {
  const root = new THREE.Group(), lean = new THREE.Group(); root.add(lean);
  const body = paintMat('#c0392b');
  const wheels = [wheel(0.34, 0.14, 0, 0.34, 0.72), wheel(0.36, 0.18, 0, 0.36, -0.68)];
  wheels.forEach(w => lean.add(w));
  lean.add(box(0.36, 0.35, 0.9, body, 0, 0.72, 0.05));
  lean.add(box(0.3, 0.12, 0.7, mat('#1c1c1c'), 0, 0.95, -0.3));
  lean.add(box(0.28, 0.28, 0.5, mat('#555', { metalness: 0.7, roughness: 0.4 }), 0, 0.45, -0.05));
  lean.add(box(0.06, 0.06, 0.6, mat('#aaa', { metalness: 0.8, roughness: 0.3 }), 0.18, 0.4, -0.55));
  lean.add(box(0.6, 0.04, 0.04, mat('#333'), 0, 1.08, 0.48));
  lean.add(box(0.22, 0.16, 0.06, lampMat('#fff6c4', 0.8), 0, 0.95, 0.62));
  const rider = makePerson({ shirt: '#26313b', pants: '#1c1f22' });
  rider.position.set(0, 0.25, -0.3); rider.rotation.x = 0.4; seat(rider, -1.1, -1.2); lean.add(rider);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), paintMat('#f2f2f2')); helmet.position.y = 1.63; rider.add(helmet);
  root.userData = { lean, wheels, wheelR: 0.35, rider };
  return root;
}

export function makeCar(color = '#3d7dd8', simple = false) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = paintMat(color);
  body.add(box(1.84, 0.5, 4.3, paint, 0, 0.62, 0));
  body.add(box(1.8, 0.2, 1.2, paint, 0, 0.92, 1.5));
  body.add(box(1.8, 0.2, 0.8, paint, 0, 0.92, -1.7));
  const cabin = box(1.66, 0.62, 2.2, paint, 0, 1.2, -0.25); body.add(cabin);
  body.add(box(1.7, 0.5, 2.0, glassMat(), 0, 1.22, -0.25));
  body.add(box(1.5, 0.48, 0.05, glassMat(), 0, 1.18, 0.88));
  body.add(box(0.36, 0.14, 0.05, lampMat('#fff6c4', 0.7), 0.62, 0.72, 2.16));
  body.add(box(0.36, 0.14, 0.05, lampMat('#fff6c4', 0.7), -0.62, 0.72, 2.16));
  body.add(box(0.4, 0.14, 0.05, lampMat('#d1332b', 0.6), 0.6, 0.78, -2.16));
  body.add(box(0.4, 0.14, 0.05, lampMat('#d1332b', 0.6), -0.6, 0.78, -2.16));
  body.add(box(1.86, 0.16, 0.2, mat('#2a2d31'), 0, 0.42, 2.12));
  body.add(box(1.86, 0.16, 0.2, mat('#2a2d31'), 0, 0.42, -2.12));
  const wheels = [];
  for (const [x, z] of [[0.86, 1.38], [-0.86, 1.38], [0.86, -1.38], [-0.86, -1.38]]) {
    const w = wheel(0.36, 0.26, x, 0.36, z); root.add(w); wheels.push(w);
  }
  if (simple) body.children.forEach(c => c.castShadow = false);
  root.userData = { body, wheels, wheelR: 0.36, front: wheels.slice(0, 2) };
  return root;
}

export function makeBus(color = '#4fae5a') {
  const root = new THREE.Group();
  const paint = paintMat(color);
  root.add(box(2.5, 2.4, 10, paint, 0, 1.75, 0));
  root.add(box(2.52, 0.9, 8.6, glassMat(), 0, 2.2, -0.3));
  root.add(box(2.3, 1.0, 0.05, glassMat(), 0, 2.1, 5.01));
  root.add(box(2.52, 0.3, 10.02, mat('#f2efe6'), 0, 1.35, 0));
  root.add(box(1.4, 0.3, 0.05, lampMat('#ffb347', 0.8), 0, 2.85, 5.02));
  const wheels = [];
  for (const [x, z] of [[1.1, 3.4], [-1.1, 3.4], [1.1, -3.4], [-1.1, -3.4]]) { const w = wheel(0.5, 0.3, x, 0.5, z); root.add(w); wheels.push(w); }
  root.userData = { wheels, wheelR: 0.5 };
  return root;
}

export function makeTrainCar(lead, color = '#e2572b') {
  const g = new THREE.Group();
  const body = paintMat('#eeeae0');
  g.add(box(2.9, 2.9, 8.4, body, 0, 2.05, 0));
  g.add(box(2.92, 0.36, 8.42, paintMat(color), 0, 1.25, 0));
  g.add(box(2.94, 0.85, 7.0, glassMat(), 0, 2.45, 0));
  g.add(box(2.5, 0.3, 8.0, mat('#8d959e', { metalness: 0.5 }), 0, 3.6, 0));
  g.add(box(2.4, 0.5, 7.6, mat('#2a2d31'), 0, 0.5, 0));
  if (lead) {
    g.add(box(2.6, 1.1, 0.06, glassMat(), 0, 2.6, 4.21));
    g.add(box(0.4, 0.2, 0.06, lampMat('#fff6c4', 1), 0.9, 1.3, 4.22));
    g.add(box(0.4, 0.2, 0.06, lampMat('#fff6c4', 1), -0.9, 1.3, 4.22));
  }
  return g;
}

export function makeBear() {
  const g = new THREE.Group(), fur = mat('#5a3a22', { roughness: 1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), fur); body.scale.set(0.9, 0.8, 1.4); body.position.y = 1.2; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), fur); head.position.set(0, 1.7, 1.35); head.castShadow = true; g.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), mat('#8a6040')); snout.position.set(0, 1.58, 1.8); g.add(snout);
  for (const x of [-0.35, 0.35]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), fur); e.position.set(x, 2.15, 1.25); g.add(e); }
  const legs = [];
  for (const [x, z] of [[0.5, 0.8], [-0.5, 0.8], [0.5, -0.8], [-0.5, -0.8]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.9, z); hip.add(box(0.4, 0.9, 0.45, fur, 0, -0.45, 0)); g.add(hip); legs.push(hip);
  }
  g.userData = { legs: legs.slice(0, 2), arms: legs.slice(2) };
  return g;
}

export function makeChicken() {
  const g = new THREE.Group(), white = mat('#f6f3ea');
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), white); body.scale.set(0.8, 0.8, 1); body.position.y = 0.9; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), white); head.position.set(0, 1.45, 0.35); g.add(head);
  g.add(box(0.06, 0.2, 0.25, mat('#d6332b'), 0, 1.7, 0.35));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 8), mat('#f2b134')); beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.42, 0.62); g.add(beak);
  const legs = [];
  for (const x of [-0.15, 0.15]) { const hip = new THREE.Group(); hip.position.set(x, 0.55, 0); hip.add(box(0.06, 0.55, 0.06, mat('#f2b134'), 0, -0.27, 0)); g.add(hip); legs.push(hip); }
  g.userData = { legs, arms: [] };
  g.scale.setScalar(2.6);
  return g;
}
