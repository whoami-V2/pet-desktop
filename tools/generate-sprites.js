#!/usr/bin/env node
/*
 * Generator sprite pixel-art kucing (original, dibuat secara prosedural).
 *
 * Jalankan:  npm run sprites
 * Hasil   :  assets/sprites/<warna>/<animasi>.png  (strip horizontal, 1 baris; warna: oranye, hitam, abu, putih)
 *            assets/sprites/sprites.json   (manifest: jumlah frame, fps, loop, bounding box)
 *            assets/sprites/bowl_full.png, bowl_empty.png, ball.png
 *            assets/icons/icon.png, tray.png
 *
 * Ingin mengganti sprite dengan gambar sendiri? Cukup timpa file PNG-nya dengan
 * strip berukuran (FRAME_W * jumlahFrame) x FRAME_H, lalu sesuaikan sprites.json.
 * Kucing digambar menghadap ke KANAN; arah kiri dibalik otomatis oleh aplikasi.
 */
const fs = require('fs');
const path = require('path');
const { encodePNG } = require('./png');

const FRAME_W = 48;
const FRAME_H = 40;
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'sprites');
const ICON_OUT = path.join(ROOT, 'assets', 'icons');

// ---------------------------------------------------------------- palet warna
// Ubah palet ini untuk membuat kucing dengan warna lain (mis. abu-abu, hitam, calico).
const PALETTES = {
  oranye: {
    label: 'Oranye', outline: '#3b2418', fur: '#f2a24e', shade: '#c97a30', stripe: '#d9822b',
    cream: '#fde8c8', pink: '#f49ab0', eye: '#2a1a12',
  },
  hitam: {
    label: 'Hitam', outline: '#0b0b0f', fur: '#3a3a46', shade: '#24242c', stripe: '#2e2e38',
    cream: '#575766', pink: '#e98aa4', eye: '#e8b82a',
  },
  abu: {
    label: 'Abu-abu', outline: '#22252b', fur: '#9aa3ad', shade: '#6f7781', stripe: '#7b848e',
    cream: '#eef1f4', pink: '#f2a0b4', eye: '#1b1f24',
  },
  putih: {
    label: 'Putih', outline: '#5b4d46', fur: '#f7f4ef', shade: '#d6cfc5', stripe: '#ebe5dc',
    cream: '#ffffff', pink: '#f6a3b8', eye: '#2d6fc4',
  },
};
// Hewan lain memakai kunci warna yang sama (oranye/hitam/abu/putih) supaya menu warna tetap sama.
const SPECIES_PALETTES = {
  kucing: PALETTES,
  anjing: {
    oranye: { label: 'Cokelat', outline: '#3a2414', fur: '#c98a4b', shade: '#9c6532', stripe: '#b37840', cream: '#f6e3c6', pink: '#ef8fa6', eye: '#2a1a12' },
    hitam: { label: 'Hitam', outline: '#0b0b0f', fur: '#34343e', shade: '#1f1f26', stripe: '#2b2b33', cream: '#c99a68', pink: '#e98aa4', eye: '#6a4520' },
    abu: { label: 'Abu-abu', outline: '#22252b', fur: '#a3a9b1', shade: '#6f7781', stripe: '#8b929b', cream: '#eef1f4', pink: '#f2a0b4', eye: '#1b1f24' },
    putih: { label: 'Putih', outline: '#5b4d46', fur: '#f5f1ea', shade: '#d2b28c', stripe: '#e6dccd', cream: '#ffffff', pink: '#f6a3b8', eye: '#2a1a12' },
  },
  hamster: {
    oranye: { label: 'Emas', outline: '#4a2e18', fur: '#e9b073', shade: '#c98d52', stripe: '#cf9558', cream: '#fff3df', pink: '#f4a0b5', eye: '#1a1010' },
    hitam: { label: 'Hitam', outline: '#121014', fur: '#4a434d', shade: '#2c282e', stripe: '#3a343c', cream: '#ece5dc', pink: '#eb93aa', eye: '#050505' },
    abu: { label: 'Abu-abu', outline: '#2b2c33', fur: '#a7a9b4', shade: '#80838f', stripe: '#8e909b', cream: '#f2f2f6', pink: '#f2a0b4', eye: '#16161c' },
    putih: { label: 'Putih', outline: '#6a5a50', fur: '#faf7f2', shade: '#ddd6cb', stripe: '#ebe4da', cream: '#ffffff', pink: '#f6a3b8', eye: '#c2334d' },
  },
};
const SPECIES_LABEL = { kucing: 'Kucing', anjing: 'Anjing', hamster: 'Hamster' };
let SP = 'kucing'; // hewan yang sedang digambar
// tanpa argumen: semua warna dibuat; dengan argumen (mis. "abu"): hanya warna itu
const ONLY = process.argv[2] && PALETTES[process.argv[2]] ? process.argv[2] : null;
let C = PALETTES.oranye;
const FX = {
  white: '#ffffff', heart: '#ef4d6a', heartLight: '#ff9fb2', z: '#8ec5ff', red: '#e53935',
  yellow: '#ffd54a', blue: '#6ec6ff', dark: '#2b2b2b', fish: '#7fb8e6', grey: '#c9c9c9',
};

// ---------------------------------------------------------------- utilitas warna
function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

// ---------------------------------------------------------------- layer & kanvas
class Layer {
  constructor(w = FRAME_W, h = FRAME_H) {
    this.w = w; this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  set(x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }
  // isi piksel yang lolos tes f(pusatX, pusatY)
  fill(test, c, onlyFilled = false) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (onlyFilled && !this.px[y * this.w + x]) continue;
        if (test(x + 0.5, y + 0.5)) this.px[y * this.w + x] = c;
      }
    }
  }
  ellipse(cx, cy, rx, ry, c, rot = 0, onlyFilled = false) {
    const a = (rot * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    this.fill((x, y) => {
      const dx = x - cx, dy = y - cy;
      const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
      return (u / rx) ** 2 + (v / ry) ** 2 <= 1;
    }, c, onlyFilled);
  }
  line(x0, y0, x1, y1, r, c, onlyFilled = false) {
    const vx = x1 - x0, vy = y1 - y0, L2 = vx * vx + vy * vy || 1e-6;
    this.fill((x, y) => {
      let t = ((x - x0) * vx + (y - y0) * vy) / L2;
      t = Math.max(0, Math.min(1, t));
      const px = x0 + t * vx - x, py = y0 + t * vy - y;
      return px * px + py * py <= r * r;
    }, c, onlyFilled);
  }
  tri(p0, p1, p2, c, onlyFilled = false) {
    const s = (a, b, p) => (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
    this.fill((x, y) => {
      const p = [x, y];
      const d1 = s(p, p0, p1), d2 = s(p, p1, p2), d3 = s(p, p2, p0);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      return !(neg && pos);
    }, c, onlyFilled);
  }
  pattern(x0, y0, rows, map) {
    rows.forEach((row, j) => {
      [...row].forEach((ch, i) => {
        if (map[ch]) this.set(x0 + i, y0 + j, map[ch]);
      });
    });
  }
}

// Tempel layer ke kanvas; outline digambar di sekeliling piksel terisi (4-tetangga).
function stamp(canvas, layer, outline = C.outline) {
  const { w, h } = layer;
  if (outline) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (layer.get(x, y)) continue;
        if (layer.get(x - 1, y) || layer.get(x + 1, y) || layer.get(x, y - 1) || layer.get(x, y + 1)) {
          canvas.set(x, y, outline);
        }
      }
    }
  }
  for (let i = 0; i < layer.px.length; i++) if (layer.px[i]) canvas.px[i] = layer.px[i];
}

