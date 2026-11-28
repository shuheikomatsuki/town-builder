import * as THREE from '../three.js';
import { TILE } from '../config.js';
import { DX, DZ } from './grid.js';
import { facade, signTex, stripeTex } from './textures.js';
import { mat, box, lampMat, glassMat, makeBike, makeMoto, makeCar } from '../models.js';
import { removeTree } from './terrain.js';

// 建物の種類。residents は住める人数、half は当たり判定の半分の幅
export const BTYPES = {
  house:      { name: '一軒家',         residents: 4,   half: 2.3 },
  apartment:  { name: 'マンション',     residents: 28,  half: 2.6 },
  tower:      { name: '高層マンション', residents: 110, half: 2.7 },
  station:    { name: '駅',             residents: 0,   half: 1.2 },
  power:      { name: '発電所',         residents: 0,   half: 2.8 },
  restaurant: { name: '食堂',           residents: 0,   half: 2.5 },
  police:     { name: '交番',           residents: 0,   half: 2.0 },
  bus:        { name: 'バス会社',       residents: 0,   half: 2.8 },
  lab:        { name: '研究所',         residents: 0,   half: 2.7 },
  bikeshop:   { name: '自転車屋',       residents: 0,   half: 2.3, shop: true },
  motoshop:   { name: 'バイク屋',       residents: 0,   half: 2.5, shop: true },
  dealer:     { name: '車屋',           residents: 0,   half: 2.7, shop: true },
};

// 夜に光る窓の材質は「電気あり」「電気なし」の2つを持ち、停電したら切り替える
const facadeMats = new Map();
function facadeMat(spec) {
  const key = JSON.stringify(spec);
  if (!facadeMats.has(key)) {
    const { map, emissiveMap } = facade(spec);
    const rough = spec.style === 'glass' ? 0.25 : 0.85, metal = spec.style === 'glass' ? 0.4 : 0;
    facadeMats.set(key, {
      on: new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: '#ffffff', emissiveIntensity: 0, roughness: rough, metalness: metal }),
      off: new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal }),
    });
  }
  return facadeMats.get(key);
}
export const allLitMats = () => [...facadeMats.values()].map(m => m.on);

function walls(w, h, d, spec, roofColor, x = 0, z = 0) {
  const fm = facadeMat(spec), roof = mat(roofColor);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [fm.on, fm.on, roof, roof, fm.on, fm.on]);
  m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true;
  m.userData.facade = fm;
  return m;
}
function sign(text, bg, w, h, x, y, z, fg) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: signTex(text, bg, fg), emissive: '#fff', emissiveMap: signTex(text, bg, fg), emissiveIntensity: 0.15 }));
  m.position.set(x, y, z); m.userData.sign = true;
  return m;
}

const WALLS = ['#efe6d2', '#f2d7c0', '#dfe7ee', '#ecdfe3', '#e4ead6', '#f7f1e3', '#d9d2c5'];
const ROOFS = ['#9c3b2a', '#3d5a80', '#56653a', '#6e4434', '#2f4858', '#7a7f86'];
const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, 0.5, 0);

