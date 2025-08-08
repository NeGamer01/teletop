// File: TELE/src/utils/database.js

const settings = require('../settings');

let dbHandler;

// Memilih handler yang sesuai berdasarkan pengaturan.
if (settings.database.useMongodb) {
  dbHandler = require('../db/mongo-handler');
} else {
  dbHandler = require('../db/json-handler');
}

// Mengekspor semua fungsi dari handler yang terpilih.
// Ini memungkinkan kita memanggil, misalnya, `database.connect()`
// tanpa perlu tahu apakah itu JSON atau MongoDB.
module.exports = dbHandler; 