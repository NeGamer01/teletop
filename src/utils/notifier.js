// File: TELE/src/utils/notifier.js
const settings = require('../settings');
const logger = require('./logger');

/**
 * Mengirim pesan notifikasi ke semua owner yang terdaftar di settings.js.
 * @param {import('node-telegram-bot-api')} bot - Instance bot.
 * @param {string} message - Pesan yang akan dikirim.
 */
async function notifyOwner(bot, message) {
    const ownerIds = settings.ownerId;

    if (!ownerIds || ownerIds.length === 0) {
        logger.warn('Notifier', 'Tidak ada ownerId yang diatur di settings.js, notifikasi dilewati.');
        return;
    }

    // Kirim pesan ke setiap owner
    for (const ownerId of ownerIds) {
        try {
            await bot.sendMessage(ownerId, message, { parse_mode: 'Markdown' });
        } catch (error) {
            logger.error('Notifier', `Gagal mengirim notifikasi ke owner ${ownerId}: ${error.message}`);
        }
    }
}

module.exports = {
  notifyOwner,
}; 