// File: TELE/src/utils/semarzonePay.js

const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const settings = require('../settings');
const logger = require('./logger');

const { apiUrl, merchantId, secretKey } = settings.semarzonePay;

/**
 * Membuat permintaan pembayaran baru ke API SemarzonePay.
 * @param {number} amount - Jumlah deposit.
 * @returns {Promise<{success: boolean, data: object|null, message: string}>}
 */
async function createPayment(amount) {
  if (!apiUrl || !merchantId || !secretKey) {
    logger.error('SemarzonePay', 'Konfigurasi API (apiUrl, merchantId, secretKey) belum lengkap di settings.js');
    return { success: false, data: null, message: 'Konfigurasi payment gateway di sisi bot belum lengkap.' };
  }

  const orderId = `DEPO-${uuidv4().substring(0, 12).toUpperCase()}`;

  const requestData = {
    amount: amount,
    order_id: orderId,
    // Customer details bisa ditambahkan jika API Anda mendukungnya
    // customer_name: 'Telegram User', 
  };

  const headers = {
    'X-MERCHANT-ID': merchantId,
    'X-SECRET-KEY': secretKey,
    'Content-Type': 'application/json',
  };

  const url = `${apiUrl}/create_payment`;
  logger.info('SemarzonePay', `Membuat permintaan pembayaran ke: ${url} untuk Order ID: ${orderId}`);

  try {
    const response = await axios.post(url, requestData, { headers });

    // Cek respons dari API Anda
    if (response.data.status !== 'success' || !response.data.data) {
      logger.error('SemarzonePay', 'Gagal membuat pembayaran. Respons tidak valid dari API Anda:');
      logger.error('SemarzonePay', JSON.stringify(response.data, null, 2));
      return { success: false, data: null, message: response.data.message || 'Respons dari API pembayaran tidak valid.' };
    }

    logger.success('SemarzonePay', `Pembayaran berhasil dibuat. TrxID: ${response.data.data.trx_id}`);
    
    // API Anda sudah mengembalikan semua data yang dibutuhkan, jadi kita bisa langsung meneruskannya.
    return { success: true, data: response.data.data, message: 'Permintaan pembayaran berhasil dibuat.' };

  } catch (error) {
    logger.error('SemarzonePay', 'Terjadi kesalahan saat menghubungi API pembayaran Anda:');
    if (error.response) {
      logger.error('SemarzonePay', `Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`);
      const errorMessage = error.response.data?.message || 'Gagal terhubung ke API pembayaran.';
      return { success: false, data: null, message: errorMessage };
    } else {
      logger.error('SemarzonePay', error.message);
      return { success: false, data: null, message: 'Gagal menghubungi API pembayaran Anda.' };
    }
  }
}

/**
 * Memeriksa status pembayaran yang ada di API SemarzonePay.
 * @param {string} trxId - ID Transaksi dari TokoPay (yang disimpan di database Anda).
 * @returns {Promise<{status: 'PAID' | 'PENDING' | 'FAILED' | 'ERROR', data: object|null, message: string}>}
 */
async function checkPaymentStatus(trxId) {
    if (!apiUrl || !merchantId || !secretKey) {
        logger.error('SemarzonePay', 'Konfigurasi API (apiUrl, merchantId, secretKey) belum lengkap di settings.js');
        return { status: 'ERROR', data: null, message: 'Konfigurasi payment gateway di sisi bot belum lengkap.' };
    }

    const headers = {
        'X-MERCHANT-ID': merchantId,
        'X-SECRET-KEY': secretKey,
    };

    const url = `${apiUrl}/check_payment_status?trx_id=${trxId}`;
    // logger.info('SemarzonePayCheck', `Checking TrxID: ${trxId}`);

    try {
        const response = await axios.get(url, { headers });

        if (response.data.status !== 'success' || !response.data.data) {
            return { status: 'ERROR', data: null, message: response.data.message || 'Respons tidak valid.' };
        }
        
        // Mengembalikan status dari API Anda (misal: 'PENDING', 'PAID', 'FAILED')
        return { status: response.data.data.status, data: response.data.data, message: 'Status berhasil diperiksa.' };

    } catch (error) {
        logger.error('SemarzonePayCheck', `Terjadi kesalahan saat memeriksa status untuk TrxID: ${trxId}`);
        if (error.response) {
          logger.error('SemarzonePayCheck', `Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`);
        } else {
          logger.error('SemarzonePayCheck', error.message);
        }
        return { status: 'ERROR', data: null, message: 'Gagal menghubungi API pembayaran Anda.' };
    }
}


module.exports = {
  createPayment,
  checkPaymentStatus,
}; 