// File: TELE/src/utils/format.js

/**
 * Memformat angka menjadi format mata uang Rupiah (contoh: Rp 10.000).
 * @param {number} number - Angka yang akan diformat.
 * @returns {string} String dalam format mata uang.
 */
function toRupiah(number) {
  if (isNaN(number)) {
    return 'Rp 0';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(number);
}

module.exports = {
  toRupiah,
}; 