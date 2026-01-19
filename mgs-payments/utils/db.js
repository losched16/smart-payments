const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'smart-payments.db');
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Initialize tables if they don't exist
const initTables = () => {
  try {
    require('../scripts/init-db');
  } catch (err) {
    console.error('Error initializing tables:', err);
  }
};

module.exports = db;
