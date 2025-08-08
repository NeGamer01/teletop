// File: TELE/src/commands/batal.js

const { userState } = require('../stateManager');

module.exports = {
  name: 'batal',
  description: 'Membatalkan proses yang sedang berjalan (misal: deposit).',
  aliases: ['cancel'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  execute(bot, msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();

    if (userState.has(userId)) {
      userState.delete(userId);
      bot.sendMessage(chatId, '✅ Proses telah dibatalkan.');
    } else {
      bot.sendMessage(chatId, 'Tidak ada proses yang sedang berjalan untuk dibatalkan.');
    }
  },
}; 