// File: TELE/src/commands/produk.js

const settings = require('../settings');

module.exports = {
  name: 'produk',
  description: 'Menampilkan menu utama untuk kategori produk.',
  aliases: ['products'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  execute(bot, msg) {
    const chatId = msg.chat.id;

    const menuText = 
      `🛍️ *Menu Produk* 🛍️\n\n` +
      `Halo, *${msg.from.first_name}*!\n` +
      `Silakan pilih kategori produk yang Anda inginkan dari tombol di bawah ini.`;

    // Definisikan tombol-tombol kategori
    const keyboardButtons = [
      [ // Baris pertama
        { text: '🎮 Topup Game', callback_data: 'category_game' },
        { text: '📱 Pulsa', callback_data: 'category_pulsa' },
        
      ],
      [ // Baris kedua
        { text: '🌐 Paket Data', callback_data: 'category_data' },
        { text: '💳 E-Wallet', callback_data: 'category_ewallet' },
      ],
      [ // Baris ketiga
        { text: '💡 Token PLN', callback_data: 'category_pln' },
        { text: '🎟️ Menu Voucher', callback_data: 'run_command_voucher'}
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