// ---------------------------------------------------------------- partikel / efek
const PARTICLES = {
  heart: { rows: ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'], map: { r: FX.heart } },
  heartSmall: { rows: ['r.r', 'rrr', '.r.'], map: { r: FX.heart } },
  z: { rows: ['zzz', '..z', '.z.', 'z..', 'zzz'], map: { z: FX.z } },
  zSmall: { rows: ['zz', '.z', 'zz'], map: { z: FX.z } },
  bang: { rows: ['y', 'y', 'y', '.', 'y'], map: { y: FX.yellow } },
  question: { rows: ['www', '..w', '.ww', '...', '.w.'], map: { w: FX.white } },
  anger: { rows: ['r.r', '...', 'r.r'], map: { r: FX.red } },
  angerBig: { rows: ['rr.rr', 'r...r', '.....', 'r...r', 'rr.rr'], map: { r: FX.red } },
  tear: { rows: ['b', 'b'], map: { b: FX.blue } },
  sweat: { rows: ['.b', 'bb', 'bb'], map: { b: FX.blue } },
  sparkle: { rows: ['.y.', 'yyy', '.y.'], map: { y: FX.yellow } },
  sparkleSmall: { rows: ['y'], map: { y: FX.yellow } },
  note: { rows: ['.ww', '.w.', '.w.', 'ww.', 'ww.'], map: { w: FX.white } },
  fish: { rows: ['.ff..f', 'fffff.', 'fwfff.', '.ff..f'], map: { f: FX.fish, w: FX.dark } },
  dots: { rows: ['w.w.w'], map: { w: FX.white } },
  dust: { rows: ['g.g', '.g.'], map: { g: FX.grey } },
  swirl: { rows: ['yyy', 'y.y', '..y'], map: { y: FX.yellow } },
};

// ---------------------------------------------------------------- pose dasar
// Semua koordinat dalam piksel frame (48x40), kucing menghadap kanan, tanah = baris 37.
const G = 36.6; // ujung kaki
const STAND = {
  ox: 0, oy: 0,
  rear: { cx: 17, cy: 29, rx: 6.2, ry: 5, rot: 0 },
  front: { cx: 26, cy: 29, rx: 6.2, ry: 5, rot: 0 },
  belly: { cx: 23, cy: 33.2, rx: 7, ry: 2 },
  legs: [
    { x0: 15, y0: 31, x1: 15, y1: G }, // belakang - jauh
    { x0: 17, y0: 31, x1: 17, y1: G }, // belakang - dekat
    { x0: 27, y0: 31, x1: 27, y1: G }, // depan - jauh
    { x0: 29, y0: 31, x1: 29, y1: G }, // depan - dekat
  ],
  head: { x: 32, y: 22 },
  tail: { x: 12, y: 27, a: -130, curl: 12, len: 9, r: 1.3 },
  eyes: 'open', mouth: 'w', ears: 'up', blush: false,
  hide: [false, false, false, false], tailFront: false, fx: [],
};

const SIT = {
  ...STAND,
  rear: { cx: 19, cy: 32, rx: 7, ry: 5, rot: 0 },
  front: { cx: 25, cy: 27, rx: 5, ry: 6.5, rot: -10 },
  belly: { cx: 27, cy: 29, rx: 2.5, ry: 5 },
  legs: [
    { x0: 20, y0: 35, x1: 22, y1: G },
    { x0: 21, y0: 34, x1: 23.5, y1: G },
    { x0: 25, y0: 30, x1: 25, y1: G },
    { x0: 27.5, y0: 30, x1: 27.5, y1: G },
  ],
  head: { x: 27, y: 18 },
  tail: { x: 13, y: 35.5, a: -180, curl: 11, len: 10, r: 1.3 },
};

const LIE = {
  ...STAND,
  rear: { cx: 18, cy: 33.5, rx: 8, ry: 4, rot: 0 },
  front: { cx: 26, cy: 33, rx: 6.5, ry: 4.5, rot: 0 },
  belly: { cx: 24, cy: 37, rx: 7, ry: 1.5 },
  legs: [
    { x0: 16, y0: 35, x1: 18, y1: G },
    { x0: 17, y0: 35, x1: 19.5, y1: G },
    { x0: 29, y0: 35.5, x1: 33, y1: G },
    { x0: 30, y0: 35.5, x1: 35, y1: G },
  ],
  hide: [true, false, false, false],
  head: { x: 31, y: 27 },
  tail: { x: 11, y: 35, a: -180, curl: 10, len: 9, r: 1.3 },
};

const SLEEP = {
  ...LIE,
  rear: { cx: 20, cy: 32.5, rx: 8.5, ry: 5, rot: 0 },
  front: { cx: 25, cy: 33, rx: 6.5, ry: 4.5, rot: 0 },
  belly: { cx: 22, cy: 38, rx: 6, ry: 1 },
  legs: [
    { x0: 16, y0: 35, x1: 18, y1: G },
    { x0: 17, y0: 35, x1: 19, y1: G },
    { x0: 28, y0: 35.5, x1: 31, y1: G },
    { x0: 29, y0: 35.5, x1: 32, y1: G },
  ],
  hide: [true, true, true, false],
  head: { x: 29, y: 31 },
  eyes: 'sleep', mouth: 'w',
  tail: { x: 12, y: 35.5, a: 8, curl: -1.5, len: 15, r: 1.3 },
  tailFront: true,
};

const CROUCH = {
  ...STAND,
  rear: { cx: 17, cy: 31.5, rx: 6.2, ry: 4.5, rot: 0 },
  front: { cx: 26, cy: 32.5, rx: 6.2, ry: 4, rot: 0 },
  belly: { cx: 23, cy: 36, rx: 7, ry: 1.5 },
  legs: [
    { x0: 15, y0: 33, x1: 13.5, y1: G },
    { x0: 17, y0: 33, x1: 16, y1: G },
    { x0: 27, y0: 34, x1: 29, y1: G },
    { x0: 29, y0: 34, x1: 31.5, y1: G },
  ],
  head: { x: 33, y: 27 },
  eyes: 'wide', ears: 'flat', mouth: 'w',
  tail: { x: 12, y: 30, a: -170, curl: 4, len: 10, r: 1.3 },
};

const BOW = { // peregangan: dada rendah, pantat naik
  ...STAND,
  rear: { cx: 17, cy: 27, rx: 6.2, ry: 5, rot: 15 },
  front: { cx: 26, cy: 31.5, rx: 6.2, ry: 4, rot: 15 },
  belly: { cx: 23, cy: 34, rx: 5, ry: 1.5 },
  legs: [
    { x0: 15, y0: 29, x1: 14, y1: G },
    { x0: 17, y0: 29, x1: 16.5, y1: G },
    { x0: 28, y0: 34.5, x1: 35, y1: G },
    { x0: 29.5, y0: 34.5, x1: 37.5, y1: G },
  ],
  head: { x: 34, y: 28 },
  eyes: 'closed', mouth: 'big', ears: 'flat',
  tail: { x: 11, y: 24, a: -110, curl: 6, len: 10, r: 1.3 },
};

const BACKSTRETCH = {
  ...STAND,
  rear: { cx: 16, cy: 31, rx: 6.2, ry: 4.5, rot: -8 },
  front: { cx: 25, cy: 28, rx: 6.2, ry: 5, rot: -8 },
  legs: [
    { x0: 14, y0: 33, x1: 7, y1: G },
    { x0: 16, y0: 33, x1: 9.5, y1: G },
    { x0: 26, y0: 31, x1: 26, y1: G },
    { x0: 28, y0: 31, x1: 28, y1: G },
  ],
  head: { x: 31, y: 20 },
  eyes: 'closed', mouth: 'w',
  tail: { x: 10, y: 29, a: -175, curl: 2, len: 10, r: 1.3 },
};

const ARCH = { // marah: punggung melengkung, bulu ekor mengembang
  ...STAND,
  rear: { cx: 18, cy: 25, rx: 6, ry: 5, rot: -15 },
  front: { cx: 25, cy: 25, rx: 6, ry: 5, rot: 15 },
  belly: { cx: 22, cy: 29.5, rx: 6, ry: 1.5 },
  legs: [
    { x0: 15, y0: 27, x1: 13.5, y1: G },
    { x0: 17, y0: 27, x1: 16.5, y1: G },
    { x0: 27, y0: 27, x1: 27.5, y1: G },
    { x0: 29, y0: 27, x1: 30.5, y1: G },
  ],
  head: { x: 33, y: 25 },
  eyes: 'angry', mouth: 'big', ears: 'flat',
  tail: { x: 13, y: 22, a: -95, curl: 2, len: 10, r: 2.1 },
};

const DANGLE = { // diangkat/ditarik oleh kursor
  ...STAND,
  rear: { cx: 23, cy: 28, rx: 5, ry: 6, rot: 0 },
  front: { cx: 23, cy: 21, rx: 5.5, ry: 5, rot: 0 },
  belly: { cx: 24, cy: 27, rx: 2.5, ry: 5 },
  legs: [
    { x0: 20, y0: 30, x1: 19.5, y1: 37 },
    { x0: 26, y0: 30, x1: 26.5, y1: 37 },
    { x0: 20, y0: 22, x1: 19, y1: 29 },
    { x0: 26.5, y0: 22, x1: 27.5, y1: 29 },
  ],
  head: { x: 23, y: 12 },
  eyes: 'wide', mouth: 'w',
  tail: { x: 23, y: 33, a: 95, curl: 0, len: 6, r: 1.3 },
};

// ---------------------------------------------------------------- helper pose
const clone = (o) => JSON.parse(JSON.stringify(o));
function lerp(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && typeof a[0] !== 'string') {
    return a.map((v, i) => lerp(v, b[i], t));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
    const o = {};
    for (const k of Object.keys({ ...a, ...b })) {
      if (k in a && k in b) o[k] = lerp(a[k], b[k], t);
      else o[k] = k in b ? b[k] : a[k];
    }
    return o;
  }
  return t < 0.5 ? a : b;
}
// ubah pose: mod(objek) -> objek; mengembalikan salinan
function pose(base, mod) {
  const p = clone(base);
  if (mod) mod(p);
  if (!p.fx) p.fx = [];
  return p;
}
function shiftLegY(p, dy) { p.legs.forEach((l) => { l.y0 += dy; }); }
function moveAll(p, dx, dy) { p.ox += dx; p.oy += dy; }
const sin = (i, n, k = 1, ph = 0) => Math.sin((i / n) * Math.PI * 2 * k + ph);
const cos = (i, n, k = 1, ph = 0) => Math.cos((i / n) * Math.PI * 2 * k + ph);

// ---------------------------------------------------------------- menggambar kucing
// Hamster digambar lebih mungil: seluruh pose diperkecil terhadap titik tengah bawah frame.
const HAMSTER_K = 0.85;
function sizePose(P) {
  if (SP !== 'hamster') return P;
  const k = HAMSTER_K, X = (x) => 24 + (x - 24) * k, Y = (y) => 37 + (y - 37) * k;
  const q = clone(P);
  q.ox = (P.ox || 0) * k; q.oy = (P.oy || 0) * k;
  for (const b of ['rear', 'front']) { q[b].cx = X(P[b].cx); q[b].cy = Y(P[b].cy); q[b].rx = P[b].rx * k; q[b].ry = P[b].ry * k; }
  if (P.belly) { q.belly.cx = X(P.belly.cx); q.belly.cy = Y(P.belly.cy); q.belly.rx = P.belly.rx * k; q.belly.ry = P.belly.ry * k; }
  q.legs = P.legs.map((l) => ({ x0: X(l.x0), y0: Y(l.y0), x1: X(l.x1), y1: Y(l.y1) }));
  q.head = { x: X(P.head.x), y: Y(P.head.y) };
  q.tail = { ...P.tail, x: X(P.tail.x), y: Y(P.tail.y) };
  q.fx = (P.fx || []).map((e) => ({ ...e, x: X(e.x), y: Y(e.y) }));
  return q;
}
function drawCat(P) {
  const canvas = new Layer();
  const ox = P.ox || 0, oy = P.oy || 0;
  const L = (l) => ({ x0: l.x0 + ox, y0: l.y0 + oy, x1: l.x1 + ox, y1: l.y1 + oy });

  const drawLeg = (leg, far) => {
    const lay = new Layer();
    const l = L(leg);
    if (SP === 'hamster') { // kaki pendek mungil: hanya ujungnya yang terlihat
      const dx = l.x0 - l.x1, dy = l.y0 - l.y1, len = Math.hypot(dx, dy) || 1, k = Math.min(1, 2.4 / len);
      lay.line(l.x1 + dx * k, l.y1 + dy * k, l.x1, l.y1, 1.2, far ? C.shade : C.fur);
      lay.ellipse(l.x1, l.y1 - 0.3, 1.3, 1.0, far ? C.shade : C.pink);
      stamp(canvas, lay);
      return;
    }
    lay.line(l.x0, l.y0, l.x1, l.y1, SP === 'anjing' ? 1.5 : 1.3, far ? C.shade : C.fur);
    lay.ellipse(l.x1, l.y1 - 0.3, 1.5, 1.1, far ? C.shade : C.cream);
    stamp(canvas, lay);
  };
  const drawTail = () => {
    const t = P.tail, lay = new Layer();
    if (SP === 'hamster') { // ekor kecil seperti tombol
      lay.ellipse(t.x + ox + Math.cos((t.a * Math.PI) / 180), t.y + oy + Math.sin((t.a * Math.PI) / 180), 1.3, 1.1, C.fur);
      stamp(canvas, lay);
      return;
    }
    if (SP === 'anjing') { // ekor lebih pendek & tebal, ujung terang, tanpa belang
      let x = t.x + ox, y = t.y + oy, a = t.a;
      const n = Math.min(t.len, 8);
      for (let i = 0; i < n; i++) {
        lay.ellipse(x, y, 1.45, 1.45, i >= n - 2 ? C.cream : C.fur);
        const rad = (a * Math.PI) / 180;
        x += Math.cos(rad); y += Math.sin(rad); a += t.curl * 0.4;
      }
      stamp(canvas, lay);
      return;
    }
    let x = t.x + ox, y = t.y + oy, a = t.a;
    const pts = [];
    for (let i = 0; i < t.len; i++) {
      pts.push([x, y]);
      const rad = (a * Math.PI) / 180;
      x += Math.cos(rad); y += Math.sin(rad); a += t.curl;
    }
    pts.forEach(([px, py], i) => {
      const r = t.r * (i === pts.length - 1 ? 0.95 : 1);
      lay.ellipse(px, py, r, r, i >= pts.length - 3 ? C.stripe : C.fur);
    });
    // garis belang di ekor
    pts.forEach(([px, py], i) => { if (i % 3 === 1 && i < pts.length - 3) lay.ellipse(px, py, t.r * 0.7, t.r * 0.7, C.stripe, 0, true); });
    stamp(canvas, lay);
  };

  // 1. kaki sisi jauh
  if (!P.hide[0]) drawLeg(P.legs[0], true);
  if (!P.hide[2]) drawLeg(P.legs[2], true);
  // 2. ekor (di belakang badan)
  if (!P.tailFront) drawTail();
  // 3. badan
  {
    const lay = new Layer();
    const r = P.rear, f = P.front;
    if (SP === 'hamster') { // badan bulat gembul
      lay.ellipse(r.cx + ox, r.cy + oy + 0.6, r.rx + 1.6, r.ry + 1.6, C.fur, r.rot);
      lay.ellipse(f.cx + ox, f.cy + oy + 0.6, f.rx + 1.4, f.ry + 1.5, C.fur, f.rot);
      if (P.belly) lay.ellipse(P.belly.cx + ox, P.belly.cy + oy - 0.4, P.belly.rx + 1.5, P.belly.ry + 1.3, C.cream, 0, true);
      stamp(canvas, lay);
    } else {
    lay.ellipse(r.cx + ox, r.cy + oy, r.rx, r.ry, C.fur, r.rot);
    lay.ellipse(f.cx + ox, f.cy + oy, f.rx, f.ry, C.fur, f.rot);
    // belang punggung (kucing saja)
    for (let k = 0; k < 3 && SP === 'kucing'; k++) {
      const sx = r.cx + ox - 3 + k * 3;
      lay.line(sx, r.cy + oy - r.ry - 1, sx - 0.5, r.cy + oy - r.ry + 2.2, 0.6, C.stripe, true);
    }
    if (P.belly) lay.ellipse(P.belly.cx + ox, P.belly.cy + oy, P.belly.rx, P.belly.ry, C.cream, 0, true);
    stamp(canvas, lay);
    }
  }
  // 4. kaki sisi dekat
  if (!P.hide[1]) drawLeg(P.legs[1], false);
  if (!P.hide[3]) drawLeg(P.legs[3], false);
  // 5. ekor di depan (pose tidur meringkuk)
  if (P.tailFront) drawTail();
  // 6. kepala
  drawHead(canvas, Math.round(P.head.x + ox), Math.round(P.head.y + oy), P);
  // 7. efek
  for (const e of P.fx) {
    const pt = PARTICLES[e.k];
    if (!pt) continue;
    const lay = new Layer();
    lay.pattern(Math.round(e.x), Math.round(e.y), pt.rows, pt.map);
    stamp(canvas, lay, e.noOutline ? null : C.outline);
  }
  return canvas;
}

