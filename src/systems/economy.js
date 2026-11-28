import { BTYPES } from '../world/buildings.js';
import { START_CASH, START_BUDGET, DAILY, DAY_LENGTH } from '../config.js';

// お金。
//  cash   … 所持金（自分）。事件や頼まれごとでだけ増える
//  budget … 町の予算。税金や店の売上は 1日分をためておき、0時にまとめて入る
export class Economy {
  constructor(grid, buildings, traffic) {
    this.grid = grid; this.b = buildings; this.traffic = traffic;
    this.cash = START_CASH; this.budget = START_BUDGET;
    this.buffs = []; this.today = {}; this.daily = {}; this.hunters = 0;
  }
  addBuff(name, mult, seconds) { this.buffs = this.buffs.filter(b => b.name !== name); this.buffs.push({ name, mult, left: seconds }); }
  removeBuff(name) { this.buffs = this.buffs.filter(b => b.name !== name); }
  mult() { return this.buffs.reduce((m, b) => m * b.mult, 1); }
  // 今の町の状態のまま1日過ごしたときの収支
  projectDaily() {
    const pop = this.b.residents();
    const near = (t, r) => this.grid.count(t, r, o => o.building ? BTYPES[o.building.type].residents : 0);
    const d = { 住民税: pop * DAILY.taxPerResident, 食堂: 0, 電車: 0, バス: 0, 維持費: 0, ハンター: -this.hunters * DAILY.hunterWage };
    for (const b of this.b.list) {
      if (b.type === 'restaurant') d.食堂 += Math.min(near(b.tile, 8), 160) * DAILY.restaurantPerCustomer;
      if (b.type === 'station' && this.traffic.trains.length) d.電車 += Math.min(near(b.tile, 6), 400) * DAILY.farePerRider;
      d.維持費 -= DAILY.upkeep[b.type] || 0;
    }
    d.バス = this.traffic.buses().length * DAILY.busEach * Math.min(1, pop / 60);
    const m = this.mult();
    for (const k of ['住民税', '食堂', '電車', 'バス']) d[k] *= m;
    return d;
  }
  update(gameDt) {
    this.buffs.forEach(b => b.left -= gameDt); this.buffs = this.buffs.filter(b => b.left > 0);
    this.daily = this.projectDaily();
    for (const k in this.daily) this.today[k] = (this.today[k] || 0) + this.daily[k] * gameDt / DAY_LENGTH;
  }
  dailyTotal() { return Object.values(this.daily).reduce((a, b) => a + b, 0); }
  todayTotal() { return Object.values(this.today).reduce((a, b) => a + b, 0); }
  // 0時の締め
  settle() {
    const lines = Object.entries(this.today).map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v !== 0);
    const total = lines.reduce((s, [, v]) => s + v, 0);
    this.budget += total; this.today = {};
    return { lines, total };
  }
}
