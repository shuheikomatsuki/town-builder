import * as THREE from '../three.js';
import { TILE } from '../config.js';
import { Mover } from '../world/traffic.js';
import { opposite } from '../world/grid.js';
import { makePerson, makeBear, makeChicken, animatePerson, mat } from '../models.js';

// ばかばかしい事件。だいたい 35〜60 秒に1回起きる
export class Events {
  constructor(ctx) {
    this.ctx = ctx; this.timer = 30; this.active = null; this.tiny = 0;
  }
  get g() { return this.ctx.grid; }
  obstacles() {
    const a = this.active; if (!a) return [];
    const list = [];
    if (a.runner) list.push({ x: a.mesh.position.x, z: a.mesh.position.z, y: 0, r: a.kind === 'chicken' ? 1.2 : 0.5, onHit: () => { this.caught('player'); return true; } });
    if (a.kind === 'bear') list.push({ x: a.mesh.position.x, z: a.mesh.position.z, y: 0, r: 1.4, onHit: p => this.bearHit(p) });
    return list;
  }
  pick() {
    const { buildings: B, economy } = this.ctx, night = this.ctx.dayNight.night;
    const opts = [];
    if (B.list.length >= 3) opts.push(['robber', night > 0.5 ? 3 : 1.5]);
    if (B.of('restaurant').length) opts.push(['dine', 2]);
    if (B.residents() >= 30) opts.push(['bear', 1]);
    if (B.of('lab').length) opts.push(['lab', 2]);
    const sum = opts.reduce((s, o) => s + o[1], 0); let r = Math.random() * sum;
    for (const [k, w] of opts) { if ((r -= w) <= 0) return k; }
    return null;
  }
  update(dt) {
    const { hud, player } = this.ctx;
    if (this.tiny > 0) { this.tiny -= dt; player.root.scale.setScalar(this.tiny > 0 ? 0.35 : 1); if (this.tiny <= 0) hud.toast('元の大きさに戻った'); }
    if (!this.active) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = 35 + Math.random() * 25; this.start(this.pick()); }
      return;
    }
    const a = this.active;
    a.time += dt;
    if (a.runner) this.updateRunner(a, dt);
    if (a.kind === 'bear') this.updateBear(a, dt);
    if (a.kind === 'smoke') { if (Math.random() < 0.6) this.ctx.effects.emit(a.at.clone().add(new THREE.Vector3(0, 5, 0)), { color: '#7dff6a', size: 4, life: 5, vel: new THREE.Vector3(0, 1.5, 0), spread: 4, opacity: 0.5 }); if (a.time > 25) this.end(); }
  }
  start(kind) {
    if (!kind) return;
    const { buildings: B, hud } = this.ctx;
    if (kind === 'robber') {
      const src = B.list.filter(b => b.type !== 'station')[Math.floor(Math.random() * B.list.length)] || B.list[0];
      this.spawnRunner('robber', src, { speed: 7.3, reward: 400, mesh: makePerson({ shirt: '#1d1d1f', pants: '#1d1d1f', hat: '#1d1d1f' }), title: '強盗だ！ 追いかけて捕まえろ' });
    } else if (kind === 'dine') {
      const src = B.of('restaurant')[Math.floor(Math.random() * B.of('restaurant').length)];
      this.spawnRunner('dine', src, { speed: 6.2, reward: 250, mesh: makePerson({ shirt: '#e9d66b', pants: '#4a4a4a' }), title: '食い逃げだ！ 捕まえて代金を払わせろ' });
    } else if (kind === 'bear') this.spawnBear();
    else if (kind === 'lab') {
      const lab = B.of('lab')[Math.floor(Math.random() * B.of('lab').length)];
      const c = this.g.center(lab.tile), at = new THREE.Vector3(c.x, 0, c.z);
      const r = Math.floor(Math.random() * 4);
      if (r === 0) { this.ctx.economy.addBuff('drink', 2, 30); hud.toast('研究所：謎の栄養ドリンクが完成！ 住人が元気に（30秒間 収入2倍）', 3500); }
      else if (r === 1) { this.active = { kind: 'smoke', at, time: 0 }; this.ctx.economy.addBuff('smoke', 0.8, 25); hud.banner('研究所：実験失敗！ 謎の緑の煙が出ている（収入ダウン）'); }
      else if (r === 2) this.spawnRunner('chicken', lab, { speed: 9.5, reward: 800, mesh: makeChicken(), title: '研究所から巨大ニワトリが逃げた！ 捕まえろ' });
      else { this.tiny = 30; hud.toast('研究所：縮小光線の実験に巻き込まれた！ 30秒間小さくなる', 3500); }
    }
  }
  spawnRunner(kind, src, { speed, reward, mesh, title }) {
    if (!src) return;
    const road = [0, 1, 2, 3].map(d => this.g.neighbor(src.tile, d)).find(n => n && n.road);
    if (!road) return;
    const m = new Mover(this.g, road, n => n.road);
    const player = this.ctx.player;
    m.choose = (t, dIn) => {
      const exits = m.dirs(t).filter(d => d !== dIn); if (!exits.length) return dIn;
      // プレイヤーから遠ざかる方を選びがち
      let best = exits[0], bestS = -Infinity;
      for (const d of exits) { const n = this.g.neighbor(t, d), c = this.g.center(n); const s = Math.hypot(c.x - player.pos.x, c.z - player.pos.z) + Math.random() * 14; if (s > bestS) { bestS = s; best = d; } }
      return best;
    };
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 4), mat('#ff3b30', { emissive: '#ff3b30', emissiveIntensity: 1 }));
    marker.rotation.x = Math.PI; marker.position.y = 3.2 / (kind === 'chicken' ? 2.6 : 1); mesh.add(marker);
    this.ctx.scene.add(mesh);
    this.active = { kind, runner: m, mesh, speed, reward, time: 0, limit: 50, title, phase: 0, marker };
    this.ctx.hud.toast(title, 2500);
  }
  updateRunner(a, dt) {
    const { player, hud, buildings: B } = this.ctx;
    const dist = Math.hypot(a.mesh.position.x - player.pos.x, a.mesh.position.z - player.pos.z);
    const spd = a.speed * (dist > 70 ? 0.6 : 1);
    a.runner.advance(spd * dt);
    if (!a.runner.alive) return this.end();
    a.mesh.position.set(a.runner.p.x + a.runner.p.tz * 2.4, this.g.groundY(a.runner.p.x, a.runner.p.z), a.runner.p.z - a.runner.p.tx * 2.4);
    a.mesh.rotation.y = Math.atan2(a.runner.p.tx, a.runner.p.tz);
    a.phase += spd * dt * 2.4; animatePerson(a.mesh, a.phase, 0.9);
    a.marker.rotation.y += dt * 3;
    const police = B.of('police').find(p => Math.max(Math.abs(p.tile.i - a.runner.tile.i), Math.abs(p.tile.j - a.runner.tile.j)) <= 7);
    if (police && a.time > 6 && a.kind !== 'chicken') return this.caught('police');
    hud.banner(`${a.title}　残り ${Math.ceil(a.limit - a.time)} 秒　距離 ${Math.round(dist)} m`);
    if (a.time > a.limit) {
      const loss = a.kind === 'chicken' ? 0 : a.reward / 2;
      this.ctx.economy.money -= loss;
      hud.toast(a.kind === 'chicken' ? '巨大ニワトリは山へ帰っていった' : `逃げられた…（-${loss}円）`);
      this.end();
    }
  }
  caught(by) {
    const a = this.active; if (!a || !a.runner) return;
    const reward = by === 'police' ? Math.round(a.reward / 2) : a.reward;
    this.ctx.economy.money += reward;
    const who = { robber: '強盗', dine: '食い逃げ犯', chicken: '巨大ニワトリ' }[a.kind];
    this.ctx.hud.toast(by === 'police' ? `おまわりさんが${who}を捕まえた！ +${reward}円` : `${who}を捕まえた！ +${reward}円`, 2500);
    this.ctx.effects.burst(a.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), { color: '#fff3c4', size: 1.2, life: 1 });
    this.end();
  }
  spawnBear() {
    const n = this.g.n;
    const edge = [[1, Math.floor(Math.random() * n)], [n - 2, Math.floor(Math.random() * n)], [Math.floor(Math.random() * n), 1], [Math.floor(Math.random() * n), n - 2]][Math.floor(Math.random() * 4)];
    const c = this.g.center(this.g.get(...edge));
    const mesh = makeBear(); mesh.position.set(c.x, 0, c.z); this.ctx.scene.add(mesh);
    const homes = this.ctx.buildings.list; const target = homes[Math.floor(Math.random() * homes.length)];
    const tc = this.g.center(target.tile);
    this.active = { kind: 'bear', mesh, time: 0, target: new THREE.Vector3(tc.x + 5, 0, tc.z + 5), exit: new THREE.Vector3(c.x, 0, c.z), phase: 0, hunter: null };
    this.ctx.economy.addBuff('panic', 0.7, 999);
    this.ctx.hud.toast('熊が出た！', 2000);
    this.bearBanner();
  }
  bearBanner() {
    this.ctx.hud.banner('熊が街に向かっている！ 住人がこわがって収入ダウン', [{ label: 'ハンターを雇う（400円）', onClick: () => this.hireHunter() }]);
  }
  hireHunter() {
    const a = this.active; if (!a || a.kind !== 'bear' || a.hunter) return;
    if (this.ctx.economy.money < 400) return this.ctx.hud.toast('お金が足りない');
    this.ctx.economy.money -= 400;
    const h = makePerson({ shirt: '#c96a1c', pants: '#4b5a3a', hat: '#c96a1c' });
    const p = this.ctx.player.pos; h.position.set(p.x + 3, 0, p.z + 3); this.ctx.scene.add(h);
    a.hunter = h; a.hPhase = 0;
    this.ctx.hud.banner('ハンターが熊に向かっている…');
  }
  bearHit(p) {
    if (p.vehicle === 'walk') p.launch(new THREE.Vector3(p.pos.x - this.active.mesh.position.x, 0, p.pos.z - this.active.mesh.position.z).setLength(10), 14, '熊に投げ飛ばされた！');
    else p.onMessage?.('熊にぶつかった！ 熊は無傷');
    return false;
  }
  updateBear(a, dt) {
    const m = a.mesh;
    const goal = a.time < 70 ? a.target : a.exit;
    const dx = goal.x - m.position.x, dz = goal.z - m.position.z, d = Math.hypot(dx, dz);
    if (d > 2) { m.position.x += dx / d * 3.6 * dt; m.position.z += dz / d * 3.6 * dt; m.rotation.y = Math.atan2(dx, dz); a.phase += dt * 7; }
    else if (a.time < 70) { a.target.set(goal.x + (Math.random() - 0.5) * 20, 0, goal.z + (Math.random() - 0.5) * 20); }
    else { this.ctx.hud.toast('熊は山へ帰っていった'); return this.end(); }
    animatePerson(m, a.phase, 0.5);
    if (a.hunter) {
      const h = a.hunter, hx = m.position.x - h.position.x, hz = m.position.z - h.position.z, hd = Math.hypot(hx, hz);
      h.rotation.y = Math.atan2(hx, hz); a.hPhase += dt * 14; animatePerson(h, a.hPhase, 0.8);
      if (hd > 3) { h.position.x += hx / hd * 9 * dt; h.position.z += hz / hd * 9 * dt; }
      else {
        this.ctx.effects.burst(m.position.clone().add(new THREE.Vector3(0, 1.5, 0)), { color: '#ffe9b0', size: 1.5, life: 1.2 });
        this.ctx.economy.addBuff('party', 1.5, 60);
        this.ctx.economy.money += 300;
        this.ctx.hud.toast('熊を仕留めた！ 熊鍋パーティーで住人大満足（1分間 収入1.5倍 / 熊肉 +300円）', 4000);
        return this.end();
      }
    }
  }
  end() {
    const a = this.active; if (!a) return;
    if (a.mesh) a.mesh.removeFromParent();
    if (a.hunter) a.hunter.removeFromParent();
    if (a.kind === 'bear') this.ctx.economy.removeBuff('panic');
    this.active = null;
    this.ctx.hud.banner(null);
  }
  // デバッグ用：すぐ事件を起こす
  force(kind) { this.end(); this.start(kind); }
}