const BUILDERS = {
  house(r) {
    const g = new THREE.Group();
    const w = 4.2 + r() * 0.6, d = 4.2 + r() * 0.6, h = 3.1 + r() * 0.5, seed = Math.floor(r() * 3);
    g.add(walls(w, h, d, { floors: 1, cols: 2, wall: WALLS[Math.floor(r() * WALLS.length)], seed }, '#555'));
    const roof = new THREE.Mesh(roofGeo, mat(ROOFS[Math.floor(r() * ROOFS.length)], { roughness: 0.7 }));
    roof.position.y = h; roof.scale.set(w * 1.18, 1.6 + r() * 0.8, d * 1.18); roof.castShadow = true; g.add(roof);
    g.add(box(1.0, 2.0, 0.08, mat('#5b3b26'), w * 0.2, 1.0, d / 2 + 0.04));
    g.add(box(TILE - 0.6, 0.6, 0.1, mat('#d8d2c4'), 0, 0.3, -TILE / 2 + 0.35));
    return g;
  },
  apartment(r) {
    const g = new THREE.Group(), floors = 4 + Math.floor(r() * 3), h = floors * 3;
    g.add(walls(5, h, 5, { floors, cols: 3, wall: WALLS[Math.floor(r() * WALLS.length)], style: 'balcony', seed: Math.floor(r() * 3) }, '#8d8a84'));
    g.add(box(5.2, 0.5, 5.2, mat('#a9a59c'), 0, h + 0.25, 0));
    g.add(box(1.6, 0.2, 1.2, mat('#7b7770'), 0, 2.6, 2.9));
    g.add(box(1.4, 1.6, 1.4, mat('#a9a59c'), 1.2, h + 0.8, -1.2));
    return g;
  },
  tower(r) {
    const g = new THREE.Group(), floors = 14 + Math.floor(r() * 10), h = floors * 3.2;
    const glass = ['#3a5670', '#2f4a5e', '#4b5f6e'][Math.floor(r() * 3)];
    g.add(walls(5.2, h, 5.2, { floors, cols: 4, wall: '#cfd4d8', glass, frame: '#b9c0c6', style: 'glass', lit: 0.55, seed: Math.floor(r() * 3) }, '#6c7176'));
    g.add(box(4.4, 2, 4.4, mat('#9aa1a7'), 0, h + 1, 0));
    const ant = box(0.12, 6, 0.12, mat('#ccc', { metalness: 0.7 }), 0, h + 5, 0); g.add(ant);
    const blink = box(0.3, 0.3, 0.3, lampMat('#ff3b30', 2), 0, h + 8, 0); blink.userData.blink = true; g.add(blink);
    return g;
  },
  station(r, ctx) {
    const g = new THREE.Group();
    const y = Math.max(0, ctx.railY);
    if (ctx.railY < -1.2) { // 地下鉄の入口
      g.add(box(3.2, 2.6, 2.6, mat('#d9d4c7'), 0, 1.3, 0));
      g.add(box(2.0, 2.0, 0.05, mat('#1d232b'), 0, 1.0, 1.31));
      g.add(sign('地下鉄', '#1f5fa8', 2.6, 0.8, 0, 3.0, 1.32));
      return g;
    }
    // ホーム（線路側 = ローカルの +z）
    g.add(box(TILE, y + 1.1, 2.0, mat('#c9c4b8'), 0, (y + 1.1) / 2, TILE / 2 - 1.75));
    g.add(box(TILE, 0.12, 0.3, mat('#f2c230'), 0, y + 1.16, TILE / 2 - 0.9));
    g.add(box(TILE - 0.4, 0.15, 2.6, mat('#7d838a', { metalness: 0.4 }), 0, y + 4.1, TILE / 2 - 1.6));
    for (const x of [-2.4, 2.4]) g.add(box(0.15, 3, 0.15, mat('#5d6268'), x, y + 2.6, TILE / 2 - 2.2));
    g.add(sign(ctx.name || '駅', '#2f6f5e', 2.6, 0.7, 0, y + 3.5, TILE / 2 - 2.18));
    g.add(walls(3.6, 3.0, 2.2, { floors: 1, cols: 2, wall: '#e7e1d3', seed: 2 }, '#6c4a3a', 0, -1.4));
    if (y > 1) g.add(box(1.2, y + 1, 1.6, mat('#bdb8ad'), -2.2, (y + 1) / 2, -0.2)); // 階段の塔
    return g;
  },
  power() {
    const g = new THREE.Group();
    g.add(walls(4.6, 5, 3.6, { floors: 2, cols: 3, wall: '#b8bcc0', glass: '#3a4450', seed: 4 }, '#6d7378', -0.2, 0.9));
    const stripe = new THREE.MeshStandardMaterial({ map: stripeTex('#d8d4cc', '#c2412d', 8) });
    for (const x of [-1.6, 1.4]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 14, 14), stripe); c.position.set(x, 7, -1.8); c.castShadow = true; g.add(c);
    }
    g.add(box(1.6, 2.2, 1.6, mat('#8e9399'), 1.8, 1.1, 1.8));
    g.userData.smoke = [new THREE.Vector3(-1.6, 14.2, -1.8), new THREE.Vector3(1.4, 14.2, -1.8)];
    return g;
  },
  restaurant() {
    const g = new THREE.Group();
    g.add(walls(5, 3.2, 4.4, { floors: 1, cols: 3, wall: '#f1e4c8', glass: '#5a4630', seed: 5, lit: 1 }, '#3b2a22', 0, -0.3));
    g.add(box(5.4, 0.25, 1.4, mat('#3b2a22'), 0, 3.0, 2.2));
    for (let k = -2; k <= 2; k++) g.add(box(0.85, 0.9, 0.04, mat(k % 2 ? '#2d4f86' : '#b8432f'), k * 0.95, 2.4, 1.96));
    const s = sign('食堂', '#b8432f', 2.6, 0.9, 0, 3.75, 1.95); g.add(s);
    g.add(box(0.5, 1.1, 0.5, lampMat('#ff9a3c', 1.2), 2.2, 0.55, 2.4));
    return g;
  },
  police() {
    const g = new THREE.Group();
    g.add(walls(4, 5.4, 4, { floors: 2, cols: 2, wall: '#f4f4f0', glass: '#2c3a4a', seed: 6 }, '#26364a'));
    g.add(box(4.2, 0.5, 4.2, mat('#26364a'), 0, 5.6, 0));
    g.add(sign('交番', '#26364a', 2.0, 0.7, 0, 4.2, 2.02));
    const lamp = box(0.4, 0.4, 0.4, lampMat('#ff2a2a', 2), 0, 6.1, 1.6); lamp.userData.blink = true; g.add(lamp);
    return g;
  },
  bus() {
    const g = new THREE.Group();
    g.add(walls(5.6, 4.2, 5, { floors: 1, cols: 3, wall: '#dfe5d8', seed: 7 }, '#4b6b46'));
    g.add(box(3.4, 3.0, 0.08, mat('#6d7378', { metalness: 0.5 }), 0, 1.5, 2.52));
    g.add(sign('バス', '#4fae5a', 2.2, 0.7, 0, 3.7, 2.55));
    return g;
  },
  lab() {
    const g = new THREE.Group();
    g.add(walls(5.2, 4, 4.6, { floors: 1, cols: 3, wall: '#f5f6f2', glass: '#2a3c3a', seed: 8 }, '#b9bdb8'));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#dfe4e6', { metalness: 0.5, roughness: 0.3 }));
    dome.position.set(-0.8, 4, -0.4); dome.castShadow = true; g.add(dome);
    const vent = box(0.6, 1.6, 0.6, lampMat('#6cff7a', 1.5), 1.6, 4.8, -1.2); vent.userData.pulse = true; g.add(vent);
    g.add(sign('研究所', '#2f4858', 2.6, 0.7, 0, 3.4, 2.32));
    return g;
  },
  bikeshop() {
    const g = new THREE.Group();
    g.add(walls(4.6, 3.4, 4.0, { floors: 1, cols: 3, wall: '#e9f0e6', glass: '#2b3d36', seed: 9, lit: 1 }, '#2a9d8f', 0, -0.6));
    g.add(box(4.8, 0.2, 1.4, mat('#2a9d8f'), 0, 3.0, 2.0));
    g.add(sign('自転車', '#2a9d8f', 2.4, 0.7, 0, 3.7, 1.42));
    for (const x of [-1.4, 0, 1.4]) { const b = makeBike(); b.userData.rider.visible = false; b.position.set(x, 0, 2.2); b.rotation.y = Math.PI / 2; g.add(b); }
    return g;
  },
  motoshop() {
    const g = new THREE.Group();
    g.add(walls(5.2, 3.8, 4.0, { floors: 1, cols: 3, wall: '#d9d9d9', glass: '#1f262d', seed: 10, lit: 1 }, '#c0392b', 0, -0.6));
    g.add(sign('バイク', '#c0392b', 2.4, 0.7, 0, 3.4, 1.42));
    for (const x of [-1.3, 1.3]) { const b = makeMoto(); b.userData.rider.visible = false; b.position.set(x, 0, 2.2); b.rotation.y = Math.PI / 2; g.add(b); }
    return g;
  },
  dealer() {
    const g = new THREE.Group();
    g.add(walls(5.6, 4.4, 3.4, { floors: 1, cols: 3, wall: '#eef1f4', glass: '#36536b', frame: '#c5ccd3', style: 'glass', seed: 11, lit: 1 }, '#4d5b68', 0, -1.2));
    g.add(sign('車屋', '#2f4858', 2.4, 0.7, 0, 3.8, 0.52));
    const c = makeCar('#3d7dd8'); c.scale.setScalar(0.75); c.position.set(-1.4, 0, 1.6); c.rotation.y = 0.9; g.add(c);
    const k = makeCar('#d9d0b0'); k.scale.setScalar(0.65); k.position.set(1.6, 0, 1.7); k.rotation.y = -0.9; g.add(k);
    return g;
  },
};

