import { splitSqlStatements, substituteParams, extractNamedParams } from '../src/shared/sqlUtils';

// Re-implementation of formatSqlValue from useQueryExecutor.ts
function formatSqlValue(val: any, type: string): string {
  if (val === null || val === undefined) return 'NULL';
  const cleanType = type.toLowerCase();
  const isNumeric =
    cleanType.includes('int') ||
    cleanType.includes('num') ||
    cleanType.includes('double') ||
    cleanType.includes('float') ||
    cleanType.includes('decimal') ||
    cleanType.includes('real');

  if (typeof val === 'string' && val.trim() === '') {
    if (isNumeric) {
      return 'NULL';
    }
  }

  if (isNumeric) {
    return isNaN(Number(val)) ? 'NULL' : String(val);
  }
  if (cleanType.includes('bool')) {
    return val === 'true' || val === true || val === 1 || val === '1' ? 'TRUE' : 'FALSE';
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

// Re-implementation of compileTransactionSql from useQueryExecutor.ts
// (Note: we simulate connection state since it's used inside the original function)
const compileTransactionSqlMock = (
  pendingChanges: any,
  originalRows: any[],
  columns: { name: string; type: string }[],
  tableName: string,
  dialect: string,
  pkNamesOverride?: string[]
): string => {
  const pkNames = pkNamesOverride || ['id']; // mock connection schema lookup
  const statements: string[] = []

  // Deletions
  pendingChanges.deletedRowIndices.forEach((idx: number) => {
    const row = originalRows[idx]
    const where = pkNames.map(pk => {
      const colType = columns.find(c => c.name === pk)?.type || 'integer'
      return `"${pk}" = ${formatSqlValue(row[pk], colType)}`
    }).join(' AND ')
    statements.push(`DELETE FROM "${tableName}" WHERE ${where};`)
  })

  // Insertions
  Object.values(pendingChanges.insertedRows).forEach((rowData: any) => {
    const cols = Object.keys(rowData).filter(c => rowData[c].trim() !== '')
    if (cols.length === 0) {
      if (/mysql/i.test(dialect)) {
        statements.push(`INSERT INTO "${tableName}" () VALUES ();`)
      } else {
        statements.push(`INSERT INTO "${tableName}" DEFAULT VALUES;`)
      }
      return
    }
    const colsEscaped = cols.map(c => `"${c}"`)
    const vals = cols.map(colName => {
      const val = rowData[colName]
      const colType = columns.find(c => c.name === colName)?.type || 'text'
      return formatSqlValue(val, colType)
    })
    statements.push(`INSERT INTO "${tableName}" (${colsEscaped.join(', ')}) VALUES (${vals.join(', ')});`)
  })

  // Updates
  const groupedUpdates: Record<number, Record<string, any>> = {}
  Object.entries(pendingChanges.updatedCells).forEach(([key, change]: [string, any]) => {
    const [rowIdxStr, colName] = key.split('-')
    const rowIdx = Number(rowIdxStr)
    if (!groupedUpdates[rowIdx]) groupedUpdates[rowIdx] = {}
    groupedUpdates[rowIdx][colName] = change.newValue
  })

  Object.entries(groupedUpdates).forEach(([rowIdxStr, changes]) => {
    const rowIdx = Number(rowIdxStr)
    const row = originalRows[rowIdx]
    const setClause = Object.entries(changes).map(([col, val]) => {
      const colType = columns.find(c => c.name === col)?.type || 'text'
      return `"${col}" = ${formatSqlValue(val, colType)}`
    }).join(', ')
    const where = pkNames.map(pk => {
      const colType = columns.find(c => c.name === pk)?.type || 'integer'
      return `"${pk}" = ${formatSqlValue(row[pk], colType)}`
    }).join(' AND ')
    statements.push(`UPDATE "${tableName}" SET ${setClause} WHERE ${where};`)
  })

  if (statements.length === 0) return ''

  // Dialect specific blocks
  let begin = 'BEGIN TRANSACTION;'
  let commit = 'COMMIT;'
  if (/postgres/i.test(dialect)) {
    begin = 'BEGIN;'
  } else if (/mysql/i.test(dialect)) {
    begin = 'START TRANSACTION;'
  }

  return `${begin}\n${statements.join('\n')}\n${commit}`
}

function runTests() {
  console.log('--- STRESS TESTS START ---');

  // ==========================================
  // 1. SQL SPLITTING TESTS
  // ==========================================
  console.log('\n--- 1. splitSqlStatements ---');
  const splitCases = [
    {
      name: 'Standard queries',
      sql: 'SELECT * FROM users; SELECT * FROM products;',
      expected: ['SELECT * FROM users', 'SELECT * FROM products']
    },
    {
      name: 'Quotes with semicolons',
      sql: "SELECT 'val;1', \"val;2\", `val;3` FROM test;",
      expected: ["SELECT 'val;1', \"val;2\", `val;3` FROM test"]
    },
    {
      name: 'Escaped quotes & double single quotes',
      sql: "SELECT 'escaped\\'quote;value', 'double''single;quote' FROM test; SELECT 1;",
      expected: ["SELECT 'escaped\\'quote;value', 'double''single;quote' FROM test", "SELECT 1"]
    },
    {
      name: 'Line comments with semicolons',
      sql: "SELECT 1; -- comment with ; semicolon\nSELECT 2; # comment with ; semicolon\nSELECT 3;",
      expected: ["SELECT 1", "-- comment with ; semicolon\nSELECT 2", "# comment with ; semicolon\nSELECT 3"]
    },
    {
      name: 'Block comments with semicolons',
      sql: "SELECT 1; /* comment with ; semicolon */ SELECT 2;",
      expected: ["SELECT 1", "/* comment with ; semicolon */ SELECT 2"]
    },
    {
      name: 'Multiple trailing semicolons & empty statements',
      sql: "SELECT 1;;;;SELECT 2;",
      expected: ["SELECT 1", "SELECT 2"]
    },
    {
      name: 'Nested quotes with semicolons',
      sql: "SELECT 'nested \"quote;inside\"' FROM t; SELECT 2;",
      expected: ["SELECT 'nested \"quote;inside\"' FROM t", "SELECT 2"]
    }
  ];

  for (const tc of splitCases) {
    const res = splitSqlStatements(tc.sql);
    const passed = JSON.stringify(res) === JSON.stringify(tc.expected);
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${tc.name}`);
    if (!passed) {
      console.log(`  Input: ${tc.sql}`);
      console.log(`  Expected: ${JSON.stringify(tc.expected)}`);
      console.log(`  Actual  : ${JSON.stringify(res)}`);
    }
  }

  // ==========================================
  // 2. PARAMETER EXTRACTION & REPLACEMENT TESTS
  // ==========================================
  console.log('\n--- 2. extractNamedParams & substituteParams ---');
  const paramCases = [
    {
      name: 'Extract normal parameters',
      sql: 'SELECT * FROM users WHERE name = :name AND age > :age',
      expectedParams: ['name', 'age']
    },
    {
      name: 'Ignore Postgres cast ::',
      sql: 'SELECT name::text FROM users WHERE id = :id',
      expectedParams: ['id']
    },
    {
      name: 'Ignore params inside single quotes',
      sql: "SELECT ':ignored_param' FROM users WHERE id = :id",
      expectedParams: ['id']
    },
    {
      name: 'Ignore params inside comments',
      sql: "SELECT 1 FROM users WHERE id = :id -- :ignored_comment\n/* :ignored_block */",
      expectedParams: ['id']
    }
  ];

  for (const tc of paramCases) {
    const res = extractNamedParams(tc.sql);
    const passed = JSON.stringify(res.sort()) === JSON.stringify(tc.expectedParams.sort());
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${tc.name}`);
    if (!passed) {
      console.log(`  Input: ${tc.sql}`);
      console.log(`  Expected: ${JSON.stringify(tc.expectedParams)}`);
      console.log(`  Actual  : ${JSON.stringify(res)}`);
    }
  }

  console.log('\n--- 2.2 substituteParams (Injection & Edge Cases) ---');
  const substCases = [
    {
      name: 'Normal substitution',
      sql: 'SELECT * FROM users WHERE name = :name AND age > :age',
      values: { name: "'Alice'", age: '25' },
      expected: "SELECT * FROM users WHERE name = 'Alice' AND age > 25"
    },
    {
      name: 'SQL Injection in param values',
      sql: 'SELECT * FROM users WHERE name = :name',
      values: { name: "' OR 1=1; DROP TABLE users; --" },
      expected: "SELECT * FROM users WHERE name = ' OR 1=1; DROP TABLE users; --"
    },
    {
      name: 'Mismatched params',
      sql: 'SELECT * FROM users WHERE id = :id AND status = :status',
      values: { id: '1' },
      expected: "SELECT * FROM users WHERE id = 1 AND status = :status"
    }
  ];

  for (const tc of substCases) {
    const res = substituteParams(tc.sql, tc.values);
    const passed = res === tc.expected;
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${tc.name}`);
    if (!passed) {
      console.log(`  Expected: "${tc.expected}"`);
      console.log(`  Actual  : "${res}"`);
    }
  }

  // ==========================================
  // 3. TRANSACTION SQL GENERATION TESTS
  // ==========================================
  console.log('\n--- 3. compileTransactionSql ---');
  
  const originalRows = [
    { id: 1, name: 'Alice Smith', role: 'admin' },
    { id: 2, name: 'Bob Jones', role: 'user' }
  ];
  const columns = [
    { name: 'id', type: 'integer' },
    { name: 'name', type: 'text' },
    { name: 'role', type: 'text' }
  ];

  // Stress-test: Multiple ops queued (edit, delete, insert)
  const pendingChanges = {
    deletedRowIndices: [1], // delete Bob
    insertedRows: {
      0: { id: '3', name: 'Charlie Brown', role: 'guest' }
    },
    updatedCells: {
      '0-name': { oldValue: 'Alice Smith', newValue: 'Alice Updated' }
    }
  };

  const sqlPostgres = compileTransactionSqlMock(pendingChanges, originalRows, columns, 'users', 'PostgreSQL');
  const sqlMysql = compileTransactionSqlMock(pendingChanges, originalRows, columns, 'users', 'MySQL');
  const sqlSqlite = compileTransactionSqlMock(pendingChanges, originalRows, columns, 'users', 'SQLite');

  console.log('PostgreSQL Batch:');
  console.log(sqlPostgres);
  console.log('\nMySQL Batch:');
  console.log(sqlMysql);
  console.log('\nSQLite Batch:');
  console.log(sqlSqlite);

  // Assertions on transaction SQL output
  const hasDelete = sqlPostgres.includes('DELETE FROM "users" WHERE "id" = 2;');
  const hasInsert = sqlPostgres.includes('INSERT INTO "users" ("id", "name", "role") VALUES (3, \'Charlie Brown\', \'guest\');');
  const hasUpdate = sqlPostgres.includes('UPDATE "users" SET "name" = \'Alice Updated\' WHERE "id" = 1;');

  const passedTransaction = hasDelete && hasInsert && hasUpdate;
  console.log(`\n[${passedTransaction ? 'PASS' : 'FAIL'}] Transaction Generation (has DELETE, INSERT, UPDATE in Postgres)`);
  if (!passedTransaction) {
    console.log(`  Missing some parts: delete=${hasDelete}, insert=${hasInsert}, update=${hasUpdate}`);
  }

  // Test empty inserts
  const emptyInsertChanges = {
    deletedRowIndices: [],
    insertedRows: {
      0: { id: '', name: '  ', role: '' }
    },
    updatedCells: {}
  };
  const emptyInsertSql = compileTransactionSqlMock(emptyInsertChanges, originalRows, columns, 'users', 'PostgreSQL');
  console.log('\nEmpty Insert Sql (Postgres):');
  console.log(emptyInsertSql);
  const passedEmptyInsert = emptyInsertSql.includes('INSERT INTO "users" DEFAULT VALUES;');
  console.log(`[${passedEmptyInsert ? 'PASS' : 'FAIL'}] Empty Insert Default Values`);

  // ==========================================
  // 4. GRID ALIGNMENT & CELL EDIT STRESS TEST
  // ==========================================
  console.log('\n--- 4. Grid Alignment & Cell Edit Bug Simulation ---');
  
  // Simulation:
  // 1. We have 2 original rows: Alice (id:1) and Bob (id:2)
  // 2. We insert 1 row: Charlie (id:3)
  // 3. Display Rows contains:
  //    - Display index 0: Charlie (inserted)
  //    - Display index 1: Alice (original row 0)
  //    - Display index 2: Bob (original row 1)
  // 4. User double clicks and edits Alice's name (which is display index 1)
  //    The frontend saves the edit using the display index `1` as rowIdx:
  //    `pendingChanges.updatedCells['1-name'] = { oldValue: 'Alice Smith', newValue: 'Alice Edited' }`
  
  const simulationPendingChanges = {
    deletedRowIndices: [],
    insertedRows: {
      0: { id: '3', name: 'Charlie Brown', role: 'guest' }
    },
    updatedCells: {
      '1-name': { oldValue: 'Alice Smith', newValue: 'Alice Edited' } // Saved using display rowIdx 1
    }
  };

  // Bug A: displayRows rendering lookup
  // displayRows maps paginatedRows (original rows) using their original index `idx` (0 for Alice, 1 for Bob).
  // Alice: idx = 0. Looks up `updatedCells['0-name']`. But the change is at `'1-name'`.
  // Bob: idx = 1. Looks up `updatedCells['1-name']`. Finds `'1-name'` value ('Alice Edited').
  
  const displayRowsMock = [
    // Inserted rows
    ...Object.entries(simulationPendingChanges.insertedRows).map(([key, val]) => ({
      ...val,
      _grid_row_status: 'inserted',
      _grid_row_index: Number(key)
    })),
    // Original rows
    ...originalRows.map((row, idx) => {
      const updatedRow = { ...row, _grid_row_status: 'original', _grid_row_index: idx };
      // Check if updatedCell lookup matches what handleCellSave stored
      if (simulationPendingChanges.updatedCells[`${idx}-name` as keyof typeof simulationPendingChanges.updatedCells]) {
        updatedRow.name = (simulationPendingChanges.updatedCells as any)[`${idx}-name`].newValue;
      }
      return updatedRow;
    })
  ];

  console.log('Display Rows mapping result:');
  console.log(displayRowsMock);
  
  const aliceRow = displayRowsMock.find(r => r.id === 1);
  const bobRow = displayRowsMock.find(r => r.id === 2);
  
  const aliceUpdatedInUI = aliceRow?.name === 'Alice Edited';
  const bobUpdatedInUI = bobRow?.name === 'Alice Edited';
  
  console.log(`- Was Alice updated in UI? ${aliceUpdatedInUI ? 'YES' : 'NO'} (Expected: YES)`);
  console.log(`- Was Bob updated in UI? ${bobUpdatedInUI ? 'YES' : 'NO'} (Expected: NO)`);

  // Bug B: compileTransactionSql updates the wrong database row
  // It iterates over `updatedCells`, parses `rowIdx` (1 in this case),
  // and updates `originalRows[rowIdx]` which is `originalRows[1]` (Bob!).
  const updateSql = compileTransactionSqlMock(simulationPendingChanges, originalRows, columns, 'users', 'PostgreSQL');
  console.log('\nGenerated Update SQL for simulated edit:');
  console.log(updateSql);

  const updatedBobInDB = updateSql.includes('UPDATE "users" SET "name" = \'Alice Edited\' WHERE "id" = 2;');
  const updatedAliceInDB = updateSql.includes('UPDATE "users" SET "name" = \'Alice Edited\' WHERE "id" = 1;');
  
  console.log(`- Will Bob be updated in DB? ${updatedBobInDB ? 'YES' : 'NO'} (Expected: NO)`);
  console.log(`- Will Alice be updated in DB? ${updatedAliceInDB ? 'YES' : 'NO'} (Expected: YES)`);

  const gridAlignmentBugConfirmed = bobUpdatedInUI && updatedBobInDB && !aliceUpdatedInUI && !updatedAliceInDB;
  console.log(`\n[${gridAlignmentBugConfirmed ? 'CONFIRMED' : 'FAILED'}] Grid Alignment / Cell Edit Bug Mismatch Confirmed!`);

  // Bug C: Crash when editing index that exceeds originalRows length
  // If user edits Bob (display index 2).
  // pendingChanges.updatedCells['2-name'] is saved.
  // compileTransactionSqlMock parses rowIdx = 2, accesses `originalRows[2]` which is undefined.
  console.log('\nTesting crash scenario for display index exceeding original rows length:');
  const crashPendingChanges = {
    deletedRowIndices: [],
    insertedRows: {
      0: { id: '3', name: 'Charlie Brown', role: 'guest' }
    },
    updatedCells: {
      '2-name': { oldValue: 'Bob Jones', newValue: 'Bob Edited' } // Bob is display index 2
    }
  };

  try {
    compileTransactionSqlMock(crashPendingChanges, originalRows, columns, 'users', 'PostgreSQL');
    console.log('[FAIL] compileTransactionSql did not throw an error on out of bounds index!');
  } catch (err: any) {
    console.log(`[PASS] compileTransactionSql correctly threw error as expected: "${err.message}"`);
  }

  console.log('\n--- STRESS TESTS END ---');
}

runTests();
