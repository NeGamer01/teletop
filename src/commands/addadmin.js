// File: TELE/src/commands/addadmin.js
const { userState } = require('../stateManager');
const settings = require('../settings');
const database = require('../utils/database');

module.exports = {
  name: 'addadmin',
  description: 'Mempersiapkan penambahan admin baru.',
  aliases: [],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from;
    const chatId = msg.chat.id;
    const userId = fromUser.id.toString();

    // Hanya owner yang bisa menambah admin
    if (!settings.ownerId.includes(userId)) {
      if (msg.text && msg.text.startsWith('/')) { // Hanya balas jika dari command manual
        return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner Utama Bot.');
      }
      return;
    }

    // Set state untuk user yang menjalankan perintah
    userState.set(userId, { action: 'awaiting_add_admin' });
    
    const instructionText = 'Silakan teruskan pesan dari pengguna yang ingin dijadikan admin, kirim username (@username), atau kirim ID Telegram mereka.';
    bot.sendMessage(chatId, instructionText);
  },
}; 