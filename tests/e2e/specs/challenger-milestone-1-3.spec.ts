import { test, expect } from '@playwright/test';
import { splitSqlStatements, substituteParams, cleanSqlQuery, extractNamedParams } from '../../../src/shared/sqlUtils';

// Re-implemented exact logic of compileTransactionSql and formatSqlValue from useQueryExecutor.ts
// to test its correctness offline with various mock store values.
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

function compileTransactionSql(
  pendingChanges: any,
  originalRows: any[],
  columns: { name: string; type: string }[],
  tableName: string,
  dialect: string,
  schemaTables: any[] // passed explicitly for mocking
): string {
  const cleanTableName = tableName.replace(/[`"]/g, '')
  const tableSchema = schemaTables.find((t) => t.name.replace(/[`"]/g, '') === cleanTableName)
  const pkColumns = tableSchema?.columns.filter((c: any) => c.isPrimaryKey) || []
  const pkNames = pkColumns.length > 0 ? pkColumns.map((c: any) => c.name) : ['id']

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

test.describe('Challenger Milestone 1 Verification', () => {

  test.describe('SQL Splitting (splitSqlStatements)', () => {
    test('splits multiple basic SQL queries', () => {
      const sql = 'SELECT * FROM users; SELECT * FROM products;';
      const result = splitSqlStatements(sql);
      expect(result).toEqual([
        'SELECT * FROM users',
        'SELECT * FROM products'
      ]);
    });

    test('ignores semicolons inside single quotes', () => {
      const sql = "SELECT 'hello; world' AS greeting; SELECT 1;";
      const result = splitSqlStatements(sql);
      expect(result).toEqual([
        "SELECT 'hello; world' AS greeting",
        "SELECT 1"
      ]);
    });

    test('ignores semicolons inside double quotes', () => {
      const sql = 'SELECT "hello; world" AS greeting; SELECT 1;';
      const result = splitSqlStatements(sql);
      expect(result).toEqual([
        'SELECT "hello; world" AS greeting',
        'SELECT 1'
      ]);
    });

    test('ignores semicolons inside backticks', () => {
      const sql = 'SELECT `hello; world` AS greeting; SELECT 1;';
      const result = splitSqlStatements(sql);
      expect(result).toEqual([
        'SELECT `hello; world` AS greeting',
        'SELECT 1'
      ]);
    });

    test('handles escaped single quotes', () => {
      // Escape via \'
      const sql1 = "SELECT 'hello\\'s; world' AS val; SELECT 2;";
      expect(splitSqlStatements(sql1)).toEqual([
        "SELECT 'hello\\'s; world' AS val",
        "SELECT 2"
      ]);

      // Escape via ''
      const sql2 = "SELECT 'hello''s; world' AS val; SELECT 2;";
      expect(splitSqlStatements(sql2)).toEqual([
        "SELECT 'hello''s; world' AS val",
        "SELECT 2"
      ]);
    });

    test('handles escaped backslash followed by closing single quote (BUG)', () => {
      const sql3 = "SELECT 'hello\\\\'; SELECT 2;";
      expect(splitSqlStatements(sql3)).toEqual([
        "SELECT 'hello\\\\'",
        "SELECT 2"
      ]);
    });

    test('handles escaped double quotes and backticks', () => {
      const sqlDouble = 'SELECT "hello\\"s; world" AS val; SELECT 2;';
      expect(splitSqlStatements(sqlDouble)).toEqual([
        'SELECT "hello\\"s; world" AS val',
        'SELECT 2'
      ]);

      const sqlBacktick = 'SELECT `hello\\`s; world` AS val; SELECT 2;';
      expect(splitSqlStatements(sqlBacktick)).toEqual([
        'SELECT `hello\\`s; world` AS val',
        'SELECT 2'
      ]);
    });

    test('handles escaped backslash followed by closing double quote (BUG)', () => {
      const sql = 'SELECT "hello\\\\"; SELECT 2;';
      expect(splitSqlStatements(sql)).toEqual([
        'SELECT "hello\\\\"',
        'SELECT 2'
      ]);
    });

    test('handles escaped backslash followed by closing backtick (BUG)', () => {
      const sql = 'SELECT `hello\\\\`; SELECT 2;';
      expect(splitSqlStatements(sql)).toEqual([
        'SELECT `hello\\\\`',
        'SELECT 2'
      ]);
    });

    test('ignores semicolons inside line comments (-- and #)', () => {
      const sqlDash = 'SELECT 1; -- comment; with semicolon\nSELECT 2;';
      expect(splitSqlStatements(sqlDash)).toEqual([
        'SELECT 1',
        '-- comment; with semicolon\nSELECT 2'
      ]);

      const sqlHash = 'SELECT 1; # comment; with semicolon\nSELECT 2;';
      expect(splitSqlStatements(sqlHash)).toEqual([
        'SELECT 1',
        '# comment; with semicolon\nSELECT 2'
      ]);
    });

    test('ignores semicolons inside block comments', () => {
      const sql = 'SELECT 1; /* block comment; with semicolon */ SELECT 2;';
      expect(splitSqlStatements(sql)).toEqual([
        'SELECT 1',
        '/* block comment; with semicolon */ SELECT 2'
      ]);
    });

    test('handles unclosed quotes gracefully', () => {
      const sql = "SELECT 'unclosed; quote; SELECT 2;";
      // The whole string is consumed in the single quote state until the end
      expect(splitSqlStatements(sql)).toEqual([
        "SELECT 'unclosed; quote; SELECT 2;"
      ]);
    });

    test('handles unclosed block comments gracefully', () => {
      const sql = 'SELECT 1; /* unclosed; block; comment';
      expect(splitSqlStatements(sql)).toEqual([
        'SELECT 1',
        '/* unclosed; block; comment'
      ]);
    });

    test('handles multiple consecutive semicolons', () => {
      const sql = 'SELECT 1;;;SELECT 2;';
      expect(splitSqlStatements(sql)).toEqual([
        'SELECT 1',
        'SELECT 2'
      ]);
    });
  });

  test.describe('SQL Parameter Replacement (substituteParams)', () => {
    test('substitutes basic parameters', () => {
      const sql = 'SELECT * FROM users WHERE id = :id AND name = :name;';
      const values = { id: '42', name: 'Alice' };
      expect(substituteParams(sql, values)).toBe("SELECT * FROM users WHERE id = 42 AND name = Alice;");
    });

    test('ignores Postgres typecast double colons', () => {
      const sql = 'SELECT :id::integer AS id_val;';
      const values = { id: '42' };
      expect(substituteParams(sql, values)).toBe("SELECT 42::integer AS id_val;");
    });

    test('ignores parameters inside single/double quotes and backticks', () => {
      const sql = "SELECT :param, ':param', \":param\", `:param`;";
      const values = { param: 'val' };
      expect(substituteParams(sql, values)).toBe("SELECT val, ':param', \":param\", `:param`;");
    });

    test('ignores parameters inside line and block comments', () => {
      const sql = `
        SELECT :param; -- comment :param
        /* block :param comment */
        SELECT :param;
      `;
      const values = { param: 'val' };
      expect(substituteParams(sql, values).trim()).toBe(`
        SELECT val; -- comment :param
        /* block :param comment */
        SELECT val;
      `.trim());
    });

    test('handles parameter values with SQL injection or special characters', () => {
      const sql = 'SELECT * FROM users WHERE name = :name;';
      
      // SQL Injection: quote payload
      const valuesInjection = { name: "Alice' OR '1'='1" };
      // Note: substituteParams just performs a direct replacement. It doesn't auto-escape parameter values.
      // We must check if this behaves as a direct replacement.
      expect(substituteParams(sql, valuesInjection)).toBe("SELECT * FROM users WHERE name = Alice' OR '1'='1;");

      // Semicolon inside value
      const valuesSemicolon = { name: "Alice; DROP TABLE users;" };
      expect(substituteParams(sql, valuesSemicolon)).toBe("SELECT * FROM users WHERE name = Alice; DROP TABLE users;;");
    });

    test('retains placeholder if parameter value is missing', () => {
      const sql = 'SELECT * FROM users WHERE id = :id AND name = :name;';
      const values = { id: '12' };
      expect(substituteParams(sql, values)).toBe("SELECT * FROM users WHERE id = 12 AND name = :name;");
    });

    test('handles escaped backslash followed by closing quote in substituteParams (BUG)', () => {
      const sql = "SELECT 'hello\\\\'; SELECT :param;";
      expect(substituteParams(sql, { param: 'val' })).toBe("SELECT 'hello\\\\'; SELECT val;");
    });

    test('handles escaped backslash followed by closing quote in cleanSqlQuery (BUG)', () => {
      const sql = "SELECT 'hello\\\\'; -- trailing comment";
      expect(cleanSqlQuery(sql)).toBe("SELECT 'hello\\\\'");
    });

    test('handles escaped backslash followed by closing quote in extractNamedParams (BUG)', () => {
      const sql = "SELECT 'hello\\\\'; SELECT :param;";
      expect(extractNamedParams(sql)).toEqual(['param']);
    });
  });

  test.describe('Cell Editing Transaction Buffer (compileTransactionSql)', () => {
    const columns = [
      { name: 'id', type: 'integer' },
      { name: 'name', type: 'text' },
      { name: 'is_admin', type: 'boolean' },
      { name: 'age', type: 'integer' }
    ];

    const schemaTables = [
      {
        name: 'users',
        columns: [
          { name: 'id', type: 'integer', isPrimaryKey: true },
          { name: 'name', type: 'text', isPrimaryKey: false },
          { name: 'is_admin', type: 'boolean', isPrimaryKey: false },
          { name: 'age', type: 'integer', isPrimaryKey: false }
        ]
      }
    ];

    const originalRows = [
      { id: 1, name: 'Alice', is_admin: true, age: 30 },
      { id: 2, name: 'Bob', is_admin: false, age: 25 },
      { id: 3, name: 'Charlie', is_admin: false, age: 40 }
    ];

    test('generates correct batch SQL for edit, delete, insert operations combined', () => {
      const pendingChanges = {
        updatedCells: {
          '0-name': { oldValue: 'Alice', newValue: "Alice's New Name" },
          '0-age': { oldValue: 30, newValue: 31 }
        },
        insertedRows: {
          '0': { id: '4', name: 'Diana', is_admin: 'true', age: '28' }
        },
        deletedRowIndices: [2] // Bob is idx 1, Charlie is idx 2
      };

      const sql = compileTransactionSql(
        pendingChanges,
        originalRows,
        columns,
        'users',
        'PostgreSQL',
        schemaTables
      );

      // Deletions first, then insertions, then updates.
      // Dialect PostgreSQL -> BEGIN / COMMIT
      const expectedLines = [
        'BEGIN;',
        'DELETE FROM "users" WHERE "id" = 3;',
        'INSERT INTO "users" ("id", "name", "is_admin", "age") VALUES (4, \'Diana\', TRUE, 28);',
        'UPDATE "users" SET "name" = \'Alice\'\'s New Name\', "age" = 31 WHERE "id" = 1;',
        'COMMIT;'
      ];

      expect(sql).toBe(expectedLines.join('\n'));
    });

    test('supports different database dialects', () => {
      const pendingChanges = {
        updatedCells: {
          '0-name': { oldValue: 'Alice', newValue: 'Alice Renamed' }
        },
        insertedRows: {},
        deletedRowIndices: []
      };

      // MySQL -> START TRANSACTION
      const mysqlSql = compileTransactionSql(pendingChanges, originalRows, columns, 'users', 'MySQL', schemaTables);
      expect(mysqlSql).toContain('START TRANSACTION;');

      // Postgres -> BEGIN
      const pgSql = compileTransactionSql(pendingChanges, originalRows, columns, 'users', 'PostgreSQL', schemaTables);
      expect(pgSql).toContain('BEGIN;');

      // SQLite/others -> BEGIN TRANSACTION
      const sqliteSql = compileTransactionSql(pendingChanges, originalRows, columns, 'users', 'SQLite', schemaTables);
      expect(sqliteSql).toContain('BEGIN TRANSACTION;');
    });

    test('handles default value insert for empty insertion row', () => {
      const pendingChanges = {
        updatedCells: {},
        insertedRows: {
          '0': { id: '', name: '', is_admin: '', age: '' }
        },
        deletedRowIndices: []
      };

      // MySQL -> INSERT INTO "tableName" () VALUES ();
      const mysqlSql = compileTransactionSql(pendingChanges, originalRows, columns, 'users', 'MySQL', schemaTables);
      expect(mysqlSql).toContain('INSERT INTO "users" () VALUES ();');

      // Others -> INSERT INTO "tableName" DEFAULT VALUES;
      const pgSql = compileTransactionSql(pendingChanges, originalRows, columns, 'users', 'PostgreSQL', schemaTables);
      expect(pgSql).toContain('INSERT INTO "users" DEFAULT VALUES;');
    });

    test('handles datatypes correctly including escaping quotes, numeric validation, and booleans', () => {
      const pendingChanges = {
        updatedCells: {
          '1-name': { oldValue: 'Bob', newValue: "Bob's Burger" },
          '1-is_admin': { oldValue: false, newValue: 'true' },
          '1-age': { oldValue: 25, newValue: 'not-a-number' }
        },
        insertedRows: {},
        deletedRowIndices: []
      };

      const sql = compileTransactionSql(pendingChanges, originalRows, columns, 'users', 'PostgreSQL', schemaTables);
      // "name" = 'Bob''s Burger'
      // "is_admin" = TRUE
      // "age" = NULL (due to not-a-number)
      expect(sql).toContain(`"name" = 'Bob''s Burger'`);
      expect(sql).toContain(`"is_admin" = TRUE`);
      expect(sql).toContain(`"age" = NULL`);
    });

    test('uses composite primary keys for where clause when specified in schemaTables', () => {
      const compositeSchema = [
        {
          name: 'composite_table',
          columns: [
            { name: 'tenant_id', type: 'integer', isPrimaryKey: true },
            { name: 'user_id', type: 'integer', isPrimaryKey: true },
            { name: 'val', type: 'text', isPrimaryKey: false }
          ]
        }
      ];

      const compositeCols = [
        { name: 'tenant_id', type: 'integer' },
        { name: 'user_id', type: 'integer' },
        { name: 'val', type: 'text' }
      ];

      const compositeRows = [
        { tenant_id: 100, user_id: 1, val: 'foo' }
      ];

      const pendingChanges = {
        updatedCells: {
          '0-val': { oldValue: 'foo', newValue: 'bar' }
        },
        insertedRows: {},
        deletedRowIndices: []
      };

      const sql = compileTransactionSql(
        pendingChanges,
        compositeRows,
        compositeCols,
        'composite_table',
        'PostgreSQL',
        compositeSchema
      );

      expect(sql).toContain('UPDATE "composite_table" SET "val" = \'bar\' WHERE "tenant_id" = 100 AND "user_id" = 1;');
    });
  });
});
