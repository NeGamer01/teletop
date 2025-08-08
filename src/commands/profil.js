// File: TELE/src/commands/profil.js

const database = require('../utils/database');
const { toRupiah } = require('../utils/format');

module.exports = {
  name: 'profil',
  description: 'Menampilkan informasi profil pengguna.',
  aliases: ['profile', 'me'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   * @param {string[]} args
   * @param {import('node-telegram-bot-api').User} user
   */
  async execute(bot, msg, args, user) {
    const chatId = msg.chat.id;
    const userId = user.id.toString();

    const balance = await database.getBalance(user);
    
    // Username bisa jadi tidak ada, jadi berikan fallback
    const username = user.username ? `@${user.username}` : 'Tidak diatur';

    const profileText = 
      `👤 *Profil Anda*\n\n` +
      `*ID Pengguna:* \`${userId}\`\n` +
      `*Username:* ${username}\n` +
      `*Saldo Akun:* *${toRupiah(balance)}*\n`;

    const keyboard = [[
      { text: 'Deposit 💵', callback_data: 'run_command_deposit' }
    ]];

    bot.sendMessage(chatId, profileText, { 
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: keyboard
      }
    });
  },
};