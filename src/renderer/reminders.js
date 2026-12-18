// Jendela pengaturan pengingat.
(async function () {
  const $ = (id) => document.getElementById(id);
  const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  let cfg = await window.remindAPI.get();

  function customRow(r) {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="line">
        <input type="checkbox" class="on" title="Aktif" />
        <input type="time" class="time" />
        <input type="text" class="text" maxlength="140" placeholder="Mis. Rapat tim / Minum obat / Jemput adik" />
        <button class="del" title="Hapus">✕</button>
      </div>
      <div class="days"></div>`;
    card.querySelector('.on').checked = r.on !== false;
    card.querySelector('.time').value = r.time || '08:00';
    card.querySelector('.text').value = r.text || '';
    const days = card.querySelector('.days');
    DAYS.forEach((d, i) => {
      const lab = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = i; cb.checked = !r.days || r.days.includes(i);
      lab.append(cb, d);
      days.append(lab);
    });
    card.querySelector('.del').onclick = () => card.remove();
    card.dataset.id = r.id || '';
    return card;
  }

  function fill() {
    $('break-on').checked = cfg.break.on; $('break-min').value = cfg.break.minutes;
    $('water-on').checked = cfg.water.on; $('water-min').value = cfg.water.minutes;
    $('notify').checked = cfg.notify;
    $('custom').textContent = '';
    cfg.custom.forEach((r) => $('custom').append(customRow(r)));
  }
  function collect() {
    return {
      break: { on: $('break-on').checked, minutes: Number($('break-min').value) },
      water: { on: $('water-on').checked, minutes: Number($('water-min').value) },
      notify: $('notify').checked,
      custom: [...document.querySelectorAll('#custom .card')].map((c) => ({
        id: c.dataset.id || undefined,
        on: c.querySelector('.on').checked,
        time: c.querySelector('.time').value,
        text: c.querySelector('.text').value,
        days: [...c.querySelectorAll('.days input')].filter((x) => x.checked).map((x) => Number(x.value)),
      })),
    };
  }

  $('add').onclick = () => $('custom').append(customRow({ time: '08:00', text: '', on: true }));
  $('test').onclick = () => window.remindAPI.test('Ini contoh pengingat dari Oyen! ⏰');
  $('save').onclick = async () => {
    const before = collect();
    cfg = await window.remindAPI.save(before);
    fill();
    const dropped = before.custom.length - cfg.custom.length;
    $('status').textContent = dropped > 0
      ? `Tersimpan ✓ (${dropped} jadwal tanpa jam/teks tidak disimpan)`
      : 'Tersimpan ✓';
  };
  fill();
})();
