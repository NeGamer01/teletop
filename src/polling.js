// File: TELE/src/polling.js

const database = require('./utils/database');
const { notifyOwner } = require('./utils/notifier');
const { toRupiah } = require('./utils/format');
const { checkPaymentStatus } = require('./utils/semarzonePay');
const { processTransaction } = require('./utils/digiflazz');
const { getProductsFromCache } = require('./utils/digiflazz');
const logger = require('./utils/logger');


/**
 * Memulai polling untuk memeriksa status pembayaran SemarzonePay untuk DEPOSIT.
 * @param {import('node-telegram-bot-api')} bot
 * @param {string} chatId
 * @param {string} userId
 * @param {object} paymentData
 */
function startPaymentPolling(bot, chatId, userId, paymentData) {
  const { trx_id, total_bayar } = paymentData;
  const pollInterval = 10000; // 10 detik
  const maxDuration = 5 * 60 * 1000; // 5 menit
  let isPaid = false;
  const startTime = Date.now();

  const intervalId = setInterval(async () => {
    if (isPaid || Date.now() - startTime > maxDuration) {
      clearInterval(intervalId);
      if (!isPaid) {
        logger.warn('SemarzonePayPoll', `Polling dihentikan untuk TrxID ${trx_id}, pembayaran tidak terdeteksi (Timeout).`);
        bot.sendMessage(chatId, `⚠️ Waktu pembayaran untuk deposit Anda telah habis. Silakan buat permintaan baru jika ingin melanjutkan.`);
      }
      return;
    }

    const result = await checkPaymentStatus(trx_id);

    if (result.status === 'PAID') {
      isPaid = true;
      clearInterval(intervalId);
      
      const userToUpdate = { id: userId };
      const currentBalance = await database.getBalance(userToUpdate);
      const newBalance = currentBalance + total_bayar;
      await database.updateBalance(userToUpdate, newBalance);
      
      logger.success('SemarzonePayPoll', `Pembayaran SUKSES untuk TrxID ${trx_id}. Saldo ditambahkan ke user ${userId}.`);
      
      const user = await database.getUser(userToUpdate);
      const notifText = `✅ *Deposit Berhasil!*\n\n` +
                      `Sejumlah *${toRupiah(total_bayar)}* telah berhasil ditambahkan ke saldo Anda.\n` +
                      `Saldo Anda sekarang: *${toRupiah(user.balance)}*`;
                      
      bot.sendMessage(chatId, notifText, { parse_mode: 'Markdown' });
      
      const ownerNotifDeposit = `🔔 *Notifikasi Deposit Sukses*\n\n` +
                              `*Pengguna:* @${user.username || user.id}\n` +
                              `*Jumlah:* ${toRupiah(total_bayar)}\n` +
                              `*Saldo Baru:* ${toRupiah(user.balance)}`;
      notifyOwner(bot, ownerNotifDeposit);

    } else if (result.status === 'FAILED') {
      isPaid = true;
      clearInterval(intervalId);
      logger.error('SemarzonePayPoll', `Pembayaran GAGAL untuk TrxID ${trx_id}. Status: ${result.status}`);
      bot.sendMessage(chatId, `❌ Pembayaran untuk deposit Anda gagal atau dibatalkan.`);
    }
  }, pollInterval);
}

/**
 * Memulai polling untuk memeriksa status pembayaran SemarzonePay untuk PEMBELIAN PRODUK.
 * @param {import('node-telegram-bot-api')} bot
 * @param {string} chatId
 * @param {string} userId
 * @param {object} paymentData
 * @param {object} purchaseDetails
 */
