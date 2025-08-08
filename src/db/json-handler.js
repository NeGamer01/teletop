// File: TELE/src/db/json-handler.js

const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');

const dbPath = path.join(__dirname, '..', '..', 'database.json');
let db = {};

/**
 * Inisialisasi koneksi ke database JSON.
 */
async function connect() {
  try {
    const data = await fs.readFile(dbPath, 'utf8');
    db = JSON.parse(data);
    logger.success('Database', '\n===============================\n📦  JSON Database berhasil dimuat!\n===============================');
  } catch (error) {
    let isRecoverable = false;
    let reason = '';

    if (error.code === 'ENOENT') {
      isRecoverable = true;
      reason = 'File tidak ditemukan.';
    } else if (error instanceof SyntaxError) {
      isRecoverable = true;
      reason = 'File rusak (invalid JSON).';
      // Coba backup file yang rusak
      try {
        const backupPath = `${dbPath}.bak`;
        await fs.rename(dbPath, backupPath);
        logger.warn('Database', `File database.json yang rusak telah di-backup ke ${backupPath}`);
      } catch (backupError) {
        // Abaikan jika backup gagal, yang penting bot tetap jalan
        logger.error('Database', 'Gagal mem-backup file database.json yang rusak:', backupError);
      }
    }

    if (isRecoverable) {
      logger.warn('Database', `${reason} Membuat database baru.`);
      db = { users: {}, admins: [], groups: {} }; // <-- Tambahkan 'groups'
      await save();
    } else {
      logger.error('Database', 'Gagal memuat JSON database:', error);
      process.exit(1);
    }
  }
}

/**
 * Menyimpan state database saat ini ke file.
 */
async function save() {
  try {
    await fs.writeFile(dbPath, JSON.stringify(db, null, 2));
  } catch (error) {
    logger.error('Database', 'Gagal menyimpan JSON database:', error);
  }
}

/**
 * Memastikan pengguna ada di database. Jika tidak, buat entri baru.
 * Juga memperbarui username jika ada perubahan.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 */
async function ensureUser(user) {
  const userId = user.id.toString();
  if (!db.users[userId]) {
    db.users[userId] = {
      username: user.username,
      balance: 0,
      transactions: [],
    };
    logger.info('Database', `Pengguna baru '${userId}' (@${user.username}) telah dibuat.`);
    await save();
  } else if (db.users[userId].username !== user.username) {
    // Perbarui username jika berubah
    db.users[userId].username = user.username;
    await save();
  }
}

/**
 * Mengambil data lengkap seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @returns {Promise<object|null>}
 */
async function getUser(user) {
  const userId = user.id.toString();
  await ensureUser(user);
  const userData = db.users[userId];
  // PERBAIKAN: Selalu kembalikan objek yang konsisten, termasuk ID-nya.
  return userData ? { userId, ...userData } : null;
}

/**
 * Mengambil saldo seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @returns {Promise<number>}
 */
async function getBalance(user) {
  const userData = await getUser(user);
  return userData.balance;
}

/**
 * Memperbarui saldo seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @param {number} newBalance
 */
async function updateBalance(user, newBalance) {
  const userId = user.id.toString();
  await ensureUser(user);
  db.users[userId].balance = newBalance;
  await save();
}

/**
 * Menambahkan transaksi baru untuk seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @param {object} transactionData
 */
async function addTransaction(user, transactionData) {
  const userId = user.id.toString();
  await ensureUser(user);
  db.users[userId].transactions.push(transactionData);
  await save();
}

/**
 * Mengambil riwayat transaksi seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @returns {Promise<Array<object>>}
 */
async function getTransactions(user) {
    const userData = await getUser(user);
    return userData.transactions || [];
}

/**
 * Memperbarui transaksi yang ada berdasarkan ref_id.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @param {string} refId - ID referensi transaksi yang akan diperbarui.
 * @param {object} newTxData - Data baru untuk transaksi.
 */
async function updateTransaction(user, refId, newTxData) {
    const userId = user.id.toString();
    await ensureUser(user);

    const txIndex = db.users[userId].transactions.findIndex(tx => tx.ref_id === refId);

    if (txIndex !== -1) {
        // Gabungkan data lama dengan data baru untuk memastikan semua field ter-update
        db.users[userId].transactions[txIndex] = { 
            ...db.users[userId].transactions[txIndex], 
            ...newTxData 
        };
        await save();
    }
}


/**
 * Mengambil daftar semua admin.
 * @returns {Promise<Array<string>>}
 */
async function getAdmins() {
    return db.admins || [];
}

/**
 * Menambahkan admin baru.
 * @param {string} adminId
 * @returns {Promise<{success: boolean, message: string}>}
 */
async function addAdmin(adminId) {
    if (!db.admins) db.admins = []; // Pastikan array ada
    if (db.admins.includes(adminId)) {
        return { success: false, message: 'Admin sudah terdaftar.' };
    }
    db.admins.push(adminId);
    await save();
    return { success: true, message: 'Admin berhasil ditambahkan.' };
}

/**
 * Menghapus admin.
 * @param {string} adminId
 * @returns {Promise<{success: boolean, message: string}>}
 */
async function removeAdmin(adminId) {
    if (!db.admins || !db.admins.includes(adminId)) {
        return { success: false, message: 'Admin tidak ditemukan.' };
    }
    db.admins = db.admins.filter(id => id !== adminId);
    await save();
    return { success: true, message: 'Admin berhasil dihapus.' };
}

