// Kalimat-kalimat kucing untuk balon bicara. Silakan tambah/ubah sesukamu!
(function (root) {
  const LINES = {
    // obrolan acak sesuai mood
    senang: [
      'Hari ini enak banget~ 😺', 'Purrr... nyaman sekali.',
      'Ayo main bola!', 'Kerjamu hebat, semangat ya!', 'Hehe, aku kucing paling lucu kan?',
    ],
    biasa: [
      'Meong.', 'Lagi ngapain?', 'Hmm... jalan-jalan dulu ah.', 'Jangan lupa minum air ya.',
      'Layarmu luas juga ya.', 'Aku jaga taskbar-mu.',
    ],
    lapar: [
      'Lapaaar... 🐟', 'Meong! Kasih makan dong!', 'Perutku bunyi kruuuk...',
      'Ikan... ikan di mana...', 'Klik kanan aku → Beri makan, please!',
    ],
    sedih: [
      'Aku kesepian...', 'Main sama aku dong...', 'Hiks... dielus sebentar saja...',
      'Kamu sibuk terus ya...',
    ],
    ngantuk: ['Hoaam... ngantuk...', 'Mataku berat...', 'Boleh tidur sebentar?'],
    tidur: ['Zzz...', 'Zzz... ikan... Zzz', 'Mrrr... zzz'],

    // reaksi
    pet: ['Purrr~ ❤', 'Enak... lagi dong!', 'Meong~ geli!', 'Hehe, aku suka dielus.', 'Purr purr purr...'],
    annoyed: ['Hei! Jangan dipukul-pukul!', 'Hssss! Cukup!', 'Aku bukan tombol!', 'Ngambek ah! 😾'],
    wokeUp: ['Hmph! Aku lagi tidur!', 'Ganggu aja... 😾', 'Mrrr... jangan bangunin...'],
    sleepTalk: ['Zzz... jangan ganggu...', 'Mrrr... lima menit lagi...'],
    pickedUp: ['Waaa! Turunkan aku!', 'Eh eh eh, mau dibawa ke mana?', 'Tinggi sekali!'],
    struggle: ['Turunkaaan!', 'Lepaskan aku! Meong!'],
    dropped: ['Hup! Mendarat sempurna.', 'Fiuh...', 'Kucing selalu mendarat dengan kaki!'],
    dizzy: ['Dunia berputar...', 'Pusing... jangan digoyang...'],
    eat: ['Nyam nyam nyam!', 'Enaaak! Terima kasih!', 'Ikan favoritku! 🐟'],
    full: ['Aku masih kenyang~', 'Nanti saja, perutku penuh.'],
    playStart: ['Bola! Bola!', 'Ayo kejar!', 'Siap-siap... HUP!'],
    playEnd: ['Seru banget! Capek juga.', 'Lagi kapan-kapan ya!'],
    tooTired: ['Aku terlalu capek untuk main...', 'Nanti dulu ya, ngantuk...'],
    chaseStart: ['Kursor itu mangsaku!', 'Hehe, akan kutangkap!'],
    chaseCaught: ['Dapat!', 'Tertangkap kau!'],
    night: ['Sudah malam... waktunya tidur.', 'Hoaam... selamat malam.'],
    morning: ['Selamat pagi! ☀', 'Pagi! Sarapan mana?', 'Tidurku nyenyak sekali.'],
    levelUp: ['Naik level! Sekarang level {level}! ✨'],
    called: ['Aku datang!', 'Meong? Kamu panggil?'],
    welcomeShort: ['Halo lagi!', 'Kamu kembali! Meong!'],
    welcomeLong: ['Kamu pergi {time}... aku kangen!', 'Akhirnya kamu datang! Sudah {time} lho.'],
    welcomeHungry: ['Kamu pergi {time}... aku lapar sekali!'],
    firstTime: ['Halo! Aku {name}. Mohon rawat aku ya! 😺', 'Klik kanan aku untuk melihat menu.'],
    scratch: ['Asah kuku dulu~', 'Kres kres kres!'],
    groom: ['Harus tetap rapi.', 'Jilat jilat...'],
    curious: ['Apa itu?', 'Hmm? Ada suara...'],
    platformGone: ['Eh?! Jendelanya hilang! Waaa!', 'Lantainya pergi! Meong!'],
    onWindow: ['Pemandangan dari atas sini bagus~', 'Jendela ini hangat, aku duduk di sini ya.', 'Hup! Aku di atas!'],
    wall: ['Lihat, aku bisa memanjat!', 'Tinggi juga ya...', 'Jangan lihat ke bawah, jangan lihat ke bawah...'],
    taskbarBed: ['Taskbar ini kasur favoritku~', 'Tidur di sini ah, hangat...'],
    chatHello: ['Mau ngobrol? Ketik saja, aku dengarkan! 😺', 'Meong? Ada apa?'],
    chatNoKey: ['Aku belum bisa ngobrol... atur API key dulu ya (jendela pengaturan sudah kubuka).'],
    otherScreen: ['Ada apa di layar sebelah ya?', 'Aku mau jalan-jalan ke layar lain!', 'Jelajah dulu ah...'],
    arrive: ['Halo, layar baru!', 'Wah, tempat baru! 🐾', 'Aku pindah ke sini ya.'],
    eatTreat: ['Nyam! {food} memang enak sekali! 😻', 'Wah, {food}! Terima kasih! ❤', 'Hari ini spesial, ada {food}!'],
    noCoins: ['Koinnya belum cukup... butuh {price} koin. Ajak aku main dulu ya!', 'Meong... koin kita kurang.'],
    newToy: ['Mainan baru: {item}! Ayo main! 🎉', 'Wah, {item}! Aku suka!'],
    newOutfit: ['Bagaimana? {item} cocok untukku? ✨', 'Lihat, aku pakai {item}! 😺'],
    dailyCoins: ['Hadiah harian: +10 koin! 🪙', 'Selamat datang lagi! Ini 10 koin untukmu 🪙'],
    sakit: ['Aku tidak enak badan... 🤒', 'Kepalaku pusing... boleh minta obat?', 'Mrrr... lemas...'],
    kotor: ['Buluku kotor... mandi yuk? 🛁', 'Aku agak bau ya? Hehe...', 'Gatal... aku perlu mandi.'],
    gotSick: ['Uhuk... sepertinya aku sakit. 🤒 Beri obat atau bawa ke dokter hewan ya.', 'Aku demam... tolong rawat aku 🥺'],
    gotWell: ['Aku sudah sembuh! Terima kasih! 😺', 'Badanku segar lagi! ✨'],
    tooSick: ['Aku sedang sakit, belum kuat main... 🤒', 'Nanti saja mainnya, aku lemas...'],
    bathStart: ['Mandi?! Meooong... baiklah... 😾', 'Air! Dingin! Cepat ya...'],
    bathSoap: ['Sabun wangi! Ini enak juga ternyata 🫧', 'Busa-busa! Wanginya enak~ 🫧'],
    bathDone: ['Bersih dan wangi! ✨', 'Buluku mengkilap sekarang! 😺'],
    medicine: ['Pahit... tapi aku sudah merasa lebih baik! 💊', 'Terima kasih obatnya! 💊'],
    medicineMore: ['Sudah lebih baik, tapi masih agak lemas...', 'Pahit... semoga cepat sembuh.'],
    notSick: ['Aku sehat kok, tidak perlu obat! 😸', 'Aku tidak sakit, simpan saja obatnya.'],
    vetGo: ['Aku ke dokter hewan dulu ya... 🩺', 'Berangkat ke dokter... jangan ditinggal ya!'],
    vetBack: ['Aku pulang! Sudah diperiksa dan sehat lagi! 🩺✨', 'Dokternya baik! Aku sehat sekarang!'],
    vetFree: ['Dokternya baik hati, aku diobati gratis! 🩺💕', 'Koin kita kurang, tapi dokter tetap mengobatiku gratis!'],
    fetchBack: ['Nih bolanya! Lempar lagi!', 'Dapat! Ayo lempar lagi!', 'Aku ambilkan! Lagi, lagi!'],
    wheel: ['Wiii! Lari di roda!', 'Olahraga dulu ah!', 'Larii... larii...'],
    greetFriend: ['Halo, {name}! 👋', 'Hai {name}, main yuk!', '{name}! Apa kabar?'],
    greetBack: ['Hai juga! 😺', 'Meong! Halo!', 'Eh, ada teman!'],
    chaseFriend: ['Awas kutangkap, {name}! 😼', 'Kejar {name}!', 'Siap-siap, {name}!'],
    groomFriend: ['Sini, kurapikan bulumu, {name}.', 'Jilat-jilat... biar rapi 💕'],
    napFriend: ['Tidur bareng yuk, {name}... 💤', 'Hangat kalau berdua... 😴'],
    adopted: ['Halo! Aku {name}, kucing baru di sini! 🐾', 'Namaku {name}. Senang bertemu kalian! 😺'],
    renamed: ['Namaku sekarang {name}! Bagus juga 😸', 'Panggil aku {name} ya!'],
    chatThinking: ['Hmm...', 'Meong... sebentar...', '...'],
    newColor: ['Wah, buluku jadi {color}! Cocok tidak?', 'Gaya baru, bulu {color}! ✨'],
    birthday: ['Hari ini aku genap {age}! 🎂', 'Yeay, umurku sudah {age}! Terima kasih sudah merawatku 🎉'],
    birthdayYear: ['Selamat ulang tahun untukku! Aku genap {age}! 🎂🎉', '{name} genap {age} hari ini! Terima kasih sudah bersamaku 🎂'],
    grewTeen: ['Lihat! Aku sudah bukan anak kucing lagi, aku tumbuh besar! 🐱', 'Aku sudah 1 bulan, badanku makin besar!'],
    grewAdult: ['Aku sekarang kucing dewasa! 😼', 'Sudah setahun... aku jadi kucing dewasa!'],
  };

  function fill(text, vars) {
    return text.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ''));
  }

  // Hewan lain memakai kalimat yang sama, dengan suara & kata yang disesuaikan, plus kalimat khasnya sendiri.
  let species = 'kucing';
  const VOICE = {
    anjing: [[/Meong/g, 'Guk'], [/meong/g, 'guk'], [/Purr+/g, 'Hehe'], [/purr+/g, 'hehe'], [/Kucing/g, 'Anjing'], [/kucing/g, 'anjing'], [/[😺😼😸🐱]/gu, '🐶'], [/🐟/gu, '🦴']],
    hamster: [[/Meong/g, 'Cit'], [/meong/g, 'cit'], [/Purr+/g, 'Ciit'], [/purr+/g, 'ciit'], [/Kucing/g, 'Hamster'], [/kucing/g, 'hamster'], [/[😺😼😸🐱]/gu, '🐹'], [/🐟/gu, '🌻']],
  };
  const EXTRA = {
    anjing: {
      biasa: ['Guk guk! Ayo jalan-jalan!', 'Ekorku tidak bisa berhenti bergoyang!', 'Aku jaga desktopmu, tenang saja! 🐶', 'Lempar bolanya, nanti kuambilkan!'],
      pet: ['Ekorku goyang terus! 🐶', 'Guk! Lagi, lagi!'],
      playStart: ['Lempar! Lempar! Aku ambilkan!', 'Guk guk! Bola!'],
      lapar: ['Guk... mau tulang dong 🦴'],
    },
    hamster: {
      biasa: ['Cit cit! Pipiku penuh biji~', 'Aku mau lari di roda!', 'Kecil-kecil begini aku kuat lho! 🐹', 'Ada biji bunga matahari? 🌻'],
      pet: ['Ciit~ hangat... 🐹', 'Hihi, geli!'],
      full: ['Pipiku sudah penuh, sisanya kusimpan nanti!'],
      lapar: ['Cit... mau biji bunga matahari 🌻'],
    },
  };
  function setSpecies(sp) { species = VOICE[sp] ? sp : 'kucing'; }
  function voice(text) {
    for (const [re, to] of VOICE[species] || []) text = text.replace(re, to);
    return text;
  }
  function pick(key, vars) {
    const extra = (EXTRA[species] && EXTRA[species][key]) || [];
    const arr = (LINES[key] || LINES.biasa).concat(extra);
    return voice(fill(arr[Math.floor(Math.random() * arr.length)], vars));
  }

  function formatDuration(minutes) {
    if (minutes < 60) return `${Math.round(minutes)} menit`;
    const h = minutes / 60;
    if (h < 24) return `${Math.round(h)} jam`;
    return `${Math.round(h / 24)} hari`;
  }

  const api = { LINES, EXTRA, pick, voice, setSpecies, formatDuration };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PetDialog = api;
})(typeof window !== 'undefined' ? window : globalThis);
