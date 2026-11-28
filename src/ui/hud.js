import { VEHICLES, VEHICLE_ORDER, TOOLS, yen } from '../config.js';

const $ = id => document.getElementById(id);

// 画面の文字やボタン
export class Hud {
  constructor() {
    this.toastEl = $('toast'); this.bannerEl = $('banner'); this.toastTimer = 0; this.sayTimer = 0; this.dayTimer = 0;
  }
  toast(msg, ms = 1800) {
    this.toastEl.textContent = msg; this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
  log(msg) {
    const li = document.createElement('li'); li.textContent = msg; $('log').prepend(li);
    while ($('log').children.length > 5) $('log').lastChild.remove();
    setTimeout(() => li.classList.add('old'), 9000);
  }
  // 住人のせりふ
  say(name, text) {
    $('say-name').textContent = name; $('say-text').textContent = text; $('say').hidden = false;
    clearTimeout(this.sayTimer); this.sayTimer = setTimeout(() => { $('say').hidden = true; }, Math.max(3500, text.length * 140));
  }
  prompt(text) { const el = $('prompt'); if (!text) { el.hidden = true; return; } el.hidden = false; if (el.dataset.t !== text) { el.dataset.t = text; el.innerHTML = `<kbd>E</kbd> ${text}`; } }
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
  stats({ day, clock, cash, budget, today, residents, vehicle, speed, plants, timeScale, injured }) {
    $('s-clock').textContent = `${day}日目 ${clock}` + (timeScale > 1 ? `（×${timeScale}）` : '');
    $('s-cash').textContent = yen(cash);
    $('s-budget').textContent = yen(budget);
    $('s-today').textContent = `${today >= 0 ? '+' : ''}${yen(today)}`;
    $('s-today').classList.toggle('neg', today < 0);
    $('s-pop').textContent = `${residents.toLocaleString('ja-JP')} 人` + (injured ? `（けが ${injured}）` : '');
    $('s-power').textContent = plants ? `発電所 ${plants}` : 'なし（夜は真っ暗）';
    $('s-veh').textContent = VEHICLES[vehicle].name;
    $('s-spd').textContent = `${Math.round(Math.abs(speed) * 3.6)} km/h`;
  }
  mode(name, build) { $('mode').textContent = name; $('mode').classList.toggle('build', build); $('toolbar').hidden = !build; $('help').hidden = build; }
  // 0時の締め
  daySummary(day, { lines, total }) {
    const el = $('daycard');
    el.querySelector('h3').textContent = `${day}日目の町の収支（1か月ぶん）`;
    const dl = el.querySelector('dl'); dl.replaceChildren();
    for (const [k, v] of lines) { dl.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: `${v >= 0 ? '+' : ''}${yen(v)}`, className: v < 0 ? 'neg' : '' })); }
    dl.append(Object.assign(document.createElement('dt'), { textContent: '合計', className: 'sum' }), Object.assign(document.createElement('dd'), { textContent: `${total >= 0 ? '+' : ''}${yen(total)}`, className: 'sum' + (total < 0 ? ' neg' : '') }));
    el.hidden = false; clearTimeout(this.dayTimer); this.dayTimer = setTimeout(() => el.hidden = true, 8000);
  }
  // お店
  renderShop(shopType, shopName, player, cash, onPick) {
    $('shop-title').textContent = shopName;
    const list = $('shop-list'); list.replaceChildren();
    for (const id of VEHICLE_ORDER) {
      const v = VEHICLES[id]; if (v.shop !== shopType) continue;
      const owned = player.owned.has(id);
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'shop-item' + (player.vehicle === id ? ' current' : '');
      const status = owned ? (player.vehicle === id ? '乗っている' : '持っている（乗る）') : cash < v.price ? `${yen(v.price)}（足りない）` : `${yen(v.price)}で買う`;
      b.innerHTML = `<b>${v.name}</b><small>最高 ${Math.round(v.maxSpeed * 3.6)} km/h</small><span>${status}</span>`;
      b.disabled = !owned && cash < v.price;
      b.addEventListener('click', () => onPick(id));
      list.append(b);
    }
  }
  toggleShop(open) { $('shop').hidden = !open; }
  renderTools(current, onPick) {
    const bar = $('tools'); bar.replaceChildren();
    for (const t of TOOLS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tool' + (t.id === current ? ' on' : '');
      b.innerHTML = `<b>${t.name}</b><small>${t.cost ? yen(t.cost) : '日給制'}</small>`;
      b.title = t.hint;
      b.addEventListener('click', () => onPick(t.id));
      bar.append(b);
    }
    $('tool-hint').textContent = TOOLS.find(t => t.id === current).hint;
  }
}
