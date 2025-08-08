// File: TELE/src/commands/deladmin.js
const { userState } = require('../stateManager');
const settings = require('../settings');
const database = require('../utils/database');

module.exports = {
  name: 'deladmin',
  description: 'Mempersiapkan penghapusan admin.',
  aliases: [],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from;
    const chatId = msg.chat.id;
    const userId = fromUser.id.toString();

    // Hanya owner yang bisa menghapus admin
    if (!settings.ownerId.includes(userId)) {
      if (msg.text && msg.text.startsWith('/')) { // Hanya balas jika dari command manual
        return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner Utama Bot.');
      }
      return;
    }

    // Set state untuk user yang menjalankan perintah
    userState.set(userId, { action: 'awaiting_del_admin' });
    
    const instructionText = 'Silakan teruskan pesan dari admin yang ingin dihapus, kirim username (@username), atau kirim ID Telegram mereka.';
    bot.sendMessage(chatId, instructionText);
  },
}; 