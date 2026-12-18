// Pengingat: istirahat, minum air, dan jadwal buatan pengguna. Berjalan di proses utama.
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  break: { on: true, minutes: 60 },
  water: { on: true, minutes: 90 },
  notify: true, // juga tampilkan notifikasi Windows
  custom: [], // { id, time: 'HH:MM', text, days: [0..6] (0 = Minggu), on }
};

const BREAK_LINES = [
  'Sudah {n} menit di depan layar. Yuk istirahat sebentar, regangkan badan!',
  'Istirahat dulu yuk! Lihat jauh ke luar jendela 20 detik, biar mata segar.',
  'Kamu sudah bekerja {n} menit. Berdiri dan jalan sebentar, ya!',
];
const WATER_LINES = [
  'Jangan lupa minum air putih ya! 💧',
  'Waktunya minum! Aku juga mau minum susu... 🥛',
  'Minum dulu, biar tidak dehidrasi! 💧',
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const pad = (n) => String(n).padStart(2, '0');

function clean(cfg) {
  const c = { ...DEFAULTS, ...(cfg || {}) };
  const mins = (v, d) => Math.max(5, Math.min(600, Math.round(Number(v) || d)));
  c.break = { on: !!(c.break && c.break.on), minutes: mins(c.break && c.break.minutes, 60) };
  c.water = { on: !!(c.water && c.water.on), minutes: mins(c.water && c.water.minutes, 90) };
  c.notify = c.notify !== false;
  c.custom = (Array.isArray(c.custom) ? c.custom : [])
    .filter((r) => r && /^\d{2}:\d{2}$/.test(r.time) && String(r.text || '').trim())
    .slice(0, 30)
    .map((r, i) => ({
      id: String(r.id || `r${Date.now()}${i}`),
      time: r.time,
      text: String(r.text).trim().slice(0, 140),
      days: Array.isArray(r.days) && r.days.length ? r.days.filter((d) => d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6],
      on: r.on !== false,
    }));
  return c;
}

class Reminders {
  constructor(dir, { fire, idleSeconds }) {
    this.file = path.join(dir, 'reminders.json');
    this.fire = fire;
    this.idleSeconds = idleSeconds; // () => detik komputer tidak dipakai
    this.cfg = clean(null);
    try { this.cfg = clean(JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch (_) { /* pakai bawaan */ }
    this.activeSec = 0;
    this.waterSec = 0;
    this.fired = new Set(); // "YYYY-MM-DD HH:MM id" agar tidak dobel
    this.timer = null;
  }

  get() { return this.cfg; }

  save(cfg) {
    this.cfg = clean(cfg);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.cfg, null, 2));
    return this.cfg;
  }

  start(stepSec = 20) {
    this.stop();
    this.timer = setInterval(() => this.tick(stepSec), stepSec * 1000);
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  tick(stepSec, date = new Date()) {
    const idle = this.idleSeconds ? this.idleSeconds() : 0;
    // istirahat: hanya dihitung saat komputer dipakai; diam ≥ 5 menit dianggap sudah istirahat
    if (idle >= 300) this.activeSec = 0;
    else this.activeSec += stepSec;
    if (idle < 600) this.waterSec += stepSec;
    const c = this.cfg;
    if (c.break.on && this.activeSec >= c.break.minutes * 60) {
      this.activeSec = 0;
      this.fire({ kind: 'break', icon: '🧘', text: pick(BREAK_LINES).replace('{n}', c.break.minutes) });
    }
    if (c.water.on && this.waterSec >= c.water.minutes * 60) {
      this.waterSec = 0;
      this.fire({ kind: 'water', icon: '💧', text: pick(WATER_LINES) });
    }
    const hm = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    for (const r of c.custom) {
      if (!r.on || r.time !== hm || !r.days.includes(date.getDay())) continue;
      const key = `${day} ${hm} ${r.id}`;
      if (this.fired.has(key)) continue;
      this.fired.add(key);
      this.fire({ kind: 'custom', icon: '⏰', text: r.text });
    }
    if (this.fired.size > 200) this.fired = new Set([...this.fired].slice(-50));
  }
}

module.exports = { Reminders, clean, DEFAULTS };