export class Buildings {
  constructor(scene, grid) {
    this.scene = scene; this.grid = grid; this.list = [];
    this.seed = 1234;
  }
  rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }
  // 扉を向ける方向（道路があればそちら）
  facing(t, type) {
    if (type === 'station') {
      const d = this.grid.railDirs(t)[0];
      return d ?? 0;
    }
    const roads = this.grid.roadDirs(t);
    return roads.length ? roads[0] : Math.floor(this.rnd() * 4);
  }
  place(t, type, opts = {}) {
    if (t.building) this.remove(t);
    removeTree(t);
    const d = this.facing(t, type);
    let railY = 0;
    if (type === 'station') { const n = this.grid.neighbor(t, d); railY = n && n.rail ? n.rail.y : 0; }
    const mesh = BUILDERS[type](() => this.rnd(), { railY, name: opts.name });
    const c = this.grid.center(t);
    mesh.position.set(c.x, 0, c.z);
    mesh.rotation.y = Math.atan2(DX[d], DZ[d]);
    this.scene.add(mesh);
    const b = { type, tile: t, mesh, dir: d, born: performance.now(), powered: true, ...opts };
    t.building = b; this.list.push(b);
    this.applyPower(b);
    this.grid.markDirty('buildings');
    return b;
  }
  remove(t) {
    const b = t.building; if (!b) return;
    b.mesh.removeFromParent();
    this.list.splice(this.list.indexOf(b), 1);
    t.building = null;
    this.grid.markDirty('buildings');
  }
  applyPower(b) {
    b.powered = b.tile.powered || b.type === 'power';
    b.mesh.traverse(o => {
      if (o.userData.facade) {
        const m = b.powered ? o.userData.facade.on : o.userData.facade.off;
        o.material = [m, m, o.material[2], o.material[3], m, m];
      }
    });
  }
  of(type) { return this.list.filter(b => b.type === type); }
  residents() { let s = 0; for (const b of this.list) s += BTYPES[b.type].residents * (b.powered ? 1 : 0.6); return Math.round(s); }
  // 点滅や煙などの小さな動き
  animate(time, night) {
    for (const b of this.list) {
      b.mesh.traverse(o => {
        if (o.userData.blink) o.visible = (Math.floor(time * 1.5) % 2 === 0) && (night > 0.2 || b.type === 'police');
        if (o.userData.pulse) o.material.emissiveIntensity = 1 + Math.sin(time * 3) * 0.8;
        if (o.userData.sign) o.material.emissiveIntensity = b.powered ? 0.15 + night * 0.9 : 0.05;
      });
    }
  }
}
