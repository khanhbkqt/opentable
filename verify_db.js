const sqlite3 = require('sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'tests/e2e/specs/test_challenger_real.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening DB:', err);
    process.exit(1);
  }
});

db.all("SELECT name FROM sqlite_master WHERE type='table'", [], (err, rows) => {
  if (err) {
    console.error('Error getting tables:', err);
    db.close();
    process.exit(1);
  }
  console.log('Tables:', rows);
  
  const hasTestChal = rows.some(r => r.name === 'test_chal');
  if (hasTestChal) {
    db.all("SELECT * FROM test_chal", [], (err, data) => {
      if (err) {
        console.error('Error querying test_chal:', err);
      } else {
        console.log('Rows in test_chal:', data);
      }
      db.close();
    });
  } else {
    db.close();
  }
});
