import { TILE } from '../config.js';
import { DX, DZ, opposite } from './grid.js';

// マスの中を「入ってきた辺 dIn」から「出ていく辺 dOut」へ進む道筋。
// 直進は直線、曲がるときは四分円、行き止まりは中心で折り返す。
export function pathLength(dIn, dOut) {
  if (dIn === dOut || opposite(dIn) === dOut) return TILE;
  return Math.PI / 2 * TILE / 2;
}
export function pathPos(cx, cz, dIn, dOut, t, out) {
  const h = TILE / 2;
  const ax = cx + DX[dIn] * h, az = cz + DZ[dIn] * h;
  const bx = cx + DX[dOut] * h, bz = cz + DZ[dOut] * h;
  if (dIn === dOut) {
    if (t < 0.5) { const s = t * 2; out.x = ax + (cx - ax) * s; out.z = az + (cz - az) * s; out.tx = -DX[dIn]; out.tz = -DZ[dIn]; }
    else { const s = (t - 0.5) * 2; out.x = cx + (bx - cx) * s; out.z = cz + (bz - cz) * s; out.tx = DX[dIn]; out.tz = DZ[dIn]; }
  } else if (opposite(dIn) === dOut) {
    out.x = ax + (bx - ax) * t; out.z = az + (bz - az) * t; out.tx = DX[dOut]; out.tz = DZ[dOut];
  } else {
    const kx = cx + (DX[dIn] + DX[dOut]) * h, kz = cz + (DZ[dIn] + DZ[dOut]) * h; // 曲がりの中心（マスの角）
    const a0 = Math.atan2(az - kz, ax - kx), a1 = Math.atan2(bz - kz, bx - kx);
    let da = a1 - a0; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
    const a = a0 + da * t;
    out.x = kx + h * Math.cos(a); out.z = kz + h * Math.sin(a);
    const s = Math.sign(da); out.tx = -Math.sin(a) * s; out.tz = Math.cos(a) * s;
  }
  return out;
}

// 線路の高さ。辺では隣のマスとの平均、中心ではそのマスの高さ
export function railEdgeY(grid, t, d) {
  const n = grid.neighbor(t, d);
  return n && n.rail ? (t.rail.y + n.rail.y) / 2 : t.rail.y;
}
export function railY(grid, t, dIn, dOut, u) {
  const a = railEdgeY(grid, t, dIn), b = railEdgeY(grid, t, dOut), c = t.rail.y;
  return u < 0.5 ? a + (c - a) * u * 2 : c + (b - c) * (u - 0.5) * 2;
}

// 進む方向の選び方（直進を少し好む）
export function chooseExit(dirs, dIn, preferStraight = 0.6) {
  const exits = dirs.filter(d => d !== dIn);
  if (!exits.length) return dIn; // 行き止まりは折り返し
  const straight = opposite(dIn);
  if (exits.includes(straight) && Math.random() < preferStraight) return straight;
  return exits[Math.floor(Math.random() * exits.length)];
}
