// Suara hewan dengan Web Audio: kebanyakan disintesis langsung (meong, dengkur, cicit, kunyah, dll.),
// sebagian memakai rekaman di assets/sounds/<hewan>/ (anjing: gonggong.mp3, terengah.mp3, geraman.mp3 opsional).
(function () {
  let ctx = null;
  let master = null;
  let enabled = true;
  let pitch = 1; // anak kucing bersuara lebih tinggi
  let loop = null; // { name, stop() } untuk dengkur / mengunyah
  let lastMeow = 0;
  let noiseBuf = null;

  function ac() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.35;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function noise() {
    const c = ac();
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    return src;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  // "mi-a-ow": nada naik lalu turun, dua formant yang bergeser (i → a → u)
  function meow(opts = {}) {
    const c = ac();
    const t = c.currentTime + 0.01;
    const len = (opts.len || rnd(0.45, 0.7));
    const p = pitch * (opts.pitch || rnd(0.9, 1.15));
    const f0 = 420 * p;

    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 0.85, t);
    osc.frequency.linearRampToValueAtTime(f0 * 1.45, t + len * 0.35);
    osc.frequency.linearRampToValueAtTime(f0 * 0.95, t + len);
    const vib = c.createOscillator();
    vib.frequency.value = 6;
    const vibG = c.createGain();
    vibG.gain.value = f0 * 0.02;
    vib.connect(vibG).connect(osc.frequency);

    const out = c.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.9, t + 0.06);
    out.gain.setValueAtTime(0.9, t + len * 0.6);
    out.gain.exponentialRampToValueAtTime(0.001, t + len);

    const formants = [[700, 1500, 800, 8], [1900, 2400, 1100, 10]];
    formants.forEach(([a, b, e, q], i) => {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = q;
      bp.frequency.setValueAtTime(a * p, t);
      bp.frequency.linearRampToValueAtTime(b * p, t + len * 0.4);
      bp.frequency.linearRampToValueAtTime(e * p, t + len);
      const g = c.createGain();
      g.gain.value = i === 0 ? 1.6 : 0.7;
      osc.connect(bp).connect(g).connect(out);
    });
    out.connect(master);
    osc.start(t); vib.start(t);
    osc.stop(t + len + 0.05); vib.stop(t + len + 0.05);
  }

  // dengkur: getaran rendah ±25 Hz, bernapas pelan (menghirup / menghembus)
  function purrLoop() {
    const c = ac();
    const t = c.currentTime;
    const src = noise();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const am = c.createGain();
    am.gain.value = 0;
    const lfo = c.createOscillator();
    lfo.type = 'triangle';
    lfo.frequency.value = 24;
    const lfoG = c.createGain();
    lfoG.gain.value = 0.5;
    lfo.connect(lfoG).connect(am.gain);
    const breath = c.createGain();
    breath.gain.value = 0.6;
    const br = c.createOscillator();
    br.frequency.value = 0.45;
    const brG = c.createGain();
    brG.gain.value = 0.35;
    br.connect(brG).connect(breath.gain);
    const out = c.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(1.4, t + 0.4);
    src.connect(lp).connect(am).connect(breath).connect(out).connect(master);
    src.start(t); lfo.start(t); br.start(t);
    return () => {
      const n = c.currentTime;
      out.gain.cancelScheduledValues(n);
      out.gain.setValueAtTime(out.gain.value, n);
      out.gain.linearRampToValueAtTime(0, n + 0.3);
      [src, lfo, br].forEach((x) => x.stop(n + 0.35));
    };
  }

  // satu "kres" kunyahan
  function crunch(vol = 1) {
    const c = ac();
    const t = c.currentTime + 0.005;
    const src = noise();
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = rnd(1400, 2600);
    bp.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7 * vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + rnd(0.05, 0.09));
    src.connect(bp).connect(g).connect(master);
    src.start(t, Math.random());
    src.stop(t + 0.12);
  }
  function chewLoop(vol = 1) {
    let alive = true;
    const tick = () => {
      if (!alive) return;
      crunch(vol);
      if (Math.random() < 0.4) setTimeout(() => alive && crunch(vol * 0.6), 70);
      setTimeout(tick, rnd(220, 340));
    };
    tick();
    return () => { alive = false; };
  }

  function hiss() {
    const c = ac();
    const t = c.currentTime + 0.01;
    const src = noise();
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.8, t + 0.08);
    g.gain.setValueAtTime(0.8, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    src.connect(hp).connect(g).connect(master);
    src.start(t); src.stop(t + 1);
  }

  // ---- anjing: gonggongan pendek "guk", geraman, napas terengah
  function bark(opts = {}) {
    const c = ac();
    const n = opts.count || (Math.random() < 0.5 ? 1 : 2);
    for (let k = 0; k < n; k++) {
      const t = c.currentTime + 0.01 + k * 0.22;
      const len = (opts.len || 0.16) * rnd(0.9, 1.15);
      const p = pitch * (opts.pitch || rnd(0.9, 1.1));
      const f0 = 230 * p;
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0 * 1.5, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + len);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 2.5;
      bp.frequency.setValueAtTime(900 * p, t);
      bp.frequency.linearRampToValueAtTime(550 * p, t + len);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1.6, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      const nz = noise();
      const nbp = c.createBiquadFilter();
      nbp.type = 'bandpass'; nbp.frequency.value = 1200 * p; nbp.Q.value = 1;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.5, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + len * 0.6);
      osc.connect(bp).connect(g).connect(master);
      nz.connect(nbp).connect(ng).connect(master);
      osc.start(t); osc.stop(t + len + 0.05);
      nz.start(t, Math.random()); nz.stop(t + len);
    }
  }
  function growl() {
    const c = ac();
    const t = c.currentTime + 0.01;
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 85 * pitch;
    const trem = c.createOscillator();
    trem.frequency.value = 28;
    const tg = c.createGain();
    tg.gain.value = 0.5;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9, t + 0.1);
    g.gain.setValueAtTime(0.9, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    trem.connect(tg).connect(g.gain);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 600;
    osc.connect(lp).connect(g).connect(master);
    osc.start(t); trem.start(t); osc.stop(t + 1); trem.stop(t + 1);
  }
  function pantLoop() { // napas "hah hah" saat dielus
    let alive = true;
    const c = ac();
    const tick = () => {
      if (!alive) return;
      const t = c.currentTime + 0.005;
      const src = noise();
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(bp).connect(g).connect(master);
      src.start(t, Math.random()); src.stop(t + 0.2);
      setTimeout(tick, 280);
    };
    tick();
    return () => { alive = false; };
  }
  // ---- hamster: cicit tinggi & gemeletuk gigi
  function squeak(opts = {}) {
    const c = ac();
    const n = opts.count || 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const t = c.currentTime + 0.01 + k * 0.11;
      const len = (opts.len || 0.07) * rnd(0.8, 1.3);
      const f = 2300 * pitch * (opts.pitch || rnd(0.9, 1.15));
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 0.85, t);
      o.frequency.linearRampToValueAtTime(f * 1.2, t + len * 0.5);
      o.frequency.linearRampToValueAtTime(f, t + len);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + len + 0.02);
    }
  }
  function chatter() {
    for (let k = 0; k < 6; k++) setTimeout(() => { try { crunch(0.5); } catch (_) { /* abaikan */ } }, k * 60);
  }

  // ---- rekaman suara asli (mp3) untuk hewan tertentu; suara sintetis dipakai bila belum termuat
  const SAMPLE_DIR = '../../assets/sounds/';
  const SAMPLES = { anjing: { bark: 'anjing/gonggong.mp3', pant: 'anjing/terengah.mp3', growl: 'anjing/geraman.mp3' } };
  const buffers = {};
  function loadSamples(sp) {
    Object.entries(SAMPLES[sp] || {}).forEach(([key, file]) => {
      if (buffers[key]) return;
      const xhr = new XMLHttpRequest();
      xhr.open('GET', SAMPLE_DIR + file);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        if (!xhr.response || !xhr.response.byteLength) return; // file belum ada: pakai suara sintetis
        ac().decodeAudioData(xhr.response).then((b) => { buffers[key] = b; }).catch((e) => console.warn('suara rusak:', file, e));
      };
      xhr.onerror = () => console.warn('suara hilang:', file);
      xhr.send();
    });
  }
  function playSample(key, { rate = 1, gain = 1, loop = false } = {}) {
    const buf = buffers[key];
    if (!buf) return null;
    const c = ac();
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g).connect(master);
    src.start(c.currentTime + 0.01);
    return { src, g };
  }
  function barkSound(opts = {}) {
    // anak anjing sedikit lebih nyaring/tinggi, dan tiap gonggongan sedikit berbeda
    if (playSample('bark', { rate: pitch * (opts.pitch ? Math.min(1.25, Math.max(0.85, opts.pitch)) : rnd(0.95, 1.06)), gain: 2.2 })) return;
    bark(opts);
  }
  function pantSound() {
    const s1 = playSample('pant', { loop: true, rate: pitch > 1 ? 1.08 : 1, gain: 2 });
    if (!s1) return pantLoop();
    const c = ac();
    return () => {
      const n = c.currentTime;
      s1.g.gain.cancelScheduledValues(n);
      s1.g.gain.setValueAtTime(s1.g.gain.value, n);
      s1.g.gain.linearRampToValueAtTime(0, n + 0.3);
      s1.src.stop(n + 0.35);
    };
  }

  let species = 'kucing';
  // suara khas tiap hewan; opts mengikuti meow (pitch, len)
  function voice(opts = {}) {
    if (species === 'anjing') return barkSound({ pitch: opts.pitch, len: opts.len ? Math.min(0.3, opts.len * 0.35) : undefined, count: opts.count });
    if (species === 'hamster') return squeak({ pitch: opts.pitch, count: opts.count });
    return meow(opts);
  }

  function thump() {
    const c = ac();
    const t = c.currentTime + 0.005;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.2);
  }

  function chime() {
    const c = ac();
    [0, 4, 7, 12].forEach((semi, i) => {
      const t = c.currentTime + 0.02 + i * 0.09;
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 660 * Math.pow(2, semi / 12);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.35, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + 0.4);
    });
  }

  function stopLoop() {
    if (loop) { try { loop.stop(); } catch (_) { /* abaikan */ } loop = null; }
  }
  function startLoop(name, fn) {
    if (loop && loop.name === name) return;
    stopLoop();
    loop = { name, stop: fn() };
  }

  function canMeow(gap = 2500) {
    const n = performance.now();
    if (n - lastMeow < gap) return false;
    lastMeow = n;
    return true;
  }

  const SND = {
    setEnabled(on) { enabled = !!on; if (!enabled) stopLoop(); },
    get enabled() { return enabled; },
    setPitch(p) { pitch = p; },
    // dipanggil setiap kali animasi kucing berganti
    onAnim(name) {
      if (!enabled) return;
      try {
        if (name === 'purr' || name === 'pet') {
          if (species === 'kucing') startLoop('purr', purrLoop);
          else if (species === 'anjing') startLoop('pant', pantSound);
          else stopLoop();
        }
        else if (name === 'eat' || name === 'lick_bowl') startLoop('chew', () => chewLoop(name === 'eat' ? 1 : 0.5));
        else stopLoop();
        switch (name) {
          case 'talk': case 'hungry': if (canMeow()) voice({ pitch: name === 'hungry' ? 0.95 : undefined, len: name === 'hungry' ? 0.8 : undefined }); break;
          case 'surprised': if (canMeow(800)) voice({ pitch: 1.35, len: 0.25, count: 1 }); break;
          case 'angry': if (species === 'anjing') { if (!playSample('growl', { gain: 2 })) growl(); } else if (species === 'hamster') chatter(); else hiss(); break;
          case 'yawn': if (canMeow(1000)) { if (species === 'kucing') meow({ pitch: 0.7, len: 1.0 }); else if (species === 'anjing') growl(); } break;
          case 'land': thump(); break;
          case 'level_up': chime(); break;
          case 'dangle_struggle': if (canMeow(1500)) voice({ pitch: 1.2, len: 0.35 }); break;
          case 'happy': if (species === 'anjing' && canMeow(1500)) barkSound({ pitch: 1.1 }); break;
          default:
        }
      } catch (e) { console.warn('suara:', e); }
    },
    // dipanggil saat kucing bicara lewat balon
    onSay() {
      if (!enabled) return;
      try { if (Math.random() < 0.6 && canMeow()) voice(); } catch (_) { /* abaikan */ }
    },
    setSpecies(sp) { species = sp === 'anjing' || sp === 'hamster' ? sp : 'kucing'; try { loadSamples(species); } catch (e) { console.warn('suara:', e); } },
    meow: (o) => enabled && voice(o),
    bark: (o) => enabled && barkSound(o),
    get loaded() { return Object.keys(buffers); },
    stopAll: stopLoop,
  };
  window.PetSound = SND;
})();
