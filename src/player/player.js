import * as THREE from '../three.js';
import { VEHICLES, STEER_RAMP } from '../config.js';
import { BTYPES } from '../world/buildings.js';
import { makePerson, makeBike, makeMoto, makeCar, animatePerson } from '../models.js';

// プレイヤーと乗り物の動き。
// 自転車・バイク・車は「自転車モデル」（前輪の切れ角とホイールベースで曲がる）で動かし、
// 横方向のすべりをグリップで少しずつ消す。グリップを下げるとドリフトになる。
export class Player {
  constructor(scene, grid, input) {
    this.grid = grid; this.input = input;
    this.root = new THREE.Group(); scene.add(this.root);
    this.models = { walk: makePerson({ shirt: '#f4a259' }), bike: makeBike(), moto: makeMoto(), kei: makeCar(VEHICLES.kei.color), car: makeCar(VEHICLES.car.color) };
    this.models.kei.scale.set(0.92, 1.05, 0.88);
    for (const m of Object.values(this.models)) { m.visible = false; this.root.add(m); }
    this.owned = new Set(['walk']);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.heading = 0; this.y = 0; this.vy = 0; this.spin = 0; this.steer = 0; this.steerIn = 0;
    this.vf = 0; this.latAcc = 0; this.longAcc = 0; this.roll = 0; this.pitch = 0; this.walkPhase = 0;
    this.lastSafe = new THREE.Vector3(); this.safeTimer = 0; this.bumpCd = 0;
    this.light = new THREE.SpotLight('#fff1c8', 0, 60, 0.55, 0.5, 1.2);
    this.light.position.set(0, 1.2, 0.8); this.light.target.position.set(0, 0, 14);
    this.root.add(this.light, this.light.target);
    this.setVehicle('walk');
  }
  get T() { return VEHICLES[this.vehicle]; }
  setVehicle(v) {
    this.vehicle = v;
    for (const [k, m] of Object.entries(this.models)) m.visible = k === v;
  }
  placeAt(x, z, heading = 0) { this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.heading = heading; this.y = this.grid.groundY(x, z); this.vy = 0; this.spin = 0; this.lastSafe.copy(this.pos); }
  launch(dir, up, msg) { this.vel.copy(dir); this.vy = up; this.spin = 8; this.y += 0.1; this.onMessage?.(msg); }

