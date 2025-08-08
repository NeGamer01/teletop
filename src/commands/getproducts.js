// File: TELE/src/commands/getproducts.js

const settings = require('../settings');
const { fetchProducts } = require('../utils/digiflazz');

module.exports = {
  name: 'getproducts',
  description: 'Mengambil dan menyimpan daftar produk terbaru dari Digiflazz (Hanya Owner).',
  aliases: ['getprod', 'getdigi'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   */
  async execute(bot, msg) {
    const chatId = msg.chat.id;
    const fromId = msg.from.id.toString();

    // Cek apakah pengguna adalah owner
    if (fromId !== settings.ownerId.toString()) {
      return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner Bot.');
    }
    
    // Kirim pesan tunggu
    const waitingMsg = await bot.sendMessage(chatId, '⏳ Sedang mengambil daftar produk dari Digiflazz, harap tunggu...');

    const result = await fetchProducts();
    
    let replyText = '';
    if (result.success) {
      replyText = `✅ Berhasil! *${result.count}* produk telah diambil dan disimpan.`;
    } else {
      replyText = `❌ Gagal mengambil produk.\n\nPesan: ${result.message}`;
    }

    // Edit pesan tunggu dengan hasil akhir
    bot.editMessageText(replyText, {
      chat_id: chatId,
      message_id: waitingMsg.message_id,
      parse_mode: 'Markdown'
    });
  },
}; 