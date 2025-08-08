// File: TELE/src/db/mongo-handler.js

const { MongoClient } = require('mongodb');
const settings = require('../settings');
const logger = require('../utils/logger');

let client;
let usersCollection;
let systemCollection;
let groupsCollection; // <-- Tambahkan ini

/**
 * Inisialisasi koneksi ke database MongoDB.
 */
async function connect() {
  const uri = settings.database.mongodbUri;
  if (!uri || uri === 'YOUR_MONGODB_CONNECTION_STRING') {
    logger.error('Database', 'URI koneksi MongoDB belum diatur di settings.js. Matikan bot.');
    process.exit(1);
  }

  client = new MongoClient(uri);

  try {
    await client.connect();
    const db = client.db(); // Gunakan database default dari connection string
    usersCollection = db.collection('users');
    systemCollection = db.collection('system'); // Collection untuk data sistem
    groupsCollection = db.collection('groups'); // <-- Tambahkan ini
    logger.success('Database', 'MongoDB berhasil terhubung.');
    // Indeks untuk memastikan pencarian user lebih cepat
    await usersCollection.createIndex({ userId: 1 }, { unique: true });
  } catch (error) {
    logger.error('Database', 'Gagal terhubung ke MongoDB:', error);
    process.exit(1);
  }
}

/**
 * Memastikan pengguna ada di database. Jika tidak, buat entri baru.
 * Juga memperbarui username jika ada perubahan.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 */
async function ensureUser(user) {
  const userId = user.id.toString();
  const existingUser = await usersCollection.findOne({ userId });

  if (!existingUser) {
    await usersCollection.insertOne({
      userId: userId,
      username: user.username,
      balance: 0,
      transactions: [],
    });
  } else if (existingUser.username !== user.username) {
    // Perbarui username jika berubah
    await usersCollection.updateOne({ userId }, { $set: { username: user.username } });
  }
}

/**
 * Mengambil data lengkap seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @returns {Promise<object|null>}
 */
async function getUser(user) {
  await ensureUser(user);
  // PERBAIKAN: Selalu kembalikan objek yang konsisten, sama seperti di json-handler
  return await usersCollection.findOne({ userId: user.id.toString() });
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
  await ensureUser(user);
  await usersCollection.updateOne({ userId: user.id.toString() }, { $set: { balance: newBalance } });
}

/**
 * Menambahkan transaksi baru untuk seorang pengguna.
 * @param {object} user - Objek 'from' dari pesan Telegram.
 * @param {object} transactionData
 */
async function addTransaction(user, transactionData) {
  await ensureUser(user);
  await usersCollection.updateOne({ userId: user.id.toString() }, { $push: { transactions: transactionData } });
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
    await ensureUser(user);
    const userId = user.id.toString();

    const updateFields = {};
    for (const key in newTxData) {
        updateFields[`transactions.$.${key}`] = newTxData[key];
    }

    await usersCollection.updateOne(
        { userId: userId, "transactions.ref_id": refId },
        { $set: updateFields }
    );
}

/**
 * Mengambil daftar semua admin.
 * @returns {Promise<Array<string>>}
 */
async function getAdmins() {
    const systemData = await systemCollection.findOne({ _id: 'config' });
    return systemData?.admins || [];
}

/**
 * Menambahkan admin baru.
 * @param {string} adminId
 * @returns {Promise<{success: boolean, message: string}>}
 */
async function addAdmin(adminId) {
    const admins = await getAdmins();
    if (admins.includes(adminId)) {
      return { success: false, message: 'Admin sudah terdaftar.' };
    }
    await systemCollection.updateOne(
        { _id: 'config' },
        { $push: { admins: adminId } },
        { upsert: true } // Buat dokumen jika belum ada
    );
    return { success: true, message: 'Admin berhasil ditambahkan.' };
}

/**
 * Menghapus admin.
 * @param {string} adminId
 * @returns {Promise<{success: boolean, message: string}>}
 */
async function removeAdmin(adminId) {
    const admins = await getAdmins();
    if (!admins.includes(adminId)) {
        return { success: false, message: 'Admin tidak ditemukan.' };
    }
    await systemCollection.updateOne(
        { _id: 'config' },
        { $pull: { admins: adminId } }
    );
    return { success: true, message: 'Admin berhasil dihapus.' };
}

/**
 * Mencari pengguna berdasarkan username mereka.
 * @param {string} username 
 * @returns {Promise<object|null>}
 */
