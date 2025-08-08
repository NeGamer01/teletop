// File: TELE/src/commands/voucher.js

module.exports = {
  name: 'voucher',
  description: 'Menampilkan menu untuk kategori voucher.',
  aliases: ['vouchers'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  execute(bot, msg) {
    const chatId = msg.chat.id;

    const menuText = 
      `🎟️ *Menu Voucher* 🎟️\n\n` +
      `Halo, *${msg.from.first_name}*!\n` +
      `Silakan pilih jenis voucher yang Anda inginkan.`;

    // Definisikan tombol-tombol kategori voucher
    const keyboardButtons = [
      [
        { text: '⚡️ Aktivasi Voucher', callback_data: 'category_aktivasi_voucher' },
        { text: '📦 Aktivasi Perdana', callback_data: 'category_aktivasi_perdana' }
      ],
      [
        { text: '🕹️ Voucher Game & Lainnya', callback_data: 'category_voucher' }
      ],
      [
        { text: '⬅️ Kembali ke Menu Utama', callback_data: 'run_command_menu' }
      ]
    ];

    const options = {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: keyboardButtons
      }
    };

    bot.sendMessage(chatId, menuText, options);
  },
}; 