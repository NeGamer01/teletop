const fs = require('fs');
const path = require('path');
const { getAllUsers, getTransactionRecap } = require('../db/json-handler');
const settings = require('../settings');

module.exports = {
    name: 'exporttransaksi',
    description: 'Ekspor rekap dan detail transaksi ke file CSV untuk owner.',
    async execute(bot, msg, args) {
        const chatId = msg.chat.id;
        const userId = msg.from.id.toString();
        // Cek apakah user adalah owner (menggunakan settings.ownerId array)
        if (!settings.ownerId || !Array.isArray(settings.ownerId) || !settings.ownerId.includes(userId)) {
            return bot.sendMessage(chatId, 'Menu ini hanya untuk owner.');
        }
        try {
            // Ambil rekap summary
            const recap = await getTransactionRecap();
            // Format rekap summary ke string
            let recapText = 'REKAP TRANSAKSI\n';
            recapText += 'Hari ini: ' + recap.today.count + ' transaksi, Total: ' + recap.today.totalAmount + ', Profit: ' + recap.today.totalProfit + '\n';
            recapText += 'Minggu ini: ' + recap.thisWeek.count + ' transaksi, Total: ' + recap.thisWeek.totalAmount + ', Profit: ' + recap.thisWeek.totalProfit + '\n';
            recapText += 'Bulan ini: ' + recap.thisMonth.count + ' transaksi, Total: ' + recap.thisMonth.totalAmount + ', Profit: ' + recap.thisMonth.totalProfit + '\n';
            recapText += 'Bulan lalu: ' + recap.lastMonth.count + ' transaksi, Total: ' + recap.lastMonth.totalAmount + ', Profit: ' + recap.lastMonth.totalProfit + '\n';

            // Ambil semua user dan gabungkan semua transaksi
            const users = await getAllUsers();
            let transactions = [];
            users.forEach(user => {
                if (Array.isArray(user.transactions)) {
                    user.transactions.forEach(trx => {
                        transactions.push({ userId: user.userId, username: user.username, ...trx });
                    });
                }
            });
            if (!transactions.length) {
                return bot.sendMessage(chatId, 'Tidak ada data transaksi untuk diexport.');
            }
            // Buat file CSV detail transaksi
            const csvHeader = Object.keys(transactions[0]).join(',') + '\n';
            const csvRows = transactions.map(trx => Object.values(trx).join(',')).join('\n');
            const csvContent = recapText + '\n==============================\n' + csvHeader + csvRows;
            const filePath = path.join(__dirname, '../../export_transaksi.csv');
            fs.writeFileSync(filePath, csvContent);

            // ...log dihapus agar console tetap bersih...

            // Kirim file ke owner, tambahkan contentType agar tidak ada warning
            await bot.sendDocument(chatId, filePath, { contentType: 'text/csv' }, { filename: 'rekap_transaksi.csv' });
            // Hapus file setelah dikirim
            fs.unlinkSync(filePath);
        } catch (err) {
            console.error(err);
            bot.sendMessage(chatId, 'Gagal export data transaksi.');
        }
    }
};
