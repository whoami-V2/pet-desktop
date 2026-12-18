// Otak & perilaku kucing: gerakan, interaksi mouse, perawatan, tidur, bermain, bicara.
(async function () {
  const S = window.PetStats;
  const D = window.PetDialog;
  const api = window.petAPI;

  // ------------------------------------------------------------ elemen & data
  const $ = (id) => document.getElementById(id);
  const catEl = $('cat');
  const ballEl = $('ball');
  const bowlEl = $('bowl');
  const bubbleEl = $('bubble');
  const bubbleText = $('bubble-text');
  const panelEl = $('panel');
  const chatEl = $('chat');
  const chatInput = $('chat-input');

  const manifest = await api.getManifest();
  const anim = new window.SpriteAnimator(catEl, manifest);
  await anim.preload();
  const FW = manifest.frameWidth;
  const FH = manifest.frameHeight;
  const FOOT = manifest.groundRow + 1; // baris di bawah kaki

  // W = lebar layar, H = garis tanah (atas taskbar), TB = tinggi taskbar di bawah (0 jika tidak di bawah)
  const disp0 = await api.getDisplay();
  let W = disp0.width;
  let H = disp0.ground || disp0.height;
  let TB = disp0.taskbarH || 0;
  let NB = { left: !!disp0.left, right: !!disp0.right }; // ada monitor lain di kiri / kanan?
  let displayId = disp0.displayId;
  api.onDisplay((d) => {
    W = d.width; H = d.ground || d.height; TB = d.taskbarH || 0;
    NB = { left: !!d.left, right: !!d.right };
    displayId = d.displayId;
    try {
      if (state.settings.displayId !== d.displayId) { state.settings.displayId = d.displayId; save(); }
      cat.plat = null;
      cat.onTaskbar = false;
      if (d.enter === 1 || d.enter === -1) {
        // baru masuk dari tepi monitor sebelah: muncul di luar layar, lalu berjalan masuk
        cat.x = d.enter > 0 ? -halfW() : W + halfW();
        cat.bottom = H;
        return;
      }
      cat.x = clampX(d.enter === 0 ? W / 2 : cat.x);
      if (d.enter === 0 && mode === 'auto') {
        // dipindah lewat menu: jatuh dari atas layar
        queue = []; current = null; cat.air = false;
        if (sleeping) { sleeping = false; sleepReason = null; wokenAt = now(); }
        cat.bottom = FOOT * scale; cat.vx = 0; cat.vy = 0;
        mode = 'fall';
        fallInfo = { shaken: false, from: cat.bottom };
        anim.play('fall');
        say(D.pick('arrive'));
        return;
      }
      if (mode === 'auto' && !cat.air) cat.bottom = groundY();
    } catch (_) { /* belum siap */ }
  });

  // ------------------------------------------------------------ state
  const loaded = await api.loadState();
  const firstRun = !loaded;
  const state = S.normalize(loaded);
  const offline = firstRun ? null : S.applyOffline(state);
  // jenis hewan: kucing / anjing / hamster (ditentukan saat adopsi, sprite sesuai manifest)
  const SPECIES = manifest.species || 'kucing';
  state.settings.species = SPECIES;
  D.setSpecies(SPECIES);
  document.body.dataset.species = SPECIES;
  chatInput.placeholder = `Ngobrol dengan ${SPECIES}...`;
  document.querySelectorAll('#p-colors button').forEach((b) => { // warna tombol mengikuti hewan
    const c = manifest.colors && manifest.colors[b.dataset.arg];
    if (c) { if (c.fur) b.style.background = c.fur; b.title = c.label; }
  });
  if (!manifest.colors || !manifest.colors[state.settings.color]) state.settings.color = manifest.defaultColor || 'oranye';
  if (anim.color !== state.settings.color) await anim.setColor(state.settings.color);
  // aksesoris & toko
  const SHOP = window.PetShop;
  let bathing = false;
  // lapisan di atas kucing: kondisi (kotor / sakit / busa) + aksesoris yang dipakai
  const wornList = () => {
    const conds = [state.clean < 30 && !bathing ? 'kotor' : null, state.sick ? 'sakit' : null];
    const worn = Object.entries(state.wear)
      .filter(([slot, k]) => k && state.owned.includes(k) && !(state.sick && slot === 'kepala')) // kompres es menggantikan topi/pita
      .map(([, k]) => k);
    return [...conds, ...worn, bathing ? 'busa' : null].filter(Boolean);
  };
  let layerSig = '';
  function refreshLayers() {
    const list = wornList();
    const sig = list.join(',');
    if (sig === layerSig) return;
    layerSig = sig;
    anim.setAccessories(list);
  }
  refreshLayers();

  // ------------------------------------------------------------ umur & tahap hidup
  let age = S.ageParts(state.born);
  let stage = S.lifeStage(age, SPECIES);
  // anak kucing tampil sedikit lebih kecil, lalu "tumbuh" saat berumur 1 bulan
  const effectiveScale = () => (stage.key === 'anak' ? Math.max(2, state.settings.scale - 1) : state.settings.scale);
  let scale = effectiveScale();
  if (!state.stage) state.stage = stage.key;
  // suara: dipicu setiap kali animasi berganti
  const SND = window.PetSound;
  SND.setEnabled(state.settings.sound !== false);
  SND.setSpecies(SPECIES);
  const rawPlay = anim.play.bind(anim);
  anim.play = (name, opts) => {
    const changed = name !== anim.name || !!(opts && opts.restart);
    rawPlay(name, opts);
    if (changed) {
      SND.setPitch(stage.key === 'anak' ? 1.35 : (stage.key === 'remaja' ? 1.15 : 1));
      SND.onAnim(name);
    }
  };
  let sleeping = false;
  let chatOpen = false; // kotak ngobrol terbuka
  let chatTop = 0;
  let sleepReason = null; // 'night' | 'nap' | 'manual'
  let wokenAt = performance.now() - 2 * 60 * 1000; // beri waktu ±3 menit sebelum tidur malam

  const cat = {
    x: state.position && state.position.x ? state.position.x * W : W * (0.3 + Math.random() * 0.4),
    bottom: H, // koordinat y bawah kaki
    vx: 0,
    vy: 0,
    facing: Math.random() < 0.5 ? 1 : -1,
    posture: 'stand',
    plat: null, // pijakan di atas jendela lain (null = tanah/taskbar)
    air: false, // sedang melompat / memanjat
    onTaskbar: false, // tidur di dalam taskbar
  };
  let mode = 'auto'; // auto | drag | fall | ball | chase
  let modeUntil = 0;

  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const chance = (p) => Math.random() < p;
  const now = () => performance.now();
  const halfW = () => (FW * scale) / 2;
  function clampX(x) {
    const m = halfW() * 0.6;
    return Math.max(m, Math.min(W - m, x));
  }
  // batas jalan: di atas jendela hanya sepanjang tepi jendela itu
  function clampFloor(x) {
    if (cat.plat) return Math.max(cat.plat.x0 + 10 * scale, Math.min(cat.plat.x1 - 10 * scale, x));
    return clampX(x);
  }
  function groundY() {
    if (cat.plat) return cat.plat.y;
    if (cat.onTaskbar && TB > 0) return H + TB - 3;
    return H;
  }
  const desktopPlay = () => state.settings.desktopPlay !== false;
  const wallX = (dir) => (dir > 0 ? W - 14 * scale : 14 * scale);

  // ------------------------------------------------------------ pijakan (jendela lain)
  let platforms = [];
  api.onPlatforms((list) => {
    platforms = desktopPlay() ? (list || []) : [];
    if (!cat.plat) return;
    const same = platforms.filter((p) => p.win === cat.plat.win);
    const dx = same.length ? same[0].wx - cat.plat.wx : 0;
    const moved = cat.x + dx;
    const np = same.find((p) => moved >= p.x0 + 4 && moved <= p.x1 - 4);
    if (np) {
      if (!cat.air && mode !== 'drag') cat.x = moved;
      cat.plat = np;
    } else platformLost();
  });
  function platformLost() {
    cat.plat = null;
    if (mode === 'drag' || mode === 'fall' || cat.air) return;
    // jendela ditutup / digeser: kucing jatuh
    queue = []; current = null;
    if (mode === 'ball' || mode === 'chase') endPlay(false);
    mode = 'fall';
    cat.vx = 0; cat.vy = 0;
    fallInfo = { shaken: false, from: cat.bottom };
    if (sleeping) { sleeping = false; sleepReason = null; wokenAt = now(); }
    anim.play('fall');
    say(D.pick('platformGone'), 1800);
  }

  // ------------------------------------------------------------ antrian aksi
  // Setiap perilaku = daftar aksi kecil yang dijalankan berurutan.
  let queue = [];
  let current = null;
  let actionId = 0;

  const A = {
    anim: (name, ms, posture) => ({ t: 'anim', name, ms, posture }),
    posture: (p) => ({ t: 'posture', p }),
    walk: (x, run = false, maxMs = 15000) => ({ t: 'walk', x, run, maxMs }),
    say: (key, vars) => ({ t: 'say', key, vars }),
    call: (fn) => ({ t: 'call', fn }),
    wait: (ms) => ({ t: 'wait', ms }),
    face: (dir) => ({ t: 'face', dir }),
    shift: (px) => ({ t: 'shift', px }),
    leap: (x, plat, taskbar = false) => ({ t: 'leap', x, plat, taskbar }),
    climb: (dir, to) => ({ t: 'climb', dir, to }),
    wallDrop: (dir) => ({ t: 'wallDrop', dir }),
    exit: (dir) => ({ t: 'exit', dir }),
  };

  function run(actions) { // menyela apa pun yang sedang berjalan
    if (cat.air && mode !== 'drag' && mode !== 'fall') { dropThen(actions); return; }
    queue = actions.filter(Boolean);
    current = null;
    next();
  }
  // Disela saat memanjat / menempel di dinding / melompat: jatuh dulu, lalu lanjutkan rencana baru setelah mendarat
  function onWallNow() {
    return !!(current && (current.t === 'climb' || current.t === 'wallDrop' || (current.t === 'anim' && current.name === 'wall_idle'))) || (cat.air && (anim.name === 'climb' || anim.name === 'wall_idle'));
  }
  function dropThen(actions) {
    const onWall = onWallNow();
    const prevMode = mode;
    cat.air = false;
    cat.plat = null;
    cat.onTaskbar = false;
    current = null;
    queue = [];
    mode = 'fall';
    cat.vx = onWall ? -cat.facing * 120 : 0;
    cat.vy = onWall ? -120 : 0;
    if (onWall) cat.facing = -cat.facing;
    fallInfo = { shaken: false, from: cat.bottom, after: actions.filter(Boolean), prevMode };
    anim.play('fall');
  }
  function then(actions) {
    if (cat.air && mode === 'auto' && onWallNow()) { dropThen(actions); return; } // sisa rencana memanjat dibuang, jadi turun dulu
    queue.push(...actions.filter(Boolean));
    if (!current) next();
  }
  function finish(id) {
    if (!current || current.id !== id) return;
    if (current.posture) cat.posture = current.posture;
    current = null;
    next();
  }
  function idleAnimFor(p) {
    return { stand: 'idle', sit: 'sit', lie: 'lie', sleep: 'sleep' }[p] || 'idle';
  }
  function postureSteps(from, to) {
    const order = ['stand', 'sit', 'lie', 'sleep'];
    const steps = [];
    if (from === to) return steps;
    if (from === 'sleep') { // bangun dulu (berakhir duduk)
      steps.push(A.anim('wake_up', null, 'sit'));
      from = 'sit';
      if (to === 'sit') return steps;
    }
    let i = order.indexOf(from);
    const j = order.indexOf(to);
    const T = { 'stand>sit': 'stand_to_sit', 'sit>stand': 'sit_to_stand', 'sit>lie': 'sit_to_lie', 'lie>sit': 'lie_to_sit' };
    while (i !== j) {
      const ni = i + (j > i ? 1 : -1);
      const key = `${order[i]}>${order[ni]}`;
      if (T[key]) steps.push(A.anim(T[key], null, order[ni]));
      else steps.push(A.call(() => { cat.posture = order[ni]; }));
      i = ni;
    }
    return steps;
  }

  function next() {
    current = queue.shift() || null;
    if (!current) return;
    const act = current;
    act.id = ++actionId;
    const id = act.id;
    switch (act.t) {
      case 'anim': {
        const a = manifest.animations[act.name];
        const loop = a ? a.loop : true;
        if (loop) {
          act.left = act.ms != null ? act.ms : anim.duration(act.name);
          anim.play(act.name);
        } else {
          anim.play(act.name, { restart: true, onEnd: () => finish(id) });
        }
        break;
      }
      case 'posture': {
        const steps = postureSteps(cat.posture, act.p);
        queue.unshift(...steps);
        current = null;
        next();
        break;
      }
      case 'walk': {
        if (cat.posture !== 'stand') {
          queue.unshift(...postureSteps(cat.posture, 'stand'), act);
          current = null;
          next();
          return;
        }
        act.left = act.maxMs;
        anim.play(act.run ? 'run' : 'walk');
        break;
      }
      case 'say':
        say(D.pick(act.key, act.vars));
        finish(id);
        break;
      case 'call':
        act.fn();
        finish(id);
        break;
      case 'wait':
        act.left = act.ms;
        break;
      case 'face':
        if (act.dir) cat.facing = act.dir > 0 ? 1 : -1;
        finish(id);
        break;
      case 'shift':
        cat.x = clampFloor(cat.x + act.px * scale * cat.facing);
        finish(id);
        break;
      case 'leap': {
        act.x0 = cat.x; act.b0 = cat.bottom; act.k = 0;
        act.x1 = act.plat ? Math.max(act.plat.x0 + 10 * scale, Math.min(act.plat.x1 - 10 * scale, act.x)) : clampX(act.x);
        act.b1 = act.plat ? act.plat.y : (act.taskbar && TB > 0 ? H + TB - 3 : H);
        const dx = act.x1 - act.x0, db = act.b1 - act.b0;
        if (!act.plat && db > 100) {
          // turun jauh: melompat kecil lalu benar-benar jatuh (gravitas) sampai mendarat
          if (Math.abs(dx) > 4) cat.facing = dx > 0 ? 1 : -1;
          const skipWin = cat.plat ? cat.plat.win : null; // jangan mendarat lagi di jendela yang ditinggalkan
          cat.air = false; cat.plat = null; cat.onTaskbar = false;
          const after = queue; // lanjutkan sisa rencana setelah mendarat
          const prevMode = mode;
          current = null; queue = [];
          mode = 'fall';
          cat.vx = Math.max(-260, Math.min(260, dx * 1.1)); cat.vy = -300;
          fallInfo = { shaken: false, from: cat.bottom, taskbar: !!act.taskbar, after, prevMode, skipWin };
          anim.play('leap');
          return;
        }
        act.dur = Math.max(0.45, Math.min(1.3, 0.4 + Math.abs(dx) / 1400 + Math.abs(db) / 1500));
        const peak = Math.min(act.b0, act.b1) - (12 + Math.abs(dx) * 0.06 / scale * 3) * scale / 3 * 3;
        act.c = 2 * peak - (act.b0 + act.b1) / 2;
        if (Math.abs(dx) > 4) cat.facing = dx > 0 ? 1 : -1;
        cat.air = true;
        cat.plat = null;
        cat.onTaskbar = false;
        anim.play('leap');
        break;
      }
      case 'climb':
        cat.air = true;
        cat.plat = null;
        cat.facing = act.dir;
        cat.x = wallX(act.dir);
        anim.play('climb');
        break;
      case 'exit':
        act.moving = true;
        anim.play('walk');
        cat.facing = act.dir;
        break;
      case 'wallDrop':
        cat.air = false;
        current = null; queue = [];
        mode = 'fall';
        cat.facing = -act.dir; // berbalik, menolak dinding
        cat.vx = -act.dir * 170; cat.vy = -260;
        fallInfo = { shaken: false, from: cat.bottom };
        anim.play('leap');
        return;
      default:
        finish(id);
    }
  }

  function updateAction(dt) {
    const act = current;
    if (!act) {
      // tidak ada aksi: pakai animasi diam sesuai postur
      anim.play(idleAnimFor(cat.posture));
      return;
    }
    if (act.t === 'leap') {
      act.k = Math.min(1, act.k + dt / act.dur);
      const k = act.k, u = 1 - k;
      cat.x = act.x0 + (act.x1 - act.x0) * k;
      cat.bottom = u * u * act.b0 + 2 * u * k * act.c + k * k * act.b1;
      if (k >= 1) {
        cat.air = false;
        cat.posture = 'stand';
        if (act.plat) {
          // pastikan jendelanya masih ada di sana
          const p = platforms.find((q) => q.win === act.plat.win && cat.x >= q.x0 && cat.x <= q.x1);
          if (p) { cat.plat = p; cat.bottom = p.y; } else { platformLost(); return; }
        } else cat.onTaskbar = !!act.taskbar;
        finish(act.id);
      }
      return;
    }
    if (act.t === 'exit') {
      // berjalan keluar layar, lalu jendela pindah ke monitor sebelah
      if (!act.moving) return;
      const edge = act.dir > 0 ? W + halfW() : -halfW();
      cat.x += act.dir * 20 * scale * dt;
      anim.play('walk');
      if ((act.dir > 0 && cat.x >= edge) || (act.dir < 0 && cat.x <= edge)) {
        act.moving = false;
        const id = act.id;
        api.moveDisplay(act.dir).then((ok) => {
          if (!ok) cat.x = clampX(cat.x);
          finish(id);
        }).catch(() => { cat.x = clampX(cat.x); finish(id); });
      }
      return;
    }
    if (act.t === 'climb') {
      cat.bottom -= 28 * scale * dt;
      if (cat.bottom <= act.to) { cat.bottom = act.to; anim.play('wall_idle'); finish(act.id); }
      return;
    }
    if (act.t === 'walk') {
      const target = clampFloor(typeof act.x === 'function' ? act.x() : act.x);
      const dx = target - cat.x;
      const speed = (act.run ? 70 : 20) * scale * (act.run && state.energy < 20 ? 0.7 : 1) * (state.sick ? 0.6 : 1);
      if (Math.abs(dx) < 3) { finish(act.id); return; }
      cat.facing = dx > 0 ? 1 : -1;
      const step = Math.min(Math.abs(dx), speed * dt);
      cat.x += step * cat.facing;
      anim.play(act.run ? 'run' : 'walk');
      act.left -= dt * 1000;
      if (act.left <= 0) finish(act.id);
      return;
    }
    if (act.left != null) {
      act.left -= dt * 1000;
      if (act.left <= 0) finish(act.id);
    }
  }

  // ------------------------------------------------------------ balon bicara
  let bubbleUntil = 0;
  function say(text, ms) {
    if (text && !sleeping) SND.onSay();
    if (!text || state.settings.muted) return;
    bubbleText.textContent = text;
    // sembunyikan dulu (tetap ikut layout), hitung posisi, baru tampilkan → tidak pernah berkedip di pojok kiri atas
    bubbleEl.style.visibility = 'hidden';
    bubbleEl.style.animation = 'none';
    bubbleEl.classList.remove('hidden');
    bubbleUntil = now() + (ms || 2200 + text.length * 55);
    positionBubble();
    void bubbleEl.offsetWidth;
    bubbleEl.style.animation = '';
    bubbleEl.style.visibility = 'visible';
  }

  // ------------------------------------------------------------ statistik
  function moodNow() { return S.mood(state, sleeping); }
  const MOOD_LABEL = {
    sakit: 'Sakit 🤒', kotor: 'Kotor 💩', senang: 'Senang 😺', biasa: 'Biasa 🐱', lapar: 'Lapar 🙀', sedih: 'Sedih 😿', ngantuk: 'Ngantuk 😪', tidur: 'Tidur 💤',
  };

  function gainXp(n) {
    const ups = S.addXp(state, n);
    state.coins += n; // setiap XP = 1 koin
    if (ups > 0) {
      state.coins += 15 * ups; // hadiah naik level
      then([
        A.posture('sit'),
        A.call(() => say(D.pick('levelUp', { level: state.level }))),
        A.anim('level_up', null, 'sit'),
      ]);
      syncTray();
    }
  }

  // ------------------------------------------------------------ objek: bola & mangkuk
  const ball = { active: false, x: 0, y: 0, vx: 0, vy: 0, r: 4.5, dragging: false, idleSince: 0 };
  const bowl = { active: false, x: 0, full: true, hideAt: 0 };

  function applyToy() {
    const toy = SHOP.byId(state.toy) || SHOP.byId('bola');
    ballEl.style.backgroundImage = `url("../../assets/sprites/${toy.sprite}")`;
  }
  function spawnBall(x, vx, vy) {
    applyToy();
    ball.active = true;
    ball.x = Math.max(20, Math.min(W - 20, x));
    ball.y = H - 200;
    ball.vx = vx;
    ball.vy = vy;
    ballEl.classList.remove('hidden');
  }
  function removeBall() {
    ball.active = false;
    ball.dragging = false;
    ball.carried = false;
    ballEl.classList.add('hidden');
  }
  function updateBall(dt) {
    if (!ball.active || ball.dragging) return;
    if (ball.carried) { // anjing menggigit bola: ikut di mulutnya
      if (mode === 'ball') {
        ball.x = cat.x + cat.facing * 16 * scale;
        ball.y = cat.bottom - 11 * scale;
        ball.vx = 0; ball.vy = 0;
        return;
      }
      ball.carried = false; // permainan disela: bola jatuh
    }
    const r = ball.r * scale;
    ball.vy += 1600 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.y > H - r) {
      ball.y = H - r;
      ball.vy = Math.abs(ball.vy) > 90 ? -ball.vy * 0.55 : 0;
      ball.vx *= Math.max(0, 1 - 1.6 * dt);
      if (Math.abs(ball.vx) < 4) ball.vx = 0;
    }
    if (ball.x < r) { ball.x = r; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > W - r) { ball.x = W - r; ball.vx = -Math.abs(ball.vx) * 0.7; }
  }
  function ballResting() {
    return ball.y >= H - ball.r * scale - 1 && Math.abs(ball.vx) < 40 && Math.abs(ball.vy) < 1;
  }
  function dropBall() {
    if (!ball.carried) return;
    ball.carried = false;
    ball.droppedAt = now();
    ball.vx = cat.facing * 40; ball.vy = -60;
  }
  function kickBall(power = 1) {
    if (!ball.active) return;
    const reach = 26 * scale;
    const nose = cat.x + cat.facing * 14 * scale;
    if (Math.abs(ball.x - nose) < reach && ball.y > H - 40 * scale) {
      ball.vx = cat.facing * rand(250, 520) * power * (scale / 3);
      ball.vy = -rand(250, 520) * power;
      ball.idleSince = 0;
      return true;
    }
    return false;
  }

  function showBowl(x, kind) {
    bowl.active = true;
    bowl.full = true;
    bowl.x = x;
    bowl.hideAt = 0;
    bowlEl.style.backgroundImage = kind ? `url("../../assets/sprites/bowl_${kind}.png")` : '';
    bowlEl.classList.remove('hidden', 'empty');
  }

  // ------------------------------------------------------------ perilaku utama
  // turun dulu ke tanah jika sedang di atas jendela / di dalam taskbar
  function downFirst() {
    if (cat.air) return [];
    if (cat.plat) return [A.posture('stand'), A.anim('crouch', 300, 'stand'), A.leap(cat.x + cat.facing * 30, null)];
    if (cat.onTaskbar) return [A.posture('stand'), A.leap(cat.x, null)];
    return [];
  }

  function feed(item) {
    if (mode === 'drag' || mode === 'fall') return false;
    endPlay(false);
    if (!item && state.hunger > 90) {
      run([...(sleeping ? wakeSteps(false) : []), A.posture('sit'), A.say('full'), A.anim('curious', 1800, 'sit')]);
      return false;
    }
    const down = downFirst();
    const dir = cat.facing;
    let bx = cat.x + dir * 45 * scale;
    if (bx > W - 20 * scale || bx < 20 * scale) bx = cat.x - dir * 45 * scale;
    bx = Math.max(12 * scale, Math.min(W - 12 * scale, bx));
    showBowl(bx, item && item.bowl);
    const side = bx > cat.x ? 1 : -1;
    const standX = bx - side * 14 * scale;
    run([
      ...(sleeping ? wakeSteps(false) : []),
      ...down,
      A.anim(cat.posture === 'stand' ? 'surprised' : 'curious', cat.posture === 'stand' ? null : 900),
      A.walk(standX, false),
      A.face(side),
      A.call(() => { cat.x = standX; }),
      A.anim('eat', 4000, 'stand'),
      A.call(() => {
        bowl.full = false;
        bowlEl.style.backgroundImage = '';
        bowlEl.classList.add('empty');
        state.hunger = S.clamp(state.hunger + (item ? item.hunger : 35));
        state.happiness = S.clamp(state.happiness + (item ? item.happy : 6));
        if (item && item.energy) state.energy = S.clamp(state.energy + item.energy);
        state.totals.fed += 1;
        gainXp(item ? item.xp : 5);
      }),
      A.anim('lick_bowl', 1200, 'stand'),
      A.call(() => { bowl.hideAt = now() + 3000; }),
      A.posture('sit'),
      item ? A.say('eatTreat', { food: item.name.toLowerCase() }) : A.say('eat'),
      A.anim('happy', 1800, 'sit'),
      A.anim('groom', 2500, 'sit'),
    ]);
    return true;
  }

  let lastPetReward = 0;
  function petCat() {
    if (mode === 'drag' || mode === 'fall') return;
    if (sleeping) { say(D.pick('sleepTalk')); return; }
    const reward = now() - lastPetReward > 4000;
    if (reward) {
      lastPetReward = now();
      state.happiness = S.clamp(state.happiness + 5);
      state.totals.petted += 1;
      gainXp(2);
    }
    if (cat.posture === 'lie') {
      run([A.say('pet'), A.anim('purr', 2600, 'lie'), chance(0.3) ? A.anim('roll', 2000, 'lie') : null]);
    } else {
      run([A.posture('sit'), A.say('pet'), A.anim('pet', 1800, 'sit'), A.anim('happy', 1200, 'sit')]);
    }
  }

  function annoyed() {
    state.happiness = S.clamp(state.happiness - 6);
    if (sleeping) {
      sleeping = false;
      wokenAt = now();
      run([A.anim('wake_up', null, 'sit'), A.say('wokeUp'), A.posture('stand'), A.anim('angry', 1800, 'stand'), A.posture('sit'), A.anim('grumpy', 3500, 'sit')]);
      return;
    }
    run([A.posture('stand'), A.say('annoyed'), A.anim('angry', 2000, 'stand'), A.posture('sit'), A.anim('grumpy', 3000, 'sit')]);
  }

  function goSleep(reason) {
    if (sleeping) return;
    endPlay(false);
    sleepReason = reason;
    const toTaskbar = desktopPlay() && !cat.plat && TB >= 20 && !cat.air;
    run([
      A.say(reason === 'night' ? 'night' : 'ngantuk'),
      A.posture('sit'),
      A.anim('yawn', null, 'sit'),
      // tidur di dalam taskbar
      toTaskbar ? A.posture('stand') : null,
      toTaskbar ? A.anim('crouch', 300, 'stand') : null,
      toTaskbar ? A.leap(cat.x + cat.facing * 20, null, true) : null,
      toTaskbar ? A.say('taskbarBed') : null,
      A.posture('lie'),
      A.anim('drowsy', 2500, 'lie'),
      A.call(() => { sleeping = true; cat.posture = 'sleep'; syncTray(); }),
    ]);
  }

  function wakeSteps(withStretch = true) {
    sleeping = false;
    sleepReason = null;
    wokenAt = now();
    syncTray();
    const fromTaskbar = cat.onTaskbar;
    return [
      A.anim('wake_up', null, 'sit'),
      fromTaskbar ? A.posture('stand') : null,
      fromTaskbar ? A.leap(cat.x - cat.facing * 10, null, false) : null,
      fromTaskbar ? A.posture('sit') : null,
      A.anim('yawn', null, 'sit'),
      withStretch ? A.posture('stand') : null,
      withStretch ? A.anim('stretch', null, 'stand') : null,
    ];
  }

  function wakeUp(morning) {
    if (!sleeping) return;
    run([...wakeSteps(true), A.say(morning ? 'morning' : 'welcomeShort')]);
  }

  // --- bermain bola
  function startBall() {
    if (mode === 'drag' || mode === 'fall') return;
    if (state.sick) { run([...(sleeping ? [] : [A.posture('lie')]), A.say('tooSick'), A.anim(sleeping ? 'sleep' : 'lie', 2500)]); return; }
    if (state.energy < 10) { run([...(sleeping ? [] : [A.posture('sit')]), A.say('tooTired'), A.anim(sleeping ? 'sleep' : 'drowsy', 2000)]); return; }
    const pre = [...(sleeping ? wakeSteps(false) : []), ...downFirst()];
    const dir = cat.x < W / 2 ? 1 : -1;
    spawnBall(cat.x + dir * 120 * scale / 3, dir * rand(200, 380), -rand(150, 350));
    mode = 'ball';
    modeUntil = now() + 25000;
    run([...pre, A.say('playStart'), A.posture('stand'), A.anim('surprised', null, 'stand')]);
  }

  function startChase() {
    if (mode === 'drag' || mode === 'fall') return;
    if (state.sick) { say(D.pick('tooSick')); return; }
    if (state.energy < 10) { say(D.pick('tooTired')); return; }
    const pre = [...(sleeping ? wakeSteps(false) : []), ...downFirst()];
    mode = 'chase';
    modeUntil = now() + 18000;
    run([...pre, A.say('chaseStart'), A.posture('stand'), A.anim('crouch', 700, 'stand')]);
  }

  function endPlay(reward = true) {
    if (mode !== 'ball' && mode !== 'chase') return;
    const wasBall = mode === 'ball';
    mode = 'auto';
    if (wasBall) setTimeout(() => { if (mode !== 'ball') removeBall(); }, 1500);
    if (reward) {
      const toy = SHOP.byId(state.toy);
      state.happiness = S.clamp(state.happiness + Math.round(15 * ((toy && toy.bonus) || 1)));
      state.energy = S.clamp(state.energy - 8);
      state.hunger = S.clamp(state.hunger - 4);
      state.totals.played += 1;
      gainXp(10);
      then([A.posture('sit'), A.say('playEnd'), A.anim('happy', 1800, 'sit')]);
    }
  }

  function ballDecide() {
    if (!ball.active || now() > modeUntil || state.energy < 5) { endPlay(true); return; }
    if (ball.dragging) { run([A.posture('sit'), A.anim('curious', 600, 'sit')]); return; }
    if (ball.carried) dropBall(); // urutan membawa bola tadi disela
    if (SPECIES === 'anjing' && ball.droppedAt) {
      // anjing menunggu bolanya dilempar lagi; kalau terlalu lama, ia mendorong bolanya sendiri
      if (now() - ball.droppedAt < 7000) {
        run([A.face(ball.x - cat.x), A.posture('sit'), A.anim(chance(0.5) ? 'happy' : 'sit', 1200, 'sit')]);
        return;
      }
      ball.droppedAt = 0;
      run([A.face(ball.x - cat.x), A.posture('stand'), A.call(() => kickBall(0.8))]);
      return;
    }
    const nose = () => cat.x + cat.facing * 14 * scale;
    const dx = ball.x - cat.x;
    const dir = dx > 0 ? 1 : -1;
    const near = Math.abs(ball.x - (cat.x + dir * 14 * scale)) < 22 * scale;
    if (!near) {
      const far = Math.abs(dx) > 150;
      run([A.walk(() => ball.x - Math.sign(ball.x - cat.x || 1) * 16 * scale, far, 2500)]);
      return;
    }
    if (!ballResting()) { // bola masih bergerak: tunggu sambil mengendap
      run([A.face(dir), A.posture('stand'), A.anim('crouch', 350, 'stand')]);
      return;
    }
    if (SPECIES === 'anjing') { // mengambil bola dan membawanya kembali ke kursor / ke tengah
      const back = () => (cursor.x >= 0 && cursor.x <= W ? cursor.x : (ball.x < W / 2 ? W * 0.7 : W * 0.3));
      run([
        A.face(dir), A.posture('stand'),
        A.anim('eat', 450, 'stand'),
        A.call(() => { ball.carried = true; }),
        A.walk(() => clampFloor(back()), true, 8000),
        A.call(() => dropBall()),
        A.posture('sit'), A.say('fetchBack'), A.anim('happy', 1500, 'sit'),
      ]);
      return;
    }
    if (chance(0.6)) {
      run([
        A.face(dir), A.posture('stand'),
        A.anim('crouch', randi(500, 1100), 'stand'),
        A.anim('pounce', null, 'stand'),
        A.shift(6),
        A.call(() => kickBall(1)),
      ]);
    } else {
      run([
        A.face(dir), A.posture('sit'),
        A.anim('play_bat', 500, 'sit'),
        A.call(() => kickBall(0.5)),
        A.anim('play_bat', 500, 'sit'),
      ]);
    }
  }

  let cursor = { x: -1, y: -1 };
  api.onCursor((p) => { cursor = p; });
  function chaseDecide() {
    if (now() > modeUntil || state.energy < 5) {
      endPlay(true);
      return;
    }
    const cx = cursor.x;
    const dx = cx - cat.x;
    const dir = dx > 0 ? 1 : -1;
    if (Math.abs(dx) > 30 * scale) {
      run([A.walk(() => cursor.x - Math.sign(cursor.x - cat.x || 1) * 18 * scale, Math.abs(dx) > 200, 2000)]);
      return;
    }
    const low = cursor.y > H - 70 * scale;
    if (low) {
      run([
        A.face(dir), A.posture('stand'), A.anim('crouch', randi(400, 900), 'stand'),
        A.anim('pounce', null, 'stand'), A.shift(6),
        A.call(() => { if (Math.abs(cursor.x - (cat.x + cat.facing * 14 * scale)) < 30 * scale) say(D.pick('chaseCaught'), 1200); }),
      ]);
    } else {
      run([A.face(dir), A.posture('sit'), A.anim(chance(0.5) ? 'curious' : 'play_bat', 900, 'sit')]);
    }
  }

  // --- otak harian
  let nextChatter = now() + rand(20000, 50000);
  // memanjat tepi layar terdekat, menempel sebentar, lalu meloncat turun
  function climbSteps() {
    const dir = cat.x > W / 2 ? 1 : -1;
    const edge = dir > 0 ? W - 30 * scale : 30 * scale;
    const far = Math.abs(edge - cat.x) > 400;
    const top = H - rand(0.3, 0.7) * H;
    return [A.posture('stand'), A.walk(edge, far || chance(0.4), 40000), A.face(dir), A.climb(dir, top), A.anim('wall_idle', rand(2500, 6000)), chance(0.5) ? A.say('wall') : null, A.anim('wall_idle', 1200), A.wallDrop(dir)];
  }
  function startClimb() {
    if (mode !== 'auto' || cat.air) return;
    if (chatOpen) closeChat();
    const pre = [...(sleeping ? wakeSteps(false) : []), ...downFirst()];
    run([...pre, ...climbSteps()]);
  }

  function brainDecide() {
    const m = moodNow();
    const night = S.isNight();

    if (sleeping) {
      // kapan bangun?
      const wake = (sleepReason === 'night' && !night && state.energy >= 70)
        || (sleepReason === 'nap' && state.energy >= 80)
        || (sleepReason === 'manual' && state.energy >= 100 && !night);
      if (wake) { wakeUp(sleepReason === 'night'); return; }
      run([A.posture('sleep'), A.anim('sleep', 8000, 'sleep')]);
      return;
    }

    if (night && now() - wokenAt > 5 * 60 * 1000) { goSleep('night'); return; }
    if (state.energy < 12) { goSleep('nap'); return; }

    // obrolan acak sesuai mood
    if (now() > nextChatter) {
      nextChatter = now() + rand(45000, 120000);
      say(D.pick(m));
    }

    const paused = state.settings.paused;
    const opts = [];
    const add = (w, fn) => { if (w > 0) opts.push([w, fn]); };
    const wanderX = () => clampFloor(chance(0.4) && !cat.plat ? rand(0, W) : cat.x + rand(-350, 350));
    const play = desktopPlay() && !paused && !state.sick; // sakit: tidak melompat / memanjat
    if (state.sick) { // sakit: kebanyakan berbaring lemas
      add(30, () => [A.posture('lie'), A.anim('lie', rand(8000, 16000), 'lie')]);
      add(8, () => [A.posture('sit'), A.anim('sad', rand(2500, 4000), 'sit')]);
      add(6, () => [A.posture('lie'), A.anim('drowsy', rand(3000, 6000), 'lie')]);
    }
    if (play && !cat.plat && !cat.onTaskbar && platforms.length) {
      // naik ke atas jendela
      const reach = platforms.filter((p) => H - p.y < H * 0.75 && p.x1 - p.x0 > 30 * scale);
      add(reach.length ? 7 : 0, () => {
        const p = reach[randi(0, reach.length - 1)];
        const tx = rand(p.x0 + 14 * scale, p.x1 - 14 * scale);
        const startX = clampX(tx - Math.sign(tx - cat.x || 1) * 40);
        return [A.walk(startX, false), A.face(tx - cat.x), A.anim('crouch', 450, 'stand'), A.leap(tx, p), A.anim('land', null, 'stand'), chance(0.35) ? A.say('onWindow') : null, A.posture('sit'), A.anim('sit', rand(4000, 9000), 'sit')];
      });
    }
    if (play && !cat.plat && !cat.onTaskbar) {
      // memanjat tepi layar
      add(5, () => climbSteps());
    }
    if (!paused && !cat.plat && !cat.onTaskbar && (NB.left || NB.right)) {
      // jalan-jalan ke monitor sebelah
      add(4, () => {
        const dir = NB.left && NB.right ? (cat.x > W / 2 ? 1 : -1) : (NB.right ? 1 : -1);
        const f = rand(0.15, 0.4);
        return [A.posture('stand'), chance(0.4) ? A.say('otherScreen') : null, A.walk(dir > 0 ? W - 40 : 40, chance(0.3), 40000), A.exit(dir),
          A.walk(() => (dir > 0 ? W * f : W * (1 - f)), false, 20000), chance(0.5) ? A.say('arrive') : null];
      });
    }
    if (cat.plat) {
      // sedang di atas jendela: kadang turun, kadang pindah ke jendela lain
      add(10, () => {
        const off = chance(0.5) ? cat.plat.x0 - 30 * scale : cat.plat.x1 + 30 * scale;
        return [A.posture('stand'), A.anim('crouch', 400, 'stand'), A.leap(chance(0.6) ? off : cat.x + rand(-150, 150), null), A.anim('land', null, 'stand')];
      });
      const others = platforms.filter((p) => p.win !== cat.plat.win && Math.abs(p.y - cat.plat.y) < 300 && Math.abs((p.x0 + p.x1) / 2 - cat.x) < 700);
      add(play && others.length ? 4 : 0, () => {
        const p = others[randi(0, others.length - 1)];
        return [A.posture('stand'), A.anim('crouch', 400, 'stand'), A.leap(rand(p.x0 + 14 * scale, p.x1 - 14 * scale), p), A.anim('land', null, 'stand')];
      });
      add(4, () => [A.posture('lie'), A.anim('lie', rand(6000, 14000), 'lie')]);
    }

    // bermain dengan kucing lain di monitor yang sama
    const pals = canSocial() && !paused ? friends.filter((f) => f.free && Math.abs(f.x - cat.x) < W * 0.8) : [];
    if (pals.length) add(now() - lastSocial > 45000 ? 12 : 3, () => startSocial(pals[randi(0, pals.length - 1)]));
    add(paused ? 0 : 26, () => [A.walk(wanderX(), false)]);
    add(paused || cat.plat || state.sick ? 0 : (state.energy > 55 ? 5 : 0), () => [A.walk(clampX(rand(0, W)), true), A.anim('idle', 800, 'stand')]);
    add(12, () => [A.posture('stand'), A.anim('idle', rand(2000, 5000), 'stand')]);
    add(14, () => [A.posture('sit'), A.anim('sit', rand(4000, 10000), 'sit')]);
    // hamster suka berlari di roda
    add(SPECIES === 'hamster' && !paused && !cat.plat && !cat.onTaskbar && !state.sick && state.energy > 30 ? 10 : 0, () => wheelSteps());
    add(state.energy < 50 ? 12 : 6, () => [A.posture('lie'), A.anim('lie', rand(6000, 15000), 'lie')]);
    add(state.clean < 30 ? 14 : 7, () => [A.posture('sit'), chance(0.2) ? A.say(state.clean < 30 ? 'kotor' : 'groom') : null, A.anim('groom', rand(2500, 4500), 'sit')]);
    add(4, () => [A.posture('stand'), A.anim('stretch', null, 'stand')]);
    add(state.energy < 40 ? 6 : 2, () => [A.posture('sit'), A.anim('yawn', null, 'sit')]);
    add(3, () => [A.posture('stand'), chance(0.3) ? A.say('scratch') : null, A.anim('scratch', 2000, 'stand')]);
    add(5, () => [A.posture('stand'), A.anim('sniff', rand(1500, 3000), 'stand')]);
    add(4, () => [A.posture('sit'), chance(0.3) ? A.say('curious') : null, A.anim('curious', 2500, 'sit')]);
    add(paused ? 0 : 2, () => [A.posture('stand'), A.anim('jump', null, 'stand'), A.shift(3)]);
    add(m === 'senang' ? 6 : 1, () => [A.posture('lie'), A.anim('roll', 2400, 'lie')]);
    add(m === 'senang' ? 6 : 0, () => [A.posture('sit'), A.anim('happy', 2000, 'sit')]);
    add(m === 'lapar' ? 30 : 0, () => [A.posture('sit'), A.say('lapar'), A.anim('hungry', 3500, 'sit')]);
    add(m === 'sedih' ? 25 : 0, () => [A.posture('sit'), chance(0.4) ? A.say('sedih') : null, A.anim('sad', 5000, 'sit')]);
    add(m === 'ngantuk' ? 20 : 0, () => [A.posture('lie'), A.anim('drowsy', 4000, 'lie')]);

    const total = opts.reduce((n, o) => n + o[0], 0);
    let r = Math.random() * total;
    for (const [w, fn] of opts) {
      r -= w;
      if (r <= 0) { run(fn()); return; }
    }
    run([A.anim(idleAnimFor(cat.posture), 2000)]);
  }

  // ------------------------------------------------------------ roda hamster
  const wheelEl = $('wheel');
  const wheel = { active: false, x: 0 };
  function wheelSteps() {
    return [A.posture('stand'), chance(0.4) ? A.say('wheel') : null, A.call(() => { wheel.active = true; wheel.x = cat.x; }),
      A.anim('run', rand(5000, 11000), 'stand'),
      A.call(() => { wheel.active = false; state.happiness = S.clamp(state.happiness + 4); state.energy = S.clamp(state.energy - 2); gainXp(2); }),
      A.anim('idle', 900, 'stand')];
  }
  function renderWheel() {
    const on = wheel.active && current && current.t === 'anim' && current.name === 'run';
    if (wheel.active && !on && (!current || current.t !== 'call')) wheel.active = false; // disela
    if (!on) { if (!wheelEl.classList.contains('hidden')) wheelEl.classList.add('hidden'); return; }
    const d = 35 * scale;
    wheelEl.style.width = `${d}px`; wheelEl.style.height = `${d}px`;
    wheelEl.style.left = `${Math.round(wheel.x - d / 2)}px`;
    wheelEl.style.top = `${Math.round(cat.bottom - d + scale)}px`;
    wheelEl.classList.toggle('ccw', cat.facing < 0);
    wheelEl.classList.remove('hidden');
  }

  // ------------------------------------------------------------ mouse: hover, klik, drag
  const mouse = { x: -1, y: -1 };
  let overInteractive = false;
  let press = null; // { x, y, target }
  let drag = null; // { start, lastX, lastY, vx, vy, flips, lastSign, struggled }
  const clicks = [];

  function catRect() {
    const s = scale;
    const b = anim.bounds();
    const left = cat.x - (FW * s) / 2;
    const top = cat.bottom - FOOT * s;
    const bx = cat.facing === 1 ? b[0] : FW - b[0] - b[2];
    const pad = 2 * s;
    return { x: left + bx * s - pad, y: top + b[1] * s - pad, w: b[2] * s + pad * 2, h: b[3] * s + pad * 2 };
  }
  const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  // Area sentuh yang stabil: gabungan kotak semua frame animasi saat ini (tidak ikut berkedip
  // tiap frame), plus sedikit kelonggaran saat kursor sudah di atas hewan (agar tidak bolak-balik).
  const boxCache = {};
  function hitRect(extra = 0) {
    const name = anim.name || 'idle';
    const a = manifest.animations[name];
    let b = boxCache[name];
    if (!b && a && a.bounds) {
      let x0 = FW, y0 = FH, x1 = 0, y1 = 0;
      for (const [bx, by, bw, bh] of a.bounds) { if (!bw) continue; x0 = Math.min(x0, bx); y0 = Math.min(y0, by); x1 = Math.max(x1, bx + bw); y1 = Math.max(y1, by + bh); }
      b = boxCache[name] = x1 > x0 ? [x0, y0, x1 - x0, y1 - y0] : [0, 0, FW, FH];
    }
    if (!b) return catRect();
    const s = scale;
    const left = cat.x - (FW * s) / 2;
    const top = cat.bottom - FOOT * s;
    const bx = cat.facing === 1 ? b[0] : FW - b[0] - b[2];
    const pad = 2 * s + extra;
    return { x: left + bx * s - pad, y: top + b[1] * s - pad, w: b[2] * s + pad * 2, h: b[3] * s + pad * 2 };
  }
  let hoverCat = false;
  function overCat(x, y) { return inRect(hitRect(hoverCat ? 5 * scale : 0), x, y); }
  function overBall(x, y) {
    if (!ball.active) return false;
    const r = ball.r * scale + 4;
    return (x - ball.x) ** 2 + (y - ball.y) ** 2 <= r * r;
  }
  function overPanel(x, y) {
    if (panelEl.classList.contains('hidden')) return false;
    const r = panelEl.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  function overChat(x, y) {
    if (chatEl.classList.contains('hidden')) return false;
    const r = chatEl.getBoundingClientRect();
    return x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;
  }
  let leaveAt = 0;
  function refreshHover() {
    const oc = overCat(mouse.x, mouse.y);
    hoverCat = oc;
    const over = !!(drag || press || ball.dragging || oc || overBall(mouse.x, mouse.y) || overPanel(mouse.x, mouse.y) || overChat(mouse.x, mouse.y));
    const hand = oc || overBall(mouse.x, mouse.y) || !!drag;
    if (document.body.classList.contains('over-cat') !== hand) document.body.classList.toggle('over-cat', hand);
    if (over) {
      leaveAt = 0;
      if (!overInteractive) { overInteractive = true; api.setIgnoreMouse(false); }
    } else if (overInteractive) {
      // keluar: tunggu sebentar sebelum tembus-klik lagi, supaya kursor tidak berkedip di tepi hewan
      if (!leaveAt) leaveAt = now() + 140;
      else if (now() >= leaveAt) { leaveAt = 0; overInteractive = false; api.setIgnoreMouse(true); }
    }
  }

  window.addEventListener('mousemove', (e) => {
    const px = mouse.x, py = mouse.y;
    mouse.x = e.clientX; mouse.y = e.clientY;
    const held = (e.buttons & 1) === 1; // hanya seret bila tombol kiri benar-benar ditekan
    if (press && held && !drag && press.target === 'cat' && Math.hypot(mouse.x - press.x, mouse.y - press.y) > 5) startDrag();
    if (press && held && press.target === 'ball' && !ball.dragging && Math.hypot(mouse.x - press.x, mouse.y - press.y) > 3) {
      ball.dragging = true;
      ball.carried = false;
      ball.droppedAt = 0;
    }
    if (drag) moveDrag(px, py);
    if (ball.dragging) {
      ball.vx = (mouse.x - ball.x) * 30; ball.vy = (mouse.y - ball.y) * 30;
      ball.x = mouse.x; ball.y = Math.min(mouse.y, H - ball.r * scale);
    }
    refreshHover();
  });

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (overPanel(e.clientX, e.clientY) || overChat(e.clientX, e.clientY)) return;
    if (overBall(e.clientX, e.clientY)) press = { x: e.clientX, y: e.clientY, target: 'ball' };
    else if (overCat(e.clientX, e.clientY)) press = { x: e.clientX, y: e.clientY, target: 'cat' };
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0) return;
    if (drag) endDrag();
    else if (ball.dragging) {
      ball.dragging = false;
      ball.vx = Math.max(-1500, Math.min(1500, ball.vx));
      ball.vy = Math.max(-1500, Math.min(1500, ball.vy));
      if (mode !== 'ball' && !sleeping && mode === 'auto') { mode = 'ball'; modeUntil = now() + 20000; run([A.say('playStart')]); } else if (mode === 'ball') modeUntil = Math.max(modeUntil, now() + 8000);
    } else if (press && press.target === 'cat') onCatClick();
    else if (press && press.target === 'ball') {
      ball.carried = false; ball.droppedAt = 0;
      ball.vx = rand(-300, 300); ball.vy = -rand(300, 500); // sentil bola
    }
    press = null;
    document.body.classList.remove('dragging');
    refreshHover();
  });

  window.addEventListener('dblclick', (e) => {
    if (overCat(e.clientX, e.clientY)) togglePanel(true);
  });

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (overCat(e.clientX, e.clientY) || overBall(e.clientX, e.clientY)) {
      syncTray();
      api.showContextMenu();
    }
  });

  function onCatClick() {
    const t = now();
    clicks.push(t);
    while (clicks.length && t - clicks[0] > 2500) clicks.shift();
    if (mode === 'ball' || mode === 'chase') return;
    if (sleeping) {
      if (clicks.length >= 3) { clicks.length = 0; annoyedUntil = t + 5000; annoyed(); } else say(D.pick('sleepTalk'), 1500);
      return;
    }
    if (t < annoyedUntil) return; // masih ngambek, abaikan
    if (clicks.length >= 6) { clicks.length = 0; annoyedUntil = t + 5000; annoyed(); return; }
    if (t - lastPetStart < 1500) return; // sedang dielus, jangan diulang-ulang
    lastPetStart = t;
    if (clicks.length === 1 && cat.posture === 'stand' && chance(0.15)) {
      run([A.anim('surprised', null, 'stand'), A.say('curious')]);
      return;
    }
    petCat();
  }
  let annoyedUntil = 0;
  let lastPetStart = 0;

  function startDrag() {
    drag = { start: now(), vx: 0, vy: 0, flips: 0, lastSign: 0, struggled: false };
    document.body.classList.add('dragging');
    queue = []; current = null;
    if (mode === 'ball' || mode === 'chase') { mode = 'auto'; removeBall(); }
    mode = 'drag';
    cat.plat = null; cat.air = false; cat.onTaskbar = false;
    if (sleeping) { sleeping = false; wokenAt = now(); state.happiness = S.clamp(state.happiness - 3); }
    cat.posture = 'stand';
    anim.play('dangle', { restart: true });
    say(D.pick('pickedUp'), 1800);
    placeAtMouse();
  }
  // titik pegang = tengkuk kucing (kolom 23, baris 6 pada frame dangle)
  function placeAtMouse() {
    cat.x = mouse.x - (23 - FW / 2) * scale * cat.facing;
    cat.bottom = mouse.y + (FOOT - 6) * scale;
  }
  function moveDrag(px, py) {
    const dt = 1 / 60;
    const vx = (mouse.x - px) / dt, vy = (mouse.y - py) / dt;
    drag.vx = drag.vx * 0.6 + vx * 0.4;
    drag.vy = drag.vy * 0.6 + vy * 0.4;
    const sign = Math.abs(vx) > 600 ? Math.sign(vx) : 0;
    if (sign && sign !== drag.lastSign) { if (drag.lastSign) drag.flips += 1; drag.lastSign = sign; }
    placeAtMouse();
  }
  function endDrag() {
    const shaken = drag.flips >= 6;
    cat.vx = Math.max(-1200, Math.min(1200, drag.vx * 0.5));
    cat.vy = Math.max(-1200, Math.min(900, drag.vy * 0.5));
    drag = null;
    mode = 'fall';
    fallInfo = { shaken, from: cat.bottom };
    anim.play('fall');
  }
  let fallInfo = null;

  function updateFall(dt) {
    const prev = cat.bottom;
    // gravitas "kartun": cukup lambat agar jatuhnya terlihat, dengan kecepatan maksimum
    cat.vy = Math.min(cat.vy + 1150 * dt, 950);
    if (anim.name === 'leap' && cat.vy > 120) anim.play('fall');
    cat.x += cat.vx * dt;
    cat.bottom += cat.vy * dt;
    cat.vx *= 1 - 0.6 * dt;
    const m = halfW() * 0.6;
    if ((cat.x < m && cat.vx < 0) || (cat.x > W - m && cat.vx > 0)) { cat.vx = -cat.vx * 0.5; cat.x = clampX(cat.x); }
    if (Math.abs(cat.vx) > 30) cat.facing = cat.vx > 0 ? 1 : -1;
    if (cat.bottom < FOOT * scale * 0.5) { cat.bottom = FOOT * scale * 0.5; cat.vy = Math.max(0, cat.vy); }
    // mendarat di atas jendela?
    let landPlat = null;
    if (cat.vy > 0) {
      landPlat = platforms.find((p) => p.win !== fallInfo.skipWin && prev <= p.y + 1 && cat.bottom >= p.y && cat.x >= p.x0 + 8 * scale && cat.x <= p.x1 - 8 * scale) || null;
    }
    const floor = fallInfo.taskbar && TB >= 20 ? H + TB - 3 : H;
    if (landPlat || cat.bottom >= floor) {
      cat.bottom = landPlat ? landPlat.y : floor;
      cat.plat = landPlat;
      cat.onTaskbar = !landPlat && floor > H;
      const drop = cat.bottom - fallInfo.from;
      mode = fallInfo.prevMode === 'ball' || fallInfo.prevMode === 'chase' ? fallInfo.prevMode : 'auto';
      cat.posture = 'stand';
      if (fallInfo.after) {
        const after = fallInfo.after.filter((a) => !(a.t === 'anim' && a.name === 'land'));
        run([A.anim('land', null, 'stand'), ...after]);
      } else if (fallInfo.shaken) {
        run([A.anim('land', null, 'stand'), A.posture('sit'), A.say('dizzy'), A.anim('dizzy', 3000, 'sit')]);
        state.happiness = S.clamp(state.happiness - 4);
      } else if (drop > 30) {
        run([A.anim('land', null, 'stand'), landPlat && chance(0.5) ? A.say('onWindow') : (chance(0.5) ? A.say('dropped') : null)]);
      } else run([A.anim('idle', 500, 'stand')]);
      fallInfo = null;
    }
  }

  function updateDrag() {
    if (!drag) return;
    const held = now() - drag.start;
    if (held > 2500 && !drag.struggled) {
      drag.struggled = true;
      anim.play('dangle_struggle');
      say(D.pick('struggle'), 1600);
    }
  }

  // ------------------------------------------------------------ ngobrol (AI)
  let chatBusy = false;
  let lastChatReward = 0;
  const EMO_ANIM = {
    senang: 'happy', sedih: 'sad', marah: 'grumpy', kaget: 'curious', penasaran: 'curious',
    ngantuk: 'yawn', lapar: 'hungry', sayang: 'pet', biasa: 'talk',
  };
  const STILL = 10 * 60 * 1000; // diam selama kotak ngobrol terbuka

  function chatPose(extra = []) {
    if (mode !== 'auto' || cat.air) return;
    if (sleeping) return;
    run([A.posture('sit'), ...extra.map((x) => ({ ...x, posture: 'sit' })), A.anim('sit', STILL, 'sit')]);
  }

  function openChat() {
    if (mode === 'drag' || mode === 'fall') return;
    chatOpen = true;
    chatEl.classList.remove('hidden');
    positionChat();
    api.focusWindow(true);
    setTimeout(() => chatInput.focus(), 60);
    if (sleeping) wakeUp(false);
    else chatPose([A.anim('curious', 900)]);
    if (!state.chat.length) say(D.pick('chatHello'), 3500);
  }
  function closeChat() {
    chatOpen = false;
    chatEl.classList.add('hidden');
    chatInput.blur();
    api.focusWindow(false);
    if (current && current.t === 'anim' && current.left > 60000) finish(current.id); // lanjut beraktivitas
  }
  function positionChat() {
    const r = catRect();
    const cw = chatEl.offsetWidth, ch = chatEl.offsetHeight;
    let cx = Math.max(4, Math.min(W - cw - 4, cat.x - cw / 2));
    chatTop = Math.max(4, r.y - ch - 8);
    chatEl.style.left = `${Math.round(cx)}px`;
    chatEl.style.top = `${Math.round(chatTop)}px`;
  }
  function chatContext() {
    const now2 = new Date();
    const colorLabel = manifest.colors && manifest.colors[state.settings.color] ? manifest.colors[state.settings.color].label.toLowerCase() : 'oranye';
    return {
      name: state.name,
      species: SPECIES,
      color: colorLabel,
      age: S.formatAge(age),
      stage: stage.label.replace(/[^\p{L}\s]/gu, '').trim(),
      level: state.level,
      time: `${String(now2.getHours()).padStart(2, '0')}:${String(now2.getMinutes()).padStart(2, '0')}`,
      hunger: Math.round(state.hunger),
      energy: Math.round(state.energy),
      happiness: Math.round(state.happiness),
      mood: moodNow(),
      clean: Math.round(state.clean),
      health: Math.round(state.health),
      sick: state.sick,
      where: cat.plat ? 'sedang duduk di atas jendela sebuah aplikasi' : (cat.onTaskbar ? 'sedang rebahan di dalam taskbar' : 'di atas taskbar, di bagian bawah layar'),
    };
  }
  const CHAT_ERR = {
    auth: 'Meong... API key-nya ditolak. Cek lagi di menu tray → Pengaturan ngobrol.',
    model: 'Model AI-nya tidak tersedia. Ganti model di Pengaturan ngobrol ya.',
    rate: 'Aku kebanyakan ngomong, kuotanya habis. Coba lagi nanti...',
    net: 'Internetnya putus... aku tidak bisa mendengarmu.',
    bad: 'Meong? Ada yang salah dengan pesannya.',
    api: 'Kepalaku pusing (server bermasalah). Coba lagi sebentar lagi.',
  };
  async function sendChat() {
    const text = chatInput.value.trim();
    if (!text || chatBusy) return;
    chatInput.value = '';
    chatBusy = true;
    chatEl.classList.add('busy');
    state.chat.push({ role: 'user', content: text });
    say(D.pick('chatThinking'), 30000);
    chatPose([A.anim('curious', 30000)]);
    let res;
    try { res = await api.aiChat(state.chat.slice(-16), chatContext()); } catch (e) { res = { error: 'api', detail: String(e) }; }
    chatBusy = false;
    chatEl.classList.remove('busy');
    if (res.error) {
      state.chat.pop(); // jangan simpan pesan yang tidak terjawab
      if (res.error === 'nokey') { say(D.pick('chatNoKey'), 6000); api.openSettings(); }
      else say(D.voice(CHAT_ERR[res.error] || CHAT_ERR.api), 6000);
      if (res.detail) console.warn('AI:', res.detail);
      chatPose([A.anim('sad', 2000)]);
      return;
    }
    state.chat.push({ role: 'assistant', content: res.text });
    state.chat = state.chat.slice(-20);
    say(res.text, 3500 + res.text.length * 70);
    chatPose([A.anim('talk', 1600), A.anim(EMO_ANIM[res.emotion] || 'talk', 2600)]);
    if (now() - lastChatReward > 30000) {
      lastChatReward = now();
      state.happiness = S.clamp(state.happiness + 3);
      gainXp(1);
    }
    if (chatOpen) chatInput.focus();
    save();
  }
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
    else if (e.key === 'Escape') closeChat();
  });
  $('chat-send').addEventListener('click', sendChat);
  $('chat-close').addEventListener('click', closeChat);

  // ------------------------------------------------------------ kebersihan & kesehatan
  function canAct() {
    return !(mode === 'drag' || mode === 'fall' || cat.air);
  }
  function bath(soap) {
    if (!canAct()) return false;
    endPlay(false);
    if (chatOpen) closeChat();
    run([
      ...(sleeping ? wakeSteps(false) : []),
      ...downFirst(),
      A.posture('sit'),
      A.say(soap ? 'bathSoap' : 'bathStart'),
      A.call(() => { bathing = true; refreshLayers(); }),
      A.anim(soap ? 'happy' : 'sad', 2600, 'sit'),
      A.anim('groom', 2000, 'sit'),
      A.anim(soap ? 'purr' : 'grumpy', 1800, 'sit'),
      A.posture('stand'),
      A.anim('dizzy', 900, 'stand'), // mengibaskan air
      A.call(() => {
        bathing = false;
        state.clean = 100;
        state.happiness = S.clamp(state.happiness + (soap ? 10 : -4));
        S.updateSick(state);
        refreshLayers();
        gainXp(3);
        save(); syncTray();
      }),
      A.posture('sit'),
      A.say('bathDone'),
      A.anim('happy', 1800, 'sit'),
    ]);
    return true;
  }
  function giveMedicine() {
    if (!canAct()) return false;
    if (!state.sick && state.health > 85) { say(D.pick('notSick')); return false; }
    endPlay(false);
    run([
      ...(sleeping ? wakeSteps(false) : []),
      ...downFirst(),
      A.posture('sit'),
      A.anim('grumpy', 1200, 'sit'),
      A.call(() => {
        state.health = S.clamp(state.health + 40);
        if (state.health >= S.WELL_FROM) state.sick = false;
        refreshLayers();
        gainXp(2);
        save(); syncTray();
      }),
      A.say(state.health + 40 >= S.WELL_FROM ? 'medicine' : 'medicineMore'),
      A.anim('happy', 1500, 'sit'),
    ]);
    return true;
  }
  const VET_PRICE = 30;
  function goVet() {
    if (!canAct()) return;
    endPlay(false);
    if (chatOpen) closeChat();
    const free = state.coins < VET_PRICE;
    run([
      ...(sleeping ? wakeSteps(false) : []),
      ...downFirst(),
      A.posture('stand'),
      A.say('vetGo'),
      A.walk(cat.x > W / 2 ? W - 40 : 40, false, 12000),
      A.call(() => { catEl.style.transition = 'opacity 0.6s'; catEl.style.opacity = '0'; }),
      A.anim('idle', 7000, 'stand'), // sedang di dokter hewan
      A.call(() => {
        if (!free) state.coins -= VET_PRICE;
        state.health = 100;
        state.sick = false;
        state.clean = Math.max(state.clean, 85);
        refreshLayers();
        catEl.style.opacity = '1';
        setTimeout(() => { catEl.style.transition = ''; }, 700);
        save(); syncTray();
      }),
      A.say(free ? 'vetFree' : 'vetBack'),
      A.posture('sit'),
      A.anim('happy', 2000, 'sit'),
    ]);
  }

  // ------------------------------------------------------------ antar-kucing
  let friends = [];
  let socialUntil = 0;
  let lastSocial = 0;
  let pendingInvite = null;
  api.onFriends((f) => { friends = Array.isArray(f) ? f : []; });
  function canSocial() {
    return mode === 'auto' && !sleeping && !cat.air && !cat.plat && !cat.onTaskbar && !chatOpen && !bathing
      && !state.sick && !bowl.active && now() > socialUntil && !pendingInvite;
  }
  function reportPos() {
    api.sendPos({
      x: Math.round(cat.x), bottom: Math.round(cat.bottom), displayId, scale,
      free: canSocial(), sleeping, energy: Math.round(state.energy),
    });
  }
  setInterval(reportPos, 250);

  const walkMs = (from, to, run) => (Math.abs(to - from) / ((run ? 70 : 20) * scale)) * 1000;
  function socialReward(name) {
    return A.call(() => {
      state.happiness = S.clamp(state.happiness + 6);
      state.totals.social = (state.totals.social || 0) + 1;
      gainXp(2);
      lastSocial = now();
      save();
    });
  }
  // Kucing ini mengajak teman. Teman menjawab "accept" bila sedang senggang.
  function startSocial(f) {
    const kinds = ['sapa', 'sapa', 'jilat'];
    if (state.energy > 40 && f.energy > 40) kinds.push('kejar', 'kejar');
    if (state.energy < 50 && f.energy < 60) kinds.push('tidur', 'tidur');
    // kucing senang mengejar hamster; anjing senang mengejar siapa saja
    if (state.energy > 40 && f.energy > 40 && ((SPECIES === 'kucing' && f.species === 'hamster') || (SPECIES === 'anjing' && f.species !== 'anjing'))) kinds.push('kejar', 'kejar', 'kejar');
    const kind = kinds[randi(0, kinds.length - 1)];
    const dir = Math.sign(f.x - cat.x) || 1;
    const dest = clampX(f.x + dir * rand(260, 460));
    pendingInvite = { to: f.id, kind, name: f.name, dest, at: now() };
    api.socialSend(f.id, { type: 'invite', kind, x: cat.x, dest });
    setTimeout(() => { if (pendingInvite && now() - pendingInvite.at >= 1900) pendingInvite = null; }, 2000);
    return [A.face(dir), A.anim('curious', 1600)];
  }
  function hostSteps(kind, f, name) {
    const side = Math.sign(cat.x - f.x) || 1; // tetap di sisi sendiri
    const near = clampX(f.x + side * 24 * scale);
    switch (kind) {
      case 'kejar': {
        const dir = Math.sign(f.dest - f.x) || 1;
        return [A.posture('stand'), A.anim('crouch', 600, 'stand'), A.say('chaseFriend', { name }), A.walk(clampX(f.dest - dir * 30 * scale), true, 20000),
          A.face(dir), A.anim('pounce', null, 'stand'), A.posture('sit'), A.anim('play_bat', 2200, 'sit'), socialReward(), A.anim('happy', 1500, 'sit')];
      }
      case 'jilat':
        return [A.posture('stand'), A.walk(near), A.face(-side), A.posture('sit'), A.say('groomFriend', { name }), A.anim('groom', 3500, 'sit'), socialReward(), A.anim('happy', 1500, 'sit')];
      case 'tidur':
        return [A.posture('stand'), A.walk(near), A.face(-side), A.posture('lie'), A.say('napFriend', { name }), A.anim('purr', 9000, 'lie'), socialReward(), A.anim('lie', 3000, 'lie')];
      default:
        if (SPECIES === 'anjing') { // anjing menyapa dengan mengendus
          return [A.posture('stand'), A.walk(near), A.face(-side), A.say('greetFriend', { name }), A.anim('sniff', 1600, 'stand'), A.posture('sit'), socialReward(), A.anim('happy', 1600, 'sit')];
        }
        return [A.posture('stand'), A.walk(near), A.face(-side), A.posture('sit'), A.say('greetFriend', { name }), A.anim('talk', 1400, 'sit'), socialReward(), A.anim('happy', 1600, 'sit')];
    }
  }
  function guestSteps(m) {
    const name = m.fromName || 'teman';
    const side = Math.sign(m.x - cat.x) || 1; // arah tuan rumah
    const near = clampX(cat.x + side * 24 * scale);
    const wait = walkMs(m.x, near, false) + 300;
    switch (m.kind) {
      case 'kejar':
        return [A.posture('stand'), A.anim('surprised', null, 'stand'), A.walk(m.dest, true, 20000), A.face(-Math.sign(m.dest - cat.x) || 1),
          A.posture('lie'), A.anim('roll', 2600, 'lie'), socialReward(), A.posture('sit'), A.anim('happy', 1500, 'sit')];
      case 'jilat':
        return [A.posture('sit'), A.face(side), A.anim('sit', wait, 'sit'), A.anim('pet', 3500, 'sit'), socialReward(), A.anim('purr', 2500, 'lie')];
      case 'tidur':
        return [A.posture('lie'), A.face(side), A.anim('lie', wait, 'lie'), A.anim('purr', 9000, 'lie'), socialReward(), A.anim('lie', 3000, 'lie')];
      default:
        return [A.posture('sit'), A.face(side), A.anim('curious', wait, 'sit'), A.say('greetBack', { name }), A.anim('talk', 1400, 'sit'), socialReward(), A.anim('happy', 1600, 'sit')];
    }
  }
  api.onSocial((m) => {
    if (!m || !m.type) return;
    if (m.type === 'invite') {
      if (!canSocial() || chance(0.15)) { api.socialSend(m.from, { type: 'decline' }); return; }
      socialUntil = now() + 25000;
      api.socialSend(m.from, { type: 'accept', kind: m.kind, x: cat.x, dest: m.dest });
      run(guestSteps(m));
    } else if (m.type === 'accept') {
      if (!pendingInvite || pendingInvite.to !== m.from || mode !== 'auto' || sleeping || cat.air) { pendingInvite = null; return; }
      const inv = pendingInvite;
      pendingInvite = null;
      socialUntil = now() + 25000;
      run(hostSteps(inv.kind, { x: m.x, dest: inv.dest }, m.fromName || inv.name));
    } else if (m.type === 'decline') {
      pendingInvite = null;
    }
  });

  // ------------------------------------------------------------ toko & koin
  function buyItem(id) {
    const item = SHOP.byId(id);
    if (!item) return;
    if (item.type !== 'makanan' && item.type !== 'perawatan' && state.owned.includes(id)) return;
    if (state.coins < item.price) { say(D.pick('noCoins', { price: item.price })); syncTray(); return; }
    if (item.type === 'makanan') {
      if (!feed(item)) return; // sedang tidak bisa makan: koin tidak dipotong
      state.coins -= item.price;
    } else if (item.type === 'perawatan') {
      const ok = item.id === 'obat' ? giveMedicine() : bath(true);
      if (!ok) return;
      state.coins -= item.price;
    } else {
      state.coins -= item.price;
      state.owned.push(id);
      if (item.type === 'mainan') { state.toy = id; applyToy(); }
      if (item.type === 'aksesoris') { wearItem(item, true); return; }
      if (mode === 'auto' && !cat.air && !sleeping) then([A.posture('sit'), A.say('newToy', { item: item.name.toLowerCase() }), A.anim('happy', 1800, 'sit')]);
    }
    save(); syncTray();
  }
  function wearItem(item, on) {
    if (on) state.wear[item.slot] = item.id;
    else if (state.wear[item.slot] === item.id) state.wear[item.slot] = null;
    refreshLayers();
    if (on && mode === 'auto' && !cat.air && !sleeping) then([A.posture('sit'), A.say('newOutfit', { item: item.name.toLowerCase() }), A.anim('happy', 1800, 'sit')]);
    save(); syncTray();
  }
  function toggleWear(id) {
    const item = SHOP.byId(id);
    if (!item || item.type !== 'aksesoris' || !state.owned.includes(id)) return;
    wearItem(item, state.wear[item.slot] !== id);
  }

  // ------------------------------------------------------------ pengingat
  function remind(r) {
    if (!r || !r.text) return;
    const text = r.text;
    // pengingat selalu tampil, walaupun balon bicara dibisukan
    const show = () => {
      const muted = state.settings.muted;
      state.settings.muted = false;
      say(`${r.icon || '⏰'} ${text}`, 12000);
      state.settings.muted = muted;
    };
    if (mode === 'drag' || mode === 'fall') { show(); return; }
    if (chatOpen) { show(); return; }
    endPlay(false);
    run([...(sleeping ? wakeSteps(false) : []), A.posture('sit'), A.call(show), A.anim('talk', 1500, 'sit'), A.anim('curious', 2500, 'sit'), A.anim('sit', 8000, 'sit')]);
  }

  // ------------------------------------------------------------ panel status
  let panelUntil = 0;
  function togglePanel(force) {
    const show = force === true ? true : panelEl.classList.contains('hidden');
    panelEl.classList.toggle('hidden', !show);
    if (show) { panelUntil = now() + 10000; renderPanel(); render(); }
  }
  function setBar(id, v) {
    const el = $(id);
    el.style.width = `${Math.round(v)}%`;
    el.classList.toggle('low', v < 30);
    el.classList.toggle('mid', v >= 30 && v < 60);
  }
  function renderPanel() {
    $('p-name').textContent = state.name;
    $('p-level').textContent = `Lv ${state.level}`;
    $('p-mood').textContent = `Mood: ${D.voice(MOOD_LABEL[moodNow()] || moodNow())}`;
    setBar('b-hunger', state.hunger);
    setBar('b-energy', state.energy);
    setBar('b-happy', state.happiness);
    setBar('b-clean', state.clean);
    setBar('b-health', state.health);
    const xpEl = $('b-xp');
    xpEl.style.width = `${Math.round((state.xp / S.xpNeeded(state.level)) * 100)}%`;
    $('btn-sleep').textContent = sleeping ? 'Bangun' : 'Tidur';
    $('p-age').textContent = `Umur: ${S.formatAge(age)} • ${stage.label}`;
    $('p-coins').textContent = `🪙 ${state.coins} koin`;
    document.querySelectorAll('#p-colors button').forEach((b) => b.classList.toggle('active', b.dataset.arg === state.settings.color));
  }
  panelEl.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    const cmd = btn && btn.dataset.cmd;
    if (cmd) { handleCommand(cmd, btn.dataset.arg); renderPanel(); panelUntil = now() + 6000; }
  });

  // ------------------------------------------------------------ perintah dari menu / tray
  function handleCommand(cmd, arg) {
    switch (cmd) {
      case 'feed': feed(); break;
      case 'ball': startBall(); break;
      case 'chase': startChase(); break;
      case 'pet': petCat(); break;
      case 'toggleSleep':
        if (sleeping) wakeUp(false);
        else goSleep('manual');
        break;
      case 'stats': togglePanel(); break;
      case 'chat': openChat(); break;
      case 'climb': startClimb(); break;
      case 'shop': api.openShop(); break;
      case 'rename':
        if (typeof arg === 'string' && arg.trim()) { state.name = arg.trim().slice(0, 20); save(); syncTray(); say(D.pick('renamed', { name: state.name })); }
        break;
      case 'bath': bath(false); break;
      case 'vet': goVet(); break;
      case 'buy': buyItem(arg); break;
      case 'wear': toggleWear(arg); break;
      case 'useToy':
        if (state.owned.includes(arg)) { state.toy = arg; applyToy(); save(); syncTray(); }
        break;
      case 'remind': remind(arg); break;
      case 'setDesktopPlay':
        state.settings.desktopPlay = !!arg;
        if (!arg) {
          platforms = [];
          if (cat.plat && mode === 'auto' && !cat.air) run([...downFirst()]);
        }
        save();
        break;
      case 'aiConfigChanged':
        if (chatOpen) chatInput.focus();
        break;
      case 'callHere':
        if (mode === 'drag' || mode === 'fall') break;
        endPlay(false);
        run([...(sleeping ? wakeSteps(false) : []), ...downFirst(), A.say('called'), A.walk(W / 2, true), A.posture('sit'), A.anim('happy', 1500, 'sit')]);
        break;
      case 'setScale':
        state.settings.scale = arg;
        scale = effectiveScale();
        anim.setScale(scale);
        save();
        break;
      case 'setColor':
        if (!manifest.colors || !manifest.colors[arg] || arg === state.settings.color) break;
        state.settings.color = arg;
        anim.setColor(arg).then(() => {
          if (mode === 'auto' && !sleeping) {
            run([A.posture('sit'), A.call(() => say(D.pick('newColor', { color: manifest.colors[arg].label.toLowerCase() }))), A.anim('happy', 1800, 'sit')]);
          }
        });
        save();
        break;
      case 'setSound':
        state.settings.sound = !!arg;
        SND.setEnabled(!!arg);
        if (arg) SND.meow();
        save();
        break;
      case 'setMuted':
        state.settings.muted = !!arg;
        if (arg) bubbleEl.classList.add('hidden');
        save();
        break;
      case 'setPaused':
        state.settings.paused = !!arg;
        save();
        break;
      case 'reset': {
        const fresh = S.createState(state.name);
        fresh.settings = state.settings;
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, fresh);
        age = S.ageParts(state.born);
        stage = S.lifeStage(age, SPECIES);
        state.stage = stage.key;
        scale = effectiveScale();
        anim.setScale(scale);
        sleeping = false;
        endPlay(false);
        run([A.posture('sit'), A.call(() => say(D.pick('firstTime', { name: state.name }))), A.anim('happy', 2000, 'sit')]);
        save();
        syncTray();
        break;
      }
      default:
        break;
    }
    syncTray();
  }
  api.onCommand(handleCommand);

  // ------------------------------------------------------------ simpan & tray
  let saving = false;
  async function save() {
    if (saving) return;
    saving = true;
    state.lastSaved = Date.now();
    state.sleeping = sleeping;
    state.sleepReason = sleepReason;
    state.position = { x: cat.x / W };
    try { await api.saveState(state); } finally { saving = false; }
  }
  api.onSaveAndQuit(async () => {
    saving = false;
    await save();
    api.notifySaved();
  });
  let lastTraySig = '';
  function syncTray() {
    const info = { name: state.name, level: state.level, mood: D.voice(MOOD_LABEL[moodNow()] || moodNow()), age: S.formatAge(age), settings: state.settings, colors: manifest.colors,
      shop: { coins: state.coins, owned: state.owned, wear: state.wear, toy: state.toy, sick: state.sick, health: Math.round(state.health), clean: Math.round(state.clean) } };
    const sig = JSON.stringify(info);
    if (sig === lastTraySig) return;
    lastTraySig = sig;
    api.updateTray(info);
  }

  // ------------------------------------------------------------ render
  function positionBubble() {
    const r = catRect();
    const bw = bubbleEl.offsetWidth, bh = bubbleEl.offsetHeight;
    const headX = cat.x + cat.facing * 6 * scale;
    let bx = headX - bw / 2;
    bx = Math.max(4, Math.min(W - bw - 4, bx));
    let by = (chatOpen ? Math.min(r.y, chatTop) : r.y) - bh - 10;
    if (by < 4) by = 4;
    // posisi lewat left/top (bukan transform) agar animasi 'pop' (transform: scale) tidak ikut menggeser balon
    bubbleEl.style.left = `${Math.round(bx)}px`;
    bubbleEl.style.top = `${Math.round(by)}px`;
    bubbleEl.style.setProperty('--tail-x', `${Math.max(12, Math.min(bw - 12, headX - bx))}px`);
  }

  function render() {
    const s = scale;
    const left = cat.x - (FW * s) / 2;
    const top = cat.bottom - FOOT * s;
    catEl.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px) scaleX(${cat.facing})`;

    if (ball.active) {
      const d = 9 * s;
      ballEl.style.width = `${d}px`; ballEl.style.height = `${d}px`;
      ballEl.style.backgroundSize = 'contain';
      ballEl.style.backgroundPosition = 'center';
      ballEl.style.transform = `translate(${Math.round(ball.x - d / 2)}px, ${Math.round(ball.y - d / 2)}px)`;
    }
    if (bowl.active) {
      const bw = 16 * s, bh = 10 * s;
      bowlEl.style.width = `${bw}px`; bowlEl.style.height = `${bh}px`;
      bowlEl.style.backgroundSize = `${bw}px ${bh}px`;
      bowlEl.style.transform = `translate(${Math.round(bowl.x - bw / 2)}px, ${Math.round(H - bh + s)}px)`;
    }

    renderWheel();
    // balon bicara di atas kepala
    if (!bubbleEl.classList.contains('hidden')) {
      if (now() > bubbleUntil) bubbleEl.classList.add('hidden');
      else positionBubble();
    }

    if (chatOpen) positionChat();

    // panel status
    if (!panelEl.classList.contains('hidden')) {
      if (now() > panelUntil && !overPanel(mouse.x, mouse.y)) panelEl.classList.add('hidden');
      else {
        const pw = panelEl.offsetWidth, ph = panelEl.offsetHeight;
        const r = catRect();
        let px = cat.x - pw / 2;
        px = Math.max(4, Math.min(W - pw - 4, px));
        let py = r.y - ph - (bubbleEl.classList.contains('hidden') ? 10 : 70);
        if (py < 4) py = 4;
        panelEl.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
      }
    }
  }

  // ------------------------------------------------------------ umur bertambah (dicek tiap 30 detik)
  function checkAge(initial) {
    age = S.ageParts(state.born);
    const st = S.lifeStage(age, SPECIES);
    if (st.key !== stage.key) {
      stage = st;
      const grew = state.stage && state.stage !== st.key;
      state.stage = st.key;
      scale = effectiveScale();
      anim.setScale(scale);
      if (grew) {
        then([A.posture('sit'), A.call(() => say(D.pick(st.key === 'remaja' ? 'grewTeen' : 'grewAdult'), 4500)), A.anim('level_up', null, 'sit')]);
      }
    }
    const ms = S.milestone(age);
    if (ms && !state.celebrated.includes(ms.key)) {
      state.celebrated.push(ms.key);
      state.happiness = S.clamp(state.happiness + 10);
      const delay = initial ? 6500 : 0;
      setTimeout(() => {
        const pre = sleeping ? [] : [A.posture('sit')];
        then([...pre, A.call(() => say(D.pick(ms.big ? 'birthdayYear' : 'birthday', { age: ms.text, name: state.name }), 5000)),
          sleeping ? null : A.anim('level_up', null, 'sit'), sleeping ? null : A.anim('happy', 2000, 'sit')]);
        gainXp(ms.big ? 100 : 20);
      }, delay);
      save();
    }
    syncTray();
  }
  let ageAcc = 0;

  // ------------------------------------------------------------ loop utama
  let last = now();
  let statAcc = 0;
  let saveAcc = 0;
  function frame() {
    const t = now();
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;

    // statistik (tiap detik)
    statAcc += dt;
    if (statAcc >= 1) {
      const change = S.tick(state, statAcc / 60, sleeping);
      if (change === 'sick') { say(D.pick('gotSick')); }
      else if (change === 'well') { say(D.pick('gotWell')); }
      refreshLayers();
      if (mode === 'ball' || mode === 'chase') state.energy = S.clamp(state.energy - 0.3 * statAcc / 60 * 10);
      statAcc = 0;
      if (!panelEl.classList.contains('hidden')) renderPanel();
      syncTray();
    }
    ageAcc += dt;
    if (ageAcc > 30) { ageAcc = 0; checkAge(false); }
    saveAcc += dt;
    if (saveAcc > 20) { saveAcc = 0; save(); }

    updateBall(dt);
    if (bowl.active && bowl.hideAt && t > bowl.hideAt) { bowl.active = false; bowlEl.classList.add('hidden'); }

    if (mode === 'drag') updateDrag();
    else if (mode === 'fall') updateFall(dt);
    else {
      if (!current && queue.length === 0) {
        if (mode === 'ball') ballDecide();
        else if (mode === 'chase') chaseDecide();
        else brainDecide();
      }
      updateAction(dt);
      if (!cat.air && mode !== 'fall') cat.bottom = groundY(); // jangan menimpa posisi saat baru mulai jatuh
    }

    anim.update(dt);
    render();
    if (mouse.x >= 0) refreshHover();
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ mulai!
  anim.setScale(scale);
  cat.x = clampX(cat.x);

  if (!firstRun && state.sleeping && S.isNight()) {
    // lanjut tidur
    sleeping = true;
    sleepReason = state.sleepReason || 'night';
    cat.posture = 'sleep';
    anim.play('sleep');
  } else {
    // masuk dengan jatuh dari atas layar
    mode = 'fall';
    cat.bottom = FOOT * scale;
    cat.vx = 0; cat.vy = 0;
    fallInfo = { shaken: false, from: cat.bottom };
    anim.play('fall');
    const lines = [];
    if (firstRun) {
      lines.push(D.pick('firstTime', { name: state.name }));
    } else if (offline && offline.minutes >= 60) {
      const time = D.formatDuration(offline.minutes);
      lines.push(D.pick(state.hunger < 30 ? 'welcomeHungry' : 'welcomeLong', { time }));
    } else {
      lines.push(D.pick('welcomeShort'));
    }
    if (state.adopted) { // kucing yang baru diadopsi
      delete state.adopted;
      lines[0] = D.pick('adopted', { name: state.name });
      save();
    }
    setTimeout(() => say(lines[0], 4000), 1200);
    const today = new Date().toDateString();
    if (state.lastBonusDay !== today) {
      state.lastBonusDay = today;
      state.coins += 10;
      if (!firstRun) setTimeout(() => say(D.pick('dailyCoins')), 6500);
      save();
    }
    if (firstRun) setTimeout(() => say('Klik = elus, seret = angkat, klik kanan = menu. 😺', 5000), 5600);
  // akses baca untuk pengujian otomatis (tidak dipakai aplikasi)
  window.__pet = { species: SPECIES, wheel: () => run(wheelSteps()), get ball() { return ball; }, get friends() { return friends; }, social: () => { const f = friends[0]; if (f) run(startSocial(f)); return !!f; }, get state() { return state; }, get cat() { return cat; }, get current() { return current; }, get mode() { return mode; }, get platforms() { return platforms; }, run, A, goSleep: () => goSleep() };
  }
  checkAge(true);
  syncTray();
  save();
  requestAnimationFrame(frame);
})();
