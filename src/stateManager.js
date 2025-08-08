// File: TELE/src/stateManager.js

/**
 * State manager sederhana untuk melacak alur percakapan pengguna.
 * Kunci adalah ID pengguna (string), nilai adalah objek state.
 */
const userState = new Map();

module.exports = {
  userState,
}; 