async function findUserByUsername(username) {
    // Indeks pada 'username' akan sangat membantu performa di sini
    // PERBAIKAN: Selalu kembalikan objek yang konsisten
    return await usersCollection.findOne({ username });
}

/**
 * Mencari pengguna berdasarkan ID mereka.
 * @param {string} userId 
 * @returns {Promise<object|null>}
 */
async function getUserById(userId) {
    // PERBAIKAN: Selalu kembalikan objek yang konsisten
    return await usersCollection.findOne({ userId });
}

/**
 * Menghitung jumlah total pengguna.
 * @returns {Promise<number>}
 */
async function getTotalUsers() {
    return await usersCollection.countDocuments();
}

/**
 * Menghitung statistik transaksi menggunakan agregasi MongoDB.
 * @returns {Promise<{successCount: number, totalAmount: number}>}
 */
async function getTransactionStats() {
    const stats = await usersCollection.aggregate([
        { $unwind: '$transactions' },
        { $match: { 'transactions.status': 'Berhasil' } },
        {
            $group: {
                _id: null,
                successCount: { $sum: 1 },
                totalAmount: { $sum: '$transactions.price' }
            }
        }
    ]).toArray();

    if (stats.length > 0) {
        return { successCount: stats[0].successCount, totalAmount: stats[0].totalAmount };
    }
    return { successCount: 0, totalAmount: 0 };
}

/**
 * Menghitung rekapitulasi transaksi berdasarkan periode waktu menggunakan Agregasi MongoDB.
 * @returns {Promise<object>}
 */
async function getTransactionRecap() {
    const moment = require('moment-timezone');
    moment.tz.setDefault('Asia/Jakarta');

    const now = moment();
    const startOfToday = now.clone().startOf('day').toDate();
    const startOfThisWeek = now.clone().startOf('isoWeek').toDate();
    const startOfThisMonth = now.clone().startOf('month').toDate();
    const startOfLastMonth = now.clone().subtract(1, 'month').startOf('month').toDate();
    const endOfLastMonth = now.clone().subtract(1, 'month').endOf('month').toDate();

    const calculateStats = async (startDate, endDate = new Date()) => {
        const pipeline = [
            { $unwind: '$transactions' },
            {
                $match: {
                    'transactions.date': { $gte: startDate.toISOString(), $lt: endDate.toISOString() },
                    'transactions.status': 'Berhasil',
                    'transactions.profit': { $exists: true, $ne: null }
                }
            },
            {
                $group: {
                    _id: null,
                    count: { $sum: 1 },
                    totalAmount: { $sum: '$transactions.price' },
                    totalProfit: { $sum: '$transactions.profit' }
                }
            }
        ];
        
        const result = await usersCollection.aggregate(pipeline).toArray();
        if (result.length > 0) {
            return { count: result[0].count, totalAmount: result[0].totalAmount, totalProfit: result[0].totalProfit };
        }
        return { count: 0, totalAmount: 0, totalProfit: 0 };
    };

    const [today, thisWeek, thisMonth, lastMonth] = await Promise.all([
        calculateStats(startOfToday),
        calculateStats(startOfThisWeek),
        calculateStats(startOfThisMonth),
        calculateStats(startOfLastMonth, endOfLastMonth)
    ]);

    return { today, thisWeek, thisMonth, lastMonth };
}


/**
 * Mengambil atau membuat pengaturan untuk sebuah grup.
 * @param {string} groupId 
 * @returns {Promise<object>}
 */
async function getGroupSettings(groupId) {
    let settings = await groupsCollection.findOne({ groupId });
    if (!settings) {
        settings = {
            groupId,
            welcomeMessageEnabled: false,
            welcomeMessage: 'Selamat datang di grup *{groupname}*, @{username}! 🎉'
        };
        await groupsCollection.insertOne(settings);
    }
    return settings;
}

/**
 * Memperbarui pengaturan untuk sebuah grup.
 * @param {string} groupId 
 * @param {object} newSettings 
 */
async function updateGroupSettings(groupId, newSettings) {
    await groupsCollection.updateOne(
        { groupId },
        { $set: newSettings },
        { upsert: true } // Buat dokumen jika belum ada
    );
}

/**
 * Mengambil semua pengguna dari database.
 * @returns {Promise<Array<object>>}
 */
async function getAllUsers() {
    return await usersCollection.find({}).toArray();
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