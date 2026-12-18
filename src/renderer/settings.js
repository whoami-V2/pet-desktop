// Logika jendela pengaturan ngobrol (AI).
(async function () {
  const api = window.settingsAPI;
  const $ = (id) => document.getElementById(id);
  const status = (text, cls = '') => { $('status').textContent = text; $('status').className = cls; };
  const ERR = {
    nokey: 'Isi API key dulu.',
    auth: 'API key ditolak. Periksa lagi key-nya (harus diawali sk-ant-).',
    model: 'Model tidak tersedia untuk akunmu. Coba pilih model lain.',
    rate: 'Terlalu banyak permintaan / kuota habis. Coba lagi nanti atau cek saldo akunmu.',
    net: 'Tidak bisa terhubung ke internet / server Anthropic.',
    bad: 'Permintaan ditolak server.',
    api: 'Terjadi kesalahan di server.',
  };

  let cfg = await api.getConfig();
  const fill = () => {
    $('model').innerHTML = '';
    cfg.models.forEach((m) => {
      const o = document.createElement('option');
      o.value = m.id; o.textContent = m.label;
      if (m.id === cfg.model) o.selected = true;
      $('model').appendChild(o);
    });
    $('key').value = '';
    $('key').placeholder = cfg.hasKey ? `Tersimpan: ${cfg.keyHint} (kosongkan untuk tetap memakai ini)` : 'sk-ant-...';
  };
  fill();
  status(cfg.hasKey ? 'API key sudah tersimpan. Kucing siap diajak ngobrol!' : 'Belum ada API key.');

  const current = () => ({ model: $('model').value, key: $('key').value.trim() || undefined });

  $('btn-save').onclick = async () => {
    cfg = await api.save(current());
    fill();
    status(cfg.hasKey ? 'Tersimpan! Tutup jendela ini lalu klik kanan kucing → Ngobrol.' : 'Tersimpan (tanpa API key).', 'ok');
  };
  $('btn-test').onclick = async () => {
    $('btn-test').disabled = true;
    status('Menghubungi Claude...');
    const r = await api.test(current());
    cfg = await api.getConfig();
    fill();
    $('btn-test').disabled = false;
    if (r.error) status(`Gagal: ${ERR[r.error] || r.error}${r.detail ? `\n(${r.detail})` : ''}`, 'err');
    else status(`Berhasil! Kucing menjawab:\n"${r.text}"`, 'ok');
  };
  $('btn-clear').onclick = async () => {
    cfg = await api.save({ model: $('model').value, key: '' });
    fill();
    status('API key dihapus.', 'ok');
  };
  $('link-console').onclick = () => api.openUrl('https://platform.claude.com/settings/keys');
})();
