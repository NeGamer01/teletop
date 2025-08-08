// File: TELE/src/commands/lookup.js
const { userState } = require('../stateManager');
const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'lookup',
  description: 'Mempersiapkan pencarian detail pengguna.',
  aliases: ['cekuser'],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from;
    const chatId = msg.chat.id;
    const userId = fromUser.id.toString();

    // Cek otorisasi
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      logger.warn('Auth', `Pengguna ${fromUser.first_name} (${userId}) mencoba mengakses lookup.`);
      if (msg.text && msg.text.startsWith('/')) {
        return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner dan Admin Bot.');
      }
      return;
    }

    // Set state untuk user yang menjalankan perintah
    userState.set(userId, { action: 'awaiting_user_for_lookup' });
    
    const instructionText = '🔍 *Cek Detail Pengguna*\n\nSilakan identifikasi pengguna yang ingin Anda lihat detailnya (teruskan pesan, balas pesan, kirim @username, atau ID).';
    bot.sendMessage(chatId, instructionText, { parse_mode: 'Markdown' });
  },
}; 