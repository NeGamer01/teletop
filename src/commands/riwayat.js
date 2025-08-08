// File: TELE/src/commands/riwayat.js

const database = require('../utils/database');
const { toRupiah } = require('../utils/format');
const moment = require('moment-timezone');

module.exports = {
  name: 'riwayat',
  description: 'Menampilkan riwayat transaksi terakhir.',
  aliases: ['history', 'transaksi'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   * @param {string[]} args
   * @param {import('node-telegram-bot-api').User} user
   */
  async execute(bot, msg, args, user) {
    const chatId = msg.chat.id;

    const transactions = await database.getTransactions(user);

    if (transactions.length === 0) {
      bot.sendMessage(chatId, 'Anda belum memiliki riwayat transaksi.');
      return;
    }

    // Ambil 5 transaksi terakhir dan balik urutannya (terbaru di atas)
    const recentTransactions = transactions.slice(-5).reverse();

    let historyText = `📜 *5 Transaksi Terakhir Anda*\n\n`;

    recentTransactions.forEach(tx => {
      const date = moment(tx.date).tz('Asia/Jakarta').format('DD MMM YYYY, HH:mm');
      const statusIcon = tx.status === 'Berhasil' ? '✅' : '❌';
      
      historyText += `------------------------------------\n`;
      historyText += `*Produk:* ${tx.product}\n`;
      historyText += `*Tanggal:* ${date}\n`;
      historyText += `*Harga:* ${toRupiah(tx.price)}\n`;
      historyText += `*Metode:* ${tx.method}\n`;
      historyText += `*Status:* ${statusIcon} ${tx.status}\n`;
      if (tx.sn && tx.sn !== 'N/A') {
        historyText += `*SN:* \`${tx.sn}\`\n`;
      }
    });

    bot.sendMessage(chatId, historyText, { parse_mode: 'Markdown' });
  },
}; 