  update(dt, obstacles, night) {
    const I = this.input, T = this.T;
    const fwd = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let vf = this.vel.dot(fwd), vl = this.vel.dot(left);
    const ground = this.grid.groundY(this.pos.x, this.pos.z);
    const airborne = this.y > ground + 0.05 || this.vy > 0;
    const tile = this.grid.at(this.pos.x, this.pos.z);
    const onGrass = tile && !tile.road;
    const throttle = I.down('KeyW', 'ArrowUp'), brake = I.down('KeyS', 'ArrowDown');
    // キーを押した瞬間に最大まで切らず、少しずつハンドルを切る（戻すときは速め）
    const steerRaw = (I.down('KeyA', 'ArrowLeft') ? 1 : 0) - (I.down('KeyD', 'ArrowRight') ? 1 : 0);
    const ramp = (steerRaw === 0 || Math.sign(steerRaw) !== Math.sign(this.steerIn) ? 2 : 1) * STEER_RAMP;
    this.steerIn += Math.sign(steerRaw - this.steerIn) * Math.min(Math.abs(steerRaw - this.steerIn), ramp * dt);
    const steerIn = this.steerIn;
    const prevVf = vf;
    let yawRate = 0;

    if (!airborne) {
      if (this.vehicle === 'walk') {
        const max = I.down('ShiftLeft', 'ShiftRight') ? T.sprint : T.maxSpeed;
        const target = throttle ? max : brake ? -T.maxSpeed * 0.6 : 0;
        vf += Math.sign(target - vf) * Math.min(Math.abs(target - vf), T.accel * dt);
        yawRate = steerIn * T.turnRate;
        vl *= Math.exp(-T.grip * dt);
      } else {
        const max = T.maxSpeed * (onGrass ? T.grassSlow : 1);
        if (throttle) vf += T.accel * Math.max(0, 1 - (vf / max) ** 2) * dt;
        if (brake) vf -= (vf > 0.3 ? T.brake : T.accel * 0.5) * dt;
        vf = Math.max(vf, -T.maxSpeed * 0.25);
        vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.25 + 0.0022 * vf * vf + (onGrass ? 1.2 : 0)) * dt);
        if (vf > max) vf += (max - vf) * Math.min(1, 2 * dt);
        const steerTarget = steerIn * T.steerMax / (1 + vf * vf / T.steerK);
        this.steer += (steerTarget - this.steer) * Math.min(1, 5 * dt);
        yawRate = vf * Math.tan(this.steer) / T.wheelbase;
        let grip = T.grip;
        if ((this.vehicle === 'car' || this.vehicle === 'kei') && I.down('Space')) { grip = 1.1; yawRate *= 1.5; vf *= Math.exp(-0.5 * dt); }
        vl *= Math.exp(-grip * dt);
      }
      this.vel.copy(fwd).multiplyScalar(vf).addScaledVector(left, vl);
      this.heading += yawRate * dt;
    } else {
      this.vy -= 30 * dt;
    }
    this.longAcc = (vf - prevVf) / Math.max(dt, 1e-3);
    this.latAcc = vf * yawRate;
    this.vf = vf;

    this.pos.addScaledVector(this.vel, dt);
    this.y += this.vy * dt;
    const g2 = this.grid.groundY(this.pos.x, this.pos.z);
    if (this.y <= g2 + 0.001 && this.vy <= 0) {
      if (this.vy < -12) this.onMessage?.('着地！');
      if (!airborne && g2 > this.y) this.y += (g2 - this.y) * Math.min(1, 12 * dt); else this.y = g2;
      if (this.y < g2) this.y = g2;
      this.vy = 0; this.spin = 0;
    }

    this.collide(obstacles);
    const n = this.grid.n * 3 - 2;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -n, n); this.pos.z = THREE.MathUtils.clamp(this.pos.z, -n, n);

    // 川に落ちる
    const t2 = this.grid.at(this.pos.x, this.pos.z);
    if (t2 && t2.water && !t2.road && this.y < 0.5) {
      this.onMessage?.('ドボン！ 川に落ちた（クリーニング代 -50円）');
      this.onSplash?.();
      this.placeAt(this.lastSafe.x, this.lastSafe.z, this.heading);
    }
    this.safeTimer -= dt;
    if (this.safeTimer < 0 && t2 && t2.road && !t2.water && !airborne) { this.lastSafe.copy(this.pos); this.safeTimer = 1; }
    this.bumpCd -= dt;
    this.draw(dt, night);
  }

  collide(obstacles) {
    const r = this.T.radius;
    const hit = (cx, cz, nxRaw, nzRaw, dist, label, soft) => {
      const nx = nxRaw / dist, nz = nzRaw / dist;
      this.pos.x = cx + nx * r; this.pos.z = cz + nz * r;
      const into = this.vel.x * nx + this.vel.z * nz;
      if (into < 0) {
        this.vel.x -= nx * into * (soft ? 1.1 : 1.45); this.vel.z -= nz * into * (soft ? 1.1 : 1.45);
        if (-into > 7 && this.bumpCd <= 0) { this.onMessage?.(label); this.bumpCd = 1; this.onBump?.(-into); }
      }
    };
    // 建物と木（近くのマスだけ調べる）
    const t = this.grid.at(this.pos.x, this.pos.z);
    if (t && this.y < 8) for (let j = t.j - 1; j <= t.j + 1; j++) for (let i = t.i - 1; i <= t.i + 1; i++) {
      const o = this.grid.get(i, j); if (!o) continue;
      const c = this.grid.center(o);
      let half = 0;
      if (o.building) half = BTYPES[o.building.type].half;
      else if (o.tree) {
        const tp = o.tree.position, dx = this.pos.x - tp.x, dz = this.pos.z - tp.z, d = Math.hypot(dx, dz);
        if (d < r + 0.35 && d > 1e-4) hit(tp.x + dx / d * 0.35, tp.z + dz / d * 0.35, dx, dz, d, 'ゴン！ 木にぶつかった');
        continue;
      }
      if (!half) continue;
      const cx = THREE.MathUtils.clamp(this.pos.x, c.x - half, c.x + half), cz = THREE.MathUtils.clamp(this.pos.z, c.z - half, c.z + half);
      let dx = this.pos.x - cx, dz = this.pos.z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 1e-4) { dx = this.pos.x - c.x; dz = this.pos.z - c.z; d = Math.hypot(dx, dz) || 1; }
      hit(cx, cz, dx, dz, d, `ドーン！ ${BTYPES[o.building.type].name}にぶつかった`);
    }
    // 動くもの（車・バス・熊など）
    for (const ob of obstacles) {
      if (Math.abs(ob.y - this.y) > 2) continue;
      const dx = this.pos.x - ob.x, dz = this.pos.z - ob.z, d = Math.hypot(dx, dz), rr = r + ob.r;
      if (d < rr && d > 1e-4) {
        if (ob.onHit && ob.onHit(this)) continue;
        this.pos.x = ob.x + dx / d * rr; this.pos.z = ob.z + dz / d * rr;
        const into = this.vel.x * dx / d + this.vel.z * dz / d;
        if (into < 0) { this.vel.x -= dx / d * into * 1.6; this.vel.z -= dz / d * into * 1.6; if (-into > 6 && this.bumpCd <= 0) { this.onMessage?.(ob.label || 'ガシャーン！'); this.bumpCd = 1; } }
      }
    }
  }

  draw(dt, night) {
    const m = this.models[this.vehicle], u = m.userData;
    this.root.position.set(this.pos.x, this.y, this.pos.z);
    this.root.rotation.set(0, this.heading, 0);
    if (this.spin) this.root.rotation.x = (performance.now() * 0.001 * this.spin) % (Math.PI * 2);
    if (this.vehicle === 'walk') {
      this.walkPhase += Math.abs(this.vf) * dt * 2.2;
      animatePerson(m, this.walkPhase, Math.min(Math.abs(this.vf) / 5, 1) * 0.7);
    } else if (u.lean) {
      const lean = THREE.MathUtils.clamp(Math.atan2(this.latAcc, 9.8), -0.75, 0.75);
      this.roll += (lean - this.roll) * Math.min(1, 8 * dt);
      u.lean.rotation.z = -this.roll;
      if (u.pedal) { this.walkPhase += this.vf * dt * 1.6; const l = u.rider.userData.legs; l[0].rotation.x = -0.9 + Math.sin(this.walkPhase) * 0.5; l[1].rotation.x = -0.9 - Math.sin(this.walkPhase) * 0.5; }
    } else if (u.body) {
      // 車体のロールとピッチ（ばねっぽく遅れて揺れる）
      const rollT = THREE.MathUtils.clamp(-this.latAcc * 0.012, -0.09, 0.09), pitchT = THREE.MathUtils.clamp(-this.longAcc * 0.008, -0.06, 0.06);
      this.roll += (rollT - this.roll) * Math.min(1, 5 * dt); this.pitch += (pitchT - this.pitch) * Math.min(1, 5 * dt);
      u.body.rotation.set(this.pitch, 0, this.roll);
      u.front.forEach(w => w.rotation.y = this.steer);
    }
    if (u.wheels) for (const w of u.wheels) w.children.forEach(c => c.rotation.x += this.vf * dt / u.wheelR);
    this.light.intensity = this.vehicle === 'walk' ? 0 : night * 400;
  }
}
