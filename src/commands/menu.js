// File: TELE/src/commands/menu.js
const settings = require('../settings');
const database = require('../utils/database');

module.exports = {
  name: 'menu',
  description: 'Menampilkan menu utama bot dengan tombol.',
  aliases: ['start'],
  
  async execute(bot, msg, args, user) {
    const fromUser = user || msg.from; // Gunakan user dari callback jika ada
    const chatId = msg.chat.id;
    const userId = fromUser.id.toString();

    const admins = await database.getAdmins();
    const isOwner = settings.ownerId.includes(userId);
    const isAdmin = admins.includes(userId);

    const menuText = `Selamat datang, *${fromUser.first_name}*!\nSilakan pilih salah satu opsi di bawah ini:`;
    
    // Tombol standar untuk semua user
    let keyboard = [
      ['Produk 🛍️', 'Profil Saya 👤'],
      ['Riwayat 📜', 'Info Bot ℹ️'],
      ['Cek Status 🔄', 'Kontak Owner 👨‍💻']
    ];

    // Jika pengguna adalah owner atau admin, tambahkan tombol Owner Menu
    if (isOwner || isAdmin) {
      keyboard.unshift(['Owner Menu 👑']); // Tambahkan di baris paling atas
    }

    // Hapus pesan sebelumnya jika pesan ini dari callback query (misal dari batal/kembali)
    if (msg.message_id && msg.data) {
        try {
            await bot.editMessageText('Menu dibatalkan.', {
                chat_id: chatId,
                message_id: msg.message_id
            });
        } catch(e) { /* Abaikan error jika pesan sudah tidak ada */ }
    }


    bot.sendMessage(chatId, menuText, {
        parse_mode: 'Markdown',
        reply_markup: {
            keyboard: keyboard,
            resize_keyboard: true,
            one_time_keyboard: false
        }
    });
  },
}; 