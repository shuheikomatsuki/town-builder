import * as THREE from '../three.js';
import { TILE, TOOLS, BRIDGE_EXTRA, yen } from '../config.js';
import { removeTree } from '../world/terrain.js';

// 建てるモード。マスをクリック・ドラッグして道路や建物を置く
const LINE_TOOLS = ['road', 'rail', 'elevated', 'subway', 'zone', 'bulldoze'];
const LAND_BUILDINGS = ['station', 'power', 'restaurant', 'police', 'bus', 'lab'];
const NEEDS_ROAD = ['restaurant', 'police', 'bus'];

export class BuildTool {
  constructor(ctx) {
    this.ctx = ctx; this.tool = 'road'; this.painting = false; this.last = null;
    const geo = new THREE.PlaneGeometry(TILE, TILE); geo.rotateX(-Math.PI / 2);
    this.cursor = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#2f8f4e', transparent: true, opacity: 0.45, depthWrite: false }));
    this.cursor.visible = false; this.cursor.renderOrder = 3; ctx.scene.add(this.cursor);
    this.zoneMat = new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.38, depthWrite: false });
    this.zoneGeo = geo; this.zoneMesh = null;
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const el = ctx.renderer.domElement;
    el.addEventListener('pointerdown', e => { if (!this.active || e.button !== 0) return; this.painting = true; this.last = null; this.at(e, true); });
    el.addEventListener('pointermove', e => { if (this.active) this.at(e, this.painting); });
    addEventListener('pointerup', () => { this.painting = false; this.last = null; });
  }
  setActive(on) { this.active = on; this.cursor.visible = on; if (this.zoneMesh) this.zoneMesh.visible = on; }
  setTool(id) { this.tool = id; }
  tileFromEvent(e) {
    const r = this.ctx.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.ctx.camera);
    const p = new THREE.Vector3(); if (!this.ray.ray.intersectPlane(this.plane, p)) return null;
    return this.ctx.grid.at(p.x, p.z);
  }
  at(e, apply) {
    const t = this.tileFromEvent(e); if (!t) return;
    const c = this.ctx.grid.center(t), check = this.check(t);
    this.cursor.position.set(c.x, (t.rail && t.rail.y > 0 ? t.rail.y : 0) + 0.15, c.z);
    this.cursor.material.color.set(check.ok ? '#2f8f4e' : '#e2572b');
    this.ctx.hud.hoverInfo?.(check.ok ? (check.cost ? yen(check.cost) : '') : check.reason);
    if (!apply) return;
    if (!LINE_TOOLS.includes(this.tool)) { if (this.last !== t) this.applyOne(t, true); this.last = t; this.painting = false; return; }
    // ドラッグで線を引く（前のマスとの間も埋める）
    const from = this.last || t; this.last = t;
    const di = Math.sign(t.i - from.i), dj = Math.sign(t.j - from.j);
    let i = from.i, j = from.j;
    for (let guard = 0; guard < 200; guard++) {
      this.applyOne(this.ctx.grid.get(i, j), from === t);
      if (i === t.i && j === t.j) break;
      if (i !== t.i) i += di; else j += dj;
    }
  }
  check(t, tool = this.tool) {
    const def = TOOLS.find(x => x.id === tool);
    const land = !t.road && !t.water && !t.building && !(t.rail && t.rail.kind !== 'subway');
    const no = reason => ({ ok: false, reason });
    let cost = def.cost;
    switch (tool) {
      case 'road':
        if (t.road) return no('もう道路がある');
        if (t.building) return no('建物がある');
        if (t.rail && t.rail.kind !== 'grade' && t.rail.kind !== 'subway' && t.rail.y < 3.5) return no('高架の坂の下は通れない');
        if (t.water) cost += BRIDGE_EXTRA;
        break;
      case 'rail': case 'elevated': case 'subway': {
        const kind = tool === 'rail' ? (t.water ? 'bridge' : 'grade') : tool;
        if (t.rail && t.rail.kind === kind) return no('もう線路がある');
        if (t.building && tool !== 'subway') return no('建物がある');
        break;
      }
      case 'zone': if (t.zone) return no('もう住宅地'); if (!land || t.building) return no('ここは塗れない'); break;
      case 'bulldoze': if (!t.building && !t.rail && !t.road && !t.zone && !t.hunter) return no('消すものがない'); break;
      case 'hunter': if (t.hunter) return no('もうハンターがいる'); if (t.water || t.building) return no('ここには置けない'); break;
      default:
        if (!land) return no('空き地に建てる');
        if (tool === 'station' && !this.ctx.grid.railDirs(t).length) return no('線路の隣に建てる');
        if (NEEDS_ROAD.includes(tool) && !this.ctx.grid.roadDirs(t).length) return no('道路の隣に建てる');
    }
    if (this.ctx.economy.budget < cost) return no('町の予算が足りない');
    return { ok: true, cost };
  }
  applyOne(t, loud) {
    if (!t) return;
    const res = this.check(t);
    if (!res.ok) { if (loud) this.ctx.hud.toast(res.reason, 1200); return; }
    const { grid, buildings, economy } = this.ctx;
    economy.budget -= res.cost;
    const tool = this.tool;
    if (!['subway', 'zone', 'bulldoze', 'hunter'].includes(tool)) removeTree(t);
    switch (tool) {
      case 'road': t.road = true; t.zone = false; grid.markDirty('road', 'zone'); break;
      case 'rail': case 'elevated': case 'subway':
        t.rail = { kind: tool === 'rail' ? (t.water ? 'bridge' : 'grade') : tool, y: 0 };
        if (tool !== 'subway') t.zone = false;
        grid.markDirty('rail', 'road', 'zone', 'stations'); break;
      case 'zone': t.zone = true; grid.markDirty('zone'); break;
      case 'hunter': this.ctx.events.addHunter(t); this.ctx.hud.toast('ハンターを配置した（1日 30万円）', 1500); break;
      case 'bulldoze':
        if (t.hunter) this.ctx.events.removeHunter(t);
        else if (t.building) buildings.remove(t);
        else if (t.rail) { t.rail = null; grid.markDirty('rail', 'road', 'stations'); }
        else if (t.road) { t.road = false; grid.markDirty('road'); }
        else { t.zone = false; grid.markDirty('zone'); }
        grid.markDirty('power'); break;
      default:
        t.zone = false;
        buildings.place(t, tool, tool === 'station' ? { name: stationName() } : {});
        grid.markDirty('zone', 'power');
        this.ctx.hud.toast(`${TOOLS.find(x => x.id === tool).name}を建てた`, 1200);
    }
  }
  rebuildZones() {
    if (this.zoneMesh) { this.zoneMesh.dispose(); this.zoneMesh.removeFromParent(); }
    const zs = this.ctx.grid.tiles.filter(t => t.zone && !t.building);
    const m = new THREE.InstancedMesh(this.zoneGeo, this.zoneMat, Math.max(1, zs.length)); m.count = zs.length;
    const o = new THREE.Object3D();
    zs.forEach((t, k) => { const c = this.ctx.grid.center(t); o.position.set(c.x, 0.09, c.z); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    m.visible = !!this.active; m.renderOrder = 2;
    this.zoneMesh = m; this.ctx.scene.add(m);
  }
}

const NAMES = ['みどり台', '川べり', 'くま谷', '新町', '中央', 'ひがし', '港', 'さくら坂', '研究所前', '大通り', '北口', 'たぬき沢'];
let nameIdx = 0;
export const stationName = () => NAMES[nameIdx++ % NAMES.length] + '駅';
