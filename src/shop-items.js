// Katalog toko: dipakai oleh kucing (renderer) dan jendela toko.
(function (root) {
  const ITEMS = [
    // makanan: dibeli lalu langsung disajikan
    { id: 'camilan', type: 'makanan', name: 'Camilan', icon: '🍪', price: 5, desc: 'Camilan renyah. Bikin senang.', bowl: 'camilan', hunger: 10, happy: 18, energy: 0, xp: 2 },
    { id: 'susu', type: 'makanan', name: 'Susu kucing', icon: '🥛', price: 8, desc: 'Segar dan menambah tenaga.', bowl: 'susu', hunger: 20, happy: 10, energy: 10, xp: 3 },
    { id: 'ikan', type: 'makanan', name: 'Ikan segar', icon: '🐟', price: 15, desc: 'Makanan favorit! Sangat mengenyangkan.', bowl: 'ikan', hunger: 50, happy: 20, energy: 0, xp: 6 },
    // perawatan: dibeli lalu langsung dipakai
    { id: 'sabun', type: 'perawatan', name: 'Sabun wangi', icon: '🫧', price: 10, desc: 'Mandi pakai sabun wangi: bersih dan malah senang (+10 senang).' },
    { id: 'obat', type: 'perawatan', name: 'Obat kucing', icon: '💊', price: 20, desc: 'Menambah kesehatan +40. Menyembuhkan sakit ringan.' },
    // mainan: dibeli sekali, dipakai saat main bola
    { id: 'bola', type: 'mainan', name: 'Bola merah', icon: '🔴', price: 0, desc: 'Mainan bawaan.', sprite: 'ball.png' },
    { id: 'benang', type: 'mainan', name: 'Bola benang', icon: '🧶', price: 40, desc: 'Lebih seru: main lebih menyenangkan (+50% senang).', sprite: 'yarn.png', bonus: 1.5 },
    { id: 'tikus', type: 'mainan', name: 'Tikus mainan', icon: '🐭', price: 60, desc: 'Paling seru: main jauh lebih menyenangkan (+100% senang).', sprite: 'mouse.png', bonus: 2 },
    // aksesoris: dibeli sekali, bisa dipakai / dilepas (satu per bagian tubuh)
    { id: 'kalung', type: 'aksesoris', name: 'Kalung lonceng', icon: '🔔', price: 50, desc: 'Kalung merah dengan lonceng emas.', slot: 'leher' },
    { id: 'pita', type: 'aksesoris', name: 'Pita', icon: '🎀', price: 60, desc: 'Pita merah muda di kepala.', slot: 'kepala' },
    { id: 'topi', type: 'aksesoris', name: 'Topi tinggi', icon: '🎩', price: 80, desc: 'Topi tinggi yang necis.', slot: 'kepala' },
    { id: 'kacamata', type: 'aksesoris', name: 'Kacamata hitam', icon: '🕶️', price: 100, desc: 'Kucing paling keren se-desktop.', slot: 'wajah' },
  ];
  const SHOP = { ITEMS, byId: (id) => ITEMS.find((i) => i.id === id) || null };
  if (typeof module !== 'undefined' && module.exports) module.exports = SHOP;
  else root.PetShop = SHOP;
})(typeof window !== 'undefined' ? window : globalThis);
