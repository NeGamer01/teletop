// File: TELE/src/commands/deposit.js

const { userState } = require('../stateManager'); // Impor dari file baru

module.exports = {
  name: 'deposit',
  description: 'Memulai proses deposit untuk menambah saldo.',
  aliases: ['depo', 'topup'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  execute(bot, msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    // Set state pengguna ke 'awaiting_deposit_amount'
    userState.set(userId, {
      action: 'awaiting_deposit_amount',
    });

    const replyText = 
      `💰 *Deposit Saldo*\n\n` +
      `Silakan masukkan jumlah saldo yang ingin Anda depositkan.\n\n` +
      `Contoh: \`10000\` (untuk Rp 10.000)\n\n` +
      `Ketik \`/batal\` untuk membatalkan.`;

    bot.sendMessage(chatId, replyText, { parse_mode: 'Markdown' });
  },
}; 