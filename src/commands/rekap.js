// File: TELE/src/commands/rekap.js

const database = require('../utils/database');
const settings = require('../settings');
const { toRupiah } = require('../utils/format');

module.exports = {
  name: 'rekap',
  description: 'Menampilkan rekapitulasi transaksi (khusus admin/owner).',
  async execute(bot, msg) {
    const userId = msg.from.id.toString();
    const chatId = msg.chat.id;

    // Cek otorisasi
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
      return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk admin dan owner.');
    }

    try {
      const waitingMsg = await bot.sendMessage(chatId, '⏳ Sedang menghitung rekapitulasi, harap tunggu...');
      const recap = await database.getTransactionRecap();

      const formatSection = (title, data) => {
        return `*📊 ${title}*\n` +
               `   - Transaksi Sukses: ${data.count} kali\n` +
               `   - Total Penjualan: ${toRupiah(data.totalAmount)}\n` +
               `   - Total Keuntungan: *${toRupiah(data.totalProfit)}*\n`;
      };

      const responseText = 
        `*📈 REKAPITULASI TRANSAKSI BOT*\n\n` +
        `------------------------------------\n` +
        `${formatSection('Hari Ini', recap.today)}\n` +
        `${formatSection('Minggu Ini', recap.thisWeek)}\n` +
        `${formatSection('Bulan Ini', recap.thisMonth)}\n` +
        `${formatSection('Bulan Lalu', recap.lastMonth)}\n` +
        `------------------------------------\n` +
        `_Data diperbarui secara real-time._`;

      await bot.editMessageText(responseText, {
        chat_id: chatId,
        message_id: waitingMsg.message_id,
        parse_mode: 'Markdown',
      });

    } catch (error) {
      logger.error('RekapCommand', `Gagal mengambil rekap: ${error}`);
      bot.sendMessage(chatId, 'Maaf, terjadi kesalahan saat mencoba mengambil data rekapitulasi.');
    }
  },
}; 