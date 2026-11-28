import * as THREE from './three.js';
import { VEHICLES, VEHICLE_ORDER, TILE, PENALTY } from './config.js';
import { Grid } from './world/grid.js';
import { generateRiver, createTerrain, plantTrees } from './world/terrain.js';
import { RoadView } from './world/roadView.js';
import { RailView } from './world/railView.js';
import { Buildings, BTYPES, allLitMats } from './world/buildings.js';
import { Traffic } from './world/traffic.js';
import { Pedestrians } from './world/pedestrians.js';
import { layoutInitialMap, populateInitialMap } from './world/initialMap.js';
import { Player } from './player/player.js';
import { computePower } from './systems/power.js';
import { Growth } from './systems/growth.js';
import { Economy } from './systems/economy.js';
import { DayNight } from './systems/daynight.js';
import { Effects } from './systems/effects.js';
import { Events } from './systems/events.js';
import { Input } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { BuildTool, stationName } from './ui/buildTool.js';

// ---------- 描画の準備 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 2000);

// ---------- 世界 ----------
const grid = new Grid();
generateRiver(grid);
layoutInitialMap(grid);
createTerrain(scene, grid);
const roadView = new RoadView(scene, grid), railView = new RailView(scene, grid);
railView.rebuild();
const buildings = new Buildings(scene, grid);
populateInitialMap(grid, buildings, stationName);
plantTrees(scene, grid);
const traffic = new Traffic(scene, grid);
const peds = new Pedestrians(scene, grid);
const dayNight = new DayNight(scene, renderer);
const effects = new Effects(scene);
const input = new Input();
const hud = new Hud();
const economy = new Economy(grid, buildings, traffic);
const player = new Player(scene, grid, input);
const ctx = { scene, camera, renderer, grid, buildings, traffic, peds, dayNight, effects, input, hud, economy, player };
const growth = new Growth(grid, buildings, (msg, kind) => kind === 'hint' ? hud.toast(msg, 3500) : hud.log(msg));
const events = new Events(ctx); ctx.events = events;
const build = new BuildTool(ctx);
const minimap = new Minimap(grid);
hud.hoverInfo = text => { document.getElementById('hover').textContent = text; };

// 映り込み用の環境（空の色を薄く反映）
{
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; void main(){ float h = normalize(p).y; gl_FragColor = vec4(mix(vec3(0.42,0.45,0.4), vec3(0.75,0.85,0.95), smoothstep(-0.2,0.6,h)), 1.); }' })));
  scene.environment = pm.fromScene(envScene, 0.02).texture;
}

const START_TILE = grid.get(18, 22);
const startPos = () => { const c = grid.center(START_TILE); return [c.x - 1.5, c.z]; };
player.placeAt(...startPos(), 0);
player.onMessage = m => hud.toast(m);
player.onSplash = () => { economy.cash -= PENALTY.river; hud.toast(`ドボン！ 川に落ちた（クリーニング代 -${PENALTY.river.toLocaleString('ja-JP')}円）`); effects.burst(player.pos.clone(), { color: '#e8f4ff', size: 1.4, life: 1 }); };

const state = { mode: 'drive', cam: 'chase', running: false, timeScale: 1, shop: null, day: 1, bigMap: false,
  buildTarget: new THREE.Vector3(), buildZoom: 90, buildYaw: 0, camYaw: 0 };

