// File: TELE/src/handlers/callbackQueryHandler.js

const database = require('../utils/database');
const settings = require('../settings');
const logger = require('../utils/logger');
const { getProductsFromCache, processTransaction, checkBalance } = require('../utils/digiflazz');
const { toRupiah } = require('../utils/format');
const { userState } = require('../stateManager');
const { createPayment, checkPaymentStatus } = require('../utils/semarzonePay');
const qrcode = require('qrcode');
const { notifyOwner } = require('../utils/notifier');
const { categories } = require('../config'); // Impor kategori

async function handleCallbackQuery(bot, callbackQuery) {
    const msg = callbackQuery.message;
    // Jika pesan tidak ada (misalnya, callback terlalu lama), abaikan.
    if (!msg) {
        return bot.answerCallbackQuery(callbackQuery.id, { text: 'Pesan ini sudah tidak aktif.' });
    }
    const data = callbackQuery.data;
    const chatId = msg.chat.id;
    const user = callbackQuery.from; // Dapatkan objek user dari callback
    const userId = user.id.toString();

    await database.ensureUser(user); // Pastikan user ada & username terupdate

    // Log setiap callback untuk debugging
    //logger.info('CallbackQuery', `callback: '${data}' user: ${userId} chat: ${chatId}`);

    // Handler untuk tombol "Tutup" atau sejenisnya
    if (data === 'close_list') {
        try {
            await bot.deleteMessage(chatId, msg.message_id);
            bot.answerCallbackQuery(callbackQuery.id);
        } catch (error) {
            //logger.warn('CallbackQuery', `Gagal menghapus pesan: ${error.message}`);
            bot.answerCallbackQuery(callbackQuery.id, { text: 'Tidak ada yang bisa ditutup.' });
        }
        return;
    }
    
    // Handler untuk mengubah teks welcome
    if (data.startsWith('set_welcome_text_')) {
        const targetChatId = data.replace('set_welcome_text_', '');

        userState.set(userId, {
            action: 'awaiting_welcome_message',
            chatId: targetChatId, // Simpan ID grup yang akan diubah
        });

        const instructionText = 
            `✍️ *Silakan kirim pesan selamat datang yang baru untuk grup ini.*\n\n` +
            `Anda dapat menggunakan placeholder berikut:\n` +
            `- \`{username}\`: Akan diganti dengan @username pengguna baru.\n` +
            `- \`{groupname}\`: Akan diganti dengan nama grup ini.\n\n` +
            `Contoh: \`Halo {username}, selamat bergabung di {groupname}! Jangan lupa baca aturan ya.\`\n\n` +
            `Kirim /batal untuk membatalkan.`;
        
        // Hapus menu sebelumnya dan kirim instruksi baru
        try {
            await bot.editMessageText(instructionText, {
                chat_id: chatId,
                message_id: msg.message_id,
                parse_mode: 'Markdown',
                reply_markup: {} // Hapus keyboard
            });
        } catch (e) {
            // Jika gagal edit, kirim sebagai pesan baru
            bot.sendMessage(chatId, instructionText, { parse_mode: 'Markdown' });
        }

        bot.answerCallbackQuery(callbackQuery.id);
        return;
    }

    // Cek jika ini adalah aksi untuk grup dan delegasikan
    if (data.startsWith('toggle_welcome_')) {
        return handleWelcomeToggle(bot, callbackQuery);
    }

    const state = userState.get(userId);

    // Handler untuk konfirmasi broadcast
    if (data === 'confirm_broadcast') {
        if (!state || state.action !== 'awaiting_broadcast_confirmation') {
            return bot.answerCallbackQuery(callbackQuery.id, { text: 'Sesi broadcast tidak valid.', show_alert: true });
        }
        
        const broadcastData = { ...state }; // Salin state
        userState.delete(userId); // Hapus state segera
        bot.answerCallbackQuery(callbackQuery.id, { text: 'Mengirim broadcast...' });

        // Hapus keyboard dari pesan konfirmasi & kirim pesan status
        try {
            await bot.editMessageReplyMarkup({}, { chat_id: chatId, message_id: msg.message_id });
        } catch (e) { /* Abaikan jika gagal */ }
        await bot.sendMessage(chatId, '✅ Siap! Memulai pengiriman pesan broadcast...');


        const allUsers = await database.getAllUsers();
        let successCount = 0;
        let failCount = 0;

        for (const targetUser of allUsers) {
            try {
                if (broadcastData.type === 'photo') {
                    await bot.sendPhoto(targetUser.userId, broadcastData.photoId, { caption: broadcastData.message, parse_mode: 'Markdown' });
                } else {
                    await bot.sendMessage(targetUser.userId, broadcastData.message, { parse_mode: 'Markdown' });
                }
                successCount++;
                // Beri jeda untuk menghindari rate limit Telegram
                await new Promise(resolve => setTimeout(resolve, 300)); // Jeda 300ms
            } catch (error) {
                failCount++;
                logger.warn('Broadcast', `Gagal mengirim ke user ${targetUser.userId}: ${error.response?.body?.description || error.message}`);
            }
        }
        
        bot.sendMessage(chatId, `📢 *Broadcast Selesai*\n\nBerhasil terkirim: ${successCount}\nGagal terkirim: ${failCount}`, { parse_mode: 'Markdown' });
        return;
    }

    if (data === 'cancel_broadcast') {
        userState.delete(userId);
        bot.answerCallbackQuery(callbackQuery.id);
        await bot.editMessageText('Broadcast dibatalkan.', {
            chat_id: chatId,
            message_id: msg.message_id,
            reply_markup: null
        });
        return;
    }


    // Handler untuk paginasi listuser
    if (data.startsWith('listuser_page_')) {
      const page = parseInt(data.replace('listuser_page_', ''), 10);
      const { buildUserListPage } = require('../commands/listuser');

      // Cek otorisasi lagi untuk keamanan
      const admins = await database.getAdmins();
      const isOwner = settings.ownerId.includes(userId);
      const isAdmin = admins.includes(userId);
      if (!isOwner && !isAdmin) {
          return bot.answerCallbackQuery(callbackQuery.id, { text: '⛔️ Anda tidak memiliki izin.', show_alert: true });
      }

      const allUsers = await database.getAllUsers();
      const { text, keyboard } = buildUserListPage(allUsers, page);

      try {
        await bot.editMessageText(text, {
          chat_id: chatId,
          message_id: msg.message_id,
          parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: keyboard }
        });
      } catch (e) {
        // Abaikan error jika konten tidak berubah
      }
      bot.answerCallbackQuery(callbackQuery.id);
      return;
    }

    // Acknowledge the query immediately for long-running tasks, or at the end for short ones.
    // We will call it within each block instead of once at the end.

    // Cek jika data callback adalah untuk menjalankan perintah
    if (data.startsWith('run_command_')) {
      const commandName = data.replace('run_command_', '');
      const command = require('./commandHandler').commands.get(commandName);

      if (command) {
        try {
          // Hapus pesan menu sebelumnya jika ada
          if (msg) {
            bot.deleteMessage(chatId, msg.message_id).catch(e => logger.warn('Callback', 'Gagal menghapus pesan, mungkin sudah dihapus.'));
          }
          const pseudoMsg = { ...msg, from: user };
          command.execute(bot, pseudoMsg, [], user); // Teruskan objek 'user'
          logger.command(command.name, user.first_name, 'Callback');
        } catch (error) {
          logger.error('CallbackQuery', `Error saat menjalankan perintah '${command.name}':\n${error}`);
          bot.sendMessage(chatId, 'Maaf, terjadi kesalahan saat memproses pilihan Anda.');
        }
      }
      bot.answerCallbackQuery(callbackQuery.id);
    }

    // Cek jika data callback adalah untuk memilih kategori
    if (data.startsWith('category_')) {
      const categoryName = data.replace('category_', '');
      const products = await getProductsFromCache();

      const selectedCategory = categories[categoryName];
      if (!selectedCategory) {
        return bot.answerCallbackQuery(callbackQuery.id, { text: '❗️ Kategori tidak valid.', show_alert: true });
      }

      const targetCategoryApiName = selectedCategory.apiName;
      let productsInCategory = [];

      // Terapkan filter berlapis yang sangat spesifik untuk kategori 'Pulsa'
      if (categoryName === 'pulsa') {
        productsInCategory = products.filter(p => 
          p.category === targetCategoryApiName &&
          !p.product_name.toUpperCase().includes('VOUCHER') &&
          !p.product_name.toUpperCase().includes('AKTIVASI')
        );
      } else {
        // Untuk kategori lain, gunakan filter standar berdasarkan kategori
        productsInCategory = products.filter(p => p.category === targetCategoryApiName);
      }
      
      const brands = [...new Set(productsInCategory.map(p => p.brand))].sort();

      if (brands.length === 0) {
        const newText = `Maaf, tidak ada produk yang ditemukan untuk kategori *${selectedCategory.menuTitle}*.`;
        return bot.editMessageText(newText, {
          chat_id: chatId, message_id: msg.message_id, parse_mode: 'Markdown',
          reply_markup: { inline_keyboard: [[{ text: '⬅️ Kembali', callback_data: 'run_command_produk' }]] }
        });
      }

      // Bangun tombol-tombol brand
      const brandButtons = brands.map(brand => ({
        text: brand,
        callback_data: `brand:${categoryName}:${brand.replace(/ /g, '_')}` // Format baru: brand:kategori:nama_brand
      }));

      const keyboard = [];
      for (let i = 0; i < brandButtons.length; i += 2) {
          keyboard.push(brandButtons.slice(i, i + 2));
      }
      keyboard.push([{ text: '⬅️ Kembali ke Kategori', callback_data: 'run_command_produk' }]);

      const newText = `Anda memilih kategori *${selectedCategory.menuTitle}*.\n\nSilakan pilih salah satu brand di bawah ini:`;
      
      bot.editMessageText(newText, {
        chat_id: chatId, message_id: msg.message_id, parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: keyboard }
      });
      bot.answerCallbackQuery(callbackQuery.id);
    }

    // Cek jika data callback adalah untuk memilih brand
    if (data.startsWith('brand:')) {
      // Format baru: brand:kategori:nama_brand
      const parts = data.split(':');
      const categoryName = parts[1];
      const brandNameWithUnderscores = parts[2];
      const brandName = brandNameWithUnderscores.replace(/_/g, ' '); // Kembalikan spasi pada nama brand

      const products = await getProductsFromCache();
      const selectedCategory = categories[categoryName];
      const targetCategoryApiName = selectedCategory.apiName;
      let productsOfBrand = [];

      // Hapus log diagnostik yang sudah tidak diperlukan
      // Terapkan kembali filter yang sama persis di sini untuk konsistensi
      if (categoryName === 'pulsa') {
        productsOfBrand = products.filter(p => 
          p.brand === brandName &&
          p.category === targetCategoryApiName &&
          !p.product_name.toUpperCase().includes('VOUCHER') &&
          !p.product_name.toUpperCase().includes('AKTIVASI')
        ).sort((a, b) => a.price - b.price);
      } else {
        // Filter standar untuk brand di kategori lain
        productsOfBrand = products
          .filter(p => p.brand === brandName && p.category === targetCategoryApiName)
          .sort((a, b) => a.price - b.price);
      }

      if (productsOfBrand.length === 0) {
        return bot.answerCallbackQuery(callbackQuery.id, { text: '❗️ Tidak ada produk ditemukan untuk brand ini.', show_alert: true });
      }

      // Hitung harga jual dan buat tombol produk
      const productButtons = productsOfBrand.map(product => {
        let finalPrice = 0;
        if (settings.profit.percentage > 0) {
          finalPrice = Math.ceil((product.price * (1 + settings.profit.percentage / 100)) / 100) * 100; // Pembulatan ke atas
        } else {
          finalPrice = product.price + settings.profit.fixed;
        }
        
        // Cek apakah produk aktif. Asumsi `seller_product_status` adalah boolean.
        const isActive = product.seller_product_status === true;
        const productNameWithStatus = `${!isActive ? '❌ ' : ''}${product.product_name}`;

        return {
          text: `${productNameWithStatus} (${toRupiah(finalPrice)})`,
          // Jika tidak aktif, callback_data diubah agar bisa ditangani secara khusus
          callback_data: isActive ? `product_${product.buyer_sku_code}` : 'product_inactive'
        };
      });

      const keyboard = [];
      for (let i = 0; i < productButtons.length; i += 1) { // 1 tombol per baris agar rapi
        keyboard.push([productButtons[i]]);
      }
      keyboard.push([{ text: '⬅️ Kembali ke Brand', callback_data: `category_${categoryName}` }]);

      const newText = `Anda memilih brand *${brandName}*.\n\nSilakan pilih produk yang diinginkan:`;
      
      bot.editMessageText(newText, {
        chat_id: chatId,
        message_id: msg.message_id,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: keyboard
        }
      });
      bot.answerCallbackQuery(callbackQuery.id);
    }

    // Menangani klik pada produk yang tidak aktif
    if (data === 'product_inactive') {
      return bot.answerCallbackQuery(callbackQuery.id, {
        text: 'Maaf, produk ini sedang tidak aktif dan tidak dapat dibeli.',
        show_alert: true,
      });
    }

    // Cek jika data callback adalah untuk memilih produk
    if (data.startsWith('product_')) {
      const sku = data.replace('product_', '');
      const products = await getProductsFromCache();
      const selectedProduct = products.find(p => p.buyer_sku_code === sku);

      if (!selectedProduct) {
        return bot.answerCallbackQuery(callbackQuery.id, { text: '❗️ Produk tidak ditemukan atau sudah tidak valid.', show_alert: true });
      }
      
      const userBalance = await database.getBalance(user);

      // Hitung harga jual final
      let finalPrice = 0;
      if (settings.profit.percentage > 0) {
        finalPrice = Math.ceil((selectedProduct.price * (1 + settings.profit.percentage / 100)) / 100) * 100;
      } else {
        finalPrice = selectedProduct.price + settings.profit.fixed;
      }

      // HAPUS pengecekan saldo di sini, kita pindahkan nanti
      // if (userBalance < finalPrice) { ... }

      // Simpan state pengguna, SELALU lanjutkan untuk meminta nomor tujuan
      userState.set(callbackQuery.from.id.toString(), {
        action: 'awaiting_target_id',
        sku: sku,
        productName: selectedProduct.product_name,
        price: finalPrice,
      });

      // Tentukan teks instruksi berdasarkan brand produk
      let instructionText = `➡️ Silakan kirim *Nomor Tujuan* Anda (misal: User ID, Nomor HP).`;
      const brand = selectedProduct.brand.toLowerCase();

      if (brand.includes('mobile legends')) {
        instructionText = `➡️ Silakan kirim *ID(ZONE)* Anda.\nContoh: \`12345678(9101)\` (tanpa spasi).`;
      } else if (brand.includes('genshin impact')) {
        instructionText = `➡️ Silakan kirim *UID(SERVER)* Anda.\nServer yang tersedia: America, Europe, Asia, TW/HK/MO.\nContoh: \`800000000(Asia)\` (tanpa spasi).`;
      }

      const newText = 
        `Anda telah memilih:\n` +
        `*${selectedProduct.product_name}*\n\n` +
        `Harga: *${toRupiah(finalPrice)}*\n` +
        `Saldo Anda: ${toRupiah(userBalance)}\n\n` +
        `${instructionText}`;

      bot.editMessageText(newText, {
        chat_id: chatId,
        message_id: msg.message_id,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '❌ Batalkan', callback_data: 'cancel_order' }]]
        }
      });
      bot.answerCallbackQuery(callbackQuery.id);
    }

    if (data === 'confirm_qris_purchase') {
      const state = userState.get(userId);
      if (!state || (state.action !== 'awaiting_qris_confirmation' && state.action !== 'awaiting_target_id')) {
        return bot.answerCallbackQuery(callbackQuery.id, { text: '❗️ Sesi pembayaran tidak valid atau sudah kedaluwarsa.', show_alert: true });
      }

      // Acknowledge the click
      bot.answerCallbackQuery(callbackQuery.id);
      
      // Hapus state agar tidak bisa di-spam
      userState.delete(userId);

      const waitingMsg = await bot.editMessageText('⏳ Sedang membuat permintaan pembayaran QRIS, harap tunggu...', {
          chat_id: chatId,
          message_id: msg.message_id,
          reply_markup: null // Hapus keyboard
      });

      // Buat ID Pesanan yang unik untuk pembelian
      const orderId = `PURCHASE-${userId}-${state.sku}`;
      // Buat pembayaran melalui SemarzonePay
      const payment = await createPayment(state.price, orderId);

      if (!payment.success) {
        bot.editMessageText(`❌ Gagal membuat pembayaran: ${payment.message}`, {
          chat_id: chatId,
          message_id: waitingMsg.message_id,
        });
        return;
      }
      
      const paymentData = payment.data;
      const qrImage = await qrcode.toBuffer(paymentData.qr_string);

      const caption = 
        `✅ *Pembayaran untuk ${state.productName}*\n\n` +
        `*ID Transaksi:* \`${paymentData.trx_id}\`\n` +
        `*Tujuan:* \`${state.targetId}\`\n` +
        `*Jumlah Bayar:* \`${toRupiah(paymentData.total_bayar)}\`\n\n` +
        `Silakan scan QRIS di atas untuk menyelesaikan pembelian. Produk akan diproses secara otomatis setelah pembayaran berhasil.\n\n` +
        `*QRIS ini akan kedaluwarsa dalam 5 menit.*`;

      await bot.deleteMessage(chatId, waitingMsg.message_id);
      await bot.sendPhoto(chatId, qrImage, { caption: caption, parse_mode: 'Markdown' });
      
      // Mulai polling khusus untuk pembelian produk
      startPurchasePolling(bot, chatId, userId, paymentData, state);
    }

    if (data === 'confirm_order') {
      const state = userState.get(userId);
      if (!state || state.action !== 'awaiting_confirmation') {
        return bot.answerCallbackQuery(callbackQuery.id, { text: '❗️ Sesi pesanan tidak valid atau sudah kedaluwarsa.', show_alert: true });
      }

      // Acknowledge the click immediately BEFORE starting the long process.
      bot.answerCallbackQuery(callbackQuery.id);

      // Hapus state untuk mencegah klik ganda
      userState.delete(userId);

      await bot.editMessageText('⏳ Pesanan Anda sedang diproses, harap tunggu...', {
        chat_id: chatId,
        message_id: msg.message_id
      });
      
      const userToUpdate = { id: userId };
      const currentBalance = await database.getBalance(userToUpdate);
      await database.updateBalance(userToUpdate, currentBalance - state.price);
      logger.info('Transaction', `Saldo user ${userId} dipotong sebesar ${toRupiah(state.price)}.`);
      
      const result = await processTransaction(state.sku, state.targetId);
      
      let finalText = '';
      if (result.success) {
        // Hitung keuntungan SEKALI saja di sini
        const products = await getProductsFromCache();
        const selectedProduct = products.find(p => p.buyer_sku_code === state.sku);
        const costPrice = selectedProduct ? selectedProduct.price : 0;
        const profit = state.price - costPrice;

        // 3. Jika sukses, catat transaksi dengan data profit
        await database.addTransaction(userToUpdate, {
          date: new Date().toISOString(),
          product: state.productName,
          price: state.price,
          profit: profit,
          status: 'Berhasil',
          method: 'Saldo',
          sn: result.sn,
          ref_id: result.ref_id,
        });

        finalText = 
          `✅ *Transaksi Berhasil!*\n\n` +
          `📦 *Produk:* ${state.productName}\n` +
          `👤 *Tujuan:* \`${state.targetId}\`\n` +
          `SN: \`${result.sn}\`\n\n` +
          `Terima kasih telah bertransaksi!`;
        logger.success('Transaction', `Transaksi SUKSES untuk user ${userId}, SKU: ${state.sku}`);

        // Ambil sisa saldo Digiflazz
        const digiflazzBalance = await checkBalance();
        const balanceText = digiflazzBalance !== null ? `Sisa Saldo Digiflazz: *${toRupiah(digiflazzBalance)}*` : 'Gagal cek saldo Digiflazz';

        // Notifikasi ke Owner
        const ownerNotifTrx = `🔔 *Notifikasi Transaksi Sukses (Saldo)*\n\n` +
                                `*Pengguna:* @${(await database.getUser({id: userId}))?.username || userId}\n` +
                                `*Produk:* ${state.productName}\n` +
                                `*Harga Jual:* ${toRupiah(state.price)}\n` +
                                `*Keuntungan:* ${toRupiah(profit)}\n` +
                                `*SN:* \`${result.sn}\`\n\n` +
                                `${balanceText}`;
        notifyOwner(bot, ownerNotifTrx);

      } else {
        // 4. Jika gagal, kembalikan saldo dan catat transaksi gagal
        await database.updateBalance(userToUpdate, currentBalance); // Kembalikan saldo
        await database.addTransaction(userToUpdate, {
          date: new Date().toISOString(),
          product: state.productName,
          price: state.price,
          status: 'Gagal',
          method: 'Saldo',
          sn: 'N/A',
          ref_id: result.ref_id, // <-- TAMBAHKAN INI
        });

        finalText = 
          `❌ *Transaksi Gagal*\n\n` +
          `Pesan: ${result.message}\n\n` +
          `Saldo Anda sebesar *${toRupiah(state.price)}* telah dikembalikan.`;
        logger.error('Transaction', `Transaksi GAGAL untuk user ${userId}, SKU: ${state.sku}. Saldo dikembalikan.`);

        // Notifikasi Gagal ke Owner
        const ownerNotifFail = `⚠️ *Notifikasi Transaksi Gagal (Saldo)* ⚠️\n\n` +
                               `Transaksi berikut gagal diproses. Saldo pengguna telah dikembalikan.\n\n` +
                               `*Pengguna:* @${(await database.getUser({id: userId}))?.username || userId}\n` +
                               `*Produk:* ${state.productName}\n` +
                               `*Tujuan:* \`${state.targetId}\`\n` +
                               `*Harga:* ${toRupiah(state.price)}\n` +
                               `*Alasan Gagal:* ${result.message}`;
        notifyOwner(bot, ownerNotifFail);
      }

      // 5. Kirim hasil akhir
      await bot.editMessageText(finalText, {
        chat_id: chatId,
        message_id: msg.message_id,
        parse_mode: 'Markdown'
      });
    }

    // Menangani pembatalan pesanan
    if (data === 'cancel_order') {
      userState.delete(userId); // Hapus state pengguna
      // Saat membatalkan, panggil kembali menu utama dengan keyboard
      const { commands } = require('./commandHandler');
      await bot.editMessageText('Pesanan telah dibatalkan.', {
        chat_id: chatId,
        message_id: msg.message_id,
      });
      commands.get('menu').execute(bot, msg, [], user);
      bot.answerCallbackQuery(callbackQuery.id);
    }
}

