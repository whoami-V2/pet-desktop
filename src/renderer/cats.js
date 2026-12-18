// Jendela kelola hewan: ganti nama, panggil, lepaskan, adopsi.
(async function () {
  const $ = (id) => document.getElementById(id);
  const HEX = { oranye: '#f2a24e', hitam: '#3a3a46', abu: '#9aa3ad', putih: '#f7f4ef' };
  let data = await window.catsAPI.get();
  const status = (t) => { $('status').textContent = t; };

  function render() {
    const list = $('list');
    list.textContent = '';
    for (const c of data.cats) {
      const card = document.createElement('div');
      card.className = 'card';
      const dot = document.createElement('div');
      dot.className = 'dot';
      dot.style.background = c.fur || HEX[c.color] || '#ccc';
      const emo = document.createElement('span');
      emo.className = 'emoji';
      emo.textContent = (data.species && data.species[c.species] && data.species[c.species].emoji) || '🐱';
      emo.title = (data.species && data.species[c.species] && data.species[c.species].label) || 'Kucing';
      const name = document.createElement('input');
      name.type = 'text'; name.maxLength = 20; name.value = c.name; name.title = 'Ketik nama baru lalu tekan Enter';
      name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
      name.onchange = () => { if (name.value.trim()) { window.catsAPI.rename(c.id, name.value.trim()); status(`Nama diganti menjadi ${name.value.trim()} ✓`); } };
      const meta = document.createElement('div');
      meta.className = 'grow meta';
      meta.textContent = `Lv ${c.level} • ${c.age} • ${c.mood}${c.hidden ? ' • tersembunyi' : ''}`;
      const call = document.createElement('button');
      call.textContent = 'Panggil';
      call.onclick = () => window.catsAPI.call(c.id);
      const rel = document.createElement('button');
      rel.textContent = 'Lepaskan';
      rel.className = 'danger';
      rel.disabled = data.cats.length <= 1;
      rel.title = data.cats.length <= 1 ? 'Harus ada minimal satu hewan' : '';
      rel.onclick = async () => { if (await window.catsAPI.release(c.id)) status(`${c.name} sudah dilepas. Datanya masih disimpan di folder data.`); };
      card.append(emo, dot, name, meta, call, rel);
      list.append(card);
    }
    const spSel = $('new-species');
    if (!spSel.options.length) {
      Object.entries(data.species || { kucing: { label: 'Kucing', emoji: '🐱' } }).forEach(([k, v]) => spSel.append(new Option(`${v.emoji} ${v.label}`, k)));
      spSel.onchange = fillColors;
      fillColors();
    }
    const full = data.cats.length >= data.max;
    $('adopt').disabled = full;
    $('limit').textContent = `${data.cats.length} dari ${data.max} hewan. ${full ? 'Sudah maksimal.' : 'Setiap hewan memakai sedikit memori tambahan.'}`;
  }
  // warna mengikuti jenis hewan (mis. anjing "Cokelat", hamster "Emas")
  function fillColors() {
    const sel = $('new-color');
    const prev = sel.value;
    sel.textContent = '';
    sel.append(new Option('Warna acak', ''));
    const sp = data.species && data.species[$('new-species').value];
    Object.entries((sp && sp.colors) || data.colors).forEach(([k, v]) => sel.append(new Option(v.label, k)));
    sel.value = prev;
  }

  $('adopt').onclick = async () => {
    const r = await window.catsAPI.adopt($('new-name').value, $('new-color').value, $('new-species').value);
    if (r.error) { status(r.error); return; }
    $('new-name').value = '';
    status(`Selamat datang, ${r.name}! 🎉`);
    setTimeout(async () => { data = await window.catsAPI.get(); render(); }, 1500);
  };
  window.catsAPI.onUpdate((d) => { data = d; render(); });
  window.addEventListener('focus', async () => { data = await window.catsAPI.get(); render(); });
  render();
})();
