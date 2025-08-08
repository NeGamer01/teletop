// File: TELE/src/utils/digiflazz.js

const fetch = require('node-fetch');
const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const settings = require('../settings');
const logger = require('./logger');
const { v4: uuidv4 } = require('uuid');

const productCachePath = path.join(__dirname, '..', '..', 'digiflazz_products.json');

function md5(text) {
    return crypto.createHash('md5').update(text).digest('hex');
}

/**
 * Membuat signature MD5 yang dibutuhkan oleh API Digiflazz.
 * @returns {string} Signature MD5.
 */
function createSignature() {
  const { username, apiKey } = settings.digiflazz;
  // Signature untuk pricelist adalah username + apiKey + 'pricelist'
  return crypto.createHash('md5').update(`${username}${apiKey}pricelist`).digest('hex');
}

/**
 * Mengambil daftar produk dari API Digiflazz dan menyimpannya ke file cache.
 * @returns {Promise<{success: boolean, message: string, count: number}>}
 */
async function fetchProducts() {
  const { username } = settings.digiflazz;
  const signature = createSignature();

  logger.info('Digiflazz', 'Mencoba mengambil daftar produk dari API...');

  try {
    const response = await fetch('https://api.digiflazz.com/v1/price-list', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        cmd: 'prepaid',
        username: username,
        sign: signature,
      }),
    });

    const result = await response.json();

    if (!response.ok || !result.data || !Array.isArray(result.data)) {
      logger.error('Digiflazz', 'Gagal mengambil daftar produk. Respons tidak valid.');
      logger.error('Digiflazz', JSON.stringify(result, null, 2));
      return { success: false, message: 'Respons dari API tidak valid.', count: 0 };
    }

    const products = result.data;
    await fs.writeFile(productCachePath, JSON.stringify(products, null, 2));
    
    logger.success('Digiflazz', `Berhasil mengambil dan menyimpan ${products.length} produk.`);
    return { 
      success: true, 
      message: `Berhasil mengambil ${products.length} produk.`,
      count: products.length
    };

  } catch (error) {
    logger.error('Digiflazz', 'Terjadi kesalahan saat menghubungi API Digiflazz:');
    logger.error('Digiflazz', error);
    return { success: false, message: 'Gagal menghubungi API.', count: 0 };
  }
}

/**
 * Membaca daftar produk dari file cache JSON.
 * @returns {Promise<Array>} Array berisi objek produk. Mengembalikan array kosong jika gagal.
 */
async function getProductsFromCache() {
  try {
    const data = await fs.readFile(productCachePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      logger.warn('Digiflazz', 'Cache produk (digiflazz_products.json) tidak ditemukan. Jalankan /getproducts terlebih dahulu.');
    } else {
      logger.error('Digiflazz', 'Gagal membaca cache produk:');
      logger.error('Digiflazz', error);
    }
    return []; // Selalu kembalikan array kosong jika ada masalah
  }
}

/**
 * Membuat signature MD5 untuk transaksi.
 * @param {string} refId - ID Referensi unik untuk transaksi.
 * @returns {string} Signature MD5.
 */
function createTransactionSignature(refId) {
  const { username, apiKey } = settings.digiflazz;
  return crypto.createHash('md5').update(`${username}${apiKey}${refId}`).digest('hex');
}

/**
 * Memproses transaksi ke API Digiflazz dan melakukan polling untuk status akhir.
 * @param {string} sku - Kode SKU produk.
 * @param {string} targetId - Nomor tujuan (User ID, No HP, dll).
 * @returns {Promise<{success: boolean, message: string, sn: string}>} Hasil transaksi.
 */
