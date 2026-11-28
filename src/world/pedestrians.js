import * as THREE from '../three.js';
import { Mover } from './traffic.js';
import { makePerson, animatePerson } from '../models.js';

// 歩道を歩く住人。話しかけると、うわさ話や頼みごとをしてくれる
const NAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '松本', '井上', '木村', '林', '清水', '森', '池田', '橋本'];
const SHIRTS = ['#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#6d597a', '#b56576', '#457b9d', '#e9c46a', '#264653', '#c9ada7'];
const PANTS = ['#33475b', '#2b2d42', '#5c5c5c', '#6b4f3a', '#1d3557'];

function bubbleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(32, 30, 26, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1f2a33'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#1f2a33'; g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 32, 32);
  return new THREE.CanvasTexture(c);
}

export class Pedestrians {
  constructor(scene, grid) {
    this.scene = scene; this.grid = grid; this.list = [];
    this.bubbleMat = new THREE.SpriteMaterial({ map: bubbleTex(), depthTest: false });
  }
  balance(residents) {
    const want = Math.min(30, 6 + Math.floor(residents / 12));
    this.list = this.list.filter(p => { if (p.alive) return true; p.mesh.removeFromParent(); return false; });
    if (this.list.length < want) this.spawn();
  }
  spawn() {
    const roads = this.grid.tiles.filter(t => t.road && !t.water && this.grid.roadDirs(t).length);
    if (!roads.length) return;
    const m = new Mover(this.grid, roads[Math.floor(Math.random() * roads.length)], n => n.road);
    m.t = Math.random();
    m.name = NAMES[Math.floor(Math.random() * NAMES.length)] + 'さん';
    m.mesh = makePerson({ shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], pants: PANTS[Math.floor(Math.random() * PANTS.length)], hat: Math.random() < 0.2 ? '#7a5c3e' : null, scale: 0.9 + Math.random() * 0.15 });
    m.side = Math.random() < 0.5 ? 1 : -1; m.speed = 1.1 + Math.random() * 0.5; m.phase = Math.random() * 6;
    m.bubble = new THREE.Sprite(this.bubbleMat); m.bubble.scale.setScalar(0.7); m.bubble.position.y = 2.3; m.bubble.visible = false; m.mesh.add(m.bubble);
    m.talk = null; m.stop = 0; m.scared = 0;
    this.scene.add(m.mesh); this.list.push(m);
    return m;
  }
  update(dt) {
    for (const p of this.list) {
      if (!p.alive) continue;
      p.stop -= dt;
      const run = p.scared > 0; p.scared -= dt;
      const spd = p.stop > 0 || p.waiting ? 0 : p.speed * (run ? 3.2 : 1);
      p.advance(spd * dt);
      if (!p.alive) continue;
      const off = 2.35 * p.side;
      p.mesh.position.set(p.p.x + p.p.tz * off, this.grid.groundY(p.p.x, p.p.z), p.p.z - p.p.tx * off);
      if (spd > 0) p.mesh.rotation.y = Math.atan2(p.p.tx, p.p.tz);
      p.phase += spd * dt * 3.2;
      animatePerson(p.mesh, p.phase, spd > 0 ? Math.min(0.9, 0.35 + spd * 0.12) : 0);
      p.bubble.visible = !!p.talk;
    }
  }
  nearest(pos, r) {
    let best = null, bd = r;
    for (const p of this.list) { if (!p.alive) continue; const d = p.mesh.position.distanceTo(pos); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  remove(p) { p.alive = false; }
}
