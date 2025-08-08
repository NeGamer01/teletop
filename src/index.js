const TelegramBot = require('node-telegram-bot-api');
const settings = require('./settings');
const logger = require('./utils/logger');
const database = require('./utils/database');
const { handleCommand } = require('./handlers/commandHandler');
const { handleCallbackQuery } = require('./handlers/callbackQueryHandler');
const { handleState } = require('./handlers/stateHandler');
const { userState } = require('./stateManager');

// Fungsi utama untuk menjalankan bot
async function main() {

  // Banner keren
  console.log('\x1b[36m');
  console.log('┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓');
  console.log('┃        🤖 TELEGRAM BOT STARTED! 🤖         ┃');
  console.log('┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛');
  console.log('\x1b[0m');

  // Hubungkan ke database
  await database.connect();

  const token = settings.botToken;
  if (token === 'YOUR_TELEGRAM_BOT_TOKEN' || !token) {
    logger.error('Bot', "Token bot belum diisi di 'src/settings.js'. Hentikan proses.");
    process.exit(1);
  }

  // Buat instance bot
  const bot = new TelegramBot(token, { polling: true });

  // Ambil informasi bot dan simpan ID-nya
  const botInfo = await bot.getMe();
  bot.botId = botInfo.id; // Menyimpan ID bot untuk referensi di masa mendatang

  // Log info bot dengan warna dan emoji
  console.log('\x1b[32m');
  console.log(`🚀 Bot: ${settings.botName}`);
  console.log(`🆔 ID: ${bot.botId}`);
  console.log(`👑 Owner: @${settings.ownerUsername || '-'} | ID: ${(settings.ownerId && settings.ownerId.length > 0) ? settings.ownerId.join(', ') : '-'}`);
  console.log('🌐 Mode Database:', settings.database && settings.database.useMongodb ? 'MongoDB' : 'JSON');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('\x1b[0m');


  // Inisialisasi command handler
  handleCommand(bot);

  // Listener utama untuk pesan teks
  bot.on('text', async (msg) => {
    const user = msg.from;
    const chatId = msg.chat.id;
    const text = msg.text;

    // Pastikan pengguna ada di DB
    await database.ensureUser(user);

    // Abaikan jika ini adalah perintah (sudah ditangani oleh commandHandler)
    if (text.startsWith('/')) {
      return;
    }

    // 1. Cek apakah ada state aktif yang perlu ditangani
    const stateHandled = await handleState(bot, msg);
    if (stateHandled) {
      return; // Jika state sudah ditangani, hentikan proses lebih lanjut
    }

    // Handler khusus tombol export transaksi
    if (text === '🗂️ Export Transaksi') {
      const exportTransaksi = require('./commands/exporttransaksi');
      return exportTransaksi.execute(bot, msg, []);
    }

    // 2. Jika tidak ada state, cek apakah pesan adalah tombol keyboard
    const { commands } = require('./handlers/commandHandler');
    const commandMap = {
      'Produk 🛍️': 'produk',
      'Profil Saya 👤': 'profil',
      'Riwayat 📜': 'riwayat',
      'Info Bot ℹ️': 'botinfo',
      'Cek Status 🔄': 'cekstatus',
      'Owner Menu 👑': 'ownermenu',
      '🔄 Refresh Produk': 'getproducts',
      'ℹ️ Info Bot Lengkap': 'botinfo',
      '➕ Tambah Admin': 'addadmin',
      '➖ Hapus Admin': 'deladmin',
      'Daftar Pengguna 👥': 'listuser',
      '➕ Tambah Saldo': 'addbalance',
      '➖ Kurangi Saldo': 'minbalance',
      '🔍 Cek Pengguna': 'lookup',
      '📢 Broadcast': 'broadcast',
      '📊 Rekap Transaksi': 'rekap',
      '🏛️ Menu Grup': 'groupmenu',
      '⬅️ Kembali ke Menu Utama': 'menu',
      'Kontak Owner 👨‍💻': 'kontak'
    };

    const commandName = commandMap[text];
    if (commandName) {
      if (commandName === 'kontak') {
        bot.sendMessage(chatId, `Untuk pertanyaan lebih lanjut, silakan hubungi owner: @${settings.ownerUsername || 'owner_username_not_set'}`);
        return;
      }

      const command = commands.get(commandName);
      if (command) {
        try {
          command.execute(bot, msg, [], user);
          logger.command(command.name, user.first_name, 'Keyboard');
        } catch (error) {
          logger.error('KeyboardHandler', `Error saat menjalankan perintah '${command.name}':\n${error}`);
        }
      }
    }
  });

  // Listener untuk pesan foto (hanya untuk broadcast)
  bot.on('photo', async (msg) => {
    const userId = msg.from.id.toString();
    const state = userState.get(userId);

    if (state && state.action === 'awaiting_broadcast_message') {
      const photoId = msg.photo[msg.photo.length - 1].file_id;
      const caption = msg.caption || '';

      state.action = 'awaiting_broadcast_confirmation';
      state.type = 'photo';
      state.photoId = photoId;
      state.message = caption;

      const confirmationText = "Berikut adalah pratinjau FOTO dan CAPTION Anda. Apakah Anda yakin ingin mengirim ini ke semua pengguna?";
      await bot.sendPhoto(msg.chat.id, photoId, {
        caption: confirmationText,
        reply_markup: {
          inline_keyboard: [
            [{ text: '✅ Ya, Kirim Sekarang', callback_data: 'confirm_broadcast' }],
            [{ text: '❌ Tidak, Batal', callback_data: 'cancel_broadcast' }]
          ]
        }
      });
    }
  });

  // Listener untuk callback query (tombol inline)
  bot.on('callback_query', (callbackQuery) => {
    handleCallbackQuery(bot, callbackQuery);
  });

  // Listener untuk anggota baru yang bergabung ke grup
  bot.on('new_chat_members', async (msg) => {
    const chatId = msg.chat.id.toString();
    const groupSettings = await database.getGroupSettings(chatId);

    // Cek apakah fitur welcome message aktif untuk grup ini
    if (groupSettings.welcomeMessageEnabled) {
      const newMembers = msg.new_chat_members;
      for (const member of newMembers) {
        // Jangan sapa bot itu sendiri
        if (member.is_bot) continue;

        // Ambil pesan kustom dari pengaturan
        const welcomeMessage = groupSettings.welcomeMessage || 'Selamat datang di grup *{groupname}*, @{username}! 🎉';

        const welcomeText = welcomeMessage
          .replace(/\{username\}/g, member.username || member.first_name)
          .replace(/\{groupname\}/g, msg.chat.title);
        
        bot.sendMessage(chatId, welcomeText, { parse_mode: 'Markdown' });
      }
    }
  });

  // Listener untuk error polling
  bot.on('polling_error', (error) => {
    logger.error('Polling', `${error.code} - ${error.message}`);
  });
}

// Jalankan fungsi utama
main().catch(err => logger.error('MAIN', err)); 