async function processTransaction(sku, targetId) {
  const { username } = settings.digiflazz;
  const refId = uuidv4();
  const signature = createTransactionSignature(refId);

  const endpoint = 'https://api.digiflazz.com/v1/transaction';
  const body = {
    username: username,
    buyer_sku_code: sku,
    customer_no: targetId,
    ref_id: refId,
    sign: signature,
  };

  logger.info('Digiflazz', `Memulai transaksi untuk SKU: ${sku}, Tujuan: ${targetId}, RefID: ${refId}`);

  try {
    const initialResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const initialResult = await initialResponse.json();
    
    let transactionData = initialResult.data;

    // Polling untuk status akhir jika status awal adalah 'Pending' atau 'Proses'
    let attempts = 0;
    // Coba selama 15 menit (90 kali @ 10 detik)
    const maxAttempts = 90; 
    while (
      ['Pending', 'Proses'].includes(transactionData?.status) &&
      attempts < maxAttempts
    ) {
      // Jeda 10 detik sebelum mencoba lagi
      await new Promise(resolve => setTimeout(resolve, 10000)); 
      attempts++;
      logger.info('Digiflazz', `Polling status untuk RefID: ${refId} (Attempt: ${attempts})`);

      const pollResponse = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), // Kirim permintaan yang sama untuk polling
      });
      const pollResult = await pollResponse.json();
      transactionData = pollResult.data;
    }

    const finalStatus = transactionData.status;
    const finalSn = transactionData.sn || '-';
    const finalMessage = transactionData.message || 'Tidak ada pesan dari provider.';

    if (finalStatus === 'Sukses') {
      logger.success('Digiflazz', `Transaksi Sukses! RefID: ${refId}, SN: ${finalSn}`);
      return { success: true, message: finalMessage, sn: finalSn };
    } else {
      logger.error('Digiflazz', `Transaksi Gagal. RefID: ${refId}, Status: ${finalStatus}, Pesan: ${finalMessage}`);
      return { success: false, message: `Transaksi Gagal (${finalStatus}): ${finalMessage}`, sn: finalSn };
    }

  } catch (error) {
    logger.error('Digiflazz', `Error fatal saat proses transaksi RefID: ${refId}`);
    logger.error('Digiflazz', error);
    return { success: false, message: 'Terjadi error internal saat menghubungi provider.', sn: '-' };
  }
}

/**
 * Mengecek status transaksi yang sudah ada di Digiflazz menggunakan ref_id.
 * @param {string} refId - ID referensi unik dari transaksi sebelumnya.
 * @returns {Promise<object>}
 */
async function checkTransactionStatus(refId) {
    logger.info('Digiflazz', `Checking status for ref_id: ${refId}`);

    // Body untuk cek status hanya memerlukan ref_id dan sign
    const body = JSON.stringify({
        username: settings.digiflazz.username,
        buyer_sku_code: "dum", // Wajib diisi, tapi bisa apa saja
        customer_no: "dum", // Wajib diisi, tapi bisa apa saja
        ref_id: refId,
        sign: md5(`${settings.digiflazz.username}${settings.digiflazz.apiKey}${refId}`)
    });

    try {
        const response = await fetch('https://api.digiflazz.com/v1/transaction', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: body,
        });

        const result = await response.json();
        return result.data || { status: 'Gagal', message: 'Gagal mendapatkan data dari Digiflazz' };

    } catch (error) {
        logger.error('Digiflazz', `Error checking transaction status: ${error}`);
        return { status: 'Error', message: 'Gagal terhubung ke server Digiflazz.' };
    }
}

/**
 * Mengecek saldo deposit di Digiflazz.
 * @returns {Promise<number|null>} Saldo deposit atau null jika gagal.
 */
async function checkBalance() {
  const { username, apiKey } = settings.digiflazz;
  // Signature untuk cek saldo menggunakan command "depo"
  const signature = crypto.createHash('md5').update(`${username}${apiKey}depo`).digest('hex');

  try {
    const response = await fetch('https://api.digiflazz.com/v1/cek-saldo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cmd: 'deposit',
        username: username,
        sign: signature,
      }),
    });

    const result = await response.json();

    if (result && result.data && typeof result.data.deposit !== 'undefined') {
      return result.data.deposit;
    } else {
      logger.error('Digiflazz', 'Gagal mengecek saldo. Respons tidak valid:', result);
      return null;
    }
  } catch (error) {
    logger.error('Digiflazz', 'Terjadi kesalahan fatal saat mengecek saldo Digiflazz:', error);
    return null;
  }
}


module.exports = {
  fetchProducts,
  getProductsFromCache,
  processTransaction,
  checkTransactionStatus, // Ekspor fungsi baru
  checkBalance, // Ekspor fungsi cek saldo
}; 