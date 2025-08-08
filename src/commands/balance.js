// File: TELE/src/commands/balance.js

const { getDatabase } = require('../utils/database');
const { toRupiah } = require('../utils/format'); // Impor dari format.js

module.exports = {
  name: 'balance',
  description: 'Memeriksa saldo Anda saat ini.',
  aliases: ['bal', 'saldo'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  execute(bot, msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();
    const db = getDatabase();

    // Cek apakah pengguna sudah ada di database, jika tidak, inisialisasi
    if (!db.users[userId]) {
      db.users[userId] = {
        balance: 0,
        // Properti lain bisa ditambahkan di sini nanti (misal: joinDate)
      };
    }

    // Ambil saldo pengguna, default ke 0 jika tidak ada
    const userBalance = db.users[userId].balance || 0;

    const replyText = 
      ` Halo, *${msg.from.first_name}*!\n\n` +
      `Saldo Anda saat ini adalah:\n` +
      `*${toRupiah(userBalance)}*`;

    bot.sendMessage(chatId, replyText, { parse_mode: 'Markdown' });
  },
}; 