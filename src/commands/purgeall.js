// File: TELE/src/commands/purgeall.js

const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'purgeall',
  description: 'Mencoba membersihkan hingga 100 pesan terakhir di grup.',
  async execute(bot, msg) {
    const userId = msg.from.id.toString();
    const chatId = msg.chat.id;

    // 1. Cek jika ini adalah chat pribadi
    if (msg.chat.type === 'private') {
      return bot.sendMessage(chatId, '⛔️ Perintah ini hanya dapat digunakan di dalam grup.');
    }

    // 2. Cek otorisasi pengguna (Owner atau Admin Bot)
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      // Hapus pesan perintah dari non-admin untuk menjaga kebersihan chat
      bot.deleteMessage(chatId, msg.message_id).catch(e => {});
      return; // Hentikan secara diam-diam
    }

    // 3. Cek apakah bot adalah admin dengan izin menghapus pesan
    try {
      const botMember = await bot.getChatMember(chatId, bot.botId);
      if (botMember.status !== 'administrator' || !botMember.can_delete_messages) {
        return bot.sendMessage(chatId, '⚠️ Saya tidak bisa menghapus pesan. Jadikan saya admin dengan izin "Hapus Pesan" terlebih dahulu.');
      }
    } catch (error) {
      logger.error('PurgeAllCommand', `Gagal mengecek status admin bot: ${error}`);
      return bot.sendMessage(chatId, 'Terjadi kesalahan saat verifikasi izin bot.');
    }

    // 4. Kumpulkan ID pesan untuk dihapus (hingga 100 pesan terakhir, termasuk perintah ini)
    const endMessageId = msg.message_id;
    const startMessageId = endMessageId - 99; 

    const messageIdsToDelete = [];
    for (let i = startMessageId; i <= endMessageId; i++) {
      messageIdsToDelete.push(i);
    }
    
    try {
      // JALUR CEPAT: Coba hapus semua pesan secara massal.
      await bot.deleteMessages(chatId, messageIdsToDelete);
      
      const confirmationMsg = await bot.sendMessage(chatId, `✅ Berhasil membersihkan ${messageIdsToDelete.length} pesan terakhir.`);
      setTimeout(() => {
        bot.deleteMessage(chatId, confirmationMsg.message_id).catch(e => {});
      }, 5000);

    } catch (error) {
      // JALUR FALLBACK: Jika bulk delete gagal, hapus satu per satu.
      // Ini akan melewati pesan yang tidak bisa dihapus (misalnya > 48 jam).
      logger.warn('PurgeAllCommand', `Bulk delete gagal, beralih ke mode fallback: ${error.message}`);
      
      let deletedCount = 0;
      for (const messageId of messageIdsToDelete) {
        try {
          await bot.deleteMessage(chatId, messageId);
          deletedCount++;
        } catch (e) {
          // Abaikan error untuk pesan individual (kemungkinan sudah tua atau tidak bisa dihapus)
        }
      }

      if (deletedCount > 0) {
        const confirmationMsg = await bot.sendMessage(chatId, `✅ Berhasil membersihkan ${deletedCount} pesan yang valid.`);
        setTimeout(() => {
          bot.deleteMessage(chatId, confirmationMsg.message_id).catch(e => {});
        }, 5000);
      } else {
        logger.error('PurgeAllCommand', `Gagal menghapus pesan satu pun via fallback.`);
      }
    }
  },
}; 