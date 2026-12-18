// Jendela toko: menampilkan katalog dan mengirim aksi ke kucing.
(async function () {
  const SHOP = window.PetShop;
  let data = await window.shopAPI.get();
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function render() {
    document.getElementById('coins').textContent = `🪙 ${data.coins}`;
    document.getElementById('cond').textContent = data.health != null ? `💊 Sehat ${data.health}${data.sick ? ' (sakit 🤒)' : ''} • 🛁 Bersih ${data.clean}` : '';
    for (const type of ['makanan', 'perawatan', 'mainan', 'aksesoris']) {
      const list = document.getElementById(`list-${type}`);
      list.textContent = '';
      for (const it of SHOP.ITEMS.filter((i) => i.type === type)) {
        const consumable = type === 'makanan' || type === 'perawatan';
        const owned = !consumable && data.owned.includes(it.id);
        const row = el('div', `item${owned ? ' owned' : ''}`);
        row.append(el('div', 'icon', it.icon));
        const info = el('div', 'info');
        info.append(el('div', 'name', it.name), el('div', 'desc', it.desc));
        row.append(info);
        let btn;
        if (consumable || !owned) {
          row.append(el('div', 'price', it.price ? `🪙 ${it.price}` : 'Gratis'));
          btn = el('button', '', type === 'makanan' ? 'Beli & beri' : (type === 'perawatan' ? 'Beli & pakai' : 'Beli'));
          btn.disabled = data.coins < it.price;
          btn.onclick = () => window.shopAPI.buy(it.id);
        } else if (type === 'mainan') {
          const using = data.toy === it.id;
          btn = el('button', using ? 'on' : 'sec', using ? '✓ Dipakai' : 'Pakai');
          btn.disabled = using;
          btn.onclick = () => window.shopAPI.useToy(it.id);
        } else {
          const wearing = data.wear && data.wear[it.slot] === it.id;
          btn = el('button', wearing ? 'on' : 'sec', wearing ? '✓ Dipakai' : 'Pakai');
          btn.title = wearing ? 'Klik untuk melepas' : `Pakai di ${it.slot}`;
          btn.onclick = () => window.shopAPI.wear(it.id);
        }
        row.append(btn);
        list.append(row);
      }
    }
  }
  window.shopAPI.onUpdate((d) => { data = d; render(); });
  render();
})();
