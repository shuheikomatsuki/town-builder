import * as THREE from '../three.js';
import { REWARDS, PENALTY } from '../config.js';
import { Mover } from '../world/traffic.js';
import { makePerson, makeBear, makeChicken, animatePerson, mat, box } from '../models.js';

// 事件と住人とのやりとり。
//  ・事件は「通報」で知らされる。犯人の場所はおおまかにしか分からず、住人に聞き込むと手がかりが出る
//  ・住人の頼みごと（落とした財布さがし）
//  ・熊は人を襲う。ハンターを置いておくと、近づいた熊を撃つ
const DIR8 = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
function dirName(from, to) {
  // +z を北、-x を東とする（ゲーム画面で北を上にしたとき東が右になる向き）
  const a = Math.atan2(-(to.x - from.x), to.z - from.z);
  return DIR8[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}
const SMALL_TALK = [
  '夜は真っ暗でこわいね。発電所ができればなあ',
  '駅の近くに住みたいんだよね',
  'この前、川に落ちた人がいたらしいよ',
  '研究所って、何を作ってるんだろう…',
  '最近、熊が出るってうわさだよ',
  '食堂の日替わり、なかなかうまいよ',
  '電車がもっと増えたら便利なのに',
  '車屋の新車、高すぎない？',
];

export class Events {
  constructor(ctx) {
    this.ctx = ctx; this.timer = 25; this.active = null; this.tiny = 0;
    this.hunters = []; this.quests = []; this.reveal = 0; this.lastSeen = null; this.injured = 0;
  }
  get g() { return this.ctx.grid; }
  get hud() { return this.ctx.hud; }
  pay(n, why) { this.ctx.economy.cash += n; if (why) this.hud.toast(`${why}　${n > 0 ? '+' : ''}${n.toLocaleString('ja-JP')}円`, 2600); }

  obstacles() {
    const a = this.active, list = [];
    if (a && a.runner) list.push({ x: a.mesh.position.x, z: a.mesh.position.z, y: 0, r: a.kind === 'chicken' ? 1.2 : 0.5, onHit: () => { this.caught('player'); return true; } });
    if (a && a.kind === 'bear' && !a.dead) list.push({ x: a.mesh.position.x, z: a.mesh.position.z, y: 0, r: 1.4, onHit: p => this.bearHit(p) });
    return list;
  }
  pick() {
    const { buildings: B, dayNight } = this.ctx, night = dayNight.night, opts = [];
    if (B.list.length >= 3) opts.push(['robber', night > 0.5 ? 3 : 1.5]);
    if (B.of('restaurant').length) opts.push(['dine', 2]);
    if (B.residents() >= 30) opts.push(['bear', 1.2]);
    if (B.of('lab').length) opts.push(['lab', 1.5]);
    const sum = opts.reduce((s, o) => s + o[1], 0); let r = Math.random() * sum;
    for (const [k, w] of opts) if ((r -= w) <= 0) return k;
    return null;
  }

  update(dt) {
    const { player, peds } = this.ctx;
    if (this.tiny > 0) { this.tiny -= dt; player.root.scale.setScalar(this.tiny > 0 ? 0.35 : 1); if (this.tiny <= 0) this.hud.toast('元の大きさに戻った'); }
    this.reveal -= dt;
    this.updateHunters(dt);
    this.updateQuests(dt);
    this.assignTalk();
    if (!this.active) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = 45 + Math.random() * 35; this.start(this.pick()); }
      return;
    }
    const a = this.active; a.time += dt;
    if (a.runner) this.updateRunner(a, dt);
    else if (a.kind === 'bear') this.updateBear(a, dt);
    else if (a.kind === 'smoke') { if (Math.random() < 0.6) this.ctx.effects.emit(a.at.clone().add(new THREE.Vector3(0, 5, 0)), { color: '#7dff6a', size: 4, life: 5, vel: new THREE.Vector3(0, 1.5, 0), spread: 4, opacity: 0.5 }); if (a.time > 25) this.end(); }
  }

  // ---------- 通報 ----------
  report(from, text) {
    const who = from || this.randomName();
    this.hud.log(`通報：${who}「${text}」`);
    this.hud.toast(`通報「${text}」`, 3000);
  }
  randomName() { const p = this.ctx.peds.list[Math.floor(Math.random() * this.ctx.peds.list.length)]; return p ? p.name : '近所の人'; }
  placeName(t) {
    let best = null, bd = Infinity;
    for (const s of this.ctx.buildings.of('station')) { const d = Math.hypot(s.tile.i - t.i, s.tile.j - t.j); if (d < bd) { bd = d; best = s; } }
    return best ? `${best.name}の近く` : '町の中';
  }

  start(kind) {
    if (!kind) return;
    const B = this.ctx.buildings;
    if (kind === 'robber') {
      const pool = B.list.filter(b => !['station', 'power'].includes(b.type));
      const src = pool[Math.floor(Math.random() * pool.length)];
      if (!src) return;
      const what = { restaurant: '食堂', bikeshop: '自転車屋', motoshop: 'バイク屋', dealer: '車屋', house: '家', apartment: 'マンション', tower: 'マンション' }[src.type] || '建物';
      this.spawnRunner('robber', src, { speed: 7.3, reward: REWARDS.robber, mesh: makePerson({ shirt: '#1d1d1f', pants: '#1d1d1f', hat: '#1d1d1f' }), who: '強盗', look: '黒い服の男' });
      this.report(null, `${this.placeName(src.tile)}の${what}に強盗が入った！`);
    } else if (kind === 'dine') {
      const rs = B.of('restaurant'), src = rs[Math.floor(Math.random() * rs.length)];
      this.spawnRunner('dine', src, { speed: 6.2, reward: REWARDS.dine, mesh: makePerson({ shirt: '#e9d66b', pants: '#4a4a4a' }), who: '食い逃げ犯', look: '黄色いシャツの人' });
      this.report('食堂の店主', 'うちで食い逃げです！ 捕まえてくれたらお礼します');
    } else if (kind === 'bear') this.spawnBear();
    else if (kind === 'lab') {
      const labs = B.of('lab'), lab = labs[Math.floor(Math.random() * labs.length)];
      const c = this.g.center(lab.tile), at = new THREE.Vector3(c.x, 0, c.z);
      const r = Math.floor(Math.random() * 4);
      if (r === 0) { this.ctx.economy.addBuff('drink', 1.5, 240); this.hud.toast('研究所：謎の栄養ドリンクが完成！ 住人が元気に（今日の税収 1.5倍）', 3500); }
      else if (r === 1) { this.active = { kind: 'smoke', at, time: 0 }; this.ctx.economy.addBuff('smoke', 0.8, 120); this.hud.banner('研究所：実験失敗！ 謎の緑の煙が出ている（税収ダウン）'); }
      else if (r === 2) { this.spawnRunner('chicken', lab, { speed: 9.5, reward: REWARDS.chicken, mesh: makeChicken(), who: '巨大ニワトリ', look: '大きな白い鳥' }); this.report('研究所の博士', '実験中のニワトリが巨大化して逃げた！ 捕まえたら謝礼を出す'); }
      else { this.tiny = 30; this.hud.toast('研究所：縮小光線の実験に巻き込まれた！ 30秒間小さくなる', 3500); }
    }
  }

  // ---------- 逃げる犯人 ----------
  spawnRunner(kind, src, { speed, reward, mesh, who, look }) {
    if (!src) return;
    const road = [0, 1, 2, 3].map(d => this.g.neighbor(src.tile, d)).find(n => n && n.road);
    if (!road) return;
    const m = new Mover(this.g, road, n => n.road), player = this.ctx.player;
    m.choose = (t, dIn) => {
      const exits = m.dirs(t).filter(d => d !== dIn); if (!exits.length) return dIn;
      let best = exits[0], bestS = -Infinity;
      for (const d of exits) { const c = this.g.center(this.g.neighbor(t, d)); const s = Math.hypot(c.x - player.pos.x, c.z - player.pos.z) + Math.random() * 18; if (s > bestS) { bestS = s; best = d; } }
      return best;
    };
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 4), mat('#ff3b30', { emissive: '#ff3b30', emissiveIntensity: 1 }));
    marker.rotation.x = Math.PI; marker.position.y = 3.2 / (kind === 'chicken' ? 2.6 : 1); marker.visible = false; mesh.add(marker);
    this.ctx.scene.add(mesh);
    const c = this.g.center(src.tile);
    this.lastSeen = new THREE.Vector3(c.x, 0, c.z);
    this.active = { kind, runner: m, mesh, speed, reward, time: 0, limit: 150, who, look, phase: 0, marker, src };
  }
  updateRunner(a, dt) {
    const { player, buildings: B } = this.ctx;
    const dist = Math.hypot(a.mesh.position.x - player.pos.x, a.mesh.position.z - player.pos.z);
    const chased = dist < 30;
    // 追われていないときは歩いて隠れ、近づかれると走って逃げる
    const spd = chased ? a.speed : a.kind === 'chicken' ? 3 : 1.8;
    a.runner.advance(spd * dt);
    if (!a.runner.alive) return this.end();
    a.mesh.position.set(a.runner.p.x + a.runner.p.tz * 2.4, this.g.groundY(a.runner.p.x, a.runner.p.z), a.runner.p.z - a.runner.p.tx * 2.4);
    a.mesh.rotation.y = Math.atan2(a.runner.p.tx, a.runner.p.tz);
    a.phase += spd * dt * 2.4; animatePerson(a.mesh, a.phase, chased ? 0.9 : 0.5);
    const seen = dist < 45 || this.reveal > 0;
    a.marker.visible = seen; a.marker.rotation.y += dt * 3;
    if (seen) this.lastSeen = a.mesh.position.clone();
    const police = B.of('police').find(p => Math.max(Math.abs(p.tile.i - a.runner.tile.i), Math.abs(p.tile.j - a.runner.tile.j)) <= 4);
    if (police && a.time > 10 && a.kind !== 'chicken') return this.caught('police');
    const left = Math.ceil(a.limit - a.time);
    this.hud.banner(seen
      ? `${a.who}を見つけた！ 追いかけて体当たりで捕まえろ（残り ${left} 秒・${Math.round(dist)} m）`
      : `${a.who}をさがせ（${a.look}）。地図の円のあたりにいるはず。住人に聞き込みもできる（残り ${left} 秒）`);
    if (a.time > a.limit) {
      this.hud.toast(a.kind === 'chicken' ? '巨大ニワトリは山へ帰っていった' : `${a.who}に逃げられた…`, 2500);
      this.end();
    }
  }
  caught(by) {
    const a = this.active; if (!a || !a.runner) return;
    this.ctx.effects.burst(a.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), { color: '#fff3c4', size: 1.2, life: 1 });
    if (by === 'police') this.hud.toast(`交番のおまわりさんが${a.who}を捕まえた（謝礼なし）`, 2600);
    else this.pay(a.reward, `${a.who}を捕まえた！ 謝礼`);
    this.end();
  }

  // ---------- 住人との会話 ----------
  assignTalk() {
    const peds = this.ctx.peds.list, a = this.active;
    const wantTips = a && (a.runner || a.kind === 'bear') ? 4 : 0;
    let tips = peds.filter(p => p.talk === 'tip').length;
    for (const p of peds) {
      if (p.talk === 'tip' && !wantTips) p.talk = null;
      if (p.talk) continue;
      if (tips < wantTips && Math.random() < 0.02) { p.talk = 'tip'; tips++; }
      else if (Math.random() < 0.0008 && !this.quests.length) p.talk = 'quest';
      else if (Math.random() < 0.0004) p.talk = 'chat';
    }
  }
  talk(p) {
    const a = this.active, me = p.mesh.position;
    p.stop = 4; p.mesh.rotation.y = Math.atan2(this.ctx.player.pos.x - me.x, this.ctx.player.pos.z - me.z);
    const q = this.quests.find(q => q.giver === p);
    if (q) {
      if (q.found) { this.pay(q.reward, `${p.name}「ありがとう！ これはお礼です」`); q.item.removeFromParent(); this.quests.splice(this.quests.indexOf(q), 1); p.waiting = false; p.talk = null; return; }
      return this.hud.say(p.name, `財布、${dirName(me, q.item.position)}のほうで落としたと思うんだ…`);
    }
    if (p.talk === 'tip' && a) {
      if (a.runner) {
        this.reveal = 10;
        this.hud.say(p.name, `${a.look}なら、さっき${dirName(me, a.mesh.position)}のほうへ${a.kind === 'chicken' ? '走っていったよ。でかかった…' : '逃げていったよ！'}`);
      } else if (a.kind === 'bear') {
        this.reveal = 10;
        this.hud.say(p.name, `熊を見たよ！ ${dirName(me, a.mesh.position)}のほうだった。近づかないほうがいいよ…`);
      }
      p.talk = null; return;
    }
    if (p.talk === 'quest') return this.startWalletQuest(p);
    this.hud.say(p.name, SMALL_TALK[Math.floor(Math.random() * SMALL_TALK.length)]);
    p.talk = null;
  }
  startWalletQuest(p) {
    const roads = this.g.tiles.filter(t => t.road && !t.water).filter(t => { const c = this.g.center(t); const d = Math.hypot(c.x - p.mesh.position.x, c.z - p.mesh.position.z); return d > 40 && d < 110; });
    if (!roads.length) { p.talk = null; return this.hud.say(p.name, 'いい天気だねえ'); }
    const t = roads[Math.floor(Math.random() * roads.length)], c = this.g.center(t);
    const item = box(0.5, 0.15, 0.35, mat('#8b4a2b', { emissive: '#ffcc66', emissiveIntensity: 0.4 }), c.x + 2.4, 0.1, c.z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ctx.peds.bubbleMat.map, color: '#fff', depthTest: false })); glow.scale.setScalar(0.6); glow.position.y = 1.2; item.add(glow);
    this.ctx.scene.add(item);
    const [lo, hi] = REWARDS.wallet;
    this.quests.push({ giver: p, item, found: false, reward: Math.round((lo + Math.random() * (hi - lo)) / 1000) * 1000 });
    p.waiting = true; p.talk = 'quest';
    this.hud.say(p.name, `財布を落としちゃって… ${dirName(p.mesh.position, item.position)}のほうだと思う。見つけてくれたらお礼するよ。ここで待ってるね`);
  }
  updateQuests(dt) {
    const pp = this.ctx.player.pos;
    for (const q of this.quests) {
      if (!q.giver.alive) { q.item.removeFromParent(); q.dead = true; continue; }
      if (!q.found && q.item.position.distanceTo(new THREE.Vector3(pp.x, 0.1, pp.z)) < 2) {
        q.found = true; q.item.visible = false; this.hud.toast(`財布を見つけた！ ${q.giver.name}に届けよう`, 2500);
      }
      q.item.rotation.y += dt * 2;
    }
    this.quests = this.quests.filter(q => !q.dead);
  }

  // ---------- 熊 ----------
  spawnBear() {
    const n = this.g.n;
    const edge = [[1, 8 + Math.floor(Math.random() * (n - 16))], [n - 2, 8 + Math.floor(Math.random() * (n - 16))], [8 + Math.floor(Math.random() * (n - 16)), 1], [8 + Math.floor(Math.random() * (n - 16)), n - 2]][Math.floor(Math.random() * 4)];
    const c = this.g.center(this.g.get(...edge));
    const mesh = makeBear(); mesh.position.set(c.x, 0, c.z); this.ctx.scene.add(mesh);
    this.active = { kind: 'bear', mesh, time: 0, hp: 5, state: 'roam', target: null, goal: new THREE.Vector3(0, 0, 0), exit: new THREE.Vector3(c.x, 0, c.z), phase: 0, cd: 0, stun: 0 };
    this.lastSeen = mesh.position.clone();
    this.ctx.economy.addBuff('panic', 0.7, 9999);
    this.report(null, `${dirName(new THREE.Vector3(), mesh.position)}の山から熊が下りてきた！`);
  }
  bearHit(p) {
    const a = this.active;
    if (p.vehicle === 'walk') {
      if (a.cd <= 0) {
        p.launch(new THREE.Vector3(p.pos.x - a.mesh.position.x, 0, p.pos.z - a.mesh.position.z).setLength(9), 12, '熊に襲われた！');
        this.pay(-PENALTY.bearHospital, '病院で手当て'); a.cd = 5; a.state = 'roam';
      }
    } else { p.vel.multiplyScalar(-0.3); a.stun = 2.5; p.onMessage?.('熊にぶつかった！ 熊がひるんだ'); }
    return true;
  }
  updateBear(a, dt) {
    const m = a.mesh, { player, peds } = this.ctx;
    a.cd -= dt; a.stun -= dt;
    if (a.dead) { a.deadTime = (a.deadTime || 0) + dt; if (a.deadTime > 20) this.end(); return; }
    if (a.time > 200 && a.state !== 'leave') { a.state = 'leave'; this.hud.log('熊は山へ帰っていった'); }
    // 一番近い獲物（28m 以内）を追いかける
    let prey = null, pd = 28;
    if (a.state !== 'leave' && a.cd <= 0) {
      const dP = m.position.distanceTo(new THREE.Vector3(player.pos.x, 0, player.pos.z));
      if (dP < pd && player.y < 2) { prey = { kind: 'player', pos: new THREE.Vector3(player.pos.x, 0, player.pos.z) }; pd = dP; }
      for (const p of peds.list) { if (!p.alive) continue; const d = m.position.distanceTo(p.mesh.position); if (d < pd) { pd = d; prey = { kind: 'ped', p, pos: p.mesh.position }; } }
      for (const h of this.hunters) { if (h.down > 0) continue; const d = m.position.distanceTo(h.mesh.position); if (d < Math.min(pd, 16)) { pd = d; prey = { kind: 'hunter', h, pos: h.mesh.position }; } }
    }
    let goal, speed;
    if (a.stun > 0) { speed = 0; goal = m.position; }
    else if (prey) { goal = prey.pos; speed = 7.2; a.state = 'chase'; }
    else if (a.state === 'leave') { goal = a.exit; speed = 4; }
    else { a.state = 'roam'; goal = a.goal; speed = 3.2; }
    const dx = goal.x - m.position.x, dz = goal.z - m.position.z, d = Math.hypot(dx, dz);
    if (speed > 0 && d > 0.5) { m.position.x += dx / d * speed * dt; m.position.z += dz / d * speed * dt; m.rotation.y = Math.atan2(dx, dz); a.phase += dt * speed * 1.6; }
    if (!prey && a.state === 'roam' && d < 3) { // 町の中をうろうろ
      const bs = this.ctx.buildings.list; const b = bs[Math.floor(Math.random() * bs.length)];
      if (b) { const c = this.g.center(b.tile); a.goal.set(c.x + (Math.random() - 0.5) * 10, 0, c.z + (Math.random() - 0.5) * 10); }
    }
    if (a.state === 'leave' && d < 3) return this.end();
    animatePerson(m, a.phase, speed > 0 ? 0.55 : 0);
    if (prey && d < 1.9) {
      if (prey.kind === 'ped') {
        prey.p.alive = false; this.injured++; a.cd = 6;
        this.ctx.effects.burst(prey.pos.clone().add(new THREE.Vector3(0, 1, 0)), { color: '#c9b8a0', size: 1.2, life: 1 });
        this.hud.log(`${prey.p.name}が熊に襲われて病院へ運ばれた`);
        this.hud.toast(`${prey.p.name}が熊に襲われた！`, 2200);
      } else if (prey.kind === 'hunter') {
        prey.h.down = 40; a.cd = 6; this.hud.log('ハンターが熊に襲われて倒れた');
      }
    }
    // 近くの住人は逃げる
    for (const p of peds.list) if (p.mesh.position.distanceTo(m.position) < 25) p.scared = 3;
    if (m.position.distanceTo(new THREE.Vector3(player.pos.x, 0, player.pos.z)) < 45 || this.reveal > 0) this.lastSeen = m.position.clone();
    this.hud.banner(this.hunters.length
      ? `熊が出ている！ ハンター ${this.hunters.filter(h => h.down <= 0).length} 人が警戒中（熊の体力 ${a.hp}）`
      : '熊が出ている！ 住人が襲われる前に、建てるモードでハンターを置こう');
  }
  bearShot() {
    const a = this.active; if (!a || a.kind !== 'bear' || a.dead) return;
    a.hp--; a.stun = 1.2;
    this.ctx.effects.burst(a.mesh.position.clone().add(new THREE.Vector3(0, 1.5, 0)), { color: '#a33', size: 0.8, life: 0.6 }, 6);
    if (a.hp <= 0) {
      a.dead = true; a.mesh.rotation.z = Math.PI / 2; a.mesh.position.y = 1;
      this.ctx.economy.removeBuff('panic');
      this.hud.banner(null);
      const near = a.mesh.position.distanceTo(new THREE.Vector3(this.ctx.player.pos.x, 0, this.ctx.player.pos.z)) < 30;
      this.hud.log('ハンターが熊を仕留めた');
      if (near) this.pay(REWARDS.bearMeat, '熊を仕留めた！ 熊肉のおすそ分けを売った');
      else this.hud.toast('ハンターが熊を仕留めた！', 2500);
    }
  }

  // ---------- ハンター ----------
  addHunter(tile) {
    const c = this.g.center(tile);
    const mesh = makePerson({ shirt: '#e86a1a', pants: '#4b5a3a', hat: '#e86a1a' });
    const gun = box(0.08, 0.08, 1.1, mat('#3b2a1e'), 0.2, 1.25, 0.45); mesh.add(gun);
    mesh.position.set(c.x + 1.5, 0, c.z + 1.5); this.ctx.scene.add(mesh);
    const h = { tile, mesh, home: mesh.position.clone(), aim: 0, reload: 0, down: 0, look: Math.random() * 6 };
    tile.hunter = h; this.hunters.push(h); this.ctx.economy.hunters = this.hunters.length;
  }
  removeHunter(tile) {
    const h = tile.hunter; if (!h) return;
    h.mesh.removeFromParent(); tile.hunter = null;
    this.hunters.splice(this.hunters.indexOf(h), 1); this.ctx.economy.hunters = this.hunters.length;
  }
  updateHunters(dt) {
    const a = this.active, bear = a && a.kind === 'bear' && !a.dead ? a.mesh : null;
    for (const h of this.hunters) {
      const m = h.mesh;
      if (h.down > 0) { h.down -= dt; m.rotation.z = Math.PI / 2; m.position.y = 0.3; continue; }
      m.rotation.z = 0; m.position.y = 0;
      h.reload -= dt;
      const d = bear ? m.position.distanceTo(bear.position) : Infinity;
      if (d < 38) {
        m.rotation.y = Math.atan2(bear.position.x - m.position.x, bear.position.z - m.position.z);
        m.userData.arms.forEach(x => x.rotation.x = -1.5);
        h.aim += dt;
        if (h.aim > 2.0 && h.reload <= 0) {
          h.reload = 2.5; h.aim = 0.8;
          this.tracer(m.position.clone().add(new THREE.Vector3(0, 1.3, 0)), bear.position.clone().add(new THREE.Vector3(0, 1.3, 0)));
          if (Math.random() < (d < 18 ? 0.55 : 0.25)) this.bearShot();
        }
      } else {
        h.aim = 0; h.look += dt * 0.4; m.rotation.y = h.look;
        m.userData.arms.forEach(x => x.rotation.x = -0.3);
      }
    }
  }
  tracer(from, to) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#fff2a8', transparent: true }));
    this.ctx.scene.add(line);
    this.ctx.effects.emit(from, { color: '#ffd27a', size: 0.8, life: 0.25, vel: new THREE.Vector3(), opacity: 1 });
    let life = 0.15; const tick = () => { life -= 0.016; line.material.opacity = life / 0.15; if (life > 0) requestAnimationFrame(tick); else { line.removeFromParent(); geo.dispose(); } };
    tick();
  }

  end() {
    const a = this.active; if (!a) return;
    if (a.mesh) a.mesh.removeFromParent();
    if (a.kind === 'bear') this.ctx.economy.removeBuff('panic');
    this.active = null; this.lastSeen = null;
    this.hud.banner(null);
  }
  force(kind) { this.end(); this.start(kind); }
}
