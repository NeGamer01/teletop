// File: TELE/src/commands/purge.js

const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'purge',
  description: 'Membersihkan pesan di grup dari pesan yang dibalas hingga perintah ini.',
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
      return bot.sendMessage(chatId, '⛔️ Anda tidak memiliki izin untuk menggunakan perintah ini.');
    }

    // 3. Cek apakah bot adalah admin dengan izin menghapus pesan
    try {
      const botMember = await bot.getChatMember(chatId, bot.botId);
      if (botMember.status !== 'administrator' || !botMember.can_delete_messages) {
        return bot.sendMessage(chatId, '⚠️ Saya tidak bisa menghapus pesan. Jadikan saya admin dengan izin "Hapus Pesan" terlebih dahulu.');
      }
    } catch (error) {
      logger.error('PurgeCommand', `Gagal mengecek status admin bot: ${error}`);
      return bot.sendMessage(chatId, 'Terjadi kesalahan saat verifikasi izin bot.');
    }

    // 4. Cek apakah perintah ini adalah balasan (reply) ke pesan lain
    if (!msg.reply_to_message) {
      return bot.sendMessage(chatId, '❓ Cara penggunaan: Balas (reply) pesan pertama yang ingin Anda hapus, lalu ketik `/purge`.');
    }

    const startMessageId = msg.reply_to_message.message_id;
    const endMessageId = msg.message_id;

    // Kumpulkan semua ID pesan yang akan dihapus
    const messageIdsToDelete = [];
    for (let i = startMessageId; i <= endMessageId; i++) {
      messageIdsToDelete.push(i);
    }

    // Telegram hanya memperbolehkan menghapus maksimal 100 pesan sekaligus.
    if (messageIdsToDelete.length > 100) {
        return bot.sendMessage(chatId, '❌ Gagal. Anda tidak dapat menghapus lebih dari 100 pesan sekaligus.');
    }
    if (messageIdsToDelete.length <= 1) { // Hanya pesan /purge itu sendiri
        await bot.deleteMessage(chatId, msg.message_id); // Hapus perintahnya saja
        return;
    }

    try {
      // Hapus pesan secara massal
      await bot.deleteMessages(chatId, messageIdsToDelete);
      
      // Kirim pesan konfirmasi sementara
      const confirmationMsg = await bot.sendMessage(chatId, `✅ Berhasil menghapus ${messageIdsToDelete.length} pesan.`);
      
      // Hapus pesan konfirmasi setelah beberapa detik
      setTimeout(() => {
        bot.deleteMessage(chatId, confirmationMsg.message_id).catch(e => {}); // Abaikan jika gagal
      }, 5000); // Hapus setelah 5 detik

    } catch (error) {
      logger.error('PurgeCommand', `Gagal menghapus pesan: ${error.response?.body?.description || error.message}`);
      bot.sendMessage(chatId, `❌ Gagal menghapus pesan: ${error.response?.body?.description || 'Terjadi kesalahan'}. Ingat, saya hanya bisa menghapus pesan dalam 48 jam terakhir.`);
    }
  },
}; 