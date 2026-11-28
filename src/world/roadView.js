import * as THREE from '../three.js';
import { TILE } from '../config.js';
import { DX, DZ } from './grid.js';
import { asphaltTex, concreteTex, glowTex, stripeTex } from './textures.js';
import { mat, lampMat } from '../models.js';

// 道路の見た目。マスが変わるたびに作り直す（InstancedMesh なので軽い）
const H = TILE / 2;
const geos = {
  asphalt: (() => { const g = new THREE.PlaneGeometry(TILE, TILE); g.rotateX(-Math.PI / 2); return g; })(),
  deck: new THREE.BoxGeometry(TILE, 0.5, TILE),
  walk: new THREE.BoxGeometry(TILE, 0.16, 1.1),
  dash: new THREE.BoxGeometry(0.16, 0.02, 1.3),
  zebra: new THREE.BoxGeometry(0.5, 0.02, 2.6),
  pillar: new THREE.CylinderGeometry(0.35, 0.45, 1, 10),
  pole: new THREE.CylinderGeometry(0.07, 0.09, 5.2, 6),
  arm: new THREE.BoxGeometry(0.08, 0.08, 1.2),
  bulb: new THREE.BoxGeometry(0.35, 0.12, 0.5),
  glow: (() => { const g = new THREE.PlaneGeometry(9, 9); g.rotateX(-Math.PI / 2); return g; })(),
  gate: new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6),
};

export class RoadView {
  constructor(scene, grid) {
    this.scene = scene; this.grid = grid; this.group = null;
    this.mats = {
      asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.92 }),
      deck: mat('#8d8a84'),
      walk: new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 0.95 }),
      line: mat('#efeadb', { roughness: 0.6 }),
      pillar: mat('#9d9a93'),
      pole: mat('#5d6268', { metalness: 0.6, roughness: 0.4 }),
      bulbOn: lampMat('#ffe2a8', 0),
      bulbOff: mat('#777'),
      glow: new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      gate: new THREE.MeshStandardMaterial({ map: stripeTex('#f2c230', '#1f1f1f', 6) }),
    };
  }
  setNight(n) {
    this.mats.bulbOn.emissiveIntensity = n * 3;
    this.mats.glow.opacity = n * 0.55;
  }
  rebuild() {
    if (this.group) { this.group.traverse(o => o.isInstancedMesh && o.dispose()); this.group.removeFromParent(); }
    const g = this.group = new THREE.Group();
    const L = {}; const add = (k, m) => (L[k] ||= []).push(m.clone());
    const o = new THREE.Object3D();
    const put = (k, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); add(k, o.matrix); };

    for (const t of this.grid.tiles) {
      if (!t.road) continue;
      const c = this.grid.center(t), dirs = this.grid.roadDirs(t);
      const bridge = t.water, y = bridge ? 0.6 : 0.04;
      if (bridge) {
        put('deck', c.x, 0.35, c.z);
        put('pillar', c.x, -0.5, c.z, 0, 1, 1.6, 1);
      } else put('asphalt', c.x, y, c.z);
      // 歩道（道路がつながっていない辺）
      for (let d = 0; d < 4; d++) {
        if (dirs.includes(d)) continue;
        const rot = d % 2 ? Math.PI / 2 : 0;
        put('walk', c.x + DX[d] * (H - 0.55), y + 0.08, c.z + DZ[d] * (H - 0.55), rot, 1, bridge ? 0.6 : 1, 1);
      }
      // 中央線（交差点では横断歩道）
      if (dirs.length >= 3) {
        for (const d of dirs) for (let k = -2; k <= 2; k++) {
          const along = d % 2 ? 0 : Math.PI / 2;
          const px = c.x + DX[d] * (H - 1.4) + (d % 2 ? 0 : k * 0.9), pz = c.z + DZ[d] * (H - 1.4) + (d % 2 ? k * 0.9 : 0);
          put('zebra', px, y + 0.01, pz, along);
        }
      } else {
        for (const d of dirs) put('dash', c.x + DX[d] * 1.6, y + 0.01, c.z + DZ[d] * 1.6, d % 2 ? Math.PI / 2 : 0);
      }
      // 踏切
      if (t.rail && t.rail.kind === 'grade') {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('gate', c.x + sx * (H - 0.4), 0.7, c.z + sz * (H - 0.4));
      }
      // 街灯（3マスに1本、歩道のある辺に）
      const side = [0, 1, 2, 3].find(d => !dirs.includes(d));
      if (!bridge && side !== undefined && (t.i * 7 + t.j * 3) % 3 === 0) {
        const px = c.x + DX[side] * (H - 0.5), pz = c.z + DZ[side] * (H - 0.5);
        const ix = px - DX[side] * 0.7, iz = pz - DZ[side] * 0.7;
        put('pole', px, 2.6, pz);
        put('arm', (px + ix) / 2, 5.1, (pz + iz) / 2, side % 2 ? Math.PI / 2 : 0);
        put(t.powered ? 'bulbOn' : 'bulbOff', ix, 5.05, iz, side % 2 ? Math.PI / 2 : 0);
        if (t.powered) put('glow', ix - DX[side] * 1.2, 0.07, iz - DZ[side] * 1.2);
      }
    }
    const geoOf = { bulbOn: 'bulb', bulbOff: 'bulb' };
    for (const [k, list] of Object.entries(L)) {
      const im = new THREE.InstancedMesh(geos[geoOf[k] || k], this.mats[k], list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.receiveShadow = k !== 'glow';
      im.castShadow = ['deck', 'pole', 'pillar'].includes(k);
      if (k === 'glow') im.renderOrder = 2;
      g.add(im);
    }
    this.scene.add(g);
  }
}
