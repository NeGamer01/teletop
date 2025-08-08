// File: TELE/src/commands/ownermenu.js
const settings = require('../settings');
const database = require('../utils/database');
const logger = require('../utils/logger');

module.exports = {
  name: 'ownermenu',
  description: 'Menampilkan menu khusus untuk owner dan admin bot.',
  aliases: ['adminmenu'],
  
  async execute(bot, msg, args, user) {
    const chatId = msg.chat.id;
    const fromUser = user || msg.from;
    const userId = fromUser.id.toString();

    // Cek apakah pengguna adalah owner atau admin
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      logger.warn('Auth', `Pengguna ${fromUser.first_name} (${userId}) mencoba mengakses menu owner.`);
      // Jangan kirim pesan error jika ini dari tombol keyboard, cukup abaikan.
      // Kirim pesan hanya jika command diketik manual.
      if (msg.text && msg.text.startsWith('/')) {
        return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner dan Admin Bot.');
      }
      return;
    }

    const ownerMenuText = `👑 *Owner & Admin Menu*\n\nAnda sekarang berada di mode admin. Gunakan papan ketik di bawah untuk mengakses perintah administratif.`

    // Definisikan layout keyboard untuk menu owner
    const keyboard = [
        ['🔄 Refresh Produk', 'ℹ️ Info Bot Lengkap'],
        ['➕ Tambah Admin', '➖ Hapus Admin'],
        ['Daftar Pengguna 👥', '🔍 Cek Pengguna'],
        ['➕ Tambah Saldo', '➖ Kurangi Saldo'],
        ['📢 Broadcast', '📊 Rekap Transaksi'],
        ['🗂️ Export Transaksi'],
        ['🏛️ Menu Grup'],
        ['⬅️ Kembali ke Menu Utama']
    ];
    
    // Hapus pesan inline keyboard sebelumnya jika ada
    if (msg.message_id && msg.data) {
        try {
            await bot.deleteMessage(chatId, msg.message_id);
        } catch(e) { /* Abaikan error */ }
    }


    bot.sendMessage(chatId, ownerMenuText, {
        parse_mode: 'Markdown',
        reply_markup: {
            keyboard: keyboard,
            resize_keyboard: true,
            one_time_keyboard: false
        }
    });

    // Handler untuk tombol export transaksi
    if (msg.text && msg.text.toLowerCase().includes('export transaksi')) {
        const exportTransaksi = require('./exporttransaksi');
        return exportTransaksi(msg, null, bot);
    }
  },
}; 