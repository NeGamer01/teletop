// File: TELE/src/commands/broadcast.js
const { userState } = require('../stateManager');
const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'broadcast',
  description: 'Mempersiapkan pengiriman pesan broadcast ke semua pengguna.',
  aliases: ['bc'],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from;
    const chatId = msg.chat.id;
    const userId = fromUser.id.toString();

    // Cek otorisasi
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      logger.warn('Auth', `Pengguna ${fromUser.first_name} (${userId}) mencoba mengakses broadcast.`);
      if (msg.text && msg.text.startsWith('/')) {
        return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner dan Admin Bot.');
      }
      return;
    }

    // Set state untuk user yang menjalankan perintah
    userState.set(userId, { action: 'awaiting_broadcast_message' });
    
    const instructionText = '📢 *Broadcast Pesan*\n\nKirim sekarang pesan yang ingin Anda teruskan ke semua pengguna.\n\nAnda bisa mengirim:\n1. *Teks biasa* (dengan format Markdown).\n2. *Foto dengan caption* (caption juga mendukung Markdown).';
    bot.sendMessage(chatId, instructionText, { parse_mode: 'Markdown' });
  },
}; 