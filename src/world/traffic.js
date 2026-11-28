import * as THREE from '../three.js';
import { DX, DZ, opposite } from './grid.js';
import { pathLength, pathPos, railY, chooseExit } from './paths.js';
import { makeCar, makeBus, makeTrainCar } from '../models.js';

// 道路や線路の網の上を、マスからマスへ進む「動くもの」の共通部分
export class Mover {
  constructor(grid, tile, kindOk) {
    this.grid = grid; this.tile = tile; this.kindOk = kindOk;
    const dirs = this.dirs(tile);
    this.dIn = dirs.length ? opposite(dirs[0]) : 0;
    this.dOut = dirs.length ? dirs[0] : 2;
    this.t = 0.5; this.p = {};
    this.alive = true;
  }
  dirs(t) { return [0, 1, 2, 3].filter(d => { const n = this.grid.neighbor(t, d); return n && this.kindOk(n); }); }
  choose(t, dIn) { return chooseExit(this.dirs(t), dIn); }
  // 進めて、新しいマスに入ったら true を返す
  advance(dist) {
    if (!this.kindOk(this.tile)) { this.alive = false; return false; }
    let entered = false;
    this.t += dist / pathLength(this.dIn, this.dOut);
    while (this.t >= 1) {
      this.t -= 1;
      const next = this.grid.neighbor(this.tile, this.dOut);
      if (next && this.kindOk(next)) {
        this.tile = next; this.dIn = opposite(this.dOut); this.dOut = this.choose(next, this.dIn); entered = true;
      } else { // 先が消えていたら折り返す
        this.dIn = this.dOut; this.dOut = this.choose(this.tile, this.dIn);
      }
    }
    const c = this.grid.center(this.tile);
    pathPos(c.x, c.z, this.dIn, this.dOut, this.t, this.p);
    return entered;
  }
}

const CAR_COLORS = ['#d6d9dc', '#2b2f33', '#a8332b', '#2f5d9a', '#e9e6df', '#7b8a7a', '#c9a227', '#5e3d6e'];

