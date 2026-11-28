import { TILE, GRID_N } from '../config.js';

// 方向は 0:+z（北） 1:+x（東） 2:-z（南） 3:-x（西）
export const DX = [0, 1, 0, -1];
export const DZ = [1, 0, -1, 0];
export const opposite = d => (d + 2) % 4;

// 街の土台。地面を升目で持ち、道路・線路・建物はマスにのる
export class Grid {
  constructor(n = GRID_N) {
    this.n = n;
    this.tiles = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      this.tiles.push({ i, j, water: false, road: false, rail: null, zone: false, building: null, tree: null, powered: false });
    }
    this.dirty = new Set();
  }
  inside(i, j) { return i >= 0 && j >= 0 && i < this.n && j < this.n; }
  get(i, j) { return this.inside(i, j) ? this.tiles[j * this.n + i] : null; }
  center(t) { return { x: (t.i - this.n / 2 + 0.5) * TILE, z: (t.j - this.n / 2 + 0.5) * TILE }; }
  at(x, z) { return this.get(Math.floor(x / TILE + this.n / 2), Math.floor(z / TILE + this.n / 2)); }
  neighbor(t, d) { return this.get(t.i + DX[d], t.j + DZ[d]); }
  roadDirs(t) { const r = []; for (let d = 0; d < 4; d++) { const n = this.neighbor(t, d); if (n && n.road) r.push(d); } return r; }
  railDirs(t) { const r = []; for (let d = 0; d < 4; d++) { const n = this.neighbor(t, d); if (n && n.rail) r.push(d); } return r; }
  // 地上の乗り物が走る高さ（橋の上だけ高い）
  groundY(x, z) { const t = this.at(x, z); return t && t.road && t.water ? 0.6 : 0; }
  // 地上で邪魔になる線路（地上か高架の坂の下の方）
  railBlocksGround(t) { return t.rail && t.rail.kind !== 'subway'; }
  markDirty(...kinds) { kinds.forEach(k => this.dirty.add(k)); }
  near(t, r, pred) {
    for (let j = t.j - r; j <= t.j + r; j++) for (let i = t.i - r; i <= t.i + r; i++) {
      const o = this.get(i, j); if (o && pred(o)) return o;
    }
    return null;
  }
  count(t, r, fn) {
    let s = 0;
    for (let j = t.j - r; j <= t.j + r; j++) for (let i = t.i - r; i <= t.i + r; i++) { const o = this.get(i, j); if (o) s += fn(o); }
    return s;
  }
}
