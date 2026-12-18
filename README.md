# 🐾 Pet Desktop

Hewan peliharaan kecil yang hidup di layar Windows-mu. Ada **kucing 🐱, anjing 🐶, dan hamster 🐹**. Mereka berjalan-jalan di atas taskbar, naik ke jendela aplikasi, memanjat tepi layar, minta makan, tidur saat malam, dan bisa diajak ngobrol.

![Pilihan hewan](docs/pilihan-hewan.png)

Versi terbaru: **v1.0.0**

---

## 📥 Cara memasang

### Pilihan A: Installer (paling mudah)

1. Buka halaman [**Releases**](../../releases/latest), lalu unduh `Kucing-Desktop-Setup-1.0.0.exe`.
2. Jalankan file tersebut. Tidak perlu hak admin dan tidak perlu memasang apa pun lagi.
3. Selesai. Hewanmu langsung muncul di atas taskbar. Pintasan juga dibuat di Desktop dan Start Menu.

> Installer belum diberi tanda tangan digital, jadi Windows SmartScreen mungkin muncul.
> Klik **More info → Run anyway**.

Untuk menghapus aplikasi: *Settings → Apps → Kucing Desktop → Uninstall*.

### Pilihan B: Dari kode sumber (zip)

Butuh [Node.js](https://nodejs.org) versi 18 atau lebih baru.

1. Unduh `desktop-pet-kucing-v1.0.0.zip` dari [Releases](../../releases/latest), atau klik **Code → Download ZIP**.
2. Ekstrak, lalu klik dua kali **`JALANKAN.bat`**.
   Saat pertama kali dijalankan, file ini mengunduh bahan yang dibutuhkan (sekitar 1–3 menit). Berikutnya langsung jalan.

Atau lewat terminal:

```bash
npm install
npm start
```

---

## 🎮 Cara bermain

| Aksi | Hasil |
|---|---|
| **Klik** hewan | Mengelus (hewan senang) |
| **Klik dua kali** hewan | Membuka panel status |
| **Seret** hewan | Mengangkat hewan, lalu lepaskan dan ia jatuh dengan animasi |
| **Klik kanan** hewan | Menu: makan, main bola, kejar kursor, elus, tidur, ngobrol, mandi, dokter, toko |
| **Seret / lempar bola** | Hewan mengejar bolanya (anjing akan mengambilkannya kembali!) |
| **Klik kanan ikon tray** (pojok kanan bawah) | Kelola & adopsi hewan, ukuran, warna, pengingat, pengaturan |

### Merawat hewan

- **Kenyang, energi, senang, bersih, sehat.** Semua berkurang perlahan mengikuti waktu nyata, juga saat aplikasi ditutup.
- **Umur** mengikuti kalender sungguhan: bayi (< 1 bulan), remaja (< 1 tahun), dewasa.
- Hewan yang jarang dimandikan jadi **kotor**, dan hewan yang diabaikan bisa **sakit**. Mandikan, beri obat, atau bawa ke dokter.
- Bermain dan merawat memberi **XP dan koin**. Belanjakan koin di **toko** untuk makanan istimewa, mainan, dan aksesoris (topi, pita, kalung, kacamata).

### Ngobrol dengan AI (opsional)

Hewanmu bisa membalas obrolan memakai **Claude API** dari Anthropic.

1. Buat API key di [console.anthropic.com](https://console.anthropic.com).
2. Klik kanan ikon tray → **Pengaturan ngobrol (AI)…**, lalu tempel key-nya dan simpan.
3. Klik kanan hewan → **Ngobrol**, lalu ketik pesanmu.

Key disimpan terenkripsi di komputermu sendiri dan tidak pernah dibagikan. Pemakaian API ditagih oleh Anthropic ke akunmu.

---

## ✨ Fitur

- **3 jenis hewan, masing-masing 4 warna**, dengan 43 animasi pixel-art buatan sendiri. Kepala menghadap arah jalan, dan sesekali menoleh ke layar.
- **Sampai 5 hewan sekaligus.** Mereka saling menyapa, berkejaran, saling menjilati, dan tidur berdampingan. Kucing senang mengejar hamster.
- **Perilaku khas:**
  - 🐶 Anjing menggonggong, ekornya bergoyang, mengambil bola, dan menyapa dengan mengendus.
  - 🐹 Hamster mencicit, pipinya menggembung saat makan, dan berlari di roda.
  - 🐱 Kucing mengeong, mendengkur saat dielus, dan suka memanjat.
- **Hidup di desktop:** berdiri dan tidur di atas jendela aplikasi, memanjat tepi layar, rebahan di taskbar, dan berpindah antar-monitor.
- **Siklus hari:** mengantuk dan tidur di malam hari, bangun di pagi hari.
- **Suara** untuk tiap hewan (bisa dimatikan).
- **Pengingat:** istirahat, minum air, dan pengingat buatanmu sendiri, disampaikan oleh hewanmu.
- **Ngobrol AI** dengan kepribadian sesuai jenis hewan.
- **Jalan otomatis saat Windows menyala** (bisa dimatikan di menu tray).
- **Pembaruan otomatis** untuk versi installer: versi baru diunduh di latar belakang dan dipasang saat aplikasi ditutup.
- Tidak mengganggu: klik tembus ke aplikasi di belakangnya, kecuali tepat di atas hewan.

---

## 🛠️ Untuk pengembang

```bash
npm install          # pasang dependensi
npm start            # jalankan aplikasi
npm run sprites      # buat ulang semua sprite (tools/generate-sprites.js)
npm run check        # cek sintaks + tes otomatis
npm run installer    # buat installer .exe (butuh makensis)
```

Struktur singkat:

```
src/main.js            proses utama Electron: jendela tiap hewan, tray, simpan data
src/renderer/pet.js    otak & perilaku hewan
src/renderer/sound.js  suara (sintesis Web Audio + rekaman di assets/sounds)
assets/sprites/        sprite PNG (kucing di folder warna; anjing/ & hamster/)
tools/                 pembuat sprite, tes, pembuat installer
```

Data hewan disimpan di `%APPDATA%\Kucing Desktop\` (menu tray → *Buka folder data*).

### Merilis versi baru

1. Naikkan `version` di `package.json` (mis. `1.0.1`), lalu jalankan `npm run installer`.
2. Buat Release baru di GitHub dengan tag `v1.0.1`, dan lampirkan `dist/Kucing-Desktop-Setup-1.0.1.exe` serta `dist/latest.yml`.
3. Aplikasi yang sudah terpasang memeriksa pembaruan dari Release terbaru (`updateUrl` di `package.json`), mengunduhnya otomatis, dan memasangnya saat aplikasi ditutup.

---

## 📄 Lisensi

[MIT](LICENSE). Bebas dipakai, diubah, dan dibagikan, asalkan mencantumkan pemberitahuan hak cipta.
