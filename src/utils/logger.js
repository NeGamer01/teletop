// File: TELE/src/utils/logger.js

const chalk = require('chalk');
const moment = require('moment-timezone');

// Fungsi untuk mendapatkan timestamp dengan format yang bagus
const getTimestamp = () => {
  return `[${moment().tz('Asia/Jakarta').format('HH:mm:ss')}]`;
};

// Tema warna untuk berbagai jenis log
const themes = {
  info: chalk.blue.bold,
  success: chalk.green.bold,
  warn: chalk.yellow.bold,
  error: chalk.red.bold,
  system: chalk.magenta.bold,
  event: chalk.cyan.bold,
};

/**
 * Log pesan informasi (biru).
 * @param {string} type - Jenis log (misal: 'CommandHandler', 'Bot').
 * @param {string} message - Pesan yang akan di-log.
 */
const info = (type, message) => {
  console.log(`${themes.info(getTimestamp())} ${themes.system(`[${type}]`)} ${message}`);
};

/**
 * Log pesan sukses (hijau).
 * @param {string} type - Jenis log.
 * @param {string} message - Pesan yang akan di-log.
 */
const success = (type, message) => {
  console.log(`${themes.success(getTimestamp())} ${themes.system(`[${type}]`)} ${message}`);
};

/**
 * Log pesan peringatan (kuning).
 * @param {string} type - Jenis log.
 * @param {string} message - Pesan yang akan di-log.
 */
const warn = (type, message) => {
  console.log(`${themes.warn(getTimestamp())} ${themes.system(`[${type}]`)} ${message}`);
};

/**
 * Log pesan error (merah).
 * @param {string} type - Jenis log.
 * @param {string|Error} message - Pesan atau objek Error.
 */
const error = (type, message) => {
    const errorMessage = message instanceof Error ? message.stack : message;
    console.error(`${themes.error(getTimestamp())} ${themes.error(`[${type}]`)} ${errorMessage}`);
};


/**
 * Log event atau perintah yang dijalankan (cyan).
 * @param {string} commandName - Nama perintah.
 * @param {string} user - Nama pengguna yang menjalankan.
 * @param {string} chatType - Tipe chat ('Grup' atau 'Private').
 */
const command = (commandName, user, chatType) => {
    const userStyled = chalk.white(user);
    const chatStyled = chalk.green(chatType);
    console.log(`${themes.event(getTimestamp())} ${themes.event('[COMMAND]')} ${commandName} by ${userStyled} in ${chatStyled}`);
};

module.exports = {
  info,
  success,
  warn,
  error,
  command
}; 