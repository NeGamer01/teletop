// File: TELE/src/commands/ping.js

module.exports = {
  // Nama perintah (harus dalam huruf kecil)
  name: 'ping',
  
  // Deskripsi singkat tentang apa yang dilakukan perintah ini
  description: 'Membalas dengan Pong! untuk menguji apakah bot responsif.',
  
  // Alias atau nama lain untuk perintah ini (opsional)
  aliases: ['p', 'test'],

  // Fungsi utama yang akan dijalankan saat perintah dipanggil
  execute(bot, msg, args) {
    const chatId = msg.chat.id;
    
    // Kirim pesan balasan
    bot.sendMessage(chatId, 'Pong! 🏓');
  },
}; 