// ---------- 操作 ----------
function setMode(m) {
  state.mode = m;
  build.setActive(m === 'build');
  hud.mode(m === 'build' ? '建てるモード（B で戻る）' : '走るモード', m === 'build');
  if (m === 'build') { state.buildTarget.copy(player.pos); hud.renderTools(build.tool, pickTool); closeShop(); }
}
function pickTool(id) { build.setTool(id); hud.renderTools(id, pickTool); }
function openShop(b) { state.shop = b; renderShop(); hud.toggleShop(true); }
function closeShop() { state.shop = null; hud.toggleShop(false); }
function renderShop() { if (state.shop) hud.renderShop(state.shop.type, BTYPES[state.shop.type].name, player, economy.cash, pickVehicle); }
function pickVehicle(id) {
  const v = VEHICLES[id];
  if (!player.owned.has(id)) {
    if (economy.cash < v.price) return hud.toast('お金が足りない');
    economy.cash -= v.price; player.owned.add(id); hud.toast(`${v.name}を買った！`, 2200);
  }
  player.setVehicle(id); renderShop();
}
// E キーで話しかける・店に入る
function nearbyAction() {
  if (state.mode !== 'drive' || player.y > 1) return null;
  const p = peds.nearest(player.pos.clone().setY(0), 3.2);
  if (p && Math.abs(player.vf) < 3) return { label: `${p.name}に話しかける`, run: () => events.talk(p) };
  for (const b of buildings.list) {
    if (!BTYPES[b.type].shop) continue;
    const c = grid.center(b.tile), dx = [0, 1, 0, -1][b.dir], dz = [1, 0, -1, 0][b.dir];
    const fx = c.x + dx * (TILE / 2 + 0.5), fz = c.z + dz * (TILE / 2 + 0.5);
    if (Math.hypot(player.pos.x - fx, player.pos.z - fz) < 4.5 && Math.abs(player.vf) < 3) return { label: `${BTYPES[b.type].name}に入る`, run: () => openShop(b) };
  }
  return null;
}
input.onPress(code => {
  if (!state.running) return;
  if (code === 'KeyB') setMode(state.mode === 'build' ? 'drive' : 'build');
  if (code === 'KeyC') state.cam = state.cam === 'chase' ? 'top' : 'chase';
  if (code === 'KeyM') { state.bigMap = !state.bigMap; document.getElementById('bigmap').hidden = !state.bigMap; }
  if (code === 'KeyT') { state.timeScale = state.timeScale === 1 ? 4 : state.timeScale === 4 ? 12 : 1; hud.toast(`時間の速さ ×${state.timeScale}`, 1000); }
  if (code === 'KeyR') player.placeAt(...startPos(), 0);
  if (code === 'KeyE') { if (state.shop) closeShop(); else nearbyAction()?.run(); }
  if (code === 'Escape') { closeShop(); state.bigMap = false; document.getElementById('bigmap').hidden = true; }
  const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(code);
  if (n >= 0 && state.mode === 'drive') { const id = VEHICLE_ORDER[n]; player.owned.has(id) ? pickVehicle(id) : hud.toast(`${VEHICLES[id].name}は持っていない（お店で買う）`); }
});
document.getElementById('btn-build').addEventListener('click', () => setMode(state.mode === 'build' ? 'drive' : 'build'));
document.getElementById('btn-map').addEventListener('click', () => { state.bigMap = !state.bigMap; document.getElementById('bigmap').hidden = !state.bigMap; });
document.getElementById('shop-close').addEventListener('click', closeShop);
document.getElementById('bigmap').addEventListener('click', () => { state.bigMap = false; document.getElementById('bigmap').hidden = true; });
renderer.domElement.addEventListener('wheel', e => { if (state.mode === 'build') { state.buildZoom = THREE.MathUtils.clamp(state.buildZoom + e.deltaY * 0.08, 25, 220); e.preventDefault(); } }, { passive: false });

// ---------- カメラ ----------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const angleLerp = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
function updateCamera(dt) {
  const want = new THREE.Vector3(), look = new THREE.Vector3();
  if (state.mode === 'build') {
    if (input.down('KeyQ')) state.buildYaw += dt * 1.5;
    if (input.down('KeyE')) state.buildYaw -= dt * 1.5;
    const sp = (30 + state.buildZoom * 0.5) * dt, f = new THREE.Vector3(Math.sin(state.buildYaw), 0, Math.cos(state.buildYaw)), l = new THREE.Vector3(f.z, 0, -f.x);
    if (input.down('KeyW', 'ArrowUp')) state.buildTarget.addScaledVector(f, sp);
    if (input.down('KeyS', 'ArrowDown')) state.buildTarget.addScaledVector(f, -sp);
    if (input.down('KeyA', 'ArrowLeft')) state.buildTarget.addScaledVector(l, sp);
    if (input.down('KeyD', 'ArrowRight')) state.buildTarget.addScaledVector(l, -sp);
    look.copy(state.buildTarget);
    want.copy(look).addScaledVector(f, -state.buildZoom * 0.55).add(new THREE.Vector3(0, state.buildZoom, 0));
  } else if (state.cam === 'top') {
    look.set(player.pos.x, 0, player.pos.z);
    want.copy(look).add(new THREE.Vector3(0, 55, -30));
  } else {
    // カメラの向きは乗り物の向きに少し遅れてついていく（急に回らないように）
    const c = VEHICLES[player.vehicle].cam, s = player.root.scale.x;
    const velYaw = player.vel.lengthSq() > 9 && player.vf > 0 ? Math.atan2(player.vel.x, player.vel.z) : player.heading;
    state.camYaw = angleLerp(state.camYaw, angleLerp(player.heading, velYaw, 0.5), 1 - Math.exp(-2.2 * dt));
    const dir = new THREE.Vector3(Math.sin(state.camYaw), 0, Math.cos(state.camYaw));
    want.set(player.pos.x, player.y + c.height * s, player.pos.z).addScaledVector(dir, -c.dist * s);
    look.set(player.pos.x, player.y + 1.4 * s, player.pos.z).addScaledVector(dir, 6 * s);
  }
  const k = 1 - Math.exp(-(state.mode === 'build' ? 8 : 6) * dt);
  camPos.lerp(want, k); camLook.lerp(look, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
}

// ---------- マスが変わったときの作り直し ----------
function refreshDirty() {
  const d = grid.dirty; if (!d.size) return;
  if (d.has('buildings') || d.has('power')) { computePower(grid, buildings); d.add('road'); }
  if (d.has('rail')) railView.rebuild();
  if (d.has('road')) roadView.rebuild();
  if (d.has('zone') || d.has('buildings')) build.rebuildZones();
  minimap.drawBase();
  d.clear();
}

// ---------- 1コマぶん世界を進める（描画とは別。テストで早送りにも使う） ----------
let slowTimer = 0, elapsed = 0;
function simulate(dt) {
  elapsed += dt;
  refreshDirty();
  const prevT = dayNight.t;
  const night = dayNight.update(dt * state.timeScale, state.mode === 'build' ? state.buildTarget : player.pos, camera);
  if (dayNight.t < prevT) { // 0時をまたいだ
    hud.daySummary(state.day, economy.settle());
    state.day++;
  }
  if (state.mode === 'drive') {
    const obstacles = traffic.cars.map(c => ({ x: c.mesh.position.x, z: c.mesh.position.z, y: c.mesh.position.y, r: c.radius, label: c.kind === 'bus' ? 'バスにぶつかった！' : '車にぶつかった！' }));
    for (const tr of traffic.trains) for (const car of tr.cars) obstacles.push({ x: car.position.x, z: car.position.z, y: car.position.y, r: 2.2, onHit: p => { if (p.vy > 0) return true; p.launch(new THREE.Vector3(p.pos.x - car.position.x, 0, p.pos.z - car.position.z).setLength(14), 18, '電車にはねられた！'); return true; } });
    obstacles.push(...events.obstacles());
    player.update(dt, obstacles, night);
  }
  traffic.update(dt, player);
  peds.update(dt);
  growth.update(dt, state.timeScale);
  economy.update(dt * state.timeScale);
  events.update(dt);
  slowTimer -= dt;
  if (slowTimer <= 0) {
    slowTimer = 0.5;
    traffic.balance(buildings.residents(), buildings.of('bus'));
    traffic.balanceTrains(buildings.of('station').length);
    peds.balance(buildings.residents());
    for (const p of buildings.of('power')) if (p.mesh.userData.smoke) for (const s of p.mesh.userData.smoke) effects.emit(s.clone().applyEuler(p.mesh.rotation).add(p.mesh.position), { color: '#e6e6e6', size: 3, life: 6, vel: new THREE.Vector3(1.2, 2.2, 0.4) });
    const envI = 0.12 + 0.88 * dayNight.day;
    scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) m.envMapIntensity = envI; });
    if (state.shop) renderShop();
  }
  for (const m of allLitMats()) m.emissiveIntensity = night * 1.1;
  roadView.setNight(night);
  buildings.animate(elapsed, night);
  effects.update(dt);
  updateCamera(dt);
  renderer.toneMappingExposure = 1.0 + night * 0.1;
  return night;
}
function drawHud() {
  hud.stats({ day: state.day, clock: dayNight.clock(), cash: economy.cash, budget: economy.budget, today: economy.todayTotal(), residents: buildings.residents(), vehicle: player.vehicle, speed: player.vf, plants: buildings.of('power').length, timeScale: state.timeScale, injured: events.injured });
  const act = state.running && !state.shop ? nearbyAction() : null; hud.prompt(act && act.label);
  const data = { player, events, peds, buildings, focus: player.pos, zoomTiles: 26 };
  minimap.draw(document.getElementById('minimap'), data);
  if (state.bigMap) minimap.draw(document.getElementById('bigmap-canvas'), { ...data, focus: new THREE.Vector3(), zoomTiles: grid.n + 2 });
}

// ---------- ループ ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state.running) simulate(dt); else { refreshDirty(); dayNight.update(0, player.pos, camera); updateCamera(dt); }
  drawHud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
camPos.set(player.pos.x, 8, player.pos.z - 12); camLook.copy(player.pos);
grid.markDirty('road', 'rail', 'power', 'zone');
setMode('drive');
frame();

const startEl = document.getElementById('start');
function start() { startEl.hidden = true; state.running = true; clock.getDelta(); }
startEl.addEventListener('click', start);
startEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') start(); });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// テスト用：描画せずに seconds 秒ぶん世界を進める
function advance(seconds, step = 1 / 30) { for (let t = 0; t < seconds; t += step) simulate(step); drawHud(); }
window.__game = { ...ctx, state, growth, build, setMode, pickVehicle, advance, openShop };
