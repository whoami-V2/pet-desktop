// Pemutar animasi sprite-sheet (strip horizontal) berbasis elemen DOM.
(function (root) {
  const SPRITE_DIR = '../../assets/sprites/';

  class SpriteAnimator {
    constructor(el, manifest) {
      this.el = el;
      this.m = manifest;
      this.fw = manifest.frameWidth;
      this.fh = manifest.frameHeight;
      this.scale = 3;
      this.name = null;
      this.frame = 0;
      this.time = 0;
      this.done = false;
      this.onEnd = null;
      this.speed = 1;
      this.images = {};
      this.missing = new Set();
      this.colors = manifest.colors || null;
      this.color = manifest.defaultColor || null;
      el.style.imageRendering = 'pixelated';
      this.layers = []; // lapisan aksesoris: { key, el }
    }

    /** Pasang daftar aksesoris (kunci dari manifest.accessories) sebagai lapisan di atas kucing. */
    async setAccessories(keys) {
      const acc = this.m.accessories || {};
      keys = keys.filter((k) => acc[k]);
      // muat dulu gambarnya agar tidak berkedip
      await Promise.all(keys.filter((k) => !this.layers.some((l) => l.key === k)).map((k) => Promise.all(
        Object.values(this.m.animations).map((a) => new Promise((resolve) => {
          const img = new Image();
          img.onload = img.onerror = () => resolve();
          img.src = `${SPRITE_DIR}${acc[k].dir}/${a.file}`;
          this.images[`acc:${k}/${a.file}`] = img;
        })),
      )));
      this.layers.forEach((l) => l.el.remove());
      this.layers = keys.map((k) => {
        const el = document.createElement('div');
        el.className = 'acc-layer';
        el.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none;background-repeat:no-repeat;';
        this.el.appendChild(el);
        return { key: k, el };
      });
      if (this.name) this.apply(true);
    }

    /** Folder sprite untuk warna aktif (mis. ../../assets/sprites/putih/). */
    dir(color = this.color) {
      return this.colors && color ? `${SPRITE_DIR}${this.colors[color].dir}/` : SPRITE_DIR;
    }

    /** Ganti warna kucing: muat gambarnya dulu, lalu tukar tanpa berkedip. */
    async setColor(color) {
      if (!this.colors || !this.colors[color]) return false;
      await this.preload(color);
      this.color = color;
      if (this.name) this.apply(true);
      return true;
    }

    /** Muat semua gambar terlebih dulu agar tidak berkedip. */
    preload(color = this.color) {
      const base = this.dir(color);
      this.missing = new Set();
      const jobs = Object.entries(this.m.animations).map(([name, a]) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => { this.missing.add(name); console.warn('Sprite hilang:', a.file); resolve(); };
        img.src = base + a.file;
        this.images[`${color}/${name}`] = img;
      }));
      return Promise.all(jobs);
    }

    has(name) {
      return !!this.m.animations[name] && !this.missing.has(name);
    }

    setScale(s) {
      this.scale = s;
      this.el.style.width = `${this.fw * s}px`;
      this.el.style.height = `${this.fh * s}px`;
      if (this.name) this.apply(true);
    }

    /**
     * Putar animasi. opts: { onEnd, restart, speed }
     * Animasi loop tidak pernah memanggil onEnd.
     */
    play(name, opts = {}) {
      if (!this.has(name)) name = 'idle';
      const same = name === this.name;
      this.onEnd = opts.onEnd || null;
      this.speed = opts.speed || 1;
      if (same && !opts.restart && !this.done) return;
      this.name = name;
      this.frame = 0;
      this.time = 0;
      this.done = false;
      this.apply(true);
    }

    get anim() {
      return this.m.animations[this.name];
    }

    update(dt) {
      const a = this.anim;
      if (!a || this.done) return;
      this.time += dt * this.speed;
      const fd = 1 / a.fps;
      let changed = false;
      while (this.time >= fd) {
        this.time -= fd;
        changed = true;
        if (this.frame + 1 >= a.frames) {
          if (a.loop) this.frame = 0;
          else {
            this.done = true;
            const cb = this.onEnd;
            this.onEnd = null;
            if (changed) this.apply();
            if (cb) cb();
            return;
          }
        } else this.frame += 1;
      }
      if (changed) this.apply();
    }

    apply(full) {
      const a = this.anim;
      if (!a) return;
      const s = this.scale;
      const acc = this.m.accessories || {};
      if (full) {
        this.el.style.backgroundImage = `url("${this.dir() + a.file}")`;
        this.el.style.backgroundSize = `${this.fw * a.frames * s}px ${this.fh * s}px`;
        for (const l of this.layers) {
          l.el.style.backgroundImage = `url("${SPRITE_DIR}${acc[l.key].dir}/${a.file}")`;
          l.el.style.backgroundSize = `${this.fw * a.frames * s}px ${this.fh * s}px`;
        }
      }
      const pos = `${-this.frame * this.fw * s}px 0px`;
      this.el.style.backgroundPosition = pos;
      for (const l of this.layers) l.el.style.backgroundPosition = pos;
    }

    /** Kotak pembatas piksel frame saat ini (koordinat frame, belum diskalakan). */
    bounds() {
      const a = this.anim;
      if (!a || !a.bounds) return [0, 0, this.fw, this.fh];
      return a.bounds[Math.min(this.frame, a.bounds.length - 1)];
    }

    duration(name) {
      const a = this.m.animations[name];
      return a ? (a.frames / a.fps) * 1000 : 0;
    }
  }

  root.SpriteAnimator = SpriteAnimator;
})(window);
