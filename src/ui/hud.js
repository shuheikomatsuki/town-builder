import { VEHICLES, VEHICLE_ORDER, TOOLS } from '../config.js';

const $ = id => document.getElementById(id);
const yen = n => `${Math.floor(n).toLocaleString('ja-JP')} 円`;

// 画面の文字やボタン
export class Hud {
  constructor() {
    this.toastEl = $('toast'); this.bannerEl = $('banner'); this.toastTimer = 0;
  }
  toast(msg, ms = 1800) {
    this.toastEl.textContent = msg; this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
  log(msg) {
    const li = document.createElement('li'); li.textContent = msg; $('log').prepend(li);
    while ($('log').children.length > 4) $('log').lastChild.remove();
    setTimeout(() => li.classList.add('old'), 6000);
  }
  banner(text, actions = []) {
    if (!text) { this.bannerEl.hidden = true; this.bannerKey = null; return; }
    const key = text + actions.map(a => a.label).join();
    if (key === this.bannerKey) return;
    this.bannerKey = key;
    this.bannerEl.hidden = false;
    this.bannerEl.replaceChildren(Object.assign(document.createElement('span'), { textContent: text }));
    for (const a of actions) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = a.label;
      b.addEventListener('click', e => { e.stopPropagation(); a.onClick(); });
      this.bannerEl.append(b);
    }
  }
  stats({ clock, money, rate, residents, vehicle, speed, powered, plants, timeScale }) {
    $('s-clock').textContent = clock + (timeScale > 1 ? `（×${timeScale}）` : '');
    $('s-money').textContent = yen(money);
    $('s-rate').textContent = `${rate >= 0 ? '+' : ''}${Math.round(rate * 60).toLocaleString('ja-JP')} 円/分`;
    $('s-rate').classList.toggle('neg', rate < 0);
    $('s-pop').textContent = `${residents.toLocaleString('ja-JP')} 人`;
    $('s-power').textContent = plants ? `発電所 ${plants}` : 'なし（夜は真っ暗）';
    $('s-veh').textContent = VEHICLES[vehicle].name;
    $('s-spd').textContent = `${Math.round(Math.abs(speed) * 3.6)} km/h`;
  }
  mode(name, build) { $('mode').textContent = name; $('mode').classList.toggle('build', build); $('toolbar').hidden = !build; $('help').hidden = build; }
  // 乗り物屋
  renderShop(player, residents, money, onPick) {
    const list = $('shop-list'); list.replaceChildren();
    for (const id of VEHICLE_ORDER) {
      const v = VEHICLES[id], owned = player.owned.has(id), locked = residents < v.need;
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'shop-item' + (player.vehicle === id ? ' current' : '');
      const status = owned ? (player.vehicle === id ? '乗っている' : '持っている（乗る）') : locked ? `住人 ${v.need} 人で発売` : `${yen(v.price)}で買う`;
      b.innerHTML = `<b>${VEHICLE_ORDER.indexOf(id) + 1}. ${v.name}</b><small>最高 ${Math.round(v.maxSpeed * 3.6)} km/h</small><span>${status}</span>`;
      b.disabled = !owned && (locked || money < v.price);
      b.addEventListener('click', () => onPick(id));
      list.append(b);
    }
  }
  toggleShop(open) { $('shop').hidden = !open; }
  renderTools(current, onPick) {
    const bar = $('tools'); bar.replaceChildren();
    for (const t of TOOLS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tool' + (t.id === current ? ' on' : '');
      b.innerHTML = `<b>${t.name}</b><small>${t.cost}円</small>`;
      b.title = t.hint;
      b.addEventListener('click', () => onPick(t.id));
      bar.append(b);
    }
    $('tool-hint').textContent = TOOLS.find(t => t.id === current).hint;
  }
}
