import * as THREE from '../three.js';

// 画像ファイルを使わず、canvas で描いたテクスチャ。あとで本物の素材に差し替えやすいように分けてある
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function toTex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function rnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

export function noiseTexture(base, spots, size = 256, repeat = 1, seed = 3) {
  const [c, g] = makeCanvas(size, size); const r = rnd(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let k = 0; k < size * size / 6; k++) {
    g.fillStyle = spots[Math.floor(r() * spots.length)];
    g.globalAlpha = 0.25 + r() * 0.35;
    const s = 1 + r() * 3; g.fillRect(r() * size, r() * size, s, s);
  }
  g.globalAlpha = 1;
  return toTex(c, repeat);
}

export const grassTex = () => noiseTexture('#6f9e4c', ['#5d8c3e', '#82b05a', '#7aa451', '#567f39', '#8fb866'], 256, 60);
export const asphaltTex = () => noiseTexture('#53575d', ['#4a4e54', '#5e6268', '#45494e', '#666a70'], 128, 1, 9);
export const concreteTex = () => noiseTexture('#b9b6ae', ['#aca99f', '#c6c3bb', '#a29f96'], 128, 1, 5);

// 建物の壁。窓の並び（floors×cols）を描き、夜に光る窓は emissive 用の別の絵にする
const facadeCache = new Map();
export function facade({ floors, cols, wall, glass = '#2d3e50', frame = '#e8e4da', style = 'window', lit = 0.65, seed = 1 }) {
  const key = JSON.stringify(arguments[0]);
  if (facadeCache.has(key)) return facadeCache.get(key);
  const cw = 48, ch = 48, W = cols * cw, H = floors * ch;
  const [c, g] = makeCanvas(W, H), [e, ge] = makeCanvas(W, H); const r = rnd(seed * 97 + floors * 13 + cols);
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  for (let f = 0; f < floors; f++) for (let k = 0; k < cols; k++) {
    const x = k * cw, y = f * ch;
    let wx, wy, ww, wh;
    if (style === 'glass') { wx = x + 2; wy = y + 3; ww = cw - 4; wh = ch - 8; }
    else if (style === 'balcony') { wx = x + 6; wy = y + 6; ww = cw - 12; wh = ch - 20; }
    else { wx = x + 12; wy = y + 10; ww = cw - 24; wh = ch - 22; }
    g.fillStyle = frame; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
    const shade = 0.85 + r() * 0.3;
    g.fillStyle = glass; g.globalAlpha = shade; g.fillRect(wx, wy, ww, wh); g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(wx, wy, ww * 0.35, wh);
    if (style === 'balcony') { g.fillStyle = frame; g.fillRect(x + 2, y + ch - 14, cw - 4, 10); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(x + 2, y + ch - 4, cw - 4, 3); }
    if (r() < lit) {
      const warm = ['#ffd58a', '#ffe6b0', '#fff1d0', '#cfe6ff'][Math.floor(r() * 4)];
      ge.fillStyle = warm; ge.globalAlpha = 0.6 + r() * 0.4; ge.fillRect(wx, wy, ww, wh); ge.globalAlpha = 1;
    }
  }
  const res = { map: toTex(c), emissiveMap: toTex(e) };
  facadeCache.set(key, res);
  return res;
}

// 看板の文字
const signCache = new Map();
export function signTex(text, bg = '#b8432f', fg = '#fff') {
  const key = text + bg + fg; if (signCache.has(key)) return signCache.get(key);
  const [c, g] = makeCanvas(256, 96);
  g.fillStyle = bg; g.fillRect(0, 0, 256, 96);
  g.fillStyle = fg; g.font = '900 60px "Zen Maru Gothic", "Hiragino Sans", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 52);
  const t = toTex(c); signCache.set(key, t); return t;
}

// 街灯の下の光だまり（本物のライトを大量に置くと重いので絵でごまかす）
export function glowTex() {
  const [c, g] = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,220,150,1)'); grad.addColorStop(0.4, 'rgba(255,200,120,0.45)'); grad.addColorStop(1, 'rgba(255,190,110,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return toTex(c);
}

export function stripeTex(a, b, n = 6) {
  const [c, g] = makeCanvas(16, 128);
  for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? b : a; g.fillRect(0, k * 128 / n, 16, 128 / n); }
  return toTex(c);
}