export class Traffic {
  constructor(scene, grid) {
    this.scene = scene; this.grid = grid;
    this.cars = []; this.trains = [];
  }
  buses() { return this.cars.filter(c => c.kind === 'bus'); }
  roadTiles() { return this.grid.tiles.filter(t => t.road && this.grid.roadDirs(t).length); }
  spawnRoad(kind, color, home) {
    const tiles = home ? [home] : this.roadTiles();
    if (!tiles.length) return null;
    const t = tiles[Math.floor(Math.random() * tiles.length)];
    const m = new Mover(this.grid, t, n => n.road);
    m.kind = kind; m.mesh = kind === 'bus' ? makeBus(color) : makeCar(color, true);
    m.speed = kind === 'bus' ? 7 : 9 + Math.random() * 4; m.cur = 0; m.radius = kind === 'bus' ? 2.2 : 1.4;
    m.offset = kind === 'bus' ? 1.5 : 1.4; m.wait = 0;
    this.scene.add(m.mesh); this.cars.push(m);
    return m;
  }
  // 住人の数に合わせて車を増やす
  balance(residents, busDepots) {
    const wantCars = Math.min(18, Math.floor(residents / 25));
    const cars = this.cars.filter(c => c.kind === 'car');
    if (cars.length < wantCars && Math.random() < 0.05) this.spawnRoad('car', CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)]);
    if (cars.length > wantCars) this.kill(cars[0]);
    for (const dep of busDepots) {
      dep.buses = (dep.buses || []).filter(b => b.alive);
      const road = [0, 1, 2, 3].map(d => this.grid.neighbor(dep.tile, d)).find(n => n && n.road);
      if (dep.buses.length < 2 && road && Math.random() < 0.01) { const b = this.spawnRoad('bus', '#4fae5a', road); if (b) dep.buses.push(b); }
    }
    for (const c of [...this.cars]) if (!c.alive) this.kill(c);
  }
  kill(c) { c.alive = false; c.mesh.removeFromParent(); this.cars.splice(this.cars.indexOf(c), 1); }

  spawnTrain(tile) {
    const m = new Mover(this.grid, tile, n => !!n.rail);
    m.cars = [0, 1, 2].map(i => { const g = makeTrainCar(i === 0, ['#e2572b', '#2f6f9a', '#3c8a52'][this.trains.length % 3]); this.scene.add(g); return g; });
    m.trail = []; m.dist = 0; m.speed = 0; m.dwell = 0; m.maxSpeed = 16;
    this.trains.push(m);
    return m;
  }
  balanceTrains(stations) {
    const rails = this.grid.tiles.filter(t => t.rail && this.grid.railDirs(t).length >= 2);
    const want = rails.length >= 8 ? Math.max(1, Math.min(4, Math.ceil(stations / 2))) : 0;
    this.trains = this.trains.filter(tr => { if (tr.alive) return true; tr.cars.forEach(c => c.removeFromParent()); return false; });
    if (this.trains.length < want) this.spawnTrain(rails[Math.floor(Math.random() * rails.length)]);
    if (this.trains.length > want) { const tr = this.trains.pop(); tr.cars.forEach(c => c.removeFromParent()); }
  }

  update(dt, player) {
    const fwd = new THREE.Vector3();
    for (const c of this.cars) {
      // 前に車やプレイヤーがいたら止まる（ゆるい判定）
      fwd.set(c.p.tx || 0, 0, c.p.tz || 0);
      let blocked = false;
      const ahead = (x, z, r) => { const dx = x - c.mesh.position.x, dz = z - c.mesh.position.z; const f = dx * fwd.x + dz * fwd.z; return f > 0 && f < 6 + r && Math.abs(dx * fwd.z - dz * fwd.x) < 1.8; };
      if (ahead(player.pos.x, player.pos.z, 0) && player.y < 2) blocked = true;
      for (const o of this.cars) if (o !== c && ahead(o.mesh.position.x, o.mesh.position.z, 1)) { blocked = true; break; }
      if (c.tile.rail && c.tile.rail.kind === 'grade') for (const tr of this.trains) if (tr.tile === c.tile || this.grid.neighbor(c.tile, tr.dIn) === tr.tile) blocked = true;
      const target = blocked ? 0 : c.speed;
      c.cur += Math.sign(target - c.cur) * Math.min(Math.abs(target - c.cur), (blocked ? 14 : 4) * dt);
      c.advance(c.cur * dt);
      if (!c.alive) continue;
      // 日本なので左側通行
      const ox = c.p.tz * c.offset, oz = -c.p.tx * c.offset;
      c.mesh.position.set(c.p.x + ox, this.grid.groundY(c.p.x, c.p.z), c.p.z + oz);
      c.mesh.rotation.y = Math.atan2(c.p.tx, c.p.tz);
      const w = c.mesh.userData.wheels; if (w) for (const wh of w) wh.rotation.x += c.cur * dt / c.mesh.userData.wheelR;
    }
    for (const tr of this.trains) this.updateTrain(tr, dt);
  }
  updateTrain(tr, dt) {
    if (tr.dwell > 0) { tr.dwell -= dt; tr.speed = 0; }
    else tr.speed = Math.min(tr.maxSpeed, tr.speed + 4 * dt);
    const entered = tr.advance(tr.speed * dt);
    if (!tr.alive) return;
    if (entered && [0, 1, 2, 3].some(d => { const n = this.grid.neighbor(tr.tile, d); return n && n.building && n.building.type === 'station' && n.building.dir === opposite(d); })) {
      tr.dwell = 3; tr.atStation = true; this.onStation?.(tr);
    }
    const y = railY(this.grid, tr.tile, tr.dIn, tr.dOut, tr.t);
    tr.dist += tr.speed * dt;
    const last = tr.trail[tr.trail.length - 1];
    if (!last || tr.dist - last.s > 0.5) tr.trail.push({ x: tr.p.x, y, z: tr.p.z, s: tr.dist });
    if (tr.trail.length > 200) tr.trail.shift();
    // 車両は先頭の通った跡をなぞる
    tr.cars.forEach((car, i) => {
      const s = tr.dist - i * 8.8;
      const a = this.trailAt(tr, s), b = this.trailAt(tr, s - 3);
      car.position.set(a.x, a.y + 0.2, a.z);
      const flat = Math.hypot(a.x - b.x, a.z - b.z);
      if (flat > 0.01) car.rotation.set(-Math.atan2(a.y - b.y, flat), Math.atan2(a.x - b.x, a.z - b.z), 0, 'YXZ');
    });
  }
  trailAt(tr, s) {
    const T = tr.trail;
    if (!T.length) return { x: tr.p.x, y: 0, z: tr.p.z };
    if (s <= T[0].s) return T[0];
    for (let k = T.length - 1; k > 0; k--) {
      if (T[k - 1].s <= s) {
        const a = T[k - 1], b = T[k], u = (s - a.s) / (b.s - a.s || 1);
        return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u };
      }
    }
    return T[0];
  }
}
