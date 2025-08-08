// File: TELE/src/commands/cekstatus.js
const database = require('../utils/database');
const { checkTransactionStatus } = require('../utils/digiflazz');
const logger = require('../utils/logger');
const { toRupiah } = require('../utils/format');

module.exports = {
  name: 'cekstatus',
  description: 'Mengecek status transaksi terakhir yang tertunda atau gagal.',
  aliases: ['status'],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from;
    const chatId = msg.chat.id;

    const waitingMsg = await bot.sendMessage(chatId, '🔍 Mencari transaksi terakhir Anda dan memeriksa statusnya, harap tunggu...');

    const transactions = await database.getTransactions(fromUser);
    
    // Cari transaksi terakhir yang statusnya bukan 'Berhasil'
    const lastPendingOrFailedTx = [...transactions].reverse().find(
        tx => tx.status !== 'Berhasil' && tx.ref_id
    );

    if (!lastPendingOrFailedTx) {
        await bot.editMessageText('✅ Tidak ada transaksi yang perlu diperiksa. Semua transaksi terakhir Anda sudah berhasil.', {
            chat_id: chatId,
            message_id: waitingMsg.message_id,
        });
        return;
    }

    logger.info('CekStatus', `User ${fromUser.id} checking status for ref_id: ${lastPendingOrFailedTx.ref_id}`);
    
    // Panggil fungsi baru kita di digiflazz.js
    const result = await checkTransactionStatus(lastPendingOrFailedTx.ref_id);

    // Perbarui database jika ada perubahan status
    if (result && result.status === 'Sukses' && lastPendingOrFailedTx.status !== 'Berhasil') {
        const updatedTx = {
            status: 'Berhasil',
            sn: result.sn || lastPendingOrFailedTx.sn,
        };
        await database.updateTransaction(fromUser, lastPendingOrFailedTx.ref_id, updatedTx);
    }

    const txDate = new Date(lastPendingOrFailedTx.date).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
    const statusIcon = result.status === 'Sukses' ? '✅' : (result.status === 'Pending' ? '⏳' : '❌');

    const resultText = 
      `*Status Transaksi Terakhir*\n\n` +
      `📦 *Produk:* ${lastPendingOrFailedTx.product}\n` +
      `🗓️ *Tanggal:* ${txDate}\n` +
      `💰 *Harga:* ${toRupiah(lastPendingOrFailedTx.price)}\n` +
      `🆔 *Ref ID:* \`${lastPendingOrFailedTx.ref_id}\`\n\n` +
      `*Status Saat Ini:* ${statusIcon} *${result.status}*\n` +
      `*Pesan:* ${result.message}`;
      
    await bot.editMessageText(resultText, {
      chat_id: chatId,
      message_id: waitingMsg.message_id,
      parse_mode: 'Markdown'
    });
  },
}; 