const sqlite3 = require('sqlite3');
const path = require('path');

// Copied from sqlUtils.ts
function cleanSqlQuery(sql) {
  let result = '';
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      if (char === '\n' || char === '\r') {
        inLineComment = false;
        result += char;
      }
      i++;
      continue;
    }

    if (inBlockComment) {
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        i += 2;
      } else {
        i++;
      }
      continue;
    }

    if (inSingleQuote) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      if (char === "'") {
        if (nextChar === "'") {
          result += "''";
          i += 2;
          continue;
        }
        inSingleQuote = false;
      }
      result += char;
      i++;
      continue;
    }

    if (inDoubleQuote) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      if (char === '"') {
        inDoubleQuote = false;
      }
      result += char;
      i++;
      continue;
    }

    if (inBacktick) {
      if (char === '\\') {
        result += char + nextChar;
        i += 2;
        continue;
      }
      if (char === '`') {
        inBacktick = false;
      }
      result += char;
      i++;
      continue;
    }

    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      i += (char === '-' ? 2 : 1);
      continue;
    }

    if (char === "'") {
      inSingleQuote = true;
    } else if (char === '"') {
      inDoubleQuote = true;
    } else if (char === '`') {
      inBacktick = true;
    }

    result += char;
    i++;
  }

  return result.trim().replace(/;+$/, '').trim();
}

function splitSqlStatements(sql) {
  const statements = [];
  let currentStmt = '';
  let i = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const char = sql[i];
    const nextChar = sql[i + 1] || '';

    if (inLineComment) {
      currentStmt += char;
      if (char === '\n' || char === '\r') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      currentStmt += char;
      if (char === '*' && nextChar === '/') {
        inBlockComment = false;
        currentStmt += '/';
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (inSingleQuote) {
      if (char === '\\') {
        currentStmt += char + nextChar;
        i += 2;
        continue;
      }
      currentStmt += char;
      if (char === "'") {
        if (nextChar === "'") { currentStmt += "'"; i += 2; continue; }
        inSingleQuote = false;
      }
      i++;
      continue;
    }
    if (inDoubleQuote) {
      if (char === '\\') {
        currentStmt += char + nextChar;
        i += 2;
        continue;
      }
      currentStmt += char;
      if (char === '"') inDoubleQuote = false;
      i++;
      continue;
    }
    if (inBacktick) {
      if (char === '\\') {
        currentStmt += char + nextChar;
        i += 2;
        continue;
      }
      currentStmt += char;
      if (char === '`') inBacktick = false;
      i++;
      continue;
    }

    if (char === '/' && nextChar === '*') {
      inBlockComment = true;
      currentStmt += '/*';
      i += 2;
      continue;
    }
    if ((char === '-' && nextChar === '-') || char === '#') {
      inLineComment = true;
      currentStmt += char === '-' ? '--' : '#';
      i += (char === '-' ? 2 : 1);
      continue;
    }

    if (char === "'") { inSingleQuote = true; currentStmt += char; i++; continue; }
    if (char === '"') { inDoubleQuote = true; currentStmt += char; i++; continue; }
    if (char === '`') { inBacktick = true; currentStmt += char; i++; continue; }

    if (char === ';') {
      statements.push(currentStmt.trim());
      currentStmt = '';
      i++;
      continue;
    }

    currentStmt += char;
    i++;
  }

  if (currentStmt.trim()) {
    statements.push(currentStmt.trim());
  }

  return statements.filter(Boolean);
}

const dbPath = path.join(__dirname, 'tests/e2e/specs/test_challenger_real.db');
const db = new sqlite3.Database(dbPath);

console.log("Checking DB Path:", dbPath);

db.serialize(() => {
  db.run("CREATE TABLE IF NOT EXISTS test_chal (id INTEGER PRIMARY KEY, name TEXT, role TEXT)", (err) => {
    if (err) console.error("Create table error:", err);
  });
  
  db.run("INSERT OR IGNORE INTO test_chal (id, name, role) VALUES (1, 'Alice', 'admin')", (err) => {
    if (err) console.error("Insert error:", err);
  });

  const query = 'SELECT * FROM test_chal; -- trailing comment';
  console.log("Original query:", query);
  
  const statements = splitSqlStatements(query);
  console.log("splitSqlStatements returned:", statements);
  
  for (const stmt of statements) {
    const cleaned = cleanSqlQuery(stmt);
    console.log(`Statement: "${stmt}" -> Cleaned: "${cleaned}"`);
    if (!cleaned) {
      console.log("Skipping empty statement");
      continue;
    }
    
    db.all(cleaned, [], (err, rows) => {
      if (err) console.error("Clean query execution failed:", err);
      else console.log("Clean query results:", rows);
    });

    db.all(stmt, [], (err, rows) => {
      if (err) console.error("Unclean query execution failed:", err);
      else console.log("Unclean query results:", rows);
    });
  }
});

setTimeout(() => {
  db.close();
}, 1000);
