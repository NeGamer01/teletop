// File: TELE/src/settings.js

module.exports = {
  // Ganti "YOUR_TELEGRAM_BOT_TOKEN" dengan token yang Anda dapatkan dari BotFather.
  // Ini adalah token rahasia Anda. JANGAN bagikan ini dengan siapa pun.
  botToken: '7780630736:AAF-3HLlVn_Ecn3FCg9XxMFI1Dvwibu74ng',

  // (Opsional) Ganti dengan ID Telegram numerik Anda.
  // Anda bisa mendapatkan ID Anda dengan mengirim pesan ke bot @userinfobot.
  // Ini akan digunakan untuk fitur khusus owner.
  // PASTIKAN NILAI INI BERADA DI DALAM ARRAY, contoh: ['123456789']
  ownerId: ['7717685205'],
  // (Opsional) Username Telegram Anda tanpa tanda '@'.
  // Ini akan ditampilkan saat pengguna menekan tombol "Kontak Owner".
  ownerUsername: 'gudang_gcam',

  // Nama bot Anda, akan digunakan di berbagai pesan.
  botName: 'MyTelegramBot',

  // Pengaturan Database
  // Ubah `useMongodb` menjadi `true` untuk menggunakan MongoDB.
  database: {
    useMongodb: false, // Saklar utama: false = JSON, true = MongoDB
    mongodbUri: 'YOUR_MONGODB_CONNECTION_STRING', // Isi dengan URI koneksi dari MongoDB Atlas
  },

  // Pengaturan untuk API Digiflazz
  digiflazz: {
    // Ganti dengan username Digiflazz Anda
    username: 'wolahoD7l2KW',
    // Ganti dengan Production API Key Anda
    apiKey: 'pastekan-apikey-digikamu-disiniya'
  },

  // Pengaturan keuntungan untuk setiap produk
  // Bot akan memprioritaskan 'percentage' jika diisi (nilai > 0).
  // Jika 'percentage' adalah 0, maka 'fixed' akan digunakan.
  profit: {
    percentage: 10, // Ambil keuntungan 10% dari harga modal
    fixed: 1000,    // Atau ambil keuntungan tetap Rp 1.000
  },

  // Pengaturan untuk API Payment Gateway Semarzone
  semarzonePay: {
    apiUrl: 'https://semarzone.biz.id/api/v1', // URL dasar API Anda
    merchantId: 'MERCHANT_AF04B024B754EB34',   // GANTI DENGAN MERCHANT ID ANDA
    secretKey: 'SECRET_efc3c8afd4c911d2c96a401744d4ef3a', // GANTI DENGAN SECRET KEY ANDA
  },

  // Pengaturan untuk API Tokopay (dinonaktifkan, bisa dihapus)
  /*
  tokopay: {
    merchantId: 'M240502SDAVN775', 
    secretKey: '2abeb896dd2fa988c40f86dd229931052f3ae7e8f22b4cf6bb3f1a2d9da33f96',
  },
  */

  // Pengaturan lain bisa ditambahkan di sini
  // contoh:
  // database: {
  //   host: 'localhost',
  //   user: 'root',
  //   password: '',
  //   name: 'telegram_bot_db'
  // }
}; 