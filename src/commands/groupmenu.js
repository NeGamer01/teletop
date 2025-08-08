// File: TELE/src/commands/groupmenu.js

const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'groupmenu',
  description: 'Menampilkan menu manajemen grup (khusus admin/owner).',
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

    // Ambil pengaturan grup saat ini
    const groupSettings = await database.getGroupSettings(chatId.toString());
    const welcomeStatus = groupSettings.welcomeMessageEnabled ? '✅ Aktif' : '❌ Nonaktif';

    const menuText = `*🏛️ Menu Manajemen Grup*\n\n` +
      `Grup: *${msg.chat.title}*\n` +
      `ID Grup: \`${chatId}\`\n\n` +
      `Silakan pilih opsi di bawah ini:`;

    const keyboard = [
      [
        { text: `Pesan Selamat Datang: ${welcomeStatus}`, callback_data: `toggle_welcome_${chatId}` }
      ],
      [
        { text: '✍️ Ubah Teks Welcome', callback_data: `set_welcome_text_${chatId}` }
      ],
      [
        { text: 'Tutup Menu', callback_data: 'close_list' }
      ]
    ];

    bot.sendMessage(chatId, menuText, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: keyboard
      }
    });
  },
}; 