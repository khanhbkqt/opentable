const sqlite3 = require('sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'test_verify.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Connection failed:', err);
    process.exit(1);
  }
  console.log('Connected to SQLite.');
});

db.serialize(() => {
  db.run('DROP TABLE IF EXISTS test_chal;');
  db.run('CREATE TABLE test_chal (id INTEGER PRIMARY KEY, name TEXT, role TEXT);');
  db.run("INSERT INTO test_chal (id, name, role) VALUES (1, 'Alice', 'admin');");

  db.all('SELECT * FROM test_chal;', [], (err, rows) => {
    if (err) {
      console.error('Select failed:', err);
    } else {
      console.log('Current rows:', rows);
    }
    
    // Run the update
    const sql = `BEGIN TRANSACTION;
UPDATE "test_chal" SET "name" = 'Alice''s Quote' WHERE "id" = '1';
COMMIT;`;
    
    // Split statements and run them in sequence
    const statements = sql.split(';').map(s => s.trim()).filter(Boolean);
    
    runStatements(statements, 0);
  });
});

function runStatements(statements, index) {
  if (index >= statements.length) {
    // Verify
    db.all('SELECT * FROM test_chal;', [], (err, rows) => {
      if (err) {
        console.error('Verify failed:', err);
      } else {
        console.log('Rows after update:', rows);
      }
      db.close();
    });
    return;
  }
  
  const stmt = statements[index];
  console.log(`Executing: ${stmt}`);
  db.run(stmt, [], (err) => {
    if (err) {
      console.error(`Statement ${index} failed:`, err);
    } else {
      console.log(`Statement ${index} succeeded.`);
    }
    runStatements(statements, index + 1);
  });
}
