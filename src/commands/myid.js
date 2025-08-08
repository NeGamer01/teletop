// File: TELE/src/commands/myid.js

module.exports = {
  name: 'myid',
  description: 'Menampilkan ID pengguna Telegram Anda yang unik dan permanen.',
  aliases: ['id'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  execute(bot, msg) {
    const chatId = msg.chat.id;
    const userId = msg.from.id;

    const replyText = 
      `👋 Halo, ${msg.from.first_name}!\n\n` +
      `ID Pengguna permanen Anda adalah:\n` +
      `\`${userId}\`\n\n` +
      `Gunakan ID ini di file \`settings.js\` untuk verifikasi owner.`;

    // Kirim pesan balasan tanpa me-reply pesan yang sudah dihapus
    bot.sendMessage(chatId, replyText, { 
      parse_mode: 'Markdown'
    });
  },
}; 