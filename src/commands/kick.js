// File: TELE/src/commands/kick.js

const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'kick',
  description: 'Mengeluarkan anggota dari grup (balas pesan target).',
  async execute(bot, msg) {
    const userId = msg.from.id.toString();
    const chatId = msg.chat.id;

    // Cek jika ini adalah chat pribadi
    if (msg.chat.type === 'private') {
      return bot.sendMessage(chatId, 'Perintah ini hanya dapat digunakan di dalam grup.');
    }

    // Cek otorisasi
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      return bot.sendMessage(chatId, '⛔️ Anda tidak memiliki izin untuk menggunakan perintah ini.');
    }
    
    // Cek apakah bot adalah admin di grup ini
    try {
        const chatMember = await bot.getChatMember(chatId, bot.botId);
        if (chatMember.status !== 'administrator' || !chatMember.can_restrict_members) {
            return bot.sendMessage(chatId, '⚠️ Saya tidak bisa mengeluarkan anggota karena saya bukan admin atau tidak memiliki izin.');
        }
    } catch (error) {
        logger.error('KickCommand', `Gagal mengecek status admin bot: ${error}`);
        return bot.sendMessage(chatId, 'Terjadi kesalahan saat verifikasi izin.');
    }

    // Cek apakah pesan ini adalah balasan
    if (!msg.reply_to_message) {
      return bot.sendMessage(chatId, 'Untuk menggunakan perintah ini, balas pesan dari pengguna yang ingin Anda keluarkan.');
    }

    const targetUser = msg.reply_to_message.from;
    const targetId = targetUser.id.toString();

    // Jangan biarkan admin mengeluarkan owner atau admin lain
    const targetIsOwner = settings.ownerId.includes(targetId);
    const targetIsAdmin = admins.includes(targetId);
    if (targetIsOwner || targetIsAdmin) {
        return bot.sendMessage(chatId, '❌ Anda tidak dapat mengeluarkan Owner atau Admin lain.');
    }
    
    try {
      await bot.kickChatMember(chatId, targetId);
      // Unban user immediately so they can rejoin later if invited
      await bot.unbanChatMember(chatId, targetId);
      logger.info('GroupManage', `User ${targetId} dikeluarkan dari grup ${chatId} oleh ${userId}.`);
      await bot.sendMessage(chatId, `✅ Pengguna @${targetUser.username || targetUser.first_name} telah berhasil dikeluarkan dari grup.`);
    } catch (error) {
      logger.error('KickCommand', `Gagal mengeluarkan anggota: ${error.response.body.description}`);
      bot.sendMessage(chatId, `❌ Gagal mengeluarkan anggota: ${error.response.body.description}`);
    }
  },
}; 