function startPurchasePolling(bot, chatId, userId, paymentData, purchaseDetails) {
  const { trx_id, total_bayar } = paymentData;
  const { sku, targetId, productName } = purchaseDetails;
  const pollInterval = 10000;
  const maxDuration = 5 * 60 * 1000;
  let isPaid = false;
  const startTime = Date.now();

  const intervalId = setInterval(async () => {
    if (isPaid || Date.now() - startTime > maxDuration) {
      clearInterval(intervalId);
      if (!isPaid) {
        logger.warn('SemarzonePurchasePoll', `Polling pembelian dihentikan untuk TrxID ${trx_id}, pembayaran tidak terdeteksi (Timeout).`);
        bot.sendMessage(chatId, `⚠️ Waktu pembayaran untuk pembelian *${productName}* telah habis. Silakan buat permintaan baru jika ingin melanjutkan.`);
      }
      return;
    }

    const result = await checkPaymentStatus(trx_id);

    if (result.status === 'PAID') {
      isPaid = true;
      clearInterval(intervalId);
      
      logger.success('SemarzonePurchasePoll', `Pembayaran SUKSES untuk TrxID ${trx_id}. Memproses pembelian produk...`);
      await bot.sendMessage(chatId, `✅ Pembayaran diterima! Memproses pembelian *${productName}*...`);

      const ownerNotifQris = `🔔 *Notifikasi Pembayaran QRIS Diterima*\n\n` +
                             `*Pengguna:* @${(await database.getUser({id: userId}))?.username || userId}\n` +
                             `*Produk:* ${productName}\n` +
                             `*Jumlah:* ${toRupiah(total_bayar)}\n` +
                             `*Ref ID Tokopay:* \`${trx_id}\`\n\n`+
                             `Memulai proses pembelian ke provider...`;
      notifyOwner(bot, ownerNotifQris);

      const userToUpdate = { id: userId };
      const transactionResult = await processTransaction(sku, targetId);
      
      let finalText = '';
      if (transactionResult.success) {
        const products = await getProductsFromCache();
        const selectedProduct = products.find(p => p.buyer_sku_code === sku);
        const costPrice = selectedProduct ? selectedProduct.price : 0;
        const profit = total_bayar - costPrice;

        await database.addTransaction(userToUpdate, {
          date: new Date().toISOString(),
          product: productName,
          price: total_bayar,
          profit: profit,
          status: 'Berhasil',
          method: 'QRIS',
          sn: transactionResult.sn,
          ref_id: transactionResult.ref_id,
        });

        finalText = 
          `✅ *Pembelian Berhasil!*\n\n` +
          `📦 *Produk:* ${productName}\n` +
          `👤 *Tujuan:* \`${targetId}\`\n` +
          `SN: \`${transactionResult.sn}\`\n\n` +
          `Terima kasih telah bertransaksi!`;
        logger.success('Transaction', `Transaksi QRIS SUKSES untuk user ${userId}, SKU: ${sku}, RefID: ${trx_id}`);
        
        const digiflazzBalance = await require('./utils/digiflazz').checkBalance();
        const balanceText = digiflazzBalance !== null ? `Sisa Saldo Digiflazz: *${toRupiah(digiflazzBalance)}*` : 'Gagal cek saldo Digiflazz';

        const ownerNotifQrisSuccess = `🔔 *Notifikasi Transaksi Sukses (QRIS)*\n\n` +
                                     `*Pengguna:* @${(await database.getUser(userToUpdate))?.username || userId}\n` +
                                     `*Produk:* ${productName}\n` +
                                     `*Harga Jual:* ${toRupiah(total_bayar)}\n` +
                                     `*Keuntungan:* ${toRupiah(profit)}\n` +
                                     `*SN:* \`${transactionResult.sn}\`\n\n` +
                                     `${balanceText}`;
        notifyOwner(bot, ownerNotifQrisSuccess);
        
      } else {
        await database.addTransaction(userToUpdate, {
          date: new Date().toISOString(),
          product: productName,
          price: total_bayar,
          status: 'Gagal (Produk)',
          method: 'QRIS',
          sn: 'N/A',
          ref_id: transactionResult.ref_id,
        });

        finalText = 
          `❌ *Pembelian Gagal Diproses*\n\n` +
          `Pesan: ${transactionResult.message}\n\n` +
          `Pembayaran Anda sebesar *${toRupiah(total_bayar)}* telah kami terima. Mohon segera hubungi admin dengan menyertakan ID Transaksi: \`${trx_id}\` untuk tindak lanjut.`;
        logger.error('Transaction', `Transaksi QRIS GAGAL dikirim ke Digiflazz untuk user ${userId}, SKU: ${sku} MESKIPUN SUDAH BAYAR. TrxID: ${trx_id}`);

        const ownerNotifCritical = `🚨 *Notifikasi Transaksi Kritis GAGAL (QRIS)* 🚨\n\n` +
                                   `Pembayaran dari pengguna berhasil, namun pengiriman produk ke provider GAGAL. *DIPERLUKAN TINDAKAN MANUAL!* \n\n` +
                                   `*Pengguna:* @${(await database.getUser({id: userId}))?.username || userId}\n` +
                                   `*Produk:* ${productName}\n` +
                                   `*Tujuan:* \`${targetId}\`\n` +
                                   `*Harga Bayar:* ${toRupiah(total_bayar)}\n` +
                                   `*Alasan Gagal:* ${transactionResult.message}\n` +
                                   `*ID Pembayaran Semarzone:* \`${trx_id}\``;
        notifyOwner(bot, ownerNotifCritical);
      }
      await bot.sendMessage(chatId, finalText, { parse_mode: 'Markdown' });

    } else if (result.status === 'FAILED') {
      isPaid = true;
      clearInterval(intervalId);
      logger.error('SemarzonePurchasePoll', `Pembayaran GAGAL atau DIBATALKAN untuk TrxID ${trx_id}.`);
      await bot.sendMessage(chatId, `❌ Pembayaran untuk pembelian *${productName}* gagal atau dibatalkan.`);
    }
  }, pollInterval);
}


module.exports = { startPaymentPolling, startPurchasePolling }; 