function sideEye(lay, x, hy, P) {
  const E = C.eye, W = FX.white, O = C.outline;
  switch (P.eyes) {
    case 'closed': lay.set(x, hy, O); lay.set(x + 1, hy, O); break;
    case 'sleep': lay.set(x, hy, O); lay.set(x + 1, hy - 1, O); break;
    case 'happy': lay.set(x, hy, O); lay.set(x + 1, hy - 1, O); lay.set(x + 2, hy, O); break;
    case 'half': lay.set(x, hy - 1, O); lay.set(x + 1, hy - 1, O); lay.set(x + 1, hy, E); break;
    case 'wide': lay.set(x, hy - 2, W); lay.set(x + 1, hy - 2, E); lay.set(x, hy - 1, E); lay.set(x + 1, hy - 1, E); lay.set(x, hy, E); lay.set(x + 1, hy, E); break;
    case 'angry': lay.set(x, hy, E); lay.set(x + 1, hy, E); lay.set(x + 1, hy - 1, E); lay.set(x - 1, hy - 2, O); lay.set(x, hy - 2, O); lay.set(x + 1, hy - 1, O); break;
    case 'sad': lay.set(x, hy, E); lay.set(x + 1, hy, E); lay.set(x, hy - 1, W); lay.set(x + 1, hy - 1, E); lay.set(x + 1, hy - 3, O); lay.set(x + 2, hy - 2, O); break;
    case 'dizzy': lay.set(x, hy - 1, O); lay.set(x + 1, hy, O); lay.set(x, hy + 1, O); lay.set(x + 2, hy - 1, O); break;
    case 'look': lay.set(x, hy - 2, E); lay.set(x + 1, hy - 2, W); lay.set(x, hy - 1, E); lay.set(x + 1, hy - 1, E); break;
    default: lay.set(x, hy, E); lay.set(x + 1, hy, E); lay.set(x, hy - 1, E); lay.set(x + 1, hy - 1, W);
  }
}
function sideMouth(lay, mx, my, P) {
  const O = C.outline;
  // mulut di bawah moncong (garis gelap saja, tanpa warna pink agar rapi dilihat dari samping)
  switch (P.mouth) {
    case 'open': case 'big': lay.set(mx, my, O); lay.set(mx + 1, my, O); lay.set(mx + 1, my + 1, O); break;
    case 'frown': lay.set(mx - 1, my + 1, O); lay.set(mx, my, O); lay.set(mx + 1, my, O); break;
    case 'none': break;
    default: lay.set(mx, my, O); lay.set(mx + 1, my, O);
  }
}

// Kepala tampak samping (profil) menghadap kanan: dipakai saat berjalan, berlari, mengendap, makan, dll.
function drawHeadSide(canvas, hx, hy, P) {
  if (SP === 'anjing') return drawHeadDogSide(canvas, hx, hy, P);
  if (SP === 'hamster') return drawHeadHamsterSide(canvas, hx, hy, P);
  const lay = new Layer();
  const E = C.eye, W = FX.white, O = C.outline;
  let far, near, inner;
  if (P.ears === 'flat') {
    far = [[-3, -3], [-8.5, -4.5], [-2, -5.2]];
    near = [[-1, -3.2], [-7, -6.4], [0.5, -5.2]];
    inner = [[-1.6, -4.2], [-5.4, -5.8], [-0.6, -5]];
  } else if (P.ears === 'perk') {
    far = [[-4.5, -3], [-3.8, -10.5], [-1, -4.5]];
    near = [[-2, -3.5], [0.2, -11.2], [2.6, -4.2]];
    inner = [[-0.8, -4.4], [0.2, -9.4], [1.6, -4.4]];
  } else if (P.ears === 'droop') {
    far = [[-4.5, -3], [-6.5, -8], [-1, -4.5]];
    near = [[-2, -3.5], [-3, -9], [2.4, -4.4]];
    inner = [[-1, -4.4], [-2.2, -7.6], [1.4, -4.6]];
  } else {
    far = [[-4.5, -3], [-4, -9.5], [-1, -4.5]];
    near = [[-2, -3.5], [0, -10], [2.6, -4.2]];
    inner = [[-0.8, -4.4], [0, -8.4], [1.6, -4.4]];
  }
  const m = (pt) => [hx + pt[0], hy + pt[1]];
  lay.tri(m(far[0]), m(far[1]), m(far[2]), C.stripe);
  lay.tri(m(near[0]), m(near[1]), m(near[2]), C.fur);
  lay.ellipse(hx, hy, 5.6, 5.2, C.fur);
  lay.tri(m(inner[0]), m(inner[1]), m(inner[2]), C.pink, true);
  // belang dahi & pipi
  lay.set(hx - 2, hy - 4, C.stripe); lay.set(hx - 1, hy - 4, C.stripe); lay.set(hx - 1, hy - 5, C.stripe);
  lay.set(hx - 4, hy - 2, C.stripe); lay.set(hx - 4, hy + 1, C.stripe); lay.set(hx - 3, hy + 2, C.stripe);
  // moncong menonjol ke depan
  lay.ellipse(hx + 4.4, hy + 2, 2.4, 1.7, C.cream, 0, true);
  lay.set(hx + 6, hy + 1, C.outline); // hidung kecil di ujung moncong
  if (P.blush) { lay.set(hx + 1, hy + 1, C.pink); lay.set(hx + 2, hy + 1, C.pink); }
  sideEye(lay, hx + 2, hy, P);
  sideMouth(lay, hx + 4, hy + 3, P);
  stamp(canvas, lay);
}


// ---------------------------------------------------------------- kepala anjing & hamster
const NOSE_DARK = '#1b1b1f';
function drawHeadDog(canvas, hx, hy, P) {
  const lay = new Layer();
  const cx = hx - 0.5;
  lay.ellipse(cx, hy, 6.2, 5.4, C.fur);
  // telinga terkulai di kedua sisi
  const ear = (sx) => {
    if (P.ears === 'flat') lay.ellipse(cx + sx * 5.6, hy - 2.2, 1.8, 3.6, C.shade, sx * 70);
    else if (P.ears === 'perk') lay.ellipse(cx + sx * 5.4, hy - 3.2, 2, 3.8, C.shade, sx * -15);
    else lay.ellipse(cx + sx * 6, hy + (P.ears === 'droop' ? 1 : 0), 2.1, 4.2, C.shade, sx * -18);
  };
  ear(-1); ear(1);
  lay.ellipse(cx, hy + 2.8, 3.6, 2.3, C.cream, 0, true);
  if (P.blush) { lay.set(hx - 5, hy + 1, C.pink); lay.set(hx + 4, hy + 1, C.pink); }
  frontFace(lay, hx, hy, { ...P, mouth: 'none' });
  // hidung hitam besar
  for (let x = hx - 2; x <= hx + 1; x++) lay.set(x, hy + 1, NOSE_DARK);
  lay.set(hx - 1, hy + 2, NOSE_DARK); lay.set(hx, hy + 2, NOSE_DARK);
  lay.set(hx - 1, hy + 1, '#6b6b78');
  // mulut di bawah hidung; lidah menjulur saat senang
  const O = C.outline;
  if (P.mouth === 'frown') { lay.set(hx - 2, hy + 4, O); lay.set(hx - 1, hy + 3, O); lay.set(hx, hy + 3, O); lay.set(hx + 1, hy + 4, O); }
  else if (P.mouth === 'flat') { lay.set(hx - 1, hy + 4, O); lay.set(hx, hy + 4, O); }
  else if (P.mouth !== 'none') {
    lay.set(hx - 2, hy + 3, O); lay.set(hx - 1, hy + 4, O); lay.set(hx, hy + 4, O); lay.set(hx + 1, hy + 3, O);
    if (P.mouth === 'tongue' || P.mouth === 'open' || P.mouth === 'big') { lay.set(hx - 1, hy + 5, C.pink); lay.set(hx, hy + 5, C.pink); if (P.mouth !== 'open') lay.set(hx, hy + 6, C.pink); }
  }
  stamp(canvas, lay);
}
function drawHeadDogSide(canvas, hx, hy, P) {
  const lay = new Layer();
  lay.ellipse(hx - 0.5, hy, 5.4, 5, C.fur);
  lay.ellipse(hx + 4.4, hy + 2, 3.3, 2.1, C.fur);
  lay.ellipse(hx + 4.6, hy + 2.6, 2.8, 1.4, C.cream, 0, true);
  lay.set(hx + 7, hy + 1, NOSE_DARK); lay.set(hx + 7, hy + 2, NOSE_DARK); lay.set(hx + 6, hy + 1, NOSE_DARK);
  // telinga terkulai di sisi kepala
  if (P.ears === 'flat') lay.ellipse(hx - 3, hy - 1.5, 1.8, 3.6, C.shade, 70);
  else if (P.ears === 'perk') lay.ellipse(hx - 2, hy - 2.5, 1.9, 3.6, C.shade, 10);
  else lay.ellipse(hx - 2.2, hy + 0.6, 2, 4, C.shade, 18);
  if (P.blush) lay.set(hx + 1, hy + 2, C.pink);
  sideEye(lay, hx + 1, hy - 1, P);
  sideMouth(lay, hx + 5, hy + 3, P);
  if (P.mouth === 'tongue' || P.mouth === 'open' || P.mouth === 'big') { lay.set(hx + 5, hy + 4, C.pink); lay.set(hx + 6, hy + 4, C.pink); }
  stamp(canvas, lay);
}
function drawHeadHamster(canvas, hx, hy, P) {
  const lay = new Layer();
  const cx = hx - 0.5;
  const ear = (sx) => {
    const y = P.ears === 'flat' ? hy - 3.3 : hy - 4.4;
    lay.ellipse(cx + sx * 4.2, y, 1.8, 1.8, C.fur);
    return () => lay.ellipse(cx + sx * 4.2, y, 0.9, 0.9, C.pink, 0, true);
  };
  const iL = ear(-1), iR = ear(1);
  lay.ellipse(cx, hy + 0.6, 5.9, 5.0, C.fur);
  iL(); iR();
  // garis gelap di dahi
  lay.set(hx - 1, hy - 4, C.shade); lay.set(hx, hy - 4, C.shade); lay.set(hx - 1, hy - 3, C.shade); lay.set(hx, hy - 3, C.shade);
  const pr = P.cheeks ? 1 : 0; // pipi menggembung saat menyimpan makanan
  lay.ellipse(cx - 3.6 - pr * 0.6, hy + 2.3, 2.1 + pr, 1.8 + pr * 0.8, C.cream, 0, true);
  lay.ellipse(cx + 3.6 + pr * 0.6, hy + 2.3, 2.1 + pr, 1.8 + pr * 0.8, C.cream, 0, true);
  lay.ellipse(cx, hy + 2.6, 2, 1.4, C.cream, 0, true);
  if (P.blush) { lay.set(hx - 5, hy + 1, C.pink); lay.set(hx + 4, hy + 1, C.pink); }
  lay.set(hx - 1, hy + 1, C.pink); lay.set(hx, hy + 1, C.pink);
  frontFace(lay, hx, hy, P);
  stamp(canvas, lay);
}
function drawHeadHamsterSide(canvas, hx, hy, P) {
  const lay = new Layer();
  const ey = P.ears === 'flat' ? hy - 3.3 : hy - 4.4;
  lay.ellipse(hx - 2, ey, 1.8, 1.8, C.fur);
  lay.ellipse(hx, hy + 0.6, 5.0, 4.6, C.fur);
  lay.ellipse(hx - 2, ey, 0.9, 0.9, C.pink, 0, true);
  lay.ellipse(hx + 3.8, hy + 1.4, 1.8, 1.6, C.fur);
  const pr = P.cheeks ? 1 : 0;
  lay.ellipse(hx + 1, hy + 2.5, 2.3 + pr, 1.8 + pr * 0.8, C.cream, 0, true);
  lay.set(hx - 2, hy - 3, C.shade); lay.set(hx - 1, hy - 4, C.shade);
  lay.set(hx + 5, hy + 1, C.pink);
  if (P.blush) lay.set(hx + 2, hy + 1, C.pink);
  sideEye(lay, hx + 2, hy - 1, P);
  if (P.mouth === 'open' || P.mouth === 'big') lay.set(hx + 5, hy + 3, C.outline);
  stamp(canvas, lay);
}

function frontFace(lay, hx, hy, P) {
  // mata (kiri: kolom hx-4..hx-3, kanan: hx+2..hx+3)
  const E = C.eye, W = FX.white, O = C.outline;
  const eyeL = hx - 4, eyeR = hx + 2;
  const both = (fn) => { fn(eyeL, -1); fn(eyeR, 1); };
  switch (P.eyes) {
    case 'closed':
      both((x) => { lay.set(x - 1, hy, O); lay.set(x, hy, O); lay.set(x + 1, hy, O); });
      break;
    case 'sleep': // ‿
      both((x) => { lay.set(x - 1, hy - 1, O); lay.set(x, hy, O); lay.set(x + 1, hy - 1, O); });
      break;
    case 'happy': // ^
      both((x) => { lay.set(x - 1, hy, O); lay.set(x, hy - 1, O); lay.set(x + 1, hy, O); });
      break;
    case 'half':
      both((x) => { lay.set(x - 1, hy - 1, O); lay.set(x, hy - 1, O); lay.set(x + 1, hy - 1, O); lay.set(x, hy, E); lay.set(x + 1, hy, E); });
      break;
    case 'wide':
      both((x) => {
        for (let yy = hy - 2; yy <= hy; yy++) { lay.set(x, yy, E); lay.set(x + 1, yy, E); }
        lay.set(x, hy - 2, W);
      });
      break;
    case 'angry':
      both((x, s) => {
        lay.set(x, hy, E); lay.set(x + 1, hy, E); lay.set(x, hy - 1, E); lay.set(x + 1, hy - 1, E);
        // alis turun ke arah tengah
        if (s < 0) { lay.set(x - 1, hy - 3, O); lay.set(x, hy - 2, O); lay.set(x + 1, hy - 2, O); }
        else { lay.set(x + 2, hy - 3, O); lay.set(x + 1, hy - 2, O); lay.set(x, hy - 2, O); }
      });
      break;
    case 'sad':
      both((x, s) => {
        lay.set(x, hy, E); lay.set(x + 1, hy, E); lay.set(x, hy - 1, E); lay.set(x + 1, hy - 1, E);
        lay.set(x + (s < 0 ? 0 : 1), hy - 1, W);
        if (s < 0) { lay.set(x - 1, hy - 2, O); lay.set(x, hy - 3, O); }
        else { lay.set(x + 2, hy - 2, O); lay.set(x + 1, hy - 3, O); }
      });
      break;
    case 'dizzy':
      both((x) => { lay.set(x - 1, hy - 1, O); lay.set(x + 1, hy - 1, O); lay.set(x, hy, O); lay.set(x - 1, hy + 1 - 1 + 1, O); lay.set(x + 1, hy, O); });
      break;
    case 'look': // melirik ke atas
      both((x) => { lay.set(x, hy - 2, E); lay.set(x + 1, hy - 2, E); lay.set(x, hy - 1, E); lay.set(x + 1, hy - 1, W); });
      break;
    default: // open
      both((x) => {
        lay.set(x, hy, E); lay.set(x + 1, hy, E); lay.set(x, hy - 1, W); lay.set(x + 1, hy - 1, E);
      });
  }
  // mulut
  const P_ = C.pink;
  switch (P.mouth) {
    case 'open':
      lay.set(hx - 1, hy + 2, O); lay.set(hx, hy + 2, O);
      lay.set(hx - 1, hy + 3, P_); lay.set(hx, hy + 3, P_);
      break;
    case 'big':
      for (let x = hx - 2; x <= hx + 1; x++) { lay.set(x, hy + 2, O); lay.set(x, hy + 3, O); lay.set(x, hy + 4, O); }
      lay.set(hx - 1, hy + 4, P_); lay.set(hx, hy + 4, P_); lay.set(hx - 1, hy + 3, P_); lay.set(hx, hy + 3, P_);
      break;
    case 'tongue':
      lay.set(hx - 2, hy + 2, O); lay.set(hx + 1, hy + 2, O); lay.set(hx - 1, hy + 3, O); lay.set(hx, hy + 3, P_); lay.set(hx, hy + 4, P_);
      break;
    case 'flat':
      lay.set(hx - 1, hy + 3, O); lay.set(hx, hy + 3, O);
      break;
    case 'frown':
      lay.set(hx - 2, hy + 3, O); lay.set(hx - 1, hy + 2, O); lay.set(hx, hy + 2, O); lay.set(hx + 1, hy + 3, O);
      break;
    case 'none':
      break;
    default: // w
      lay.set(hx - 2, hy + 2, O); lay.set(hx - 1, hy + 3, O); lay.set(hx, hy + 3, O); lay.set(hx + 1, hy + 2, O);
  }
}

function drawHead(canvas, hx, hy, P) {
  if (P.view === 'side') return drawHeadSide(canvas, hx, hy, P);
  if (SP === 'anjing') return drawHeadDog(canvas, hx, hy, P);
  if (SP === 'hamster') return drawHeadHamster(canvas, hx, hy, P);
  const lay = new Layer();
  const ear = (sx) => {
    const m = (p) => [hx + sx * p[0], hy + p[1]];
    let outer, inner;
    if (P.ears === 'flat') {
      outer = [[-6.2, 0.5], [-10, -1.5], [-4.2, -4.9]];
      inner = [[-6.6, -1.2], [-8.8, -1.8], [-5.2, -3.9]];
    } else if (P.ears === 'perk') {
      outer = [[-6.5, -2], [-6, -10.8], [-1.5, -4.5]];
      inner = [[-5, -3.5], [-5.4, -9], [-2.6, -4.5]];
    } else if (P.ears === 'droop') {
      outer = [[-6.5, -1.5], [-8.5, -7], [-2.5, -4.8]];
      inner = [[-6, -3], [-7.4, -6], [-3.8, -4.6]];
    } else {
      outer = [[-6.5, -2], [-5.5, -9.5], [-1.5, -4.5]];
      inner = [[-5, -3.5], [-5, -8], [-2.6, -4.5]];
    }
    lay.tri(m(outer[0]), m(outer[1]), m(outer[2]), C.fur);
    return () => lay.tri(m(inner[0]), m(inner[1]), m(inner[2]), C.pink, true);
  };
  const innerL = ear(1), innerR = ear(-1);
  lay.ellipse(hx, hy, 6.5, 5.5, C.fur);
  innerL(); innerR();
  // belang dahi
  lay.set(hx - 1, hy - 5, C.stripe); lay.set(hx, hy - 5, C.stripe);
  lay.set(hx - 1, hy - 4, C.stripe); lay.set(hx, hy - 4, C.stripe);
  lay.set(hx - 3, hy - 4, C.stripe); lay.set(hx + 2, hy - 4, C.stripe);
  // pipi kanan-kiri (belang)
  lay.set(hx - 6, hy + 1, C.stripe); lay.set(hx + 5, hy + 1, C.stripe);
  // moncong
  lay.ellipse(hx, hy + 2.6, 3.6, 2, C.cream, 0, true);
  if (P.blush) {
    lay.set(hx - 5, hy + 1, C.pink); lay.set(hx - 4, hy + 1, C.pink);
    lay.set(hx + 3, hy + 1, C.pink); lay.set(hx + 4, hy + 1, C.pink);
  }
  // hidung
  lay.set(hx - 1, hy + 1, C.pink); lay.set(hx, hy + 1, C.pink);
  frontFace(lay, hx, hy, P);
  stamp(canvas, lay);
}

// ---------------------------------------------------------------- definisi animasi
// Setiap animasi: { frames: [pose...], fps, loop, desc }
const A = {};
const def = (name, desc, fps, loop, frames) => { A[name] = { desc, fps, loop, frames }; };
const seq = (a, b, n, mod) => Array.from({ length: n }, (_, i) => {
  const p = lerp(clone(a), clone(b), n === 1 ? 1 : i / (n - 1));
  if (mod) mod(p, i);
  return p;
});

// 1. idle berdiri: ekor bergoyang, berkedip
// Kebanyakan menatap ke depan (arah badan), sesekali menoleh ke layar.
def('idle', 'Berdiri santai, ekor bergoyang, sesekali menoleh ke layar & berkedip', 6, true,
  Array.from({ length: 24 }, (_, i) => pose(STAND, (p) => {
    p.tail.a = -130 + 10 * sin(i, 8); p.tail.curl = 12 + 3 * cos(i, 8);
    if (i === 5 || i === 13 || i === 21) p.eyes = 'closed';
    if (i % 4 === 2) p.rear.cy -= 0.3;
    p.view = i >= 18 ? 'front' : 'side';
    if (p.view === 'side') p.head.x += 1;
  })));

// 2. jalan
def('walk', 'Berjalan', 10, true, Array.from({ length: 6 }, (_, i) => pose(STAND, (p) => {
  const a = 2.6 * sin(i, 6);
  const lift = (ph) => Math.max(0, Math.cos((i / 6) * Math.PI * 2 + ph)) * 1.3;
  p.legs[0].x1 += a; p.legs[0].y1 -= lift(0);
  p.legs[3].x1 += a; p.legs[3].y1 -= lift(0);
  p.legs[1].x1 -= a; p.legs[1].y1 -= lift(Math.PI);
  p.legs[2].x1 -= a; p.legs[2].y1 -= lift(Math.PI);
  const bob = i % 3 === 0 ? 0 : -0.6;
  p.rear.cy += bob; p.front.cy += bob; p.head.y += i % 3 === 1 ? -1 : 0;
  p.tail.a = -135 + 8 * sin(i, 6); p.tail.curl = 10;
})));

// 3. lari
def('run', 'Berlari cepat (gallop)', 14, true, Array.from({ length: 6 }, (_, i) => pose(STAND, (p) => {
  p.rear.rx = 6.8; p.front.rx = 6.8; p.rear.cx = 16; p.front.cx = 27; p.rear.ry = 4.6; p.front.ry = 4.6;
  const s = sin(i, 6), c = cos(i, 6);
  p.rear.rot = 6 * s; p.front.rot = 6 * s;
  const up = Math.max(0, s) * 2;
  p.rear.cy -= up; p.front.cy -= up;
  p.legs[0].x0 = 14; p.legs[1].x0 = 16; p.legs[2].x0 = 28; p.legs[3].x0 = 30;
  p.legs.forEach((l) => { l.y0 -= up; });
  p.legs[0].x1 = 14 + 5 * c; p.legs[1].x1 = 16 + 5 * c;
  p.legs[2].x1 = 28 - 5 * c; p.legs[3].x1 = 30 - 5 * c;
  p.legs.forEach((l) => { l.y1 = G - up * 0.8; });
  p.head.x = 34; p.head.y = 23 - up;
  p.ears = 'flat'; p.mouth = 'w';
  p.tail = { x: 11, y: 27 - up, a: -175 + 6 * s, curl: 2, len: 10, r: 1.3 };
  if (i === 0) p.fx.push({ k: 'dust', x: 6, y: 34, noOutline: true });
})));

// 4. duduk
def('sit', 'Duduk santai, ekor melingkar bergerak', 5, true, Array.from({ length: 8 }, (_, i) => pose(SIT, (p) => {
  p.tail.curl = 11 + 4 * sin(i, 8);
  if (i === 6) p.eyes = 'closed';
})));

// 5-8. transisi
const STAND_TO_SIT = seq(STAND, SIT, 4);
def('stand_to_sit', 'Transisi berdiri → duduk', 10, false, STAND_TO_SIT);
def('sit_to_stand', 'Transisi duduk → berdiri', 10, false, [...STAND_TO_SIT].reverse().map(clone));
const SIT_TO_LIE = seq(SIT, LIE, 4);
def('sit_to_lie', 'Transisi duduk → rebahan', 8, false, SIT_TO_LIE);
def('lie_to_sit', 'Transisi rebahan → duduk', 8, false, [...SIT_TO_LIE].reverse().map(clone));

// 9. rebahan (loaf)
def('lie', 'Rebahan santai, bernapas pelan', 4, true, Array.from({ length: 6 }, (_, i) => pose(LIE, (p) => {
  p.rear.ry += 0.3 * sin(i, 6); p.front.ry += 0.3 * sin(i, 6);
  p.tail.curl = 10 + 3 * sin(i, 6, 1, 1);
  if (i === 4) p.eyes = 'closed'; else p.eyes = 'half';
})));

// 10. mengantuk
def('drowsy', 'Mengantuk, kepala terangguk-angguk', 3, true, Array.from({ length: 6 }, (_, i) => pose(LIE, (p) => {
  p.eyes = i % 3 === 2 ? 'closed' : 'half';
  p.head.y += i % 3 === 2 ? 1 : 0;
  p.ears = i % 3 === 2 ? 'droop' : 'up';
})));

// 11. tidur
def('sleep', 'Tidur meringkuk dengan Zzz', 2, true, Array.from({ length: 4 }, (_, i) => pose(SLEEP, (p) => {
  const b = i % 2 === 0 ? 0 : 0.5;
  p.rear.ry += b; p.front.ry += b * 0.6; p.rear.cy -= b * 0.5;
  const zs = [[34, 22, 'zSmall'], [37, 15, 'z'], [41, 9, 'z'], [44, 3, 'z']];
  for (let k = 0; k <= Math.min(i, 2); k++) {
    const z = zs[(k + (i > 2 ? 1 : 0))];
    p.fx.push({ k: z[2], x: z[0], y: z[1] });
  }
})));

// 12. bangun tidur
def('wake_up', 'Bangun tidur (meringkuk → rebahan → duduk)', 6, false, [
  ...seq(SLEEP, LIE, 3, (p, i) => { p.eyes = i < 2 ? 'sleep' : 'half'; }),
  ...seq(LIE, SIT, 3, (p, i) => { p.eyes = i === 2 ? 'open' : 'half'; }),
]);

// 13. menguap
def('yawn', 'Menguap lebar', 6, false, Array.from({ length: 7 }, (_, i) => pose(SIT, (p) => {
  const m = ['w', 'open', 'big', 'big', 'big', 'open', 'w'][i];
  p.mouth = m; p.eyes = i >= 1 && i <= 5 ? 'closed' : 'open';
  p.head.y -= i >= 2 && i <= 4 ? 1 : 0;
  p.ears = i >= 2 && i <= 4 ? 'flat' : 'up';
  if (i >= 2 && i <= 4) p.fx.push({ k: 'sweat', x: 34, y: 10, noOutline: false });
})));

// 14. peregangan
def('stretch', 'Peregangan (play-bow lalu kaki belakang)', 6, false, [
  ...seq(STAND, BOW, 3),
  pose(BOW, (p) => { p.ox -= 0; }), pose(BOW),
  ...seq(BOW, BACKSTRETCH, 2),
  pose(BACKSTRETCH),
  ...seq(BACKSTRETCH, STAND, 2),
]);

// 15. menjilat / grooming
const GROOM = pose(SIT, (p) => {
  p.legs[3] = { x0: 27, y0: 28, x1: 29.5, y1: 23 };
  p.head.x = 27; p.head.y = 18; p.eyes = 'closed'; p.mouth = 'tongue';
});
def('groom', 'Menjilat kaki depan lalu mengusap wajah', 8, true, Array.from({ length: 8 }, (_, i) => pose(GROOM, (p) => {
  if (i < 4) { // jilat paw
    p.legs[3].y1 = 23 + (i % 2); p.mouth = i % 2 ? 'tongue' : 'w'; p.head.y = 18 + (i % 2);
  } else { // usap wajah
    const k = i - 4;
    p.legs[3].x1 = 30 - k * 0.8; p.legs[3].y1 = 19 + (k % 2) * 1.5;
    p.head.x = 27 + (k % 2); p.mouth = 'w';
  }
})));

// 16. makan
const EAT = pose(STAND, (p) => {
  p.rear.cy = 28.5; p.front.cy = 30; p.front.rot = 12;
  p.legs[2].y0 = 32; p.legs[3].y0 = 32;
  p.head.x = 35; p.head.y = 29; p.eyes = 'closed';
  p.tail = { x: 12, y: 26, a: -105, curl: 10, len: 10, r: 1.3 };
});
def('eat', 'Makan dari mangkuk (kepala menunduk)', 6, true, Array.from({ length: 4 }, (_, i) => pose(EAT, (p) => {
  p.head.y += i % 2; p.mouth = i % 2 ? 'open' : 'w'; p.eyes = i === 3 ? 'happy' : 'closed';
  p.tail.a = -105 + 8 * sin(i, 4);
})));

// 17. minum/menjilat mangkuk -> variasi makan dengan lidah
def('lick_bowl', 'Menjilat sisa makanan', 8, true, Array.from({ length: 4 }, (_, i) => pose(EAT, (p) => {
  p.mouth = i % 2 ? 'tongue' : 'w'; p.head.y += i % 2;
})));

// 18. senang
def('happy', 'Senang: mata ^^, ekor bergoyang, hati', 8, true, Array.from({ length: 6 }, (_, i) => pose(SIT, (p) => {
  p.eyes = 'happy'; p.blush = true; p.mouth = i % 3 === 0 ? 'open' : 'w';
  p.tail.curl = 13 + 6 * sin(i, 6); p.tail.a = -180 - 10 * sin(i, 6);
  p.head.y -= i % 2 ? 1 : 0;
  p.fx.push({ k: 'heart', x: 34 + (i % 2), y: 8 - (i % 3) });
  if (i % 2 === 0) p.fx.push({ k: 'sparkle', x: 16, y: 10 + (i % 4) });
})));

// 19. mendengkur (dielus saat rebahan)
def('purr', 'Mendengkur puas sambil rebahan, hati melayang', 5, true, Array.from({ length: 6 }, (_, i) => pose(LIE, (p) => {
  p.eyes = 'happy'; p.blush = true; p.mouth = 'w';
  p.rear.ry += 0.25 * (i % 2); p.front.ry += 0.25 * (i % 2);
  p.tail.curl = 10 + 3 * sin(i, 6);
  p.fx.push({ k: 'heartSmall', x: 36, y: 20 - i * 2 });
  if (i >= 3) p.fx.push({ k: 'heartSmall', x: 25, y: 24 - (i - 3) * 3 });
})));

// 20. dielus
def('pet', 'Dielus: mata terpejam nikmat, telinga turun', 6, true, Array.from({ length: 4 }, (_, i) => pose(SIT, (p) => {
  p.eyes = 'happy'; p.blush = true; p.ears = i % 2 ? 'flat' : 'droop'; p.head.y += 1 + (i % 2) * 0.5;
  p.head.x += i % 2;
  p.fx.push({ k: 'heartSmall', x: 34, y: 9 - (i % 2) });
})));

// 21. sedih
def('sad', 'Sedih: kepala tertunduk, telinga turun, air mata', 4, true, Array.from({ length: 6 }, (_, i) => pose(SIT, (p) => {
  p.eyes = 'sad'; p.ears = 'droop'; p.mouth = 'frown';
  p.head.y = 20; p.head.x = 27;
  p.tail = { x: 13, y: 36, a: -180, curl: 1, len: 10, r: 1.3 };
  const tearY = 21 + i;
  p.fx.push({ k: 'tear', x: 23, y: tearY, noOutline: true });
})));

// 22. lapar
def('hungry', 'Lapar: mengeong minta makan, bayangan ikan', 6, true, Array.from({ length: 6 }, (_, i) => pose(SIT, (p) => {
  p.eyes = 'wide'; p.mouth = i % 3 === 0 ? 'big' : (i % 3 === 1 ? 'open' : 'w');
  p.head.y -= i % 3 === 0 ? 1 : 0;
  p.fx.push({ k: 'fish', x: 35, y: 3 + (i % 2) });
  if (i % 2) p.fx.push({ k: 'sweat', x: 21, y: 10 });
})));

// 23. marah / kesal
def('angry', 'Marah: punggung melengkung, ekor mengembang, mendesis', 8, true, Array.from({ length: 4 }, (_, i) => pose(ARCH, (p) => {
  p.ox += i % 2 ? 0.5 : -0.5;
  p.tail.curl = 2 + (i % 2) * 2;
  p.fx.push({ k: i % 2 ? 'angerBig' : 'anger', x: 37 - (i % 2), y: 12 - (i % 2) });
})));

// 24. ngambek (grumpy, duduk membelakangi)
def('grumpy', 'Ngambek: duduk cemberut, mata setengah', 4, true, Array.from({ length: 4 }, (_, i) => pose(SIT, (p) => {
  p.eyes = 'half'; p.mouth = 'frown'; p.ears = 'flat';
  p.tail.curl = 4 + 4 * (i % 2); p.tail.a = -180 + 10 * (i % 2);
  p.fx.push({ k: 'anger', x: 33, y: 9 + (i % 2) });
})));

// 25. penasaran
def('curious', 'Penasaran: telinga tegak, kepala miring, tanda tanya', 6, true, Array.from({ length: 8 }, (_, i) => pose(SIT, (p) => {
  p.eyes = i < 4 ? 'wide' : 'look'; p.ears = 'perk'; p.mouth = 'none';
  p.head.x += i < 4 ? 1 : -0; p.head.y += i < 4 ? 0 : -1;
  p.tail.curl = 11 + 6 * sin(i, 8, 2);
  p.fx.push({ k: 'question', x: 35, y: 3 + (i % 2) });
})));

// 26. kaget
def('surprised', 'Kaget: melompat kecil, tanda seru', 10, false, [
  pose(STAND, (p) => { p.eyes = 'wide'; }),
  pose(STAND, (p) => { moveAll(p, 0, -4); p.eyes = 'wide'; p.mouth = 'open'; p.ears = 'perk'; p.tail.r = 2; p.tail.a = -100; p.legs.forEach((l) => { l.y1 -= 1; }); p.fx.push({ k: 'bang', x: 39, y: 6 }); }),
  pose(STAND, (p) => { moveAll(p, 0, -5); p.eyes = 'wide'; p.mouth = 'open'; p.ears = 'perk'; p.tail.r = 2; p.tail.a = -95; p.fx.push({ k: 'bang', x: 39, y: 5 }); }),
  pose(STAND, (p) => { moveAll(p, 0, -2); p.eyes = 'wide'; p.ears = 'perk'; p.tail.r = 1.8; p.fx.push({ k: 'bang', x: 39, y: 6 }); }),
  pose(CROUCH, (p) => { p.eyes = 'wide'; p.ears = 'up'; }),
  pose(STAND, (p) => { p.eyes = 'wide'; p.mouth = 'w'; }),
]);

// 27. lompat
const AIR_UP = pose(STAND, (p) => {
  moveAll(p, 1, -7); p.rear.rot = -20; p.front.rot = -20; p.front.cy -= 2; p.rear.cy += 1;
  p.legs[2] = { x0: 27, y0: 28, x1: 31, y1: 25 }; p.legs[3] = { x0: 29, y0: 28, x1: 33, y1: 26 };
  p.legs[0] = { x0: 15, y0: 32, x1: 10, y1: 36 }; p.legs[1] = { x0: 17, y0: 32, x1: 12, y1: 37 };
  p.head.y = 19; p.tail = { x: 12, y: 30, a: 175, curl: -2, len: 10, r: 1.3 };
});
const AIR_TOP = pose(STAND, (p) => {
  moveAll(p, 2, -9);
  p.legs[2] = { x0: 27, y0: 31, x1: 30, y1: 34 }; p.legs[3] = { x0: 29, y0: 31, x1: 32, y1: 34 };
  p.legs[0] = { x0: 15, y0: 31, x1: 12, y1: 34 }; p.legs[1] = { x0: 17, y0: 31, x1: 14, y1: 34 };
  p.tail = { x: 12, y: 27, a: -170, curl: 6, len: 10, r: 1.3 };
});
const AIR_DOWN = pose(STAND, (p) => {
  moveAll(p, 3, -5); p.rear.rot = 15; p.front.rot = 15; p.front.cy += 1.5; p.rear.cy -= 1;
  p.legs[2] = { x0: 27, y0: 32, x1: 29, y1: 38 }; p.legs[3] = { x0: 29, y0: 32, x1: 31, y1: 38 };
  p.legs[0] = { x0: 15, y0: 30, x1: 12, y1: 32 }; p.legs[1] = { x0: 17, y0: 30, x1: 14, y1: 32 };
  p.head.y = 24; p.tail = { x: 12, y: 25, a: -120, curl: 4, len: 10, r: 1.3 };
});
def('jump', 'Melompat: ancang-ancang, melayang, mendarat', 12, false, [
  pose(CROUCH, (p) => { p.eyes = 'open'; p.ears = 'up'; }),
  pose(CROUCH, (p) => { p.eyes = 'open'; p.ears = 'up'; moveAll(p, 0, 0.5); }),
  AIR_UP, AIR_TOP, AIR_TOP, AIR_DOWN,
  pose(CROUCH, (p) => { moveAll(p, 3, 0); p.eyes = 'open'; p.ears = 'up'; p.fx.push({ k: 'dust', x: 10, y: 35, noOutline: true }); }),
  pose(STAND, (p) => { moveAll(p, 3, 0); }),
]);

// 28. jatuh (setelah dilepas dari drag)
def('fall', 'Jatuh: kaki terbuka panik', 10, true, Array.from({ length: 4 }, (_, i) => pose(STAND, (p) => {
  moveAll(p, 0, -3);
  const f = i % 2 ? 1.5 : -1.5;
  p.legs[0] = { x0: 15, y0: 31, x1: 10 + f, y1: 36 }; p.legs[1] = { x0: 17, y0: 31, x1: 13 - f, y1: 37 };
  p.legs[2] = { x0: 27, y0: 31, x1: 31 - f, y1: 36 }; p.legs[3] = { x0: 29, y0: 31, x1: 34 + f, y1: 37 };
  p.eyes = 'wide'; p.mouth = 'open'; p.ears = 'perk';
  p.tail = { x: 12, y: 27, a: -100 + f * 4, curl: 2, len: 10, r: 1.9 };
  p.fx.push({ k: 'sweat', x: 37, y: 6 + (i % 2) });
})));

// 29. mendarat
def('land', 'Mendarat: tertekan lalu pulih', 10, false, [
  pose(CROUCH, (p) => { p.eyes = 'closed'; p.ears = 'flat'; p.fx.push({ k: 'dust', x: 8, y: 35, noOutline: true }); p.fx.push({ k: 'dust', x: 36, y: 35, noOutline: true }); }),
  pose(CROUCH, (p) => { p.eyes = 'open'; p.ears = 'up'; }),
  pose(STAND, (p) => { p.eyes = 'open'; }),
]);

// 30. menggantung (sedang di-drag)
def('dangle', 'Diangkat kursor: badan & kaki menggantung, bergoyang', 6, true, Array.from({ length: 4 }, (_, i) => pose(DANGLE, (p) => {
  const s = [0, 1, 0, -1][i];
  p.legs[0].x1 += s; p.legs[1].x1 += s; p.legs[2].x1 += s * 0.5; p.legs[3].x1 += s * 0.5;
  p.rear.cx += s * 0.4;
  p.tail.a = 95 - s * 12; p.tail.curl = s * 4;
  p.eyes = i === 2 ? 'closed' : 'wide';
})));

// 31. diangkat & meronta (drag lama / digoyang)
def('dangle_struggle', 'Meronta saat diangkat terlalu lama', 10, true, Array.from({ length: 4 }, (_, i) => pose(DANGLE, (p) => {
  const s = i % 2 ? 2 : -2;
  p.legs[0].x1 += s; p.legs[1].x1 -= s; p.legs[2].x1 -= s; p.legs[3].x1 += s;
  p.legs[2].y1 -= 2; p.legs[3].y1 -= 2;
  p.eyes = 'angry'; p.mouth = 'big'; p.ears = 'flat';
  p.tail.r = 1.8; p.tail.curl = s * 5;
  p.fx.push({ k: 'anger', x: 31, y: 2 });
})));

// 32. mengendap (siap menerkam)
def('crouch', 'Mengendap: pantat bergoyang siap menerkam', 10, true, Array.from({ length: 4 }, (_, i) => pose(CROUCH, (p) => {
  const w = [0, 1, 0, -1][i];
  p.rear.cx += w * 0.8; p.rear.cy -= Math.abs(w) * 0.5;
  p.legs[0].x0 += w * 0.8; p.legs[1].x0 += w * 0.8;
  p.tail.a = -170 + w * 8; p.tail.curl = 4 + w * 6;
})));

// 33. menerkam
def('pounce', 'Menerkam ke depan', 12, false, [
  pose(CROUCH),
  pose(AIR_UP, (p) => { moveAll(p, 2, 3); p.eyes = 'wide'; p.ears = 'flat'; p.mouth = 'open'; }),
  pose(AIR_TOP, (p) => { moveAll(p, 4, 4); p.legs[2] = { x0: 27, y0: 30, x1: 34, y1: 31 }; p.legs[3] = { x0: 29, y0: 30, x1: 36, y1: 32 }; p.eyes = 'wide'; p.ears = 'flat'; }),
  pose(CROUCH, (p) => { moveAll(p, 6, 0); p.legs[2].x1 = 33; p.legs[3].x1 = 35.5; p.eyes = 'happy'; p.ears = 'up'; p.fx.push({ k: 'sparkle', x: 40, y: 28 }); }),
  pose(CROUCH, (p) => { moveAll(p, 6, 0); p.eyes = 'open'; p.ears = 'up'; }),
]);

// 34. memukul bola
def('play_bat', 'Bermain: memukul-mukul dengan kaki depan', 10, true, Array.from({ length: 6 }, (_, i) => pose(SIT, (p) => {
  const k = i % 3;
  const paws = [{ x1: 27.5, y1: G }, { x1: 31, y1: 31 }, { x1: 34, y1: 34 }];
  p.legs[3] = { x0: 27.5, y0: 30, ...paws[k] };
  if (i >= 3) { p.legs[3] = { x0: 27.5, y0: 30, x1: 27.5, y1: G }; p.legs[2] = { x0: 25, y0: 30, ...[{ x1: 25, y1: G }, { x1: 30, y1: 30 }, { x1: 33, y1: 33 }][k] }; }
  p.eyes = 'wide'; p.ears = 'perk'; p.mouth = k === 1 ? 'open' : 'w';
  p.head.x = 28; p.head.y = 19;
  p.tail.curl = 12 + 6 * sin(i, 6);
})));

// 35. berguling (main sambil telentang) — memakai rebahan + kaki di atas
def('roll', 'Berguling manja memperlihatkan perut', 6, true, Array.from({ length: 4 }, (_, i) => pose(LIE, (p) => {
  p.rear = { cx: 21, cy: 33, rx: 9, ry: 4, rot: 0 }; p.front = { cx: 27, cy: 33, rx: 5, ry: 4, rot: 0 };
  p.belly = { cx: 24, cy: 30, rx: 8, ry: 2.5 };
  const w = i % 2 ? 1 : -1;
  p.legs = [
    { x0: 17, y0: 31, x1: 15 + w, y1: 26 }, { x0: 19, y0: 31, x1: 19 - w, y1: 25 },
    { x0: 27, y0: 31, x1: 26 + w, y1: 26 }, { x0: 29, y0: 31, x1: 30 - w, y1: 25 },
  ];
  p.hide = [false, false, false, false];
  p.head = { x: 33, y: 31 }; p.eyes = 'happy'; p.blush = true; p.mouth = 'open';
  p.tail = { x: 12, y: 34, a: 180, curl: 8 * w, len: 9, r: 1.3 };
  if (i % 2) p.fx.push({ k: 'heartSmall', x: 38, y: 22 });
})));

// 36. bicara / mengeong
def('talk', 'Mengeong / berbicara (dipakai bersama speech bubble)', 6, true, Array.from({ length: 4 }, (_, i) => pose(SIT, (p) => {
  p.mouth = ['w', 'open', 'big', 'open'][i]; p.head.y -= i === 2 ? 1 : 0;
  p.fx.push({ k: 'note', x: 35, y: 6 + (i % 2) });
})));

// 37. naik level
def('level_up', 'Naik level: melompat girang dengan kilauan', 8, false, Array.from({ length: 8 }, (_, i) => pose(SIT, (p) => {
  const h = [0, -2, -4, -5, -4, -2, 0, 0][i];
  moveAll(p, 0, h); p.eyes = 'happy'; p.blush = true; p.mouth = 'open'; p.ears = 'perk';
  p.fx.push({ k: 'sparkle', x: 12 + (i % 3) * 2, y: 8 + (i % 2) * 3 });
  p.fx.push({ k: 'sparkle', x: 38 - (i % 3), y: 12 - (i % 2) * 3 });
  p.fx.push({ k: 'sparkleSmall', x: 20 + i, y: 3, noOutline: true });
})));

// 38. pusing (setelah dikocok)
def('dizzy', 'Pusing setelah digoyang-goyang', 6, true, Array.from({ length: 4 }, (_, i) => pose(SIT, (p) => {
  p.eyes = 'dizzy'; p.mouth = 'tongue'; p.ears = 'droop';
  p.head.x += [0, 1, 0, -1][i];
  p.fx.push({ k: 'swirl', x: 25 + [0, 2, 4, 2][i], y: 6 + [2, 0, 2, 4][i] });
  p.fx.push({ k: 'sparkleSmall', x: 31 - [0, 2, 4, 2][i], y: 6 + [2, 4, 2, 0][i], noOutline: true });
})));

// 39. mencakar (menggaruk tembok/tanah)
def('scratch', 'Menggaruk/mengasah kuku', 10, true, Array.from({ length: 4 }, (_, i) => pose(STAND, (p) => {
  p.rear.cy += 1; p.front.cy -= 2; p.front.rot = -25; p.rear.rot = -10;
  p.head = { x: 32, y: 17 };
  const k = i % 2;
  p.legs[2] = { x0: 28, y0: 27, x1: 33, y1: 21 + k * 3 };
  p.legs[3] = { x0: 30, y0: 27, x1: 35, y1: 24 - k * 3 };
  p.eyes = 'closed'; p.mouth = 'w';
  p.tail.a = -120 + (k ? 6 : -6);
})));

// 40. mengendus (melihat ke bawah)
def('sniff', 'Mengendus tanah dengan penasaran', 8, true, Array.from({ length: 4 }, (_, i) => pose(EAT, (p) => {
  p.head.y = 29 + (i % 2) * 0.5; p.head.x = 35 + (i === 2 ? 1 : 0);
  p.eyes = 'open'; p.mouth = 'none';
  p.tail.a = -120 + 6 * sin(i, 4);
  if (i === 1) p.fx.push({ k: 'dots', x: 40, y: 22 });
})));

// 41-42. memanjat dinding (dinding ada di sisi KANAN frame, kolom ±37)
const CLIMB = {
  ...STAND,
  rear: { cx: 29, cy: 30, rx: 4.5, ry: 6, rot: 0 },
  front: { cx: 30, cy: 22, rx: 4.8, ry: 6, rot: 0 },
  belly: { cx: 27.5, cy: 26, rx: 1.6, ry: 6 },
  legs: [
    { x0: 31, y0: 19, x1: 36, y1: 16 },
    { x0: 31, y0: 24, x1: 36, y1: 24 },
    { x0: 31, y0: 30, x1: 36, y1: 29 },
    { x0: 31, y0: 34, x1: 36, y1: 36 },
  ],
  head: { x: 30, y: 12 },
  eyes: 'look', mouth: 'w', ears: 'up',
  tail: { x: 28, y: 35, a: 100, curl: 4, len: 9, r: 1.3 },
};
def('climb', 'Memanjat dinding/tepi layar', 8, true, Array.from({ length: 4 }, (_, i) => pose(CLIMB, (p) => {
  const k = i % 2 ? 1 : -1;
  p.legs[0].y1 += -2 * k; p.legs[1].y1 += 2 * k; p.legs[2].y1 += 2 * k; p.legs[3].y1 += -2 * k;
  p.rear.cy += i === 1 || i === 3 ? -0.5 : 0; p.head.y += i === 1 ? -1 : 0;
  p.tail.curl = 4 + 6 * k;
})));
def('wall_idle', 'Menempel di dinding, melihat-lihat', 4, true, Array.from({ length: 6 }, (_, i) => pose(CLIMB, (p) => {
  p.eyes = i === 4 ? 'closed' : (i < 2 ? 'open' : 'look');
  p.tail.curl = 4 + 8 * sin(i, 6); p.tail.a = 100 + 10 * sin(i, 6, 1, 1);
  if (i === 2 || i === 3) p.head.x -= 1;
})));

// 43. melompat jauh (melayang di udara, dipakai saat naik/turun jendela)
def('leap', 'Melayang saat melompat ke atas jendela / turun', 10, true, Array.from({ length: 2 }, (_, i) => pose(STAND, (p) => {
  p.rear.rx = 6.8; p.front.rx = 6.8; p.rear.ry = 4.4; p.front.ry = 4.4;
  p.rear.cy = 27; p.front.cy = 26.5;
  p.legs[2] = { x0: 28, y0: 28, x1: 34, y1: 25 + i }; p.legs[3] = { x0: 30, y0: 28, x1: 36, y1: 26 + i };
  p.legs[0] = { x0: 15, y0: 29, x1: 9, y1: 32 - i }; p.legs[1] = { x0: 17, y0: 29, x1: 11, y1: 33 - i };
  p.head = { x: 34, y: 21 }; p.ears = 'flat'; p.eyes = 'wide'; p.mouth = 'w';
  p.tail = { x: 11, y: 26, a: 180, curl: -3 + i * 3, len: 10, r: 1.3 };
})));

// Hamster menyimpan makanan di pipi: pipi menggembung saat makan (diabaikan oleh kucing & anjing).
A.eat.frames.forEach((p, i) => { if (i > 0) p.cheeks = true; });
A.lick_bowl.frames.forEach((p) => { p.cheeks = true; });

// Kepala tampak samping (menghadap arah gerak) untuk gerakan & aktivitas; menatap layar hanya sesekali.
for (const name of ['walk', 'run', 'crouch', 'pounce', 'sniff', 'jump', 'leap', 'land', 'stretch', 'scratch', 'eat', 'lick_bowl', 'play_bat', 'climb']) {
  A[name].frames.forEach((p) => { p.view = 'side'; });
}

// ---------------------------------------------------------------- objek tambahan
// ---------------------------------------------------------------- aksesoris (lapisan terpisah, sama untuk semua warna)
// Digambar relatif terhadap posisi kepala (hx, hy) pada setiap frame.
const ACC_OUTLINE = '#2a1c16';
const ACCESSORIES = {
  topi: {
    label: 'Topi', slot: 'kepala',
    draw(lay, hx, hy, P) { // topi tinggi kecil di antara telinga
      if (P && P.view === 'side') hx -= 1;
      lay.fill((x, y) => y >= hy - 7 && y < hy - 6 && x >= hx - 4 && x < hx + 4, '#3a3f6b');
      lay.fill((x, y) => y >= hy - 11 && y < hy - 7 && x >= hx - 3 && x < hx + 3, '#4b5394');
      lay.fill((x, y) => y >= hy - 8 && y < hy - 7 && x >= hx - 3 && x < hx + 3, '#e5484d');
      lay.set(hx - 2, hy - 10, '#7d86d6');
    },
  },
  pita: {
    label: 'Pita', slot: 'kepala',
    draw(lay, hx, hy, P) { // pita merah muda di dekat telinga kanan
      const side = P && P.view === 'side';
      const x = side ? hx - 3 : hx + 3, y = side ? hy - 5 : hy - 6;
      lay.tri([x - 3, y - 2], [x - 3, y + 2], [x, y], '#ff6fa3');
      lay.tri([x + 3, y - 2], [x + 3, y + 2], [x, y], '#ff6fa3');
      lay.set(x, y, '#ffd1e3'); lay.set(x - 1, y, '#e0457f'); lay.set(x + 1, y, '#e0457f');
    },
  },
  kalung: {
    label: 'Kalung lonceng', slot: 'leher',
    draw(lay, hx, hy, P) { // kalung merah + lonceng emas di bawah dagu
      const bx = P && P.view === 'side' ? hx + 2 : hx;
      lay.fill((x, y) => y >= hy + 5 && y < hy + 6 && x >= bx - 4 && x < bx + 4, '#d93a3a');
      lay.ellipse(bx, hy + 7, 1.3, 1.3, '#ffcf3f');
      lay.set(bx, hy + 7, '#b8860b');
    },
  },
  kacamata: {
    label: 'Kacamata hitam', slot: 'wajah',
    draw(lay, hx, hy, P) { // dua lensa gelap + jembatan
      if (P && P.view === 'side') { // satu lensa + gagang ke telinga
        lay.fill((x, y) => y >= hy - 1 && y < hy + 1 && x >= hx + 1 && x < hx + 5, '#1d1f2b');
        lay.fill((x, y) => y >= hy - 1 && y < hy && x >= hx - 3 && x < hx + 1, '#1d1f2b');
        lay.set(hx + 2, hy - 1, '#8aa4ff');
        return;
      }
      lay.fill((x, y) => y >= hy - 1 && y < hy + 1 && x >= hx - 6 && x < hx - 2, '#1d1f2b');
      lay.fill((x, y) => y >= hy - 1 && y < hy + 1 && x >= hx + 1 && x < hx + 5, '#1d1f2b');
      lay.fill((x, y) => y >= hy - 1 && y < hy && x >= hx - 2 && x < hx + 1, '#1d1f2b');
      lay.set(hx - 5, hy - 1, '#8aa4ff'); lay.set(hx + 2, hy - 1, '#8aa4ff');
    },
  },
};
// Lapisan kondisi (bukan barang toko): kotor, sakit, busa mandi. draw(lay, hx, hy, P, ox, oy)
const CONDITIONS = {
  kotor: {
    label: 'Kotor', slot: 'kondisi', mask: true, outline: null,
    draw(lay, hx, hy, P, ox, oy) { // noda lumpur di badan & pipi
      const r = P.rear, f = P.front;
      const spot = (x, y, rx, ry, c) => lay.ellipse(x, y, rx, ry, c);
      spot(r.cx + ox - 2, r.cy + oy - 1, 1.6, 1.1, '#7a5a3a');
      spot(r.cx + ox + 2.5, r.cy + oy + 2, 1.2, 0.9, '#8d6b47');
      spot(f.cx + ox + 0.5, f.cy + oy + 1.5, 1.3, 1.0, '#7a5a3a');
      lay.set(hx + 3, hy + 3, '#7a5a3a'); lay.set(hx + 4, hy + 3, '#8d6b47');
      lay.set(hx - 5, hy - 2, '#8d6b47');
    },
    extra(lay, hx, hy, P, ox, oy) { // garis bau kehijauan di atas badan
      const x = P.rear.cx + ox, y = P.rear.cy + oy - P.rear.ry - 3;
      [[0, 0], [1, -1], [0, -2], [1, -3]].forEach(([dx, dy]) => lay.set(x + dx, y + dy, '#9ccf6a'));
      [[4, 1], [5, 0], [4, -1]].forEach(([dx, dy]) => lay.set(x + dx, y + dy, '#9ccf6a'));
    },
  },
  sakit: {
    label: 'Sakit', slot: 'kondisi', outline: ACC_OUTLINE,
    draw(lay, hx, hy, P) { // kompres es di kepala + termometer di mulut
      const side = P && P.view === 'side';
      const kx = side ? hx - 1 : hx, mx = side ? hx + 4 : hx + 1, my = side ? hy + 3 : hy + 4;
      lay.fill((x, y) => y >= hy - 8 && y < hy - 5 && x >= kx - 3 && x < kx + 3, '#9fd8ff');
      lay.set(kx - 2, hy - 8, '#d9f1ff'); lay.set(kx - 1, hy - 8, '#d9f1ff');
      lay.line(mx, my, mx + 4, my + 2, 0.5, '#ffffff');
      lay.set(mx + 4, my + 2, '#e53935');
    },
  },
  busa: {
    label: 'Busa mandi', slot: 'kondisi', outline: '#9ec9e8',
    draw(lay, hx, hy, P, ox, oy) { // gelembung sabun di kepala & badan
      const r = P.rear, f = P.front;
      const b = (x, y, rad) => lay.ellipse(x, y, rad, rad, '#ffffff');
      b(hx - 3, hy - 5, 2.2); b(hx + 2, hy - 6, 1.8); b(hx + 5, hy - 3, 1.3);
      b(r.cx + ox - 2, r.cy + oy - r.ry + 0.5, 2.4); b(r.cx + ox + 2, r.cy + oy - r.ry, 1.9);
      b(f.cx + ox, f.cy + oy - f.ry + 0.5, 1.8);
      b(r.cx + ox - 6, r.cy + oy - r.ry - 4, 1.1); b(hx + 7, hy - 8, 1.0);
    },
  },
};
let MASK_FRAME = null; // kanvas kucing (oranye) untuk frame yang sedang digambar
function drawAccessory(P, acc) {
  const ox = P.ox || 0, oy = P.oy || 0;
  const hx = Math.round(P.head.x + ox), hy = Math.round(P.head.y + oy);
  const lay = new Layer();
  acc.draw(lay, hx, hy, P, ox, oy);
  if (acc.mask && MASK_FRAME) { // hanya di atas bulu kucing, bukan di luar badan
    for (let i = 0; i < lay.px.length; i++) {
      const c = MASK_FRAME.px[i];
      if (!c || c === C.outline) lay.px[i] = null;
    }
  }
  if (acc.extra) acc.extra(lay, hx, hy, P, ox, oy);
  const out = new Layer();
  stamp(out, lay, acc.outline === undefined ? ACC_OUTLINE : acc.outline);
  return out;
}
function renderAccessories(manifest) {
  manifest.accessories = {};
  C = SPECIES_PALETTES[SP].oranye;
  for (const [key, acc] of Object.entries({ ...ACCESSORIES, ...CONDITIONS })) {
    const dir = path.join(OUT, spDir('aksesoris'), key);
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, a] of Object.entries(A)) {
      const frames = a.frames.map((P0) => { const P = sizePose(P0); MASK_FRAME = acc.mask ? drawCat(P) : null; return drawAccessory(P, acc); });
      const w = FRAME_W * frames.length;
      const buf = new Uint8Array(w * FRAME_H * 4);
      frames.forEach((f, i) => layerToRGBA(f, buf, w, i * FRAME_W, 0));
      fs.writeFileSync(path.join(dir, `${name}.png`), encodePNG(w, FRAME_H, buf));
    }
    manifest.accessories[key] = { label: acc.label, slot: acc.slot, dir: `${spDir('aksesoris')}/${key}` };
  }
}

