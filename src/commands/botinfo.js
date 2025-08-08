// File: TELE/src/commands/botinfo.js

const settings = require('../settings');
const database = require('../utils/database');
const { botStartTime } = require('../utils/runtime'); 
const { toRupiah } = require('../utils/format');
const moment = require('moment');
require('moment/locale/id'); // Muat lokal Indonesia

module.exports = {
  name: 'botinfo',
  description: 'Menampilkan informasi dan statistik tentang bot.',
  aliases: ['info', 'stats'],
  
  async execute(bot, msg) {
    const chatId = msg.chat.id;

    // Hitung uptime
    const uptimeDuration = moment.duration(Date.now() - botStartTime);
    const uptime = `${uptimeDuration.days()} hari, ${uptimeDuration.hours()} jam, ${uptimeDuration.minutes()} menit`;

    // Ambil data dari database
    const totalUsers = await database.getTotalUsers();
    const { successCount, totalAmount } = await database.getTransactionStats();
    const adminIds = await database.getAdmins();

    // Ambil detail untuk setiap admin
    const adminDetails = await Promise.all(
        adminIds.map(async (id) => {
            const adminUser = await database.getUserById(id);
            if (adminUser && adminUser.username) {
                return `- @${adminUser.username}`;
            }
            // Fallback ke ID jika user tidak ditemukan atau tidak punya username
            return `- \`${id}\``;
        })
    );

    // Format daftar admin
    const adminList = adminDetails.length > 0 ? adminDetails.join('\n') : 'Tidak ada admin.';

    const infoText = 
      `🤖 *Informasi ${settings.botName}*\n\n` +
      `⏱️ *Uptime:* ${uptime}\n` +
      `👤 *Total Pengguna:* ${totalUsers} user\n` +
      `✅ *Transaksi Sukses:* ${successCount} kali\n` +
      `💰 *Total Transaksi:* ${toRupiah(totalAmount)}\n\n` +
      `👑 *Daftar Admin:*\n${adminList}`;

    bot.sendMessage(chatId, infoText, { parse_mode: 'Markdown' });
  },
}; 