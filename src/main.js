// Proses utama Electron: satu jendela transparan per kucing, tray, menu, simpan/muat state,
// interaksi antar-kucing, pengingat, toko, AI, dan pembaruan otomatis.
const {
  app, BrowserWindow, screen, ipcMain, Menu, Tray, nativeImage, safeStorage, shell, Notification, powerMonitor, dialog,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { watchWindows, computePlatforms } = require('./desktop-windows');
const { PetAI } = require('./ai');
const { Reminders } = require('./reminders');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const MAX_CATS = 5;
const NAMES = {
  kucing: ['Mochi', 'Belang', 'Kitty', 'Snow', 'Moka', 'Kiko', 'Nala', 'Simba', 'Luna', 'Tom'],
  anjing: ['Bruno', 'Doggo', 'Max', 'Coco', 'Bobi', 'Choco', 'Rocky', 'Milo', 'Lucky', 'Buddy'],
  hamster: ['Kacang', 'Bulat', 'Mimi', 'Kuaci', 'Pipi', 'Biji', 'Hammy', 'Moci', 'Cimol', 'Tahu'],
};
const SPECIES = ['kucing', 'anjing', 'hamster'];
const SPECIES_EMOJI = { kucing: '🐱', anjing: '🐶', hamster: '🐹' };
const speciesOf = (c) => (c && SPECIES.includes(c.settings.species) ? c.settings.species : 'kucing');
const manifestCache = {};
function readManifest(sp) {
  if (!manifestCache[sp]) manifestCache[sp] = JSON.parse(fs.readFileSync(path.join(ASSETS, 'sprites', sp === 'kucing' ? 'sprites.json' : `sprites-${sp}.json`), 'utf8'));
  return manifestCache[sp];
}
const colorsOf = (c) => { try { return readManifest(speciesOf(c)).colors; } catch (_) { return { oranye: { label: 'Oranye' } }; } };
const COLORS = ['oranye', 'hitam', 'abu', 'putih'];

let tray = null;
let quitting = false;
let readyToQuit = false;
let pendingSaves = new Set();
let ai = null;
let settingsWin = null;
let shopWin = null;
let shopCatId = null;
let remindWin = null;
let catsWin = null;
let reminders = null;
let lastWins = [];
let stopWatch = () => {};
let updateState = { available: false, ready: false, version: null, error: null, checking: false };

/** id → { id, file, win, info, settings, displayId, pos } */
const cats = new Map();

// Hanya satu aplikasi dalam satu waktu
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

const userData = () => app.getPath('userData');
const registryFile = () => path.join(userData(), 'cats.json');

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
}
function writeJSON(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

// ---------------------------------------------------------------- daftar kucing
function loadRegistry() {
  const reg = readJSON(registryFile());
  if (Array.isArray(reg) && reg.length) return reg.filter((r) => r && r.id && r.file);
  return [{ id: '1', file: 'pet-state.json' }]; // kucing pertama memakai file lama
}
function saveRegistry() {
  writeJSON(registryFile(), [...cats.values()].map((c) => ({ id: c.id, file: c.file })));
}
const stateFile = (cat) => path.join(userData(), cat.file);
const firstCat = () => cats.values().next().value || null;
const catOf = (sender) => [...cats.values()].find((c) => c.win && !c.win.isDestroyed() && c.win.webContents === sender) || null;
const alive = (c) => c && c.win && !c.win.isDestroyed();

// ---------------------------------------------------------------- monitor
function catDisplay(cat) {
  const all = screen.getAllDisplays();
  return all.find((d) => d.id === cat.displayId) || screen.getPrimaryDisplay();
}

// Monitor tetangga di kiri (dir -1) atau kanan (dir 1) yang tingginya beririsan dengan monitor d
function neighborDisplay(d, dir) {
  const b = d.bounds;
  const cand = screen.getAllDisplays().filter((o) => {
    if (o.id === d.id) return false;
    const ob = o.bounds;
    const overlapY = Math.min(b.y + b.height, ob.y + ob.height) - Math.max(b.y, ob.y);
    if (overlapY < 100) return false;
    return dir > 0 ? ob.x >= b.x + b.width - 16 : ob.x + ob.width <= b.x + 16;
  });
  cand.sort((p, q) => (dir > 0 ? p.bounds.x - q.bounds.x : q.bounds.x - p.bounds.x));
  return cand[0] || null;
}

// Jendela kucing menutupi seluruh monitor tempat kucing berada (termasuk taskbar, agar kucing bisa
// tidur di taskbar), dikurangi 1 piksel supaya Windows tidak menganggapnya aplikasi layar penuh.
function geometry(cat) {
  const d = catDisplay(cat);
  const b = d.bounds, wa = d.workArea;
  const height = b.height - 1;
  const ground = wa.y + wa.height - b.y; // garis atas taskbar (relatif jendela)
  const bottomTaskbar = wa.y + wa.height < b.y + b.height;
  return {
    bounds: { x: b.x, y: b.y, width: b.width, height },
    info: {
      width: b.width, height, ground, taskbarH: bottomTaskbar ? Math.max(0, height - ground) : 0,
      displayId: d.id, displays: screen.getAllDisplays().length,
      left: !!neighborDisplay(d, -1), right: !!neighborDisplay(d, 1),
    },
  };
}

function fitToDisplay(cat, enter) {
  if (!alive(cat)) return;
  const g = geometry(cat);
  cat.win.setBounds(g.bounds);
  cat.win.setBounds(g.bounds); // dua kali: Windows kadang salah ukur saat pindah ke monitor dengan skala DPI berbeda
  cat.win.webContents.send('display', { ...g.info, enter: typeof enter === 'number' ? enter : undefined });
  sendPlatforms(cat);
}
const fitAll = () => cats.forEach((c) => fitToDisplay(c));

// Pindahkan kucing (jendelanya) ke monitor tetangga. dir: -1 kiri, 1 kanan, 0 = monitor berikutnya
function moveDisplay(cat, dir) {
  const d = catDisplay(cat);
  let target = null;
  if (dir) target = neighborDisplay(d, dir);
  else {
    const all = screen.getAllDisplays();
    if (all.length > 1) target = all[(all.findIndex((o) => o.id === d.id) + 1) % all.length];
  }
  if (!target) return false;
  cat.displayId = target.id;
  fitToDisplay(cat, dir);
  return true;
}

// ---------------------------------------------------------------- jendela lain → pijakan kucing
function sendPlatforms(cat) {
  if (!alive(cat)) return;
  const g = geometry(cat);
  let plats = [];
  if (cat.settings.desktopPlay !== false) {
    const dips = lastWins
      .filter((w) => w.pid !== process.pid) // jendela milik aplikasi ini sendiri tidak dihitung
      .map((w) => {
        const r = process.platform === 'win32' ? screen.screenToDipRect(null, { x: w.x, y: w.y, width: w.w, height: w.h }) : { x: w.x, y: w.y, width: w.w, height: w.h };
        return { id: w.id, x: r.x, y: r.y, w: r.width, h: r.height };
      });
    plats = computePlatforms(dips, { originX: g.bounds.x, originY: g.bounds.y, width: g.info.width, groundY: g.info.ground });
  }
  cat.win.webContents.send('platforms', plats);
}
const sendPlatformsAll = () => cats.forEach((c) => sendPlatforms(c));

// ---------------------------------------------------------------- jendela kucing
function openCat(id, file) {
  const saved = readJSON(path.join(userData(), file));
  const cat = {
    id, file, win: null,
    info: { name: (saved && saved.name) || 'Oyen', mood: 'biasa', level: 1, age: 'baru lahir' },
    settings: { scale: 3, muted: false, paused: false, color: 'oranye', desktopPlay: true, sound: true, ...((saved && saved.settings) || {}) },
    displayId: saved && saved.settings ? saved.settings.displayId : null,
    pos: null,
  };
  cats.set(id, cat);
  const gb = geometry(cat).bounds;
  const win = new BrowserWindow({
    x: gb.x,
    y: gb.y,
    width: gb.width,
    height: gb.height,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    // Windows: jendela "tool window" tidak dianggap menutupi aplikasi lain, jadi video di browser
    // (YouTube, dll.) tidak menjadi hitam/buram saat hewan disentuh.
    ...(process.platform === 'win32' ? { type: 'toolbar' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  cat.win = win;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Tembus klik di semua area, kecuali saat kursor di atas kucing (diatur renderer)
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { cat: id } });
  win.once('ready-to-show', () => { if (!cat.hidden) win.showInactive(); });

  // Simpan sebelum keluar
  win.on('close', (e) => {
    if (cat.released) return;
    if (!readyToQuit) {
      e.preventDefault();
      app.quit();
    }
  });
  win.on('closed', () => { cat.win = null; });
  return cat;
}

function adoptCat(name, color, species) {
  if (cats.size >= MAX_CATS) return { error: `Maksimal ${MAX_CATS} hewan.` };
  const sp = SPECIES.includes(species) ? species : 'kucing';
  let n = 2;
  while (cats.has(String(n))) n += 1;
  const id = String(n);
  const used = new Set([...cats.values()].map((c) => c.info.name));
  const nm = String(name || '').trim().slice(0, 20) || NAMES[sp].find((x) => !used.has(x)) || `${sp[0].toUpperCase()}${sp.slice(1)} ${id}`;
  const col = COLORS.includes(color) ? color : COLORS[Math.floor(Math.random() * COLORS.length)];
  const first = firstCat();
  const file = `pet-state-${id}.json`;
  const now = Date.now();
  // kucing baru: anak kucing yang baru datang, dengan sedikit koin
  writeJSON(path.join(userData(), file), {
    version: 1, name: nm, born: now, lastSaved: now, hunger: 80, energy: 90, happiness: 80,
    adopted: true,
    settings: {
      ...(first ? first.settings : {}), color: col, species: sp, displayId: first ? first.displayId : null,
      // hamster lebih mungil daripada kucing & anjing
      ...(sp === 'hamster' ? { scale: Math.max(2, ((first && first.settings.scale) || 3) - 1) } : { scale: (first && first.settings.scale) || 3 }),
    },
  });
  const cat = openCat(id, file);
  saveRegistry();
  refreshTray();
  sendCatsList();
  return { id, name: nm, color: col, species: sp, cat };
}

async function releaseCat(id) {
  const cat = cats.get(id);
  if (!cat || cats.size <= 1) return false;
  const r = await dialog.showMessageBox(catsWin && !catsWin.isDestroyed() ? catsWin : null, {
    type: 'question',
    buttons: ['Batal', 'Lepaskan'],
    defaultId: 0,
    cancelId: 0,
    title: 'Lepaskan hewan',
    message: `Lepaskan ${cat.info.name}?`,
    detail: `${cat.info.name} akan pergi dari desktop. Data simpanannya dipindah ke "${cat.file}.dilepas.json" (tidak dihapus).`,
  });
  if (r.response !== 1) return false;
  cat.released = true;
  if (alive(cat)) cat.win.destroy();
  cats.delete(id);
  try { fs.renameSync(stateFile(cat), `${stateFile(cat)}.dilepas.json`); } catch (_) { /* abaikan */ }
  saveRegistry();
  refreshTray();
  sendCatsList();
  return true;
}

// Posisi kursor global (relatif terhadap jendela tiap kucing) untuk fitur "kejar kursor"
function startCursorFeed() {
  setInterval(() => {
    const p = screen.getCursorScreenPoint();
    cats.forEach((c) => {
      if (!alive(c) || !c.win.isVisible()) return;
      const b = c.win.getBounds();
      c.win.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y });
    });
  }, 40);
}

// ---------------------------------------------------------------- antar-kucing
// Setiap kucing mengirim posisinya; proses utama meneruskan daftar "teman" di monitor yang sama.
function broadcastFriends() {
  cats.forEach((c) => {
    if (!alive(c)) return;
    const friends = [...cats.values()]
      .filter((o) => o !== c && o.pos && alive(o) && o.win.isVisible() && o.pos.displayId === (c.pos && c.pos.displayId))
      .map((o) => ({ id: o.id, name: o.info.name, species: speciesOf(o), ...o.pos }));
    c.win.webContents.send('friends', friends);
  });
}

// ---------------------------------------------------------------- menu
function send(cat, cmd, arg) {
  if (alive(cat)) cat.win.webContents.send('command', cmd, arg);
}
const sendAll = (cmd, arg) => cats.forEach((c) => send(c, cmd, arg));

function careItems(cat) {
  const s = cat.info.shop;
  return [
    { label: '🍖  Beri makan', click: () => send(cat, 'feed') },
    { label: '⚽  Main bola', click: () => send(cat, 'ball') },
    { label: '🖱️  Kejar kursor', click: () => send(cat, 'chase') },
    { label: '🤚  Elus', click: () => send(cat, 'pet') },
    { label: '💤  Tidur / Bangun', click: () => send(cat, 'toggleSleep') },
    { label: '📊  Lihat status', click: () => send(cat, 'stats') },
    { label: '💬  Ngobrol', click: () => send(cat, 'chat') },
    { label: '🧗  Panjat tepi layar', click: () => send(cat, 'climb') },
    { label: '🛁  Mandikan', click: () => send(cat, 'bath') },
    { label: '🩺  Bawa ke dokter hewan (30 koin)', click: () => send(cat, 'vet') },
    { label: `🛒  Toko (🪙 ${s ? s.coins : 0})`, click: () => openShop(cat) },
  ];
}

function soundItem() {
  const f = firstCat();
  return {
    label: '🔊  Suara hewan',
    type: 'checkbox',
    checked: !f || f.settings.sound !== false,
    click: (item) => { cats.forEach((c) => { c.settings.sound = item.checked; }); sendAll('setSound', item.checked); refreshTray(); },
  };
}

function buildContextMenu(cat) {
  return Menu.buildFromTemplate([
    { label: `${cat.info.name} — Lv ${cat.info.level} (${cat.info.mood})`, enabled: false },
    { label: `Umur: ${cat.info.age}`, enabled: false },
    { type: 'separator' },
    ...careItems(cat),
    { type: 'separator' },
    soundItem(),
    { label: 'Panggil ke tengah layar', click: () => send(cat, 'callHere') },
    ...(screen.getAllDisplays().length > 1 ? [{ label: '🖥️  Pindah ke monitor lain', click: () => moveDisplay(cat, 0) }] : []),
    { type: 'separator' },
    { label: `🐾  Kelola hewan (${cats.size})…`, click: () => openCatsWindow() },
  ]);
}

function catSubmenu(cat) {
  const sizes = [
    { label: 'Kecil', scale: 2 },
    { label: 'Sedang', scale: 3 },
    { label: 'Besar', scale: 4 },
    { label: 'Sangat besar', scale: 5 },
  ];
  const visible = alive(cat) && cat.win.isVisible();
  return [
    { label: `Umur: ${cat.info.age} • Lv ${cat.info.level}`, enabled: false },
    { type: 'separator' },
    ...careItems(cat),
    { type: 'separator' },
    {
      label: visible ? 'Sembunyikan' : 'Tampilkan',
      click: () => {
        if (!alive(cat)) return;
        if (cat.win.isVisible()) { cat.win.hide(); cat.hidden = true; } else { cat.win.showInactive(); cat.hidden = false; }
        refreshTray();
      },
    },
    { label: 'Panggil ke tengah layar', click: () => send(cat, 'callHere') },
    ...(screen.getAllDisplays().length > 1 ? [{ label: '🖥️  Pindah ke monitor lain', click: () => moveDisplay(cat, 0) }] : []),
    {
      label: 'Ukuran',
      submenu: sizes.map((s) => ({
        label: s.label,
        type: 'radio',
        checked: cat.settings.scale === s.scale,
        click: () => { cat.settings.scale = s.scale; send(cat, 'setScale', s.scale); refreshTray(); },
      })),
    },
    {
      label: 'Warna',
      submenu: Object.entries(colorsOf(cat)).map(([key, c]) => ({
        label: c.label,
        type: 'radio',
        checked: cat.settings.color === key,
        click: () => { cat.settings.color = key; send(cat, 'setColor', key); refreshTray(); },
      })),
    },
    { label: 'Buka file data', click: () => shell.showItemInFolder(stateFile(cat)) },
    { label: 'Reset hewan ini (mulai dari awal)', click: () => send(cat, 'reset') },
  ];
}

function loginArgs() {
  // saat dijalankan lewat JALANKAN.bat (belum di-install), electron.exe butuh folder aplikasi sebagai argumen
  return app.isPackaged ? [] : [ROOT];
}
const LOGIN_NAME = 'Kucing Desktop';
function getLogin() {
  return app.getLoginItemSettings({ path: process.execPath, args: loginArgs(), name: LOGIN_NAME });
}
function setLogin(on) {
  app.setLoginItemSettings({ openAtLogin: !!on, path: process.execPath, args: loginArgs(), name: LOGIN_NAME });
}

function updateItems() {
  if (!app.isPackaged) return [];
  if (updateState.ready) return [{ label: `⬆️  Mulai ulang & pasang versi ${updateState.version}`, click: () => installUpdate() }];
  return [{
    label: updateState.checking ? 'Memeriksa pembaruan…' : '🔄  Periksa pembaruan',
    enabled: !updateState.checking,
    click: () => checkUpdates(true),
  }];
}

function buildTrayMenu() {
  const f = firstCat() || { settings: {} };
  const list = [...cats.values()];
  return Menu.buildFromTemplate([
    ...list.map((c) => ({
      label: `${SPECIES_EMOJI[speciesOf(c)]} ${c.info.name} — Lv ${c.info.level} (${c.info.mood})${alive(c) && !c.win.isVisible() ? ' [tersembunyi]' : ''}`,
      submenu: catSubmenu(c),
    })),
    { label: `🐾  Kelola / adopsi hewan (${cats.size}/${MAX_CATS})…`, click: () => openCatsWindow() },
    { type: 'separator' },
    { label: 'Panggil semua hewan', click: () => sendAll('callHere') },
    {
      label: 'Naik ke jendela & memanjat tepi layar',
      type: 'checkbox',
      checked: f.settings.desktopPlay !== false,
      click: (item) => { cats.forEach((c) => { c.settings.desktopPlay = item.checked; }); sendAll('setDesktopPlay', item.checked); sendPlatformsAll(); },
    },
    { label: 'Pengaturan ngobrol (AI)…', click: () => openSettings() },
    { label: '⏰  Pengingat…', click: () => openReminders() },
    soundItem(),
    {
      label: 'Bisukan balon bicara',
      type: 'checkbox',
      checked: !!f.settings.muted,
      click: (item) => { cats.forEach((c) => { c.settings.muted = item.checked; }); sendAll('setMuted', item.checked); },
    },
    {
      label: 'Diam di tempat (tidak jalan-jalan)',
      type: 'checkbox',
      checked: !!f.settings.paused,
      click: (item) => { cats.forEach((c) => { c.settings.paused = item.checked; }); sendAll('setPaused', item.checked); },
    },
    {
      label: 'Jalankan saat Windows menyala',
      type: 'checkbox',
      checked: getLogin().openAtLogin,
      click: (item) => setLogin(item.checked),
    },
    ...updateItems(),
    { type: 'separator' },
    { label: 'Buka folder data', click: () => shell.openPath(userData()) },
    { label: 'Keluar', click: () => app.quit() },
  ]);
}

let trayTimer = null;
function refreshTray() {
  if (!tray) return;
  // dibatasi agar tidak membangun ulang menu terlalu sering saat banyak kucing mengirim status
  if (trayTimer) return;
  trayTimer = setTimeout(() => {
    trayTimer = null;
    if (!tray) return;
    const list = [...cats.values()];
    const tip = list.length === 1
      ? `${list[0].info.name} • ${list[0].info.age} • Lv ${list[0].info.level} • ${list[0].info.mood}`
      : `Kucing Desktop • ${list.map((c) => c.info.name).join(', ')}`;
    tray.setToolTip(tip);
    tray.setContextMenu(buildTrayMenu());
  }, 150);
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(ASSETS, 'icons', 'tray.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.on('click', () => send(firstCat(), 'stats'));
  refreshTray();
}

// ---------------------------------------------------------------- IPC kucing
ipcMain.on('mouse:ignore', (e, ignore) => {
  const c = catOf(e.sender);
  if (alive(c)) c.win.setIgnoreMouseEvents(!!ignore, { forward: true });
});
ipcMain.handle('state:load', (e) => {
  const c = catOf(e.sender);
  return c ? readJSON(stateFile(c)) : null;
});
ipcMain.handle('state:save', (e, obj) => {
  const c = catOf(e.sender);
  if (!c || c.released) return false;
  try {
    writeJSON(stateFile(c), obj);
    return true;
  } catch (err) {
    console.error('Gagal menyimpan state:', err);
    return false;
  }
});
ipcMain.handle('sprites:manifest', (e) => readManifest(speciesOf(catOf(e.sender))));
ipcMain.handle('display:get', (e) => { const c = catOf(e.sender); return geometry(c || { displayId: null }).info; });
ipcMain.handle('display:move', (e, dir) => { const c = catOf(e.sender); return c ? moveDisplay(c, dir === 1 ? 1 : -1) : false; });
ipcMain.on('window:focus', (e, on) => {
  const c = catOf(e.sender);
  if (!alive(c)) return;
  if (on) { c.win.setFocusable(true); c.win.focus(); } else c.win.blur();
});
ipcMain.on('pet:pos', (e, pos) => {
  const c = catOf(e.sender);
  if (c && pos && typeof pos === 'object') c.pos = pos;
});
// ajakan bermain: diteruskan ke kucing tujuan; balasan diteruskan kembali
ipcMain.on('social:send', (e, to, msg) => {
  const from = catOf(e.sender);
  const target = cats.get(String(to));
  if (!from || !alive(target) || !msg || typeof msg !== 'object') return;
  target.win.webContents.send('social', { ...msg, from: from.id, fromName: from.info.name });
});

// --- AI
ipcMain.handle('ai:chat', (_e, history, ctx) => ai.chat(history, ctx));
ipcMain.handle('ai:config', () => ai.publicConfig());
ipcMain.handle('ai:save', (_e, cfg) => { ai.save(cfg); return ai.publicConfig(); });
ipcMain.handle('ai:test', async (_e, cfg) => {
  if (cfg) ai.save(cfg);
  const f = firstCat() || { info: { name: 'Oyen', age: '', level: 1 } };
  return ai.chat([{ role: 'user', content: 'Halo! Ini tes koneksi, jawab satu kalimat saja.' }],
    { name: f.info.name, color: 'oranye', age: f.info.age, stage: '', level: f.info.level, time: new Date().toTimeString().slice(0, 5), hunger: 80, energy: 80, happiness: 80, mood: 'senang' });
});
ipcMain.on('settings:open', () => openSettings());
ipcMain.on('shop:open', (e) => openShop(catOf(e.sender)));
ipcMain.on('settings:open-url', (_e, url) => {
  if (/^https:\/\/(console|platform)\.(anthropic|claude)\.com\//.test(url)) shell.openExternal(url);
});

// --- toko (terikat ke kucing yang membukanya)
function shopCat() { return cats.get(shopCatId) || firstCat(); }
function shopData() {
  const c = shopCat();
  return { ...((c && c.info.shop) || { coins: 0, owned: ['bola'], wear: {}, toy: 'bola' }), name: c ? c.info.name : 'Oyen' };
}
ipcMain.handle('shop:get', () => shopData());
ipcMain.on('shop:action', (_e, action, id) => {
  if (['buy', 'wear', 'useToy'].includes(action) && typeof id === 'string') send(shopCat(), action, id);
});

// --- pengingat
ipcMain.handle('remind:get', () => reminders.get());
ipcMain.handle('remind:save', (_e, cfg) => reminders.save(cfg));
ipcMain.on('remind:test', (_e, text) => fireReminder({ kind: 'test', icon: '⏰', text: String(text || 'Ini contoh pengingat!').slice(0, 140) }));

// --- kelola kucing
function catsList() {
  return {
    max: MAX_CATS,
    colors: colorsOf(null),
    species: Object.fromEntries(SPECIES.map((sp) => [sp, { label: readManifest(sp).speciesLabel, emoji: SPECIES_EMOJI[sp], colors: readManifest(sp).colors }])),
    cats: [...cats.values()].map((c) => ({
      id: c.id, name: c.info.name, level: c.info.level, mood: c.info.mood, age: c.info.age, color: c.settings.color,
      species: speciesOf(c), fur: (colorsOf(c)[c.settings.color] || {}).fur,
      hidden: alive(c) ? !c.win.isVisible() : true,
    })),
  };
}
function sendCatsList() {
  if (catsWin && !catsWin.isDestroyed()) catsWin.webContents.send('cats:update', catsList());
}
ipcMain.handle('cats:get', () => catsList());
ipcMain.handle('cats:adopt', (_e, name, color, species) => { const r = adoptCat(name, color, species); delete r.cat; return r; });
ipcMain.handle('cats:release', (_e, id) => releaseCat(String(id)));
ipcMain.on('cats:rename', (_e, id, name) => {
  const c = cats.get(String(id));
  const nm = String(name || '').trim().slice(0, 20);
  if (c && nm) { c.info.name = nm; send(c, 'rename', nm); refreshTray(); sendCatsList(); }
});
ipcMain.on('cats:call', (_e, id) => {
  const c = cats.get(String(id));
  if (!alive(c)) return;
  if (!c.win.isVisible()) { c.win.showInactive(); c.hidden = false; }
  send(c, 'callHere');
  refreshTray();
});

// ---------------------------------------------------------------- jendela kecil (toko, pengingat, kelola)
function toolWindow(file, title, w, h, preload) {
  const bw = new BrowserWindow({
    width: w,
    height: h,
    title,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    icon: path.join(ASSETS, 'icons', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, preload), contextIsolation: true, nodeIntegration: false },
  });
  bw.setMenu(null);
  bw.loadFile(path.join(__dirname, 'renderer', file));
  return bw;
}
function openShop(cat) {
  if (cat) shopCatId = cat.id;
  const title = `Toko ${shopCat() ? shopCat().info.name : ''} — Kucing Desktop`;
  if (shopWin && !shopWin.isDestroyed()) {
    shopWin.setTitle(title);
    shopWin.webContents.send('shop:update', shopData());
    shopWin.show(); shopWin.focus();
    return;
  }
  shopWin = toolWindow('shop.html', title, 560, 640, 'shop-preload.js');
  shopWin.on('page-title-updated', (e) => e.preventDefault());
  shopWin.on('closed', () => { shopWin = null; });
}
function openReminders() {
  if (remindWin && !remindWin.isDestroyed()) { remindWin.show(); remindWin.focus(); return; }
  remindWin = toolWindow('reminders.html', 'Pengingat — Kucing Desktop', 520, 640, 'reminders-preload.js');
  remindWin.on('closed', () => { remindWin = null; });
}
function openCatsWindow() {
  if (catsWin && !catsWin.isDestroyed()) { catsWin.show(); catsWin.focus(); return; }
  catsWin = toolWindow('cats.html', 'Kelola hewan — Kucing Desktop', 500, 560, 'cats-preload.js');
  catsWin.on('closed', () => { catsWin = null; });
}
function fireReminder(r) {
  // pengingat disampaikan oleh satu kucing yang terlihat (bergantian)
  const list = [...cats.values()].filter(alive);
  if (!list.length) return;
  fireReminder.n = ((fireReminder.n || 0) + 1) % list.length;
  const c = list.find((x) => x.win.isVisible() && list.indexOf(x) >= fireReminder.n) || list.find((x) => x.win.isVisible()) || list[0];
  if (!c.win.isVisible()) { c.win.showInactive(); c.hidden = false; }
  send(c, 'remind', r);
  if (reminders && reminders.get().notify && Notification.isSupported()) {
    new Notification({ title: `${c.info.name} mengingatkan`, body: r.text, icon: path.join(ASSETS, 'icons', 'icon.png'), silent: false }).show();
  }
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = toolWindow('settings.html', 'Pengaturan ngobrol — Kucing Desktop', 460, 580, 'settings-preload.js');
  settingsWin.on('closed', () => { settingsWin = null; sendAll('aiConfigChanged'); });
}

ipcMain.on('menu:context', (e) => {
  const c = catOf(e.sender);
  if (alive(c)) buildContextMenu(c).popup({ window: c.win });
});
ipcMain.on('tray:update', (e, info) => {
  const c = catOf(e.sender);
  if (!c || !info) return;
  const nameChanged = info.name && info.name !== c.info.name;
  c.info = { ...c.info, ...info };
  if (info.shop && shopWin && !shopWin.isDestroyed() && shopCat() === c) shopWin.webContents.send('shop:update', shopData());
  if (info.settings) {
    const before = c.settings.desktopPlay;
    c.settings = { ...c.settings, ...info.settings };
    if (info.settings.displayId != null) c.displayId = info.settings.displayId;
    if (before !== c.settings.desktopPlay) sendPlatforms(c);
  }
  refreshTray();
  if (nameChanged || catsWin) sendCatsList();
});
ipcMain.on('app:saved', (e) => {
  const c = catOf(e.sender);
  if (!quitting) return;
  if (c) pendingSaves.delete(c.id);
  if (pendingSaves.size === 0) {
    readyToQuit = true;
    if (updateState.installing && autoUpdater) autoUpdater.quitAndInstall(false, true);
    else app.quit();
  }
});

// ---------------------------------------------------------------- pembaruan otomatis (versi installer)
let autoUpdater = null;
function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (_) { return; }
  // alamat pembaruan: kolom "updateUrl" di package.json (mis. https://github.com/<akun>/<repo>/releases/latest/download)
  let url = '';
  try { url = String(require('../package.json').updateUrl || '').trim(); } catch (_) { /* abaikan */ }
  if (!/^https:\/\//.test(url)) { autoUpdater = null; return; }
  autoUpdater.setFeedURL({ provider: 'generic', url });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => { updateState.checking = true; refreshTray(); });
  autoUpdater.on('update-available', (info) => { updateState = { ...updateState, available: true, version: info.version, checking: false }; refreshTray(); });
  autoUpdater.on('update-not-available', () => {
    updateState.checking = false; refreshTray();
    if (updateState.manual && Notification.isSupported()) new Notification({ title: 'Kucing Desktop', body: `Sudah versi terbaru (${app.getVersion()}).` }).show();
    updateState.manual = false;
  });
  autoUpdater.on('update-downloaded', (info) => {
    updateState = { ...updateState, ready: true, version: info.version, checking: false };
    refreshTray();
    if (Notification.isSupported()) {
      new Notification({ title: 'Kucing Desktop', body: `Versi ${info.version} siap. Akan dipasang saat aplikasi ditutup, atau pilih "Mulai ulang & pasang" di menu tray.` }).show();
    }
  });
  autoUpdater.on('error', (err) => {
    updateState.checking = false;
    updateState.error = String(err && err.message);
    refreshTray();
    if (updateState.manual && Notification.isSupported()) new Notification({ title: 'Kucing Desktop', body: 'Gagal memeriksa pembaruan. Coba lagi nanti.' }).show();
    updateState.manual = false;
  });
  checkUpdates(false);
  setInterval(() => checkUpdates(false), 6 * 60 * 60 * 1000);
}
function checkUpdates(manual) {
  if (!autoUpdater) return;
  updateState.manual = manual;
  autoUpdater.checkForUpdates().catch(() => { /* ditangani di event 'error' */ });
}
function installUpdate() {
  if (!autoUpdater) return;
  // simpan semua kucing dulu, lalu pasang
  quitting = true;
  updateState.installing = true;
  const list = [...cats.values()].filter(alive);
  pendingSaves = new Set(list.map((c) => c.id));
  list.forEach((c) => c.win.webContents.send('app:save-and-quit'));
  setTimeout(() => { if (!readyToQuit) { readyToQuit = true; autoUpdater.quitAndInstall(false, true); } }, 2000);
}

// ---------------------------------------------------------------- siklus hidup
app.on('second-instance', () => sendAll('callHere'));

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('id.desktoppet.kucing');
  ai = new PetAI(userData(), safeStorage);
  reminders = new Reminders(userData(), { fire: fireReminder, idleSeconds: () => powerMonitor.getSystemIdleTime() });
  reminders.start();
  for (const r of loadRegistry()) openCat(String(r.id), r.file);
  saveRegistry();
  // versi installer: aktifkan "jalan saat Windows menyala" sekali di awal (bisa dimatikan di tray)
  const flag = path.join(userData(), 'login-init.flag');
  if (app.isPackaged && !fs.existsSync(flag)) {
    setLogin(true);
    try { fs.writeFileSync(flag, '1'); } catch (_) { /* abaikan */ }
  }
  createTray();
  startCursorFeed();
  setInterval(broadcastFriends, 300);
  stopWatch = watchWindows((wins) => { lastWins = wins; sendPlatformsAll(); }, (...a) => console.log('[jendela]', ...a));
  screen.on('display-metrics-changed', () => fitAll());
  screen.on('display-added', () => { fitAll(); refreshTray(); });
  screen.on('display-removed', () => { fitAll(); refreshTray(); });
  setupUpdater();
});

app.on('before-quit', (e) => {
  if (readyToQuit) return;
  const list = [...cats.values()].filter(alive);
  if (!list.length) return;
  e.preventDefault();
  if (quitting) return;
  quitting = true;
  pendingSaves = new Set(list.map((c) => c.id));
  list.forEach((c) => c.win.webContents.send('app:save-and-quit'));
  setTimeout(() => { if (!readyToQuit) { readyToQuit = true; app.quit(); } }, 2000); // cadangan bila renderer macet
});

app.on('will-quit', () => stopWatch());
app.on('window-all-closed', () => app.quit());