/**
 * Mencari pengguna berdasarkan username mereka.
 * @param {string} username 
 * @returns {Promise<object|null>}
 */
async function findUserByUsername(username) {
    const users = db.users || {};
    const userId = Object.keys(users).find(id => users[id].username === username);
    return userId ? { userId, ...users[userId] } : null;
}

/**
 * Mencari pengguna berdasarkan ID mereka.
 * @param {string} userId 
 * @returns {Promise<object|null>}
 */
async function getUserById(userId) {
    const user = db.users[userId];
    if (!user) {
      return null;
    }
    // PERBAIKAN: Kembalikan objek yang konsisten, sama seperti findUserByUsername.
    return { userId, ...user };
}


/**
 * Menghitung jumlah total pengguna.
 * @returns {Promise<number>}
 */
async function getTotalUsers() {
    return Object.keys(db.users || {}).length;
}

/**
 * Menghitung statistik transaksi.
 * @returns {Promise<{successCount: number, totalAmount: number}>}
 */
async function getTransactionStats() {
    let successCount = 0;
    let totalAmount = 0;
    const users = db.users || {};
    for (const userId in users) {
        const userTransactions = users[userId].transactions || [];
        userTransactions.forEach(tx => {
            if (tx.status === 'Berhasil') {
                successCount++;
                totalAmount += tx.price;
            }
        });
    }
    return { successCount, totalAmount };
}

/**
 * Mengambil atau membuat pengaturan untuk sebuah grup.
 * @param {string} groupId 
 * @returns {Promise<object>}
 */
async function getGroupSettings(groupId) {
    if (!db.groups) db.groups = {}; // Inisialisasi jika belum ada
    if (!db.groups[groupId]) {
        db.groups[groupId] = {
            welcomeMessageEnabled: false, // Default: pesan sambutan nonaktif
            welcomeMessage: 'Selamat datang di grup *{groupname}*, @{username}! 🎉' // Pesan default
        };
        await save();
    } else if (typeof db.groups[groupId].welcomeMessage === 'undefined') {
        // Fallback untuk grup yang sudah ada sebelum update ini
        db.groups[groupId].welcomeMessage = 'Selamat datang di grup *{groupname}*, @{username}! 🎉';
        await save();
    }
    return db.groups[groupId];
}

/**
 * Memperbarui pengaturan untuk sebuah grup.
 * @param {string} groupId 
 * @param {object} newSettings 
 */
async function updateGroupSettings(groupId, newSettings) {
    if (!db.groups) db.groups = {};
    db.groups[groupId] = {
        ...(db.groups[groupId] || {}), // Ambil pengaturan lama atau objek kosong
        ...newSettings, // Timpa dengan pengaturan baru
    };
    await save();
}

/**
 * Menghitung rekapitulasi transaksi berdasarkan periode waktu.
 * @returns {Promise<object>}
 */
async function getTransactionRecap() {
    const moment = require('moment-timezone');
    moment.tz.setDefault('Asia/Jakarta');

    const now = moment();
    const allTransactions = [];

    const users = db.users || {};
    for (const userId in users) {
        const userTransactions = users[userId].transactions || [];
        userTransactions.forEach(tx => {
            // Hanya proses transaksi yang berhasil dan memiliki data profit
            if (tx.status === 'Berhasil' && typeof tx.profit === 'number') {
                allTransactions.push(tx);
            }
        });
    }

    const calculateStats = (transactions) => {
        return transactions.reduce((acc, tx) => {
            acc.count++;
            acc.totalAmount += tx.price;
            acc.totalProfit += tx.profit;
            return acc;
        }, { count: 0, totalAmount: 0, totalProfit: 0 });
    };

    // Filter transaksi berdasarkan periode
    const today = allTransactions.filter(tx => moment(tx.date).isSame(now, 'day'));
    const thisWeek = allTransactions.filter(tx => moment(tx.date).isSame(now, 'isoWeek'));
    const thisMonth = allTransactions.filter(tx => moment(tx.date).isSame(now, 'month'));
    const lastMonth = allTransactions.filter(tx => moment(tx.date).isSame(now.clone().subtract(1, 'month'), 'month'));

    return {
        today: calculateStats(today),
        thisWeek: calculateStats(thisWeek),
        thisMonth: calculateStats(thisMonth),
        lastMonth: calculateStats(lastMonth),
    };
}


/**
 * Mengambil semua pengguna dari database.
 * @returns {Promise<Array<object>>}
 */
async function getAllUsers() {
    const users = db.users || {};
    // Ubah objek pengguna menjadi array dan sertakan ID pengguna di setiap objek
    return Object.entries(users).map(([userId, userData]) => ({
        userId,
        ...userData
    }));
}

module.exports = {
  connect,
  getUser,
  getBalance,
  updateBalance,
  addTransaction,
  getTransactions,
  updateTransaction, // Tambahkan ini
  getAdmins,
  addAdmin,
  removeAdmin,
  findUserByUsername,
  getUserById,
  getTotalUsers,
  getTransactionStats,
  ensureUser,
  getAllUsers, // Tambahkan ini
  getTransactionRecap, // Tambahkan ini
  getGroupSettings, // Tambahkan ini
  updateGroupSettings, // Tambahkan ini
}; 