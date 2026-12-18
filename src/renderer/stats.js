// Logika statistik kucing (murni, tanpa DOM) — dipakai renderer & tools/selftest.js
(function (root) {
  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

  // Laju per menit. Ubah angka-angka ini untuk membuat kucing lebih/kurang "manja".
  const RATES = {
    hungerAwake: 0.25, // kenyang berkurang 15/jam saat bangun
    hungerAsleep: 0.12,
    happyDecay: 0.2, // senang berkurang 12/jam
    energyAwake: 0.15, // energi berkurang 9/jam
    energyAsleep: 1.0, // tidur memulihkan 60/jam
    // saat aplikasi ditutup (offline) — lebih pelan agar tidak menghukum
    offlineHunger: 0.1,
    offlineHappy: 0.06,
    offlineEnergy: 0.5,
    offlineMaxMinutes: 3 * 24 * 60,
    // kebersihan & kesehatan (sengaja pelan: kotor ±2 hari, sakit hanya jika lama tidak dirawat)
    cleanAwake: 0.035, // bersih berkurang ±2/jam saat bangun
    cleanAsleep: 0.01,
    offlineClean: 0.012,
    healthDown: 0.03, // saat sangat kotor / sangat lapar: sehat berkurang ±1,8/jam
    healthUp: 0.05, // saat bersih & cukup makan: pulih ±3/jam
    offlineHealthDown: 0.005,
  };
  const SICK_BELOW = 35; // sehat di bawah ini → sakit
  const WELL_FROM = 60; // sembuh sendiri bila sehat kembali ≥ 60

  const NIGHT_START = 22; // 22:00
  const NIGHT_END = 6; // 06:00

  function createState(name = 'Oyen') {
    return {
      version: 1,
      name,
      hunger: 80, // 100 = kenyang
      clean: 100, // 100 = bersih
      health: 100, // 100 = sehat
      sick: false,
      energy: 90,
      happiness: 75,
      xp: 0,
      level: 1,
      born: Date.now(),
      lastSaved: Date.now(),
      sleeping: false,
      totals: { fed: 0, played: 0, petted: 0 },
      celebrated: [], // ulang tahun yang sudah dirayakan
      stage: null,
      settings: { scale: 3, muted: false, paused: false, color: 'oranye', species: 'kucing', desktopPlay: true, sound: true, displayId: null },
      chat: [], // riwayat obrolan singkat
      coins: 20, // koin untuk toko
      owned: ['bola'], // barang toko yang sudah dimiliki
      wear: { kepala: null, leher: null, wajah: null }, // aksesoris yang dipakai
      toy: 'bola',
      lastBonusDay: null, // hadiah koin harian
      position: null,
    };
  }

  function normalize(s) {
    const base = createState();
    const out = { ...base, ...(s || {}) };
    out.totals = { ...base.totals, ...(s && s.totals) };
    out.settings = { ...base.settings, ...(s && s.settings) };
    ['hunger', 'energy', 'happiness'].forEach((k) => { out[k] = clamp(Number(out[k]) || 0); });
    ['clean', 'health'].forEach((k) => { out[k] = clamp(out[k] == null ? 100 : Number(out[k]) || 0); });
    out.sick = !!out.sick;
    out.level = Math.max(1, Math.floor(out.level || 1));
    out.xp = Math.max(0, Number(out.xp) || 0);
    out.born = Number(out.born) || Date.now();
    if (!Array.isArray(out.celebrated)) out.celebrated = [];
    if (!Array.isArray(out.chat)) out.chat = [];
    out.coins = Math.max(0, Math.floor(Number(out.coins) || 0));
    if (!Array.isArray(out.owned)) out.owned = ['bola'];
    if (!out.owned.includes('bola')) out.owned.unshift('bola');
    out.wear = { ...base.wear, ...(s && s.wear) };
    if (!out.owned.includes(out.toy)) out.toy = 'bola';
    return out;
  }

  function isNight(date = new Date()) {
    const h = date.getHours();
    return h >= NIGHT_START || h < NIGHT_END;
  }

  /** Terapkan waktu yang berlalu saat aplikasi tertutup. Mengembalikan ringkasan. */
  function applyOffline(s, now = Date.now()) {
    const minutes = Math.max(0, Math.min(RATES.offlineMaxMinutes, (now - (s.lastSaved || now)) / 60000));
    const before = { hunger: s.hunger, energy: s.energy, happiness: s.happiness };
    s.hunger = clamp(s.hunger - RATES.offlineHunger * minutes);
    s.happiness = clamp(s.happiness - RATES.offlineHappy * minutes, 5);
    s.energy = clamp(s.energy + RATES.offlineEnergy * minutes);
    s.clean = clamp(s.clean - RATES.offlineClean * minutes, Math.min(s.clean, 20));
    if (s.clean < 25 || s.hunger < 15) s.health = clamp(s.health - RATES.offlineHealthDown * minutes, Math.min(s.health, 40));
    updateSick(s);
    s.lastSaved = now;
    return { minutes, before };
  }

  /** Dipanggil berkala; dtMin = menit yang berlalu. */
  function tick(s, dtMin, sleeping) {
    if (sleeping) {
      s.hunger = clamp(s.hunger - RATES.hungerAsleep * dtMin);
      s.energy = clamp(s.energy + RATES.energyAsleep * dtMin);
    } else {
      s.hunger = clamp(s.hunger - RATES.hungerAwake * dtMin);
      s.energy = clamp(s.energy - RATES.energyAwake * dtMin);
      // lapar membuat sedih lebih cepat
      const extra = s.hunger < 25 ? 0.15 : 0;
      s.happiness = clamp(s.happiness - (RATES.happyDecay + extra) * dtMin);
    }
    s.clean = clamp(s.clean - (sleeping ? RATES.cleanAsleep : RATES.cleanAwake) * dtMin);
    if (s.clean < 25 || s.hunger < 15) s.health = clamp(s.health - RATES.healthDown * dtMin, 10);
    else if (s.clean >= 40 && s.hunger >= 35) s.health = clamp(s.health + RATES.healthUp * dtMin);
    return updateSick(s);
  }

  /** Perbarui status sakit; mengembalikan 'sick' | 'well' bila berubah, selain itu null. */
  function updateSick(s) {
    if (!s.sick && s.health < SICK_BELOW) { s.sick = true; return 'sick'; }
    if (s.sick && s.health >= WELL_FROM) { s.sick = false; return 'well'; }
    return null;
  }

  function xpNeeded(level) {
    return level * 50;
  }

  /** Tambah XP; mengembalikan jumlah level yang naik. */
  function addXp(s, amount) {
    s.xp += amount;
    let ups = 0;
    while (s.xp >= xpNeeded(s.level)) {
      s.xp -= xpNeeded(s.level);
      s.level += 1;
      ups += 1;
    }
    return ups;
  }

  /** Mood utama: 'tidur' | 'lapar' | 'sedih' | 'senang' | 'biasa' | 'ngantuk' */
  function mood(s, sleeping) {
    if (sleeping) return 'tidur';
    if (s.sick) return 'sakit';
    if (s.hunger < 30) return 'lapar';
    if (s.clean < 25) return 'kotor';
    if (s.happiness < 35) return 'sedih';
    if (s.energy < 20) return 'ngantuk';
    if (s.happiness >= 65 && s.hunger >= 50) return 'senang';
    return 'biasa';
  }

  // ---------------------------------------------------------- umur (waktu nyata)
  const DAY = 24 * 60 * 60 * 1000;

  function addMonths(ts, n) {
    const d = new Date(ts);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return d.getTime();
  }

  /** Umur sejak lahir, dihitung dari kalender sungguhan (termasuk saat aplikasi ditutup). */
  function ageParts(born, now = Date.now()) {
    let months = 0;
    while (addMonths(born, months + 1) <= now) months += 1;
    const anchor = addMonths(born, months);
    const rest = Math.max(0, now - anchor);
    return {
      years: Math.floor(months / 12),
      months: months % 12,
      totalMonths: months,
      days: Math.floor(rest / DAY),
      hours: Math.floor((rest % DAY) / 3600000),
      totalDays: Math.floor(Math.max(0, now - born) / DAY),
    };
  }

  function formatAge(p) {
    const parts = [];
    if (p.years) parts.push(`${p.years} tahun`);
    if (p.months) parts.push(`${p.months} bulan`);
    if (p.days) parts.push(`${p.days} hari`);
    if (!parts.length) return p.hours ? `${p.hours} jam` : 'baru lahir';
    return parts.join(' ');
  }

  /** Tahap hidup: anak kucing (< 1 bulan), remaja (< 1 tahun), dewasa. */
  const BABY = { kucing: 'Anak kucing', anjing: 'Anak anjing', hamster: 'Bayi hamster' };
  function lifeStage(p, species = 'kucing') {
    const sp = BABY[species] ? species : 'kucing';
    const Name = sp[0].toUpperCase() + sp.slice(1);
    if (p.totalMonths < 1) return { key: 'anak', label: `${BABY[sp]} 🍼` };
    if (p.totalMonths < 12) return { key: 'remaja', label: `${Name} remaja` };
    return { key: 'dewasa', label: `${Name} dewasa` };
  }

  /** Hari spesial hari ini (genap 1 hari, 1 minggu, tiap bulan, tiap tahun) atau null. */
  function milestone(p) {
    if (p.totalMonths === 0) {
      if (p.days === 1) return { key: 'd1', text: '1 hari' };
      if (p.days === 7) return { key: 'd7', text: '1 minggu' };
      return null;
    }
    if (p.days !== 0) return null;
    if (p.months === 0) return { key: `y${p.years}`, text: `${p.years} tahun`, big: true };
    return { key: `m${p.totalMonths}`, text: formatAge({ ...p, days: 0, hours: 0 }) };
  }

  const api = { SICK_BELOW, WELL_FROM, updateSick, DAY, addMonths, ageParts, formatAge, lifeStage, milestone, RATES, NIGHT_START, NIGHT_END, clamp, createState, normalize, isNight, applyOffline, tick, xpNeeded, addXp, mood };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PetStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
