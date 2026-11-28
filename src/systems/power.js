import { POWER_RADIUS } from '../config.js';

// 発電所から POWER_RADIUS マス以内に電気が届く
export function computePower(grid, buildings) {
  const plants = buildings.of('power').map(b => b.tile);
  let changed = false;
  for (const t of grid.tiles) {
    const p = plants.some(s => Math.max(Math.abs(s.i - t.i), Math.abs(s.j - t.j)) <= POWER_RADIUS);
    if (p !== t.powered) { t.powered = p; changed = true; }
  }
  for (const b of buildings.list) buildings.applyPower(b);
  return changed;
}
