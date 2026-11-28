// 遊び心地に関わる数値はなるべくここに集める

export const TILE = 6;          // 1マスの大きさ（m）
export const GRID_N = 48;       // マスの数（縦横）
export const DAY_LENGTH = 240;  // ゲームの1日の長さ（秒）。お金の計算では「1日 = 1か月」とみなす

// お金は2つの財布に分ける
//  所持金：自分のお金。事件の謝礼や頼まれごとで稼ぎ、乗り物を買う
//  町の予算：道路や駅を建てるお金。税金などが毎日 0時にまとめて入る
export const START_CASH = 30000;
export const START_BUDGET = 2000000000;  // 20億円（小さな町の年間予算くらい）

// 乗り物。shop はその乗り物を売っている店
export const VEHICLES = {
  walk: { name: '徒歩',           price: 0,       maxSpeed: 5,  sprint: 8.5, accel: 14, brake: 20, grip: 20, radius: 0.45, turnRate: 2.4, grassSlow: 1,    cam: { dist: 6.5, height: 3.0 } },
  bike: { name: '自転車',         price: 28000,   shop: 'bikeshop', maxSpeed: 11, accel: 5,  brake: 12, grip: 14, radius: 0.6, wheelbase: 1.1, steerMax: 0.42, steerK: 90,  grassSlow: 0.65, cam: { dist: 8,  height: 3.4 } },
  moto: { name: 'バイク',         price: 320000,  shop: 'motoshop', maxSpeed: 24, accel: 9,  brake: 18, grip: 9,  radius: 0.8, wheelbase: 1.4, steerMax: 0.3,  steerK: 170, grassSlow: 0.5,  cam: { dist: 9,  height: 3.6 } },
  kei:  { name: '中古の軽自動車', price: 480000,  shop: 'dealer',   maxSpeed: 25, accel: 7,  brake: 18, grip: 7,  radius: 1.2, wheelbase: 2.3, steerMax: 0.5,  steerK: 160, grassSlow: 0.5,  cam: { dist: 10.5, height: 4.4 }, color: '#d9d0b0' },
  car:  { name: '新車のセダン',   price: 1800000, shop: 'dealer',   maxSpeed: 32, accel: 11, brake: 22, grip: 6.5, radius: 1.3, wheelbase: 2.6, steerMax: 0.5,  steerK: 210, grassSlow: 0.45, cam: { dist: 11.5, height: 4.6 }, color: '#3d7dd8' },
};
export const VEHICLE_ORDER = ['walk', 'bike', 'moto', 'kei', 'car'];
export const STEER_RAMP = 2.2;    // ハンドルを切る速さ（大きいほど急に曲がる）

// 建てるモードの道具（町の予算から払う）
export const TOOLS = [
  { id: 'road',       name: '道路',     cost: 800000,     hint: 'ドラッグで引く。川の上は橋になる（+3000万円）' },
  { id: 'rail',       name: '線路',     cost: 5000000,    hint: '地上の線路。道路と交わると踏切になる' },
  { id: 'elevated',   name: '高架',     cost: 40000000,   hint: '高い所を走る線路。地上の線路とつなぐと自動で坂になる' },
  { id: 'subway',     name: '地下鉄',   cost: 150000000,  hint: '地下の線路。建物の下も通せる。隣に駅を建てると地下鉄の入口になる' },
  { id: 'zone',       name: '住宅地',   cost: 500000,     hint: '塗った所の道路沿いに家が自然に建つ' },
  { id: 'station',    name: '駅',       cost: 500000000,  hint: '線路の隣に建てる。近くの家がマンションに育つ' },
  { id: 'power',      name: '発電所',   cost: 800000000,  hint: '周り10マスに電気が届く。夜が明るくなり、家が育つ（維持費 300万円/日）' },
  { id: 'restaurant', name: '食堂',     cost: 30000000,   hint: '道路沿い。近所の住人が食べに来る。食い逃げに注意' },
  { id: 'police',     name: '交番',     cost: 200000000,  hint: '近くに逃げてきた強盗を捕まえてくれる（維持費 150万円/日）' },
  { id: 'bus',        name: 'バス会社', cost: 400000000,  hint: '道路沿い。バスが2台、勝手に走り出す（維持費 200万円/日）' },
  { id: 'lab',        name: '研究所',   cost: 1000000000, hint: '何かを研究している。何が起きるかはお楽しみ（維持費 500万円/日）' },
  { id: 'hunter',     name: 'ハンター', cost: 0,          hint: '猟友会のハンターを置く。熊が近づくと撃つ（1人 30万円/日）' },
  { id: 'bulldoze',   name: '撤去',     cost: 100000,     hint: '建物・道路・線路・住宅地・ハンターを消す' },
];
export const BRIDGE_EXTRA = 30000000;
export const POWER_RADIUS = 10;   // マス
export const STATION_RADIUS = 6;  // マス

// 1日（= 1か月）あたりのお金
export const DAILY = {
  taxPerResident: 15000,
  restaurantPerCustomer: 4000,
  farePerRider: 3000,
  busEach: 500000,
  hunterWage: 300000,
  upkeep: { power: 3000000, police: 1500000, bus: 2000000, lab: 5000000, station: 500000 },
};

// 自分の財布に入るお金
export const REWARDS = { robber: 50000, dine: 12000, chicken: 100000, wallet: [5000, 15000], bearMeat: 30000 };
export const PENALTY = { river: 3000, bearHospital: 20000 };

export function yen(n) {
  const s = n < 0 ? '-' : ''; n = Math.abs(n);
  if (n >= 1e8) return `${s}${(n / 1e8).toFixed(n >= 1e10 ? 0 : 1)}億円`;
  if (n >= 1e4 && n % 1e4 === 0) return `${s}${(n / 1e4).toLocaleString('ja-JP')}万円`;
  if (n >= 1e6) return `${s}${Math.round(n / 1e4).toLocaleString('ja-JP')}万円`;
  return `${s}${Math.floor(n).toLocaleString('ja-JP')}円`;
}
