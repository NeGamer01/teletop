// File: TELE/src/commands/setbalance.js

const settings = require('../settings');
const { getDatabase } = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'setbalance',
  description: 'Mengatur saldo pengguna tertentu (Hanya Owner).',
  aliases: ['setbal'],
  
  /**
   * @param {import('node-telegram-bot-api')} bot
   * @param {import('node-telegram-bot-api').Message} msg
   * @param {string[]} args
   */
  execute(bot, msg, args) {
    const chatId = msg.chat.id;
    const fromId = msg.from.id; // ID dari Telegram (number)

    // 1. Cek apakah pengguna adalah owner (dengan konversi ke string agar aman)
    if (fromId.toString() !== settings.ownerId.toString()) {
      return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner Bot.');
    }

    // 2. Cek format argumen
    // Contoh: /setbalance [userId] [jumlah]
    if (args.length !== 2) {
      return bot.sendMessage(chatId, 'Format salah. Gunakan: `/setbalance <userId> <jumlah>`', { parse_mode: 'Markdown' });
    }

    const targetId = args[0];
    const amount = parseInt(args[1], 10);

    // 3. Validasi argumen
    if (isNaN(amount)) {
      return bot.sendMessage(chatId, 'Jumlah saldo harus berupa angka.');
    }

    // 4. Update database
    const db = getDatabase();
    
    // Inisialisasi data pengguna jika belum ada
    if (!db.users[targetId]) {
      db.users[targetId] = {};
    }
    
    db.users[targetId].balance = amount;

    logger.info('SetBalance', `Saldo untuk ${targetId} berhasil diatur menjadi ${amount} oleh Owner.`);
    
    // 5. Kirim pesan konfirmasi
    bot.sendMessage(chatId, `✅ Saldo untuk pengguna dengan ID \`${targetId}\` berhasil diatur menjadi *${amount}*.`, { parse_mode: 'Markdown' });
  },
}; 