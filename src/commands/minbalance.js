// File: TELE/src/commands/minbalance.js
const { userState } = require('../stateManager');
const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'minbalance',
  description: 'Mempersiapkan pengurangan saldo untuk pengguna.',
  aliases: ['minsaldo', 'reducebalance'],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from;
    const chatId = msg.chat.id;
    const userId = fromUser.id.toString();

    // Cek otorisasi
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      logger.warn('Auth', `Pengguna ${fromUser.first_name} (${userId}) mencoba mengakses minbalance.`);
      if (msg.text && msg.text.startsWith('/')) {
        return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner dan Admin Bot.');
      }
      return;
    }

    // Set state untuk user yang menjalankan perintah
    userState.set(userId, { action: 'awaiting_user_for_minbalance' });
    
    const instructionText = '➖ *Kurangi Saldo*\n\nSilakan identifikasi pengguna yang akan dikurangi saldonya (teruskan pesan, balas pesan, kirim @username, atau ID).';
    bot.sendMessage(chatId, instructionText, { parse_mode: 'Markdown' });
  },
}; 