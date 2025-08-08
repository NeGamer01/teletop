// File: TELE/src/handlers/stateHandler.js

const database = require('../utils/database');
const settings = require('../settings');
const logger = require('../utils/logger');
const { toRupiah } = require('../utils/format');
const { userState } = require('../stateManager');
const { createPayment } = require('../utils/semarzonePay');
const qrcode = require('qrcode');
const { startPaymentPolling, startPurchasePolling } = require('../polling');


async function handleState(bot, msg) {
    const user = msg.from;
    const userId = user.id.toString();
    const chatId = msg.chat.id;
    const state = userState.get(userId);

    if (!state) return false; // Tidak ada state, tidak ada yang ditangani

    // --- ALUR ADMIN: MANAJEMEN SALDO ---

    // Langkah 1: Admin telah memilih pengguna untuk diubah saldonya
    if (state && (state.action === 'awaiting_user_for_addbalance' || state.action === 'awaiting_user_for_minbalance')) {
      let targetUser = null;

      // Coba cari pengguna berdasarkan berbagai metode input
      if (msg.forward_from) {
        targetUser = await database.getUserById(msg.forward_from.id.toString());
      } else if (msg.reply_to_message) {
        targetUser = await database.getUserById(msg.reply_to_message.from.id.toString());
      } else {
        const input = msg.text.trim();
        if (input.startsWith('@')) {
          targetUser = await database.findUserByUsername(input.substring(1));
        } else if (/^\d+$/.test(input)) {
          targetUser = await database.getUserById(input);
        } else {
          bot.sendMessage(chatId, 'Format tidak dikenal. Mohon kirim @username, ID, teruskan pesan dari target, atau balas pesan target.');
          return true; // State ditangani
        }
      }

      // **PERBAIKAN KUNCI**: Cek apakah pengguna ditemukan SEBELUM melanjutkan
      if (!targetUser) {
        bot.sendMessage(chatId, '❌ Pengguna tidak ditemukan di database. Pastikan pengguna tersebut pernah berinteraksi dengan bot sebelumnya. Proses dibatalkan.');
        userState.delete(userId);
        return true; // State ditangani
      }
      
      // Update state dengan info pengguna target
      state.targetUserId = targetUser.userId;
      state.targetUsername = targetUser.username;
      state.action = state.action.replace('awaiting_user_for_', 'awaiting_amount_for_'); // Ganti state
      
      const actionText = state.action.includes('addbalance') ? 'ditambahkan' : 'dikurangi';
      const instructionText = 
        `Pengguna ditemukan: *@${targetUser.username || targetUser.userId}*\n` +
        `Saldo saat ini: *${toRupiah(targetUser.balance)}*\n\n` +
        `Sekarang, kirim jumlah saldo yang ingin Anda *${actionText}*. Contoh: \`5000\``;
      
      bot.sendMessage(chatId, instructionText, { parse_mode: 'Markdown' });
      return true; // State ditangani
    }

    // Langkah 2: Admin telah mengirimkan jumlah saldo
    if (state && (state.action === 'awaiting_amount_for_addbalance' || state.action === 'awaiting_amount_for_minbalance')) {
      const amount = parseInt(msg.text.trim(), 10);

      if (isNaN(amount) || amount <= 0) {
        bot.sendMessage(chatId, '❌ Jumlah tidak valid. Harap masukkan angka positif saja.');
        return true; // State ditangani
      }
      
      const targetUser = await database.getUserById(state.targetUserId);

      // **PERBAIKAN KEDUA**: Pengecekan jika targetUser tiba-tiba null (kasus sangat jarang)
      if (!targetUser) {
          bot.sendMessage(chatId, '❌ Terjadi kesalahan: Data pengguna target hilang di tengah proses. Proses dibatalkan.');
          userState.delete(userId);
          return true; // State ditangani
      }

      const isAdding = state.action.includes('addbalance');
      const newBalance = isAdding ? targetUser.balance + amount : targetUser.balance - amount;

      if (!isAdding && newBalance < 0) {
        bot.sendMessage(chatId, `❌ Gagal: Saldo pengguna tidak akan cukup. Saldo saat ini ${toRupiah(targetUser.balance)}, akan dikurangi ${toRupiah(amount)}.`);
        userState.delete(userId);
        return true; // State ditangani
      }

      await database.updateBalance({ id: state.targetUserId }, newBalance);
      
      const actionText = isAdding ? 'ditambahkan' : 'dikurangi';
      const finalText = 
        `✅ *Sukses!*\n\n` +
        `Saldo sebesar *${toRupiah(amount)}* telah *${actionText}* dari/ke pengguna *@${targetUser.username}*.\n\n` +
        `Saldo lama: ${toRupiah(targetUser.balance)}\n` +
        `Saldo baru: *${toRupiah(newBalance)}*`;
      
      bot.sendMessage(chatId, finalText, { parse_mode: 'Markdown' });

      // Notifikasi ke pengguna yang saldonya diubah
      try {
        const userNotifText = 
          `🔔 *Notifikasi Saldo*\n\n` +
          `Admin telah *${actionText}* saldo Anda sebesar *${toRupiah(amount)}*.\n` +
          `Saldo baru Anda adalah *${toRupiah(newBalance)}*.`;
        await bot.sendMessage(state.targetUserId, userNotifText, { parse_mode: 'Markdown' });
      } catch (e) {
        logger.warn('BalanceNotif', `Gagal mengirim notifikasi perubahan saldo ke user ${state.targetUserId}. Mungkin bot diblokir.`);
      }

      userState.delete(userId);
      return true; // State ditangani
    }

    // Langkah 3: Admin sedang menunggu input untuk lookup pengguna
    if (state && state.action === 'awaiting_user_for_lookup') {
      let targetUser;
      
      if (msg.forward_from) {
        targetUser = await database.getUserById(msg.forward_from.id.toString());
      } else if (msg.reply_to_message) {
        targetUser = await database.getUserById(msg.reply_to_message.from.id.toString());
      } else {
        const input = msg.text.trim();
        if (input.startsWith('@')) {
          targetUser = await database.findUserByUsername(input.substring(1));
        } else if (/^\d+$/.test(input)) {
          targetUser = await database.getUserById(input);
        } else {
          bot.sendMessage(chatId, 'Format tidak dikenal. Mohon kirim @username, ID, atau teruskan pesan.');
          return true; // State ditangani
        }
      }

      if (!targetUser) {
        bot.sendMessage(chatId, '❌ Pengguna tidak ditemukan di database.');
        userState.delete(userId);
        return true; // State ditangani
      }

      let responseText = `*🔍 Detail Pengguna*\n\n` +
        `*ID:* \`${targetUser.userId}\`\n` +
        `*Username:* @${targetUser.username || 'Tidak ada'}\n` +
        `*Saldo:* ${toRupiah(targetUser.balance)}\n\n` +
        `*📜 Riwayat Transaksi Terakhir:*\n`;
      
      const transactions = targetUser.transactions || [];
      if (transactions.length > 0) {
        // Ambil 10 transaksi terakhir untuk ditampilkan
        const recentTransactions = transactions.slice(-10).reverse();
        recentTransactions.forEach(tx => {
          const txDate = new Date(tx.date).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
          const statusIcon = tx.status === 'Berhasil' ? '✅' : '❌';
          responseText += `------------------------------------\n` +
            `${statusIcon} *${tx.product}*\n` +
            `   - *Tanggal:* ${txDate}\n` +
            `   - *Harga:* ${toRupiah(tx.price)}\n` +
            `   - *Metode:* ${tx.method}\n` +
            `   - *SN:* \`${tx.sn || 'N/A'}\`\n`;
        });
      } else {
        responseText += "Tidak ada riwayat transaksi.";
      }

      bot.sendMessage(chatId, responseText, { parse_mode: 'Markdown' });
      userState.delete(userId);
      return true; // State ditangani
    }

    // Langkah 4: Admin sedang menunggu untuk mengirim pesan broadcast
    if (state && state.action === 'awaiting_broadcast_message') {
      const messageToBroadcast = msg.text;
      
      // Update state untuk konfirmasi
      state.action = 'awaiting_broadcast_confirmation';
      state.type = 'text'; // Tipe pesan adalah teks
      state.message = messageToBroadcast;

      const confirmationText = "Berikut adalah pratinjau pesan Anda:\n\n" +
        "------------------------------------\n" +
        `${messageToBroadcast}\n` +
        "------------------------------------\n\n" +
        "Apakah Anda yakin ingin mengirim pesan ini ke semua pengguna?";

      bot.sendMessage(chatId, confirmationText, {
        reply_markup: {
          inline_keyboard: [
            [{ text: '✅ Ya, Kirim Sekarang', callback_data: 'confirm_broadcast' }],
            [{ text: '❌ Tidak, Batal', callback_data: 'cancel_broadcast' }]
          ]
        }
      });
      return true; // State ditangani
    }

    // Cek jika owner sedang menunggu untuk menambahkan admin
    if (state && state.action === 'awaiting_add_admin') {
      let targetId;
      let targetInfo = 'Pengguna'; // Default name

      // 1. Cek jika pesan diteruskan (forwarded)
      if (msg.forward_from) {
        targetId = msg.forward_from.id.toString();
        targetInfo = `@${msg.forward_from.username || 'ID: ' + targetId}`;
      } 
      // 2. Cek jika pesan adalah reply (untuk kasus admin membalas pesan user)
      else if (msg.reply_to_message) {
        targetId = msg.reply_to_message.from.id.toString();
        targetInfo = `@${msg.reply_to_message.from.username || 'ID: ' + targetId}`;
      } 
      // 3. Cek jika input adalah username atau ID
      else {
        const input = msg.text.trim();
        if (input.startsWith('@')) {
          const username = input.substring(1);
          const targetUser = await database.findUserByUsername(username);
          if (!targetUser) {
            bot.sendMessage(chatId, `❌ Pengguna dengan username @${username} tidak ditemukan.`);
            userState.delete(userId); // Hapus state
            return true;
          }
          targetId = targetUser.userId;
          targetInfo = `@${username}`;
        } else if (/^\d+$/.test(input)) {
          targetId = input;
          targetInfo = `ID: ${targetId}`;
        } else {
          bot.sendMessage(chatId, 'Format tidak dikenal. Mohon kirim @username, ID, atau teruskan pesan dari pengguna.');
          return true; // Biarkan state tetap aktif untuk coba lagi
        }
      }

      // Lakukan penambahan admin
      const result = await database.addAdmin(targetId);
      bot.sendMessage(chatId, result.success 
        ? `✅ ${targetInfo} berhasil ditambahkan sebagai admin.`
        : `⚠️ Gagal: ${result.message}`
      );
      userState.delete(userId); // Hapus state setelah selesai
      return true;
    }

    // Cek jika owner sedang menunggu untuk menghapus admin
    if (state && state.action === 'awaiting_del_admin') {
      let targetId;
      let targetInfo = 'Pengguna'; // Default name

      if (msg.forward_from) {
        targetId = msg.forward_from.id.toString();
        targetInfo = `@${msg.forward_from.username || 'ID: ' + targetId}`;
      } else if (msg.reply_to_message) {
        targetId = msg.reply_to_message.from.id.toString();
        targetInfo = `@${msg.reply_to_message.from.username || 'ID: ' + targetId}`;
      } else {
        const input = msg.text.trim();
        if (input.startsWith('@')) {
          const username = input.substring(1);
          const targetUser = await database.findUserByUsername(username);
          if (!targetUser) {
            bot.sendMessage(chatId, `❌ Pengguna dengan username @${username} tidak ditemukan.`);
            userState.delete(userId);
            return true;
          }
          targetId = targetUser.userId;
          targetInfo = `@${username}`;
        } else if (/^\d+$/.test(input)) {
          targetId = input;
          targetInfo = `ID: ${targetId}`;
        } else {
          bot.sendMessage(chatId, 'Format tidak dikenal. Mohon kirim @username, ID, atau teruskan pesan dari pengguna.');
          return true;
        }
      }

      const result = await database.removeAdmin(targetId);
      bot.sendMessage(chatId, result.success 
        ? `✅ ${targetInfo} berhasil dihapus dari daftar admin.`
        : `⚠️ Gagal: ${result.message}`
      );
      userState.delete(userId);
      return true;
    }

    // --- ALUR GRUP ---

    if (state.action === 'awaiting_welcome_message') {
        const newWelcomeMessage = msg.text;

        // Validasi sederhana
        if (!newWelcomeMessage || newWelcomeMessage.length < 5) {
            bot.sendMessage(chatId, '❌ Pesan selamat datang terlalu pendek. Coba lagi.');
            return true; // Tetap dalam state
        }
        
        // Pastikan chatId dari state adalah sama dengan chat saat ini untuk keamanan
        if (state.chatId.toString() !== chatId.toString()) {
            userState.delete(userId);
            bot.sendMessage(chatId, 'Terjadi kesalahan validasi grup. Proses dibatalkan.');
            return true;
        }

        await database.updateGroupSettings(state.chatId.toString(), { welcomeMessage: newWelcomeMessage });
        
        userState.delete(userId);
        bot.sendMessage(chatId, '✅ Pesan selamat datang untuk grup ini telah berhasil diperbarui.');
        return true;
    }


    // Cek apakah pengguna sedang dalam alur pemesanan
    if (state && state.action === 'awaiting_target_id') {
      const targetId = msg.text.trim();
      
      // Update state dengan nomor tujuan
      state.targetId = targetId;
      
      const userBalance = await database.getBalance(user);

      // Cek saldo di sini, SETELAH mendapatkan nomor tujuan
      if (userBalance >= state.price) {
        // --- ALUR SALDO CUKUP (LAMA) ---
        state.action = 'awaiting_confirmation';
        
        const confirmationText = 
          `🔔 *Konfirmasi Pesanan*\n\n` +
          `Mohon periksa kembali detail pesanan Anda:\n\n` +
          `👤 *Untuk:* \`${targetId}\`\n` +
          `📦 *Produk:* ${state.productName}\n` +
          `💰 *Harga:* ${toRupiah(state.price)}\n\n` +
          `Apakah Anda yakin ingin melanjutkan? Saldo Anda akan dipotong.`;
        
        const keyboard = [[
          { text: '✅ Ya, Lanjutkan', callback_data: 'confirm_order' },
          { text: '❌ Tidak, Batal', callback_data: 'cancel_order' }
        ]];

        bot.sendMessage(msg.chat.id, confirmationText, {
          parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: keyboard }
        });

      } else {
        // --- ALUR SALDO TIDAK CUKUP (BARU) ---
        state.action = 'awaiting_qris_confirmation';

        const qrisConfirmationText = 
          `⚠️ *Saldo Tidak Cukup*\n\n` +
          `Saldo Anda saat ini: *${toRupiah(userBalance)}*\n` +
          `Harga Produk: *${toRupiah(state.price)}*\n\n` +
          `Lanjutkan pembayaran untuk produk *${state.productName}* ke \`${targetId}\` menggunakan QRIS?`;

        const keyboard = [[
          { text: '✅ Ya, Bayar dengan QRIS', callback_data: 'confirm_qris_purchase' },
          { text: '❌ Tidak, Batal', callback_data: 'cancel_order' }
        ]];

        bot.sendMessage(msg.chat.id, qrisConfirmationText, {
          parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: keyboard }
        });
      }
      return true; // Hentikan eksekusi di sini agar tidak masuk ke blok deposit
    }

    // Cek apakah pengguna sedang dalam alur deposit
    if (state && state.action === 'awaiting_deposit_amount') {
      const amount = parseInt(msg.text.trim(), 10);

      // Validasi input
      if (isNaN(amount) || amount <= 0) {
        bot.sendMessage(msg.chat.id, '❌ Jumlah tidak valid. Harap masukkan angka saja, contoh: `10000`.');
        return true;
      }

      // Hapus state agar tidak bisa di-spam
      userState.delete(userId);
      const waitingMsg = await bot.sendMessage(msg.chat.id, '⏳ Sedang membuat permintaan pembayaran, harap tunggu...');

      // Buat ID Pesanan yang unik untuk deposit
      const orderId = `DEPO-${userId}-${Date.now()}`;
      // Buat pembayaran melalui SemarzonePay
      const payment = await createPayment(amount, orderId);

      if (!payment.success) {
        bot.editMessageText(`❌ Gagal membuat pembayaran: ${payment.message}`, {
          chat_id: msg.chat.id,
          message_id: waitingMsg.message_id,
        });
        return true;
      }

      const paymentData = payment.data;
      
      // Generate QR code dari qr_string
      const qrImage = await qrcode.toBuffer(paymentData.qr_string);

      const caption = 
        `✅ *Pembayaran Berhasil Dibuat*\n\n` +
        `*ID Transaksi:* \`${paymentData.trx_id}\`\n` +
        `*Jumlah Bayar:* \`${toRupiah(paymentData.total_bayar)}\`\n\n` +
        `Silakan scan QRIS di atas untuk menyelesaikan pembayaran. Saldo akan otomatis ditambahkan setelah pembayaran berhasil.\n\n` +
        `*QRIS ini akan kedaluwarsa dalam 5 menit.*`;

      await bot.deleteMessage(msg.chat.id, waitingMsg.message_id);
      await bot.sendPhoto(msg.chat.id, qrImage, { caption: caption, parse_mode: 'Markdown' });
      
      // Mulai polling untuk cek status pembayaran
      startPaymentPolling(bot, msg.chat.id, userId, paymentData);
      return true;
    }
    
    return false; // Tidak ada state yang cocok
}

module.exports = { handleState }; 