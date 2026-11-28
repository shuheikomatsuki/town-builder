// 遊び心地に関わる数値はなるべくここに集める

export const TILE = 6;          // 1マスの大きさ（m）
export const GRID_N = 48;       // マスの数（縦横）
export const DAY_LENGTH = 240;  // 1日の長さ（秒）
export const START_MONEY = 6000;

// 乗り物。need は「その乗り物が売り出される住人数」
export const VEHICLES = {
  walk: { name: '徒歩',   price: 0,    need: 0,   maxSpeed: 5,  sprint: 8.5, accel: 14, brake: 20, grip: 20, radius: 0.45, turnRate: 3.2, grassSlow: 1,    cam: { dist: 4.5, height: 2.2 } },
  bike: { name: '自転車', price: 300,  need: 0,   maxSpeed: 11, accel: 5,  brake: 12, grip: 14, radius: 0.6, wheelbase: 1.1, steerMax: 0.6,  steerK: 60,  grassSlow: 0.65, cam: { dist: 5.5, height: 2.6 } },
  moto: { name: 'バイク', price: 1500, need: 40,  maxSpeed: 24, accel: 10, brake: 18, grip: 9,  radius: 0.8, wheelbase: 1.4, steerMax: 0.45, steerK: 100, grassSlow: 0.5,  cam: { dist: 6.5, height: 2.8 } },
  car:  { name: '車',     price: 4000, need: 120, maxSpeed: 32, accel: 11, brake: 22, grip: 6.5, radius: 1.3, wheelbase: 2.6, steerMax: 0.55, steerK: 150, grassSlow: 0.45, cam: { dist: 9, height: 3.8 } },
};
export const VEHICLE_ORDER = ['walk', 'bike', 'moto', 'car'];

// 建てるモードの道具
export const TOOLS = [
  { id: 'road',       name: '道路',     cost: 30,   hint: 'ドラッグで引く。川の上は橋になる（+120円）' },
  { id: 'rail',       name: '線路',     cost: 50,   hint: '地上の線路。道路と交わると踏切になる' },
  { id: 'elevated',   name: '高架',     cost: 150,  hint: '高い所を走る線路。地上の線路とつなぐと自動で坂になる' },
  { id: 'subway',     name: '地下鉄',   cost: 250,  hint: '地下の線路。建物の下も通せる。駅は入口として建つ' },
  { id: 'zone',       name: '住宅地',   cost: 10,   hint: '塗った所の道路沿いに家が自然に建つ' },
  { id: 'station',    name: '駅',       cost: 600,  hint: '線路の隣に建てる。近くの家がマンションに育つ' },
  { id: 'power',      name: '発電所',   cost: 1500, hint: '周り10マスに電気が届く。夜が明るくなり、家が育つ' },
  { id: 'restaurant', name: '食堂',     cost: 800,  hint: '道路沿い。近所の住人が食べに来る。食い逃げに注意' },
  { id: 'police',     name: '交番',     cost: 900,  hint: '近くの強盗や食い逃げを捕まえてくれる' },
  { id: 'bus',        name: 'バス会社', cost: 1200, hint: '道路沿い。バスが2台、勝手に走り出す' },
  { id: 'lab',        name: '研究所',   cost: 1500, hint: '何かを研究している。何が起きるかはお楽しみ' },
  { id: 'bulldoze',   name: '撤去',     cost: 10,   hint: '建物・道路・線路・住宅地を消す' },
];
export const BRIDGE_EXTRA = 120;
export const POWER_RADIUS = 10;   // マス
export const STATION_RADIUS = 6;  // マス
