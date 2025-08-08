// File: TELE/src/utils/tokopay.js

const fetch = require('node-fetch');
const { v4: uuidv4 } = require('uuid');
const settings = require('../settings');
const logger = require('./logger');

const TOKOPAY_API_URL = 'https://api.tokopay.id/v1/order';

/**
 * Membuat permintaan pembayaran baru ke Tokopay.
 * @param {number} amount - Jumlah deposit.
 * @returns {Promise<{success: boolean, data: object|null, message: string}>}
 */
async function createPayment(amount) {
  const { merchantId, secretKey } = settings.tokopay;
  const refId = `DEP-${uuidv4().substring(0, 8).toUpperCase()}`;

  const params = new URLSearchParams({
    merchant: merchantId,
    secret: secretKey,
    ref_id: refId,
    nominal: amount,
    metode: 'QRISREALTIME'
  });

  const url = `${TOKOPAY_API_URL}?${params.toString()}`;
  logger.info('Tokopay', `Membuat permintaan pembayaran ke: ${url}`);

  try {
    // API Tokopay untuk membuat order menggunakan metode GET, bukan POST.
    const response = await fetch(url); // Default method adalah GET.
    const result = await response.json();

    // Di beberapa kasus, status bisa jadi string "0" atau angka 0.
    // Kita cek keduanya untuk keamanan.
    if ((result.status !== 'Success' && result.status != 1) || !result.data) {
      logger.error('Tokopay', 'Gagal membuat pembayaran. Respons tidak valid:');
      logger.error('Tokopay', JSON.stringify(result, null, 2));
      return { success: false, data: null, message: result.message || 'Respons dari API tidak valid.' };
    }

    logger.success('Tokopay', `Pembayaran berhasil dibuat. RefID: ${refId}, TrxID: ${result.data.trx_id}`);
    
    // Gabungkan refId yang kita buat dengan data respons dari Tokopay.
    // Ini PENTING agar fungsi polling tahu ID mana yang harus dicek.
    const finalData = {
        ...result.data,
        ref_id: refId 
    };

    return { success: true, data: finalData, message: 'Pembayaran berhasil dibuat.' };

  } catch (error) {
    logger.error('Tokopay', 'Terjadi kesalahan saat menghubungi API Tokopay:');
    logger.error('Tokopay', error);
    return { success: false, data: null, message: 'Gagal menghubungi API Tokopay.' };
  }
}

/**
 * Memeriksa status pembayaran yang ada di Tokopay.
 * @param {string} refId - ID Referensi transaksi yang dibuat sebelumnya.
 * @param {number} amount - Nominal transaksi yang dibuat.
 * @returns {Promise<{status: string, data: object|null, message: string}>}
 */
async function checkPaymentStatus(refId, amount) {
  const { merchantId, secretKey } = settings.tokopay;

  const params = new URLSearchParams({
    merchant: merchantId,
    secret: secretKey,
    ref_id: refId,
    nominal: amount,
    metode: 'QRISREALTIME'
  });

  const url = `${TOKOPAY_API_URL}?${params.toString()}`;
  
  try {
    const response = await fetch(url);
    const result = await response.json();

    // Log setiap kali pengecekan dilakukan untuk debugging
    // logger.info('TokopayCheck', `Checking RefID: ${refId}, Status: ${result?.data?.status || 'Unknown'}`);

    if ((result.status !== 'Success' && result.status != 1) || !result.data) {
      return { status: 'Gagal', data: null, message: result.message || 'Respons dari API tidak valid.' };
    }

    return { status: result.data.status, data: result.data, message: 'Status berhasil diperiksa.' };

  } catch (error) {
    logger.error('TokopayCheck', `Terjadi kesalahan saat memeriksa status untuk RefID: ${refId}`);
    logger.error('TokopayCheck', error);
    return { status: 'Error', data: null, message: 'Gagal menghubungi API Tokopay.' };
  }
}

module.exports = {
  createPayment,
  checkPaymentStatus,
}; 