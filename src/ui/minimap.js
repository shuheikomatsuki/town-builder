import { TILE } from '../config.js';

// 地図。地形・道路・線路は変わったときだけ描き直し、人や事件は毎フレーム重ねる
const COLORS = {
  grass: '#7da35a', water: '#3f86b0', road: '#f4f1e8', zone: '#c9d98c',
  grade: '#5a5f66', elevated: '#e2872b', subway: '#3a6fd1', bridge: '#5a5f66',
  house: '#c98a6b', apartment: '#a86d55', tower: '#7d4c3a', station: '#2f6f5e', power: '#666', shop: '#d33f2c', other: '#4b5a6a',
};

export class Minimap {
  constructor(grid, canvas, bigCanvas) {
    this.grid = grid; this.canvas = canvas; this.big = bigCanvas;
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = grid.n * 8;
  }
  drawBase() {
    const g = this.base.getContext('2d'), n = this.grid.n, s = 8;
    g.fillStyle = COLORS.grass; g.fillRect(0, 0, n * s, n * s);
    for (const t of this.grid.tiles) {
      const x = (n - 1 - t.i) * s, y = (n - 1 - t.j) * s; // 上が北（+z）、ゲーム画面と同じく +x は左
      if (t.water) { g.fillStyle = COLORS.water; g.fillRect(x, y, s, s); }
      if (t.zone && !t.building) { g.fillStyle = COLORS.zone; g.fillRect(x, y, s, s); }
      if (t.road) { g.fillStyle = COLORS.road; g.fillRect(x, y, s, s); }
      if (t.rail) {
        g.fillStyle = COLORS[t.rail.kind];
        const dirs = this.grid.railDirs(t);
        g.fillRect(x + 3, y + 3, 2, 2);
        for (const d of dirs) {
          if (d === 0) g.fillRect(x + 3, y, 2, 4); if (d === 2) g.fillRect(x + 3, y + 4, 2, 4);
          if (d === 1) g.fillRect(x, y + 3, 4, 2); if (d === 3) g.fillRect(x + 4, y + 3, 4, 2);
        }
      }
      if (t.building) {
        const ty = t.building.type;
        g.fillStyle = COLORS[ty] || (['bikeshop', 'motoshop', 'dealer'].includes(ty) ? COLORS.shop : COLORS.other);
        g.fillRect(x + 1, y + 1, s - 2, s - 2);
      }
    }
  }
  draw(canvas, { player, events, peds, buildings, focus, zoomTiles }) {
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, n = this.grid.n;
    const ppt = W / zoomTiles;                       // 1マスの画面上の大きさ
    const toTile = (x, z) => [n - (x / TILE + n / 2), n - (z / TILE + n / 2)];
    const [fx, fy] = toTile(focus.x, focus.z);
    const ox = W / 2 - fx * ppt, oy = H / 2 - fy * ppt;
    const P = (x, z) => { const [tx, ty] = toTile(x, z); return [ox + tx * ppt, oy + ty * ppt]; };
    g.fillStyle = '#5e7f45'; g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.base, ox, oy, n * ppt, n * ppt);
    // 店の名前
    g.font = `700 ${Math.max(10, ppt * 1.1)}px "Zen Maru Gothic", sans-serif`; g.textAlign = 'center';
    for (const b of buildings.list) {
      const label = { bikeshop: '自転車屋', motoshop: 'バイク屋', dealer: '車屋', station: b.name, restaurant: '食堂', police: '交番', lab: '研究所', power: '発電所', bus: 'バス' }[b.type];
      if (!label || (zoomTiles > 30 && b.type !== 'station' && !['bikeshop', 'motoshop', 'dealer'].includes(b.type))) continue;
      const c = this.grid.center(b.tile), [x, y] = P(c.x, c.z);
      g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.strokeText(label, x, y - ppt * 0.7);
      g.fillStyle = '#1f2a33'; g.fillText(label, x, y - ppt * 0.7);
    }
    // 住人（! がある人は黄色）
    for (const p of peds.list) { if (!p.alive) continue; const [x, y] = P(p.mesh.position.x, p.mesh.position.z); g.fillStyle = p.talk ? '#ffd23f' : 'rgba(255,255,255,0.6)'; g.fillRect(x - 2, y - 2, p.talk ? 5 : 3, p.talk ? 5 : 3); }
    for (const q of events.quests) if (!q.found) { const [x, y] = P(q.item.position.x, q.item.position.z); g.strokeStyle = '#ffd23f'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, ppt * 2.5, 0, Math.PI * 2); g.stroke(); }
    for (const h of events.hunters) { const [x, y] = P(h.mesh.position.x, h.mesh.position.z); g.fillStyle = '#e86a1a'; g.fillRect(x - 3, y - 3, 6, 6); }
    // 事件：見えていればその場所、見えていなければだいたいの円
    const a = events.active;
    if (a && (a.runner || a.kind === 'bear') && events.lastSeen) {
      const [x, y] = P(events.lastSeen.x, events.lastSeen.z);
      const visible = a.runner ? a.marker.visible : (events.reveal > 0 || a.mesh.position.distanceTo(player.pos) < 45);
      if (visible) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); }
      else { g.fillStyle = 'rgba(255,59,48,0.18)'; g.strokeStyle = '#ff3b30'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, ppt * 7, 0, Math.PI * 2); g.fill(); g.stroke(); }
    }
    // 自分（三角）
    const [px, py] = P(player.pos.x, player.pos.z);
    g.save(); g.translate(px, py); g.rotate(-player.heading); // heading 0 = 北（上）
    g.fillStyle = '#1e6bff'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}
