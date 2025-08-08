// File: TELE/src/handlers/commandHandler.js
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger'); // Impor logger kustom

// Gunakan Map untuk menyimpan perintah. Map lebih efisien untuk pencarian.
const commands = new Map();

// Path absolut ke direktori 'commands'
const commandsPath = path.join(__dirname, '..', 'commands');

try {
  // Baca semua file di dalam direktori 'commands'
  const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);

    // Pastikan file command memiliki properti 'name' dan 'execute'
    if ('name' in command && 'execute' in command) {
      commands.set(command.name, command);
      // logger.info('CommandHandler', `Memuat perintah: ${command.name}`); // Nonaktifkan log perintah utama

      // Jika ada alias, daftarkan juga aliasnya
      if (command.aliases && Array.isArray(command.aliases)) {
        command.aliases.forEach(alias => {
          commands.set(alias, command);
          // logger.info('CommandHandler', `Memuat alias: ${alias} -> ${command.name}`); // Nonaktifkan log alias
        });
      }
    } else {
      logger.warn('CommandHandler', `Perintah di ${filePath} tidak memiliki properti "name" atau "execute".`);
    }
  }
} catch (error) {
  logger.error('CommandHandler', error);
}

// Fungsi ini akan diekspor dan dipanggil dari index.js
const handleCommand = (bot) => {
  bot.onText(/\/(.+)/, (msg, match) => {
    // Jangan proses jika pesan berasal dari grup dan tidak menyebut bot (jika bot bukan admin)
    // Ini bisa disesuaikan lebih lanjut nanti
    
    const chatId = msg.chat.id;
    const fullCommand = match[1].trim();
    const args = fullCommand.split(/ +/);
    const commandName = args.shift().toLowerCase();

    // Cari perintah di Map
    const command = commands.get(commandName);

    // Jika perintah tidak ditemukan, jangan lakukan apa-apa
    if (!command) {
      // Anda bisa menambahkan pesan "perintah tidak ditemukan" di sini jika mau
      // bot.sendMessage(chatId, `Perintah '/${commandName}' tidak ditemukan.`);
      return;
    }

    try {
      // Jalankan fungsi 'execute' dari file perintah
      const chatType = msg.chat.type === 'private' ? 'Private' : 'Grup';
      command.execute(bot, msg, args);
      logger.command(command.name, msg.from.first_name, chatType);
    } catch (error) {
      logger.error('CommandHandler', `Error saat menjalankan perintah '${command.name}':\n${error}`);
      bot.sendMessage(chatId, 'Maaf, terjadi kesalahan saat menjalankan perintah itu.');
    }
  });
};

module.exports = {
  handleCommand,
  // Kita juga bisa mengekspor 'commands' jika diperlukan di tempat lain
  commands
}; 