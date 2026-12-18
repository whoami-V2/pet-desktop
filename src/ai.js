// Ngobrol dengan kucing memakai Claude API (Anthropic). Dipanggil dari proses utama,
// jadi API key tidak pernah masuk ke halaman kucing.
const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk').default;

const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (paling pintar)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (seimbang)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (paling cepat & murah)' },
];
const DEFAULT_MODEL = 'claude-opus-5-5';
// model yang mendukung "fallbacks" sisi server saat permintaan ditolak
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5']);
const EMOTIONS = ['senang', 'sedih', 'marah', 'kaget', 'penasaran', 'ngantuk', 'lapar', 'sayang', 'biasa'];

const SPECIES_STYLE = {
  kucing: { sound: 'Meong', voice: 'manja, sesekali "meong" atau "purr"', habit: 'Kamu suka ikan, tidur, dan memanjat.', example: 'Meong! Aku senang kamu datang~' },
  anjing: { sound: 'Guk', voice: 'setia, ceria, bersemangat, sesekali "guk guk" dan menyebut ekormu bergoyang', habit: 'Kamu suka main lempar bola, jalan-jalan, tulang, dan menjaga pemilikmu.', example: 'Guk guk! Aku senang kamu datang~' },
  hamster: { sound: 'Cit', voice: 'imut, cerewet, gesit, sesekali "cit cit"', habit: 'Kamu suka biji bunga matahari, menyimpan makanan di pipi, dan berlari di roda.', example: 'Cit cit! Aku senang kamu datang~' },
};

class PetAI {
  constructor(userDataDir, safeStorage) {
    this.file = path.join(userDataDir, 'ai-config.json');
    this.safe = safeStorage;
    this.cfg = { model: DEFAULT_MODEL, key: '' };
    this.client = null;
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      let key = '';
      if (raw.keyEnc && this.safe && this.safe.isEncryptionAvailable()) {
        key = this.safe.decryptString(Buffer.from(raw.keyEnc, 'base64'));
      } else if (raw.key) key = raw.key;
      this.cfg = { model: raw.model || DEFAULT_MODEL, key };
    } catch (_) { /* belum ada pengaturan */ }
    this.client = null;
  }

  save({ model, key }) {
    if (model) this.cfg.model = model;
    if (typeof key === 'string' && key.trim() && !key.includes('•')) this.cfg.key = key.trim();
    if (key === '') this.cfg.key = '';
    const out = { model: this.cfg.model };
    if (this.cfg.key) {
      if (this.safe && this.safe.isEncryptionAvailable()) {
        out.keyEnc = this.safe.encryptString(this.cfg.key).toString('base64'); // terenkripsi (DPAPI Windows)
      } else out.key = this.cfg.key;
    }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(out, null, 2));
    this.client = null;
  }

  publicConfig() {
    const k = this.cfg.key;
    return {
      model: this.cfg.model,
      models: MODELS,
      hasKey: !!k,
      keyHint: k ? `${k.slice(0, 7)}••••••${k.slice(-4)}` : '',
    };
  }

  ready() { return !!this.cfg.key; }

  getClient() {
    if (!this.client) this.client = new Anthropic({ apiKey: this.cfg.key, maxRetries: 1, timeout: 60000 });
    return this.client;
  }

  systemPrompt(ctx) {
    const sp = SPECIES_STYLE[ctx.species] ? ctx.species : 'kucing';
    const st = SPECIES_STYLE[sp];
    return [
      `Kamu adalah ${ctx.name}, seekor ${sp} ${ctx.color} yang hidup sebagai desktop pet di layar komputer pemilikmu.`,
      `Umurmu ${ctx.age} (${ctx.stage}), level ${ctx.level}. Sekarang pukul ${ctx.time} waktu komputer.`,
      `Kondisimu saat ini: kenyang ${ctx.hunger}/100, energi ${ctx.energy}/100, senang ${ctx.happiness}/100, mood "${ctx.mood}".`,
      ctx.clean != null ? `Kebersihan ${ctx.clean}/100, kesehatan ${ctx.health}/100${ctx.sick ? ' (kamu sedang sakit, lemas, dan pakai kompres es)' : ''}.` : null,
      ctx.where ? `Posisimu: ${ctx.where}.` : '',
      `Cara bicara: bahasa Indonesia santai, lucu, ${st.voice}. Jawab SANGAT singkat (maksimal 2 kalimat, di bawah 160 karakter) karena muncul di balon teks kecil.`,
      'Biarkan kondisimu terasa di jawaban: kalau lapar minta makan, kalau energi rendah terdengar ngantuk, kalau sedih minta diajak main/dielus.',
      `Kamu tetap seekor ${sp}: boleh membantu pertanyaan ringan, tapi dengan gaya ${sp}. ${st.habit} Jangan pakai markdown atau daftar.`,
      `Awali SETIAP jawaban dengan satu tag emosi dalam kurung siku, salah satu dari: ${EMOTIONS.map((e) => `[${e}]`).join(' ')}. Contoh: "[senang] ${st.example}"`,
    ].filter(Boolean).join('\n');
  }

  /** history: [{role:'user'|'assistant', content}] ; mengembalikan {text, emotion} */
  async chat(history, ctx) {
    if (!this.ready()) return { error: 'nokey' };
    const messages = history.filter((m) => m && m.content).slice(-16);
    while (messages.length && messages[0].role !== 'user') messages.shift();
    const params = {
      model: this.cfg.model,
      max_tokens: 2000,
      output_config: { effort: 'low' },
      system: this.systemPrompt(ctx),
      messages,
    };
    if (FALLBACK_MODELS.has(this.cfg.model)) {
      params.betas = ['server-side-fallback-2026-07-01'];
      params.fallbacks = 'default';
    }
    try {
      const resp = await this.getClient().beta.messages.create(params);
      if (resp.stop_reason === 'refusal') {
        return { text: `${(SPECIES_STYLE[ctx && ctx.species] || SPECIES_STYLE.kucing).sound}... aku tidak mau membahas itu. Kita ngobrol yang lain yuk?`, emotion: 'penasaran' };
      }
      const text = resp.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
      return parseReply(text);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) return { error: 'auth' };
      if (err instanceof Anthropic.PermissionDeniedError) return { error: 'auth' };
      if (err instanceof Anthropic.NotFoundError) return { error: 'model' };
      if (err instanceof Anthropic.RateLimitError) return { error: 'rate' };
      if (err instanceof Anthropic.BadRequestError) return { error: 'bad', detail: err.message };
      if (err instanceof Anthropic.APIConnectionError) return { error: 'net' };
      if (err instanceof Anthropic.APIError) return { error: 'api', detail: `${err.status} ${err.message}` };
      return { error: 'api', detail: String(err && err.message) };
    }
  }
}

function parseReply(text) {
  const m = /^\s*\[([a-zA-Z]+)\]\s*/.exec(text || '');
  let emotion = 'biasa';
  let rest = text || '';
  if (m) {
    rest = rest.slice(m[0].length);
    if (EMOTIONS.includes(m[1].toLowerCase())) emotion = m[1].toLowerCase();
  }
  rest = rest.replace(/\[(senang|sedih|marah|kaget|penasaran|ngantuk|lapar|sayang|biasa)\]/gi, '').replace(/[*_#`]/g, '').trim();
  if (rest.length > 220) rest = `${rest.slice(0, 217).trim()}...`;
  return { text: rest || 'Meong?', emotion };
}

module.exports = { PetAI, parseReply, MODELS, EMOTIONS };
