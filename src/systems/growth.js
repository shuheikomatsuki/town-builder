import { STATION_RADIUS } from '../config.js';

// 住宅地は勝手に育つ。
//  空き地（道路沿い）→ 一軒家
//  一軒家（電気あり・駅が近い）→ マンション
//  マンション（電気あり・駅がすぐ近く・街が大きい）→ 高層マンション
export class Growth {
  constructor(grid, buildings, onEvent) {
    this.grid = grid; this.b = buildings; this.timer = 0; this.onEvent = onEvent;
    this.told = new Set();
  }
  stationNear(t, r) { return this.b.of('station').some(s => Math.max(Math.abs(s.tile.i - t.i), Math.abs(s.tile.j - t.j)) <= r); }
  update(dt, speed = 1) {
    this.timer += dt * speed;
    if (this.timer < 0.4) return;
    this.timer = 0;
    const zones = this.grid.tiles.filter(t => t.zone);
    if (!zones.length) return;
    const pop = this.b.residents();
    for (let k = 0; k < 5; k++) {
      const t = zones[Math.floor(Math.random() * zones.length)];
      const hasRoad = this.grid.roadDirs(t).length > 0;
      const b = t.building;
      if (!b) {
        if (!hasRoad || t.road || t.water || (t.rail && t.rail.kind !== 'subway')) continue;
        if (Math.random() < 0.3) this.b.place(t, 'house');
      } else if (b.type === 'house') {
        if (!t.powered) { this.hint('power', '電気がないと家はマンションに育たない（発電所を建てよう）'); continue; }
        if (!this.stationNear(t, STATION_RADIUS)) { if (pop > 60) this.hint('station', '駅の近くの家がマンションに育つ'); continue; }
        if (Math.random() < 0.05) { this.b.place(t, 'apartment'); this.onEvent?.('マンションが建った'); }
      } else if (b.type === 'apartment') {
        if (!t.powered || !this.stationNear(t, 3) || pop < 300) continue;
        if (Math.random() < 0.025) { this.b.place(t, 'tower'); this.onEvent?.('高層マンションが建った！'); }
      }
    }
  }
  hint(key, msg) { if (this.told.has(key)) return; this.told.add(key); this.onEvent?.(msg, 'hint'); }
}