module.exports = { handleCallbackQuery };

async function handleWelcomeToggle(bot, callbackQuery) {
    const data = callbackQuery.data;
    const chatId = data.replace('toggle_welcome_', '');
    const userId = callbackQuery.from.id.toString();
    const msg = callbackQuery.message;

    // Cek otorisasi sekali lagi
    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    if (!isOwner && !isAdmin) {
        return bot.answerCallbackQuery(callbackQuery.id, { text: '⛔️ Anda tidak punya izin.', show_alert: true });
    }

    const groupSettings = await database.getGroupSettings(chatId);
    const newStatus = !groupSettings.welcomeMessageEnabled;
    await database.updateGroupSettings(chatId, { welcomeMessageEnabled: newStatus });

    const welcomeStatusText = newStatus ? '✅ Aktif' : '❌ Nonaktif';

    const keyboard = [
        [{ text: `Pesan Selamat Datang: ${welcomeStatusText}`, callback_data: `toggle_welcome_${chatId}` }],
        [{ text: 'Tutup Menu', callback_data: 'close_list' }]
    ];

    try {
        await bot.editMessageReplyMarkup({ inline_keyboard: keyboard }, {
            chat_id: msg.chat.id,
            message_id: msg.message_id,
        });
        bot.answerCallbackQuery(callbackQuery.id, { text: `Pesan selamat datang telah di-${newStatus ? 'aktifkan' : 'nonaktifkan'}.` });
    } catch (error) {
        logger.error('WelcomeToggle', `Gagal update tombol: ${error}`);
        bot.answerCallbackQuery(callbackQuery.id, { text: 'Gagal memperbarui tampilan.', show_alert: true });
    }
} 