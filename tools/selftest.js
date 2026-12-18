// Tes cepat tanpa Electron: logika statistik, dialog, dan konsistensi sprite.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const assert = require('assert');
const S = require('../src/renderer/stats.js');
const D = require('../src/renderer/dialog.js');

// statistik
const s = S.createState('Tes');
S.tick(s, 60, false);
assert(s.hunger < 80 && s.energy < 90, 'tick bangun mengurangi stat');
const e = s.energy;
S.tick(s, 10, true);
assert(s.energy > e, 'tidur memulihkan energi');
const ups = S.addXp(s, 160);
assert.strictEqual(ups, 2, 'XP 160 = naik 2 level (50 + 100)');
assert.strictEqual(s.level, 3);
const o = S.createState();
o.lastSaved = Date.now() - 5 * 60 * 60 * 1000; // 5 jam lalu
const r = S.applyOffline(o);
assert(Math.round(r.minutes) === 300 && o.hunger < 80, 'waktu offline diterapkan');
assert.strictEqual(S.mood({ hunger: 10, happiness: 90, energy: 90 }, false), 'lapar');
assert.strictEqual(S.mood({ hunger: 90, happiness: 90, energy: 90 }, false), 'senang');
assert.strictEqual(S.mood({ hunger: 90, happiness: 20, energy: 90 }, false), 'sedih');
assert.strictEqual(S.mood({ hunger: 90, happiness: 90, energy: 90 }, true), 'tidur');
assert(S.isNight(new Date(2026, 0, 1, 23)) && S.isNight(new Date(2026, 0, 1, 3)) && !S.isNight(new Date(2026, 0, 1, 12)));
assert(S.normalize({ hunger: 500, settings: { scale: 4 } }).hunger === 100);

// umur waktu nyata
const born = new Date(2026, 0, 31, 20).getTime();
const at = (...d) => S.ageParts(born, new Date(...d).getTime());
assert.strictEqual(S.formatAge(at(2026, 0, 31, 23)), '3 jam');
assert.strictEqual(S.formatAge(at(2026, 1, 1, 21)), '1 hari');
assert.strictEqual(S.milestone(at(2026, 1, 1, 21)).key, 'd1');
assert.strictEqual(S.formatAge(at(2026, 2, 3, 21)), '1 bulan 3 hari');
assert.strictEqual(S.lifeStage(at(2026, 1, 20)).key, 'anak');
assert.strictEqual(S.lifeStage(at(2026, 2, 3)).key, 'remaja');
assert.strictEqual(S.formatAge(at(2027, 0, 31, 21)), '1 tahun');
assert(S.milestone(at(2027, 0, 31, 21)).big);
assert.strictEqual(S.lifeStage(at(2027, 5, 1)).key, 'dewasa');

// dialog
assert(D.pick('welcomeLong', { time: '2 jam' }).includes('2 jam'));
assert.strictEqual(D.formatDuration(150), '3 jam');

// sprite: ukuran PNG harus cocok dengan manifest
const dir = path.join(__dirname, '..', 'assets', 'sprites');
const m = JSON.parse(fs.readFileSync(path.join(dir, 'sprites.json'), 'utf8'));
const pngSize = (f) => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
let n = 0;
const colors = Object.keys(m.colors || {});
assert.deepStrictEqual(colors, ['oranye', 'hitam', 'abu', 'putih'], '4 pilihan warna');
for (const c of colors) {
  for (const [name, a] of Object.entries(m.animations)) {
    const [w, h] = pngSize(path.join(dir, m.colors[c].dir, a.file));
    assert.strictEqual(w, m.frameWidth * a.frames, `${c}/${name}: lebar strip`);
    assert.strictEqual(h, m.frameHeight, `${c}/${name}: tinggi`);
    assert.strictEqual(a.bounds.length, a.frames, `${name}: bounds`);
    n += a.frames;
  }
}
// animasi yang dipakai kode harus ada
const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'pet.js'), 'utf8');
const used = new Set([...code.matchAll(/A\.anim\('([a-z_]+)'/g), ...code.matchAll(/anim\.play\('([a-z_]+)'/g)].map((x) => x[1]));
['stand_to_sit', 'sit_to_stand', 'sit_to_lie', 'lie_to_sit', 'idle', 'sit', 'lie', 'sleep', 'walk', 'run'].forEach((x) => used.add(x));
for (const u of used) assert(m.animations[u], `animasi "${u}" dipakai di pet.js tapi tidak ada di sprites.json`);
const keys = [...code.matchAll(/A\.say\('([a-zA-Z]+)'/g), ...code.matchAll(/D\.pick\('([a-zA-Z]+)'/g)].map((x) => x[1]);
for (const k of keys) assert(D.LINES[k], `kalimat "${k}" tidak ada di dialog.js`);
// kalimat khas hewan lain harus memakai kunci yang ada
for (const [sp, ex] of Object.entries(D.EXTRA)) for (const k of Object.keys(ex)) assert(D.LINES[k], `kalimat ${sp}.${k} tidak ada di dialog.js`);
// hewan lain: manifest & PNG
for (const sp of ['anjing', 'hamster']) {
  const ms = JSON.parse(fs.readFileSync(path.join(dir, `sprites-${sp}.json`), 'utf8'));
  assert.strictEqual(ms.species, sp);
  assert.deepStrictEqual(Object.keys(ms.animations), Object.keys(m.animations), `${sp}: animasi sama dengan kucing`);
  for (const c of Object.keys(ms.colors)) for (const a of Object.values(ms.animations)) {
    const [w, h] = pngSize(path.join(dir, ms.colors[c].dir, a.file));
    assert(w === ms.frameWidth * a.frames && h === ms.frameHeight, `${sp}/${c}/${a.file}`);
  }
  for (const acc of Object.values(ms.accessories)) assert(fs.existsSync(path.join(dir, acc.dir, 'idle.png')), `${sp}: aksesoris ${acc.dir}`);
}
D.setSpecies('anjing'); assert(!/meong/i.test(D.voice('Meong! Aku kucing.')), 'anjing tidak mengeong');
D.setSpecies('kucing');
console.log(`OK — 3 hewan, ${colors.length} warna × ${Object.keys(m.animations).length} animasi (${n} frame), ${used.size} dipakai di kode, semua tes lulus.`);
