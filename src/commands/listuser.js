// File: TELE/src/commands/listuser.js
const database = require('../utils/database');
const settings = require('../settings');
const { toRupiah } = require('../utils/format');
const logger = require('../utils/logger');

const USERS_PER_PAGE = 5; // Jumlah pengguna per halaman

/**
 * Fungsi pembantu untuk membuat teks dan keyboard untuk halaman tertentu.
 * @param {Array<object>} users - Daftar lengkap semua pengguna.
 * @param {number} page - Halaman saat ini (berbasis 0).
 * @returns {{text: string, keyboard: Array<Array<object>>}}
 */
function buildUserListPage(users, page) {
    const startIndex = page * USERS_PER_PAGE;
    const endIndex = startIndex + USERS_PER_PAGE;
    const paginatedUsers = users.slice(startIndex, endIndex);
    const totalPages = Math.ceil(users.length / USERS_PER_PAGE);

    if (users.length === 0) {
        return {
            text: 'Belum ada pengguna yang terdaftar di database.',
            keyboard: [[{ text: 'Tutup', callback_data: 'close_list' }]]
        }
    }

    let listText = `👥 *Daftar Pengguna (Halaman ${page + 1}/${totalPages})*\n\n`;
    paginatedUsers.forEach((user, index) => {
        const displayUsername = user.username ? `@${user.username}` : 'Tidak ada';
        listText += 
            `*${startIndex + index + 1}.* \`${user.userId}\`\n` +
            `   - Username: ${displayUsername}\n` +
            `   - Saldo: ${toRupiah(user.balance)}\n\n`;
    });

    const keyboard = [];
    const navigationRow = [];
    if (page > 0) {
        navigationRow.push({ text: '⬅️ Sebelumnya', callback_data: `listuser_page_${page - 1}` });
    }
    navigationRow.push({ text: 'Tutup', callback_data: 'close_list' });
    if (endIndex < users.length) {
        navigationRow.push({ text: 'Selanjutnya ➡️', callback_data: `listuser_page_${page + 1}` });
    }
    keyboard.push(navigationRow);
    
    return { text: listText, keyboard };
}


module.exports = {
    name: 'listuser',
    description: 'Menampilkan daftar semua pengguna bot.',
    aliases: ['listusers'],
    
    async execute(bot, msg, args, user) {
        const chatId = msg.chat.id;
        const fromUser = user || msg.from;
        const userId = fromUser.id.toString();

        // Cek otorisasi
        const admins = await database.getAdmins();
        const isOwner = settings.ownerId.includes(userId);
        const isAdmin = admins.includes(userId);

        if (!isOwner && !isAdmin) {
            logger.warn('Auth', `Pengguna ${fromUser.first_name} (${userId}) mencoba mengakses listuser.`);
            if (msg.text && (msg.text.startsWith('/') || msg.text === 'Daftar Pengguna 👥')) {
                return bot.sendMessage(chatId, '⛔️ Perintah ini hanya untuk Owner dan Admin Bot.');
            }
            return;
        }

        const allUsers = await database.getAllUsers();
        const page = 0; // Mulai dari halaman pertama

        const { text, keyboard } = buildUserListPage(allUsers, page);
        
        bot.sendMessage(chatId, text, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: keyboard }
        });
    },

    // Ekspor fungsi pembantu agar bisa digunakan oleh callback handler di index.js
    buildUserListPage, 
}; 