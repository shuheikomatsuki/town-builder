import * as THREE from '../three.js';
import { TILE } from '../config.js';
import { opposite } from './grid.js';
import { pathLength, pathPos, railY } from './paths.js';
import { mat } from '../models.js';

export const RAIL_TARGET = { grade: 0, elevated: 6.5, subway: -7, bridge: 2.5 };
const SLOPE = 1.7; // 1マスで上り下りできる高さ（これで坂の長さが決まる）

// 線路の高さを決める。高架や地下は、地上の線路に近いほど低く（浅く）なって自動で坂になる
export function relaxRailHeights(grid) {
  const rails = grid.tiles.filter(t => t.rail);
  for (const t of rails) t.rail.y = RAIL_TARGET[t.rail.kind];
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (const t of rails) {
      if (t.rail.kind === 'grade') continue;
      const ns = grid.railDirs(t).map(d => grid.neighbor(t, d).rail.y);
      if (!ns.length) continue;
      let y = RAIL_TARGET[t.rail.kind];
      if (y > 0) y = Math.min(y, Math.min(...ns) + SLOPE);
      else y = Math.max(y, Math.max(...ns) - SLOPE);
      if (Math.abs(y - t.rail.y) > 1e-3) { t.rail.y = y; changed = true; }
    }
    if (!changed) break;
  }
}

// そのマスで通れる組み合わせ（入る辺, 出る辺）
export function railPairs(grid, t) {
  const dirs = grid.railDirs(t);
  if (dirs.length === 0) return [[0, 2]];
  if (dirs.length === 1) return [[dirs[0], opposite(dirs[0])]];
  const pairs = [];
  for (let a = 0; a < dirs.length; a++) for (let b = a + 1; b < dirs.length; b++) pairs.push([dirs[a], dirs[b]]);
  return pairs;
}

const geos = {
  tie: new THREE.BoxGeometry(2.5, 0.14, 0.34),
  rail: new THREE.BoxGeometry(0.12, 0.16, 1),
  bed: new THREE.BoxGeometry(3.4, 0.14, 1),
  slab: new THREE.BoxGeometry(4.0, 0.6, 1),
  wall: new THREE.BoxGeometry(0.2, 0.8, 1),
  pillar: new THREE.BoxGeometry(1.0, 1, 1.0),
};

export class RailView {
  constructor(scene, grid) {
    this.scene = scene; this.grid = grid; this.group = null;
    this.mats = {
      tie: mat('#6e5640'), rail: mat('#a9b0b8', { metalness: 0.85, roughness: 0.3 }), bed: mat('#8d8579', { roughness: 1 }),
      slab: mat('#b3b0a8'), wall: mat('#c7c4bc'), pillar: mat('#a7a49c'),
    };
  }
  rebuild() {
    relaxRailHeights(this.grid);
    if (this.group) { this.group.traverse(o => o.isInstancedMesh && o.dispose()); this.group.removeFromParent(); }
    const g = this.group = new THREE.Group();
    const L = {}; const o = new THREE.Object3D();
    const put = (k, x, y, z, ry, sx = 1, sy = 1, sz = 1, rx = 0) => {
      o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); (L[k] ||= []).push(o.matrix.clone());
    };
    const p = {}, q = {};
    for (const t of this.grid.tiles) {
      if (!t.rail) continue;
      const c = this.grid.center(t);
      if (t.rail.y < -1.2 && this.grid.railDirs(t).every(d => this.grid.neighbor(t, d).rail.y < -1.2)) continue; // 地下は描かない
      if (t.rail.y > 1.2) put('pillar', c.x, (t.rail.y - 0.6) / 2, c.z, 0, 1, t.rail.y - 0.6, 1);
      for (const [a, b] of railPairs(this.grid, t)) {
        const len = pathLength(a, b), n = Math.max(4, Math.round(len / 0.9));
        for (let k = 0; k < n; k++) {
          const u0 = k / n, u1 = (k + 1) / n;
          pathPos(c.x, c.z, a, b, u0, p); pathPos(c.x, c.z, a, b, u1, q);
          const y0 = railY(this.grid, t, a, b, u0), y1 = railY(this.grid, t, a, b, u1);
          const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, my = (y0 + y1) / 2;
          if (my < -0.8) continue;
          const dx = q.x - p.x, dz = q.z - p.z, flat = Math.hypot(dx, dz), seg = Math.hypot(flat, y1 - y0);
          const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(y1 - y0, flat);
          const nx = dz / flat, nz = -dx / flat;
          if (my < 0.3) put('bed', mx, my + 0.07, mz, yaw, 1, 1, seg + 0.05, pitch);
          else {
            put('slab', mx, my - 0.25, mz, yaw, 1, 1, seg + 0.05, pitch);
            for (const s of [-1.9, 1.9]) put('wall', mx + nx * s, my + 0.3, mz + nz * s, yaw, 1, 1, seg + 0.05, pitch);
          }
          put('tie', mx, my + 0.18, mz, yaw, 1, 1, 1, pitch);
          for (const s of [-0.72, 0.72]) put('rail', mx + nx * s, my + 0.32, mz + nz * s, yaw, 1, 1, seg + 0.03, pitch);
        }
      }
    }
    for (const [k, list] of Object.entries(L)) {
      const im = new THREE.InstancedMesh(geos[k], this.mats[k], list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.receiveShadow = true; im.castShadow = k === 'slab' || k === 'pillar';
      g.add(im);
    }
    this.scene.add(g);
  }
}
