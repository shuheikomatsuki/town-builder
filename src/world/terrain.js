import * as THREE from '../three.js';
import { TILE } from '../config.js';
import { grassTex } from './textures.js';
import { mat } from '../models.js';

// 地面と川
export function generateRiver(grid) {
  for (let j = 0; j < grid.n; j++) {
    const c = 35 + Math.round(2.6 * Math.sin(j * 0.17) + 1.2 * Math.sin(j * 0.41));
    for (const i of [c, c + 1]) { const t = grid.get(i, j); if (t) t.water = true; }
  }
}

export function createTerrain(scene, grid) {
  const size = grid.n * TILE + 600;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);

  const water = grid.tiles.filter(t => t.water);
  const waterMat = new THREE.MeshStandardMaterial({ color: '#2d6a87', roughness: 0.06, metalness: 0.35 });
  const geo = new THREE.PlaneGeometry(TILE, TILE); geo.rotateX(-Math.PI / 2);
  const wm = new THREE.InstancedMesh(geo, waterMat, water.length);
  const bankGeo = new THREE.BoxGeometry(TILE, 0.25, 0.7);
  const banks = [];
  const o = new THREE.Object3D();
  water.forEach((t, k) => {
    const c = grid.center(t);
    o.position.set(c.x, 0.03, c.z); o.rotation.set(0, 0, 0); o.updateMatrix(); wm.setMatrixAt(k, o.matrix);
    for (let d = 0; d < 4; d++) {
      const n = grid.neighbor(t, d); if (!n || n.water) continue;
      o.rotation.set(0, d % 2 ? Math.PI / 2 : 0, 0);
      const dx = [0, 1, 0, -1][d], dz = [1, 0, -1, 0][d];
      o.position.set(c.x + dx * (TILE / 2 - 0.3), 0.1, c.z + dz * (TILE / 2 - 0.3)); o.updateMatrix(); banks.push(o.matrix.clone());
    }
  });
  wm.receiveShadow = true; scene.add(wm);
  const bm = new THREE.InstancedMesh(bankGeo, mat('#a8a08c', { roughness: 1 }), banks.length);
  banks.forEach((m, k) => bm.setMatrixAt(k, m)); bm.receiveShadow = true; scene.add(bm);
  return { ground, waterMat };
}

// 木（マスごとに1本。何かを建てると消える）
const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 7);
const leafGeos = [new THREE.IcosahedronGeometry(1.5, 1), new THREE.ConeGeometry(1.4, 3.6, 8)];
export function plantTrees(scene, grid, chance = 0.18) {
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const leafMats = [mat('#4b7f37', { roughness: 0.9, flatShading: true }), mat('#3e6e33', { roughness: 0.9, flatShading: true }), mat('#62913d', { roughness: 0.9, flatShading: true })];
  for (const t of grid.tiles) {
    if (t.water || t.road || t.rail || t.building || t.zone) continue;
    if (r() > chance) continue;
    const c = grid.center(t), g = new THREE.Group();
    const tr = new THREE.Mesh(trunkGeo, mat('#6b4c33')); tr.position.y = 1.1; tr.castShadow = true;
    const kind = r() < 0.35 ? 1 : 0;
    const lf = new THREE.Mesh(leafGeos[kind], leafMats[Math.floor(r() * 3)]); lf.position.y = kind ? 3.6 : 3.0; lf.castShadow = true;
    g.add(tr, lf);
    g.position.set(c.x + (r() - 0.5) * 3, 0, c.z + (r() - 0.5) * 3);
    g.rotation.y = r() * 6; g.scale.setScalar(0.8 + r() * 0.6);
    scene.add(g); t.tree = g;
  }
}
export function removeTree(t) { if (t.tree) { t.tree.removeFromParent(); t.tree = null; } }
