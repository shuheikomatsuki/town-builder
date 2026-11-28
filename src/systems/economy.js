import { BTYPES } from '../world/buildings.js';

// お金の出入り（1秒あたり）。buffs は事件などで一時的にかかる倍率
export class Economy {
  constructor(grid, buildings, traffic, money) {
    this.grid = grid; this.b = buildings; this.traffic = traffic; this.money = money;
    this.buffs = []; this.rate = 0; this.breakdown = {};
  }
  addBuff(name, mult, seconds) { this.buffs = this.buffs.filter(b => b.name !== name); this.buffs.push({ name, mult, left: seconds }); }
  removeBuff(name) { this.buffs = this.buffs.filter(b => b.name !== name); }
  mult() { return this.buffs.reduce((m, b) => m * b.mult, 1); }
  update(dt) {
    this.buffs.forEach(b => b.left -= dt); this.buffs = this.buffs.filter(b => b.left > 0);
    const pop = this.b.residents();
    const near = (t, r) => this.grid.count(t, r, o => o.building ? BTYPES[o.building.type].residents : 0);
    const br = { 住民税: pop * 0.05, 食堂: 0, 電車: 0, バス: 0, 維持費: 0 };
    for (const b of this.b.list) {
      if (b.type === 'restaurant') br.食堂 += Math.min(near(b.tile, 8), 160) * 0.03;
      if (b.type === 'station' && this.traffic.trains.length) br.電車 += Math.min(near(b.tile, 6), 400) * 0.015;
      br.維持費 -= BTYPES[b.type].upkeep || 0;
    }
    br.バス = this.traffic.buses().length * 0.6 * Math.min(1, pop / 60);
    const m = this.mult();
    let total = 0;
    for (const k in br) { if (k !== '維持費') br[k] *= m; total += br[k]; }
    this.rate = total; this.breakdown = br;
    this.money += total * dt;
  }
}