// ---------------------------------------------------------------- mainan & makanan istimewa
function drawYarn() {
  const lay = new Layer(9, 9);
  lay.ellipse(4.5, 4.5, 3.6, 3.6, '#c77dff');
  lay.line(2, 2.5, 7, 6.5, 0.45, '#e9c4ff', true);
  lay.line(1.5, 5, 6, 1.5, 0.45, '#e9c4ff', true);
  lay.line(3, 7.5, 7.8, 3.5, 0.45, '#9b4fd6', true);
  const out = new Layer(9, 9);
  stamp(out, lay, C.outline);
  return out;
}
function drawMouse() {
  const lay = new Layer(12, 9);
  lay.ellipse(5.5, 5.5, 3.8, 2.6, '#a8a8b3');
  lay.ellipse(8.6, 4.6, 1.6, 1.6, '#a8a8b3');
  lay.ellipse(7.6, 2.8, 1.1, 1.1, '#f2a7b8');
  lay.set(9, 4, '#222222'); lay.set(10, 5, '#f2a7b8');
  lay.line(1.8, 5.8, 0.4, 4, 0.45, '#f2a7b8');
  const out = new Layer(12, 9);
  stamp(out, lay, C.outline);
  return out;
}
function drawBowl(full) {
  const lay = new Layer(16, 10);
  // makanan
  if (full === 'ikan') {
    lay.ellipse(7.5, 3.8, 4.8, 1.8, '#7fb8e6');
    lay.tri([11.5, 3.8], [14.5, 1.8], [14.5, 5.8], '#7fb8e6');
    lay.set(5, 3, '#2b2b2b'); lay.line(8, 3, 9, 4.5, 0.4, '#5d97c7');
  } else if (full === 'susu') {
    lay.ellipse(8, 4.8, 6, 1.6, '#fbfbff');
    lay.set(6, 4, '#ffffff'); lay.set(10, 5, '#e8e8f2');
  } else if (full === 'camilan') {
    lay.ellipse(8, 4.6, 5.5, 2.2, '#b5763a');
    [[5, 3], [8, 2], [11, 3], [7, 4], [10, 4]].forEach(([x, y]) => { lay.set(x, y, '#ffcf3f'); });
  } else if (full) {
    lay.ellipse(8, 4.5, 6, 2.5, '#9a5b2b');
    lay.set(5, 3, '#c07a3c'); lay.set(9, 2, '#c07a3c'); lay.set(11, 4, '#c07a3c'); lay.set(7, 4, '#7a4421');
  }
  lay.fill((x, y) => y >= 5 && y <= 9 && x >= 1 + (y - 5) * 0.4 && x <= 15 - (y - 5) * 0.4, '#5b8def');
  lay.fill((x, y) => y >= 5 && y < 6.2 && x >= 1 && x <= 15, '#8db3ff');
  lay.set(4, 7, '#ffffff'); lay.set(8, 7, '#ffffff'); lay.set(12, 7, '#ffffff'); // motif titik
  const out = new Layer(16, 10);
  stamp(out, lay, C.outline);
  return out;
}
function drawBall() {
  const lay = new Layer(9, 9);
  lay.ellipse(4.5, 4.5, 3.6, 3.6, '#ef5350');
  lay.line(1, 4.5, 8, 4.5, 0.6, '#ffffff', true);
  lay.set(3, 2, '#ffb3b3');
  const out = new Layer(9, 9);
  stamp(out, lay, C.outline);
  return out;
}
function drawIcon(size) {
  // kepala kucing saja
  const P = clone(STAND);
  const big = new Layer(24, 24);
  const head = new Layer();
  drawHead(head, 12, 14, { ...P, eyes: 'open', mouth: 'w', ears: 'up', blush: true });
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) big.set(x, y, head.get(x, y));
  return scaleLayer(big, size / 24);
}
function scaleLayer(lay, s) {
  const out = new Layer(Math.round(lay.w * s), Math.round(lay.h * s));
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) out.set(x, y, lay.get(Math.floor(x / s), Math.floor(y / s)));
  return out;
}

// ---------------------------------------------------------------- tulis PNG
function layerToRGBA(lay, target, tw, ox, oy) {
  for (let y = 0; y < lay.h; y++) {
    for (let x = 0; x < lay.w; x++) {
      const c = lay.get(x, y);
      if (!c) continue;
      const [r, g, b, a] = hex(c);
      const i = ((oy + y) * tw + (ox + x)) * 4;
      target[i] = r; target[i + 1] = g; target[i + 2] = b; target[i + 3] = a;
    }
  }
}
function writeLayer(file, lay) {
  const buf = new Uint8Array(lay.w * lay.h * 4);
  layerToRGBA(lay, buf, lay.w, 0, 0);
  fs.writeFileSync(file, encodePNG(lay.w, lay.h, buf));
}
function bounds(lay) {
  let x0 = lay.w, y0 = lay.h, x1 = -1, y1 = -1;
  for (let y = 0; y < lay.h; y++) for (let x = 0; x < lay.w; x++) {
    if (lay.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return x1 < 0 ? [0, 0, 0, 0] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

// Kucing tetap di folder lama (assets/sprites/<warna>), hewan lain di assets/sprites/<hewan>/<warna>.
const spDir = (sub) => (SP === 'kucing' ? sub : `${SP}/${sub}`);
function drawWheel() { // roda hamster (diputar oleh aplikasi)
  const N = 40, c = 19.5, lay = new Layer(N, N);
  lay.fill((x, y) => { const d = Math.hypot(x + 0.5 - c - 0.5, y + 0.5 - c - 0.5); return d >= 17 && d <= 19.4; }, '#5b8def');
  lay.fill((x, y) => { const d = Math.hypot(x + 0.5 - c - 0.5, y + 0.5 - c - 0.5); return d >= 17.6 && d <= 18.2; }, '#8fb3f7');
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    lay.line(c + Math.cos(a) * 3, c + Math.sin(a) * 3, c + Math.cos(a) * 17, c + Math.sin(a) * 17, 0.5, '#9db7e8');
  }
  lay.ellipse(c, c, 2.4, 2.4, '#3d6bc4');
  const out = new Layer(N, N);
  stamp(out, lay, '#2a3550');
  return out;
}
function renderPalette(key, manifest) {
  C = SPECIES_PALETTES[SP][key];
  const dir = path.join(OUT, spDir(key));
  fs.mkdirSync(dir, { recursive: true });
  const allFrames = [];
  for (const [name, a] of Object.entries(A)) {
    const frames = a.frames.map((P) => drawCat(sizePose(P)));
    const w = FRAME_W * frames.length;
    const buf = new Uint8Array(w * FRAME_H * 4);
    frames.forEach((f, i) => layerToRGBA(f, buf, w, i * FRAME_W, 0));
    fs.writeFileSync(path.join(dir, `${name}.png`), encodePNG(w, FRAME_H, buf));
    manifest.animations[name] = {
      file: `${name}.png`, frames: frames.length, fps: a.fps, loop: a.loop, desc: a.desc,
      bounds: frames.map(bounds),
    };
    allFrames.push(frames);
  }
  // lembar pratinjau: setiap baris satu animasi, skala 3x
  const S = 3, maxF = Math.max(...allFrames.map((f) => f.length));
  const pw = FRAME_W * maxF * S, ph = FRAME_H * allFrames.length * S;
  const pbuf = new Uint8Array(pw * ph * 4);
  allFrames.forEach((frames, row) => {
    for (let y = 0; y < FRAME_H * S; y++) for (let x = 0; x < pw; x++) {
      const i = ((row * FRAME_H * S + y) * pw + x) * 4;
      const v = row % 2 ? 200 : 214; pbuf[i] = v; pbuf[i + 1] = v; pbuf[i + 2] = v + 10; pbuf[i + 3] = 255;
    }
    frames.forEach((f, col) => layerToRGBA(scaleLayer(f, S), pbuf, pw, col * FRAME_W * S, row * FRAME_H * S));
  });
  fs.writeFileSync(path.join(dir, '_preview.png'), encodePNG(pw, ph, pbuf));
  return allFrames.reduce((n, f) => n + f.length, 0);
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(ICON_OUT, { recursive: true });
  let frames = 0;
  for (const sp of Object.keys(SPECIES_PALETTES)) {
    SP = sp;
    const pal = SPECIES_PALETTES[sp];
    const manifest = {
      generatedBy: 'tools/generate-sprites.js',
      species: sp, speciesLabel: SPECIES_LABEL[sp],
      frameWidth: FRAME_W, frameHeight: FRAME_H,
      groundRow: 37, facing: 'right',
      // setiap warna punya folder sendiri berisi PNG dengan nama yang sama
      colors: Object.fromEntries(Object.entries(pal).map(([k, p]) => [k, { label: p.label, dir: spDir(k), fur: p.fur }])),
      defaultColor: 'oranye',
      animations: {},
    };
    for (const key of Object.keys(pal)) {
      if (ONLY && key !== ONLY) continue;
      frames = renderPalette(key, manifest);
      console.log(`  ✓ ${SPECIES_LABEL[sp]} ${pal[key].label}`);
    }
    renderAccessories(manifest);
    fs.writeFileSync(path.join(OUT, sp === 'kucing' ? 'sprites.json' : `sprites-${sp}.json`), JSON.stringify(manifest, null, 2));
  }
  console.log(`  ✓ Aksesoris & kondisi: ${Object.keys({ ...ACCESSORIES, ...CONDITIONS }).join(', ')}`);
  SP = 'kucing';
  C = PALETTES.oranye;
  writeLayer(path.join(OUT, 'bowl_full.png'), drawBowl(true));
  writeLayer(path.join(OUT, 'bowl_empty.png'), drawBowl(false));
  writeLayer(path.join(OUT, 'ball.png'), drawBall());
  writeLayer(path.join(OUT, 'yarn.png'), drawYarn());
  writeLayer(path.join(OUT, 'mouse.png'), drawMouse());
  writeLayer(path.join(OUT, 'bowl_ikan.png'), drawBowl('ikan'));
  writeLayer(path.join(OUT, 'bowl_susu.png'), drawBowl('susu'));
  writeLayer(path.join(OUT, 'bowl_camilan.png'), drawBowl('camilan'));
  writeLayer(path.join(OUT, 'roda.png'), drawWheel());
  writeLayer(path.join(ICON_OUT, 'icon.png'), drawIcon(256));
  writeLayer(path.join(ICON_OUT, 'tray.png'), drawIcon(32));
  writeLayer(path.join(ICON_OUT, 'tray@2x.png'), drawIcon(64));

  console.log(`Selesai: 3 hewan × 4 warna × ${Object.keys(A).length} animasi, ${frames} frame per warna → ${path.relative(ROOT, OUT)}`);
}

main();
