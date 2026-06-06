import sqlite3 from 'sqlite3';
import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';
import { cleanSqlQuery } from '../../shared/sqlUtils';

export class SqliteDriver {
  private db: sqlite3.Database | null = null;

  async connect(config: ConnectionConfig): Promise<void> {
    const sqlitePath = config.sqlitePath || config.database;
    if (!sqlitePath) throw new Error('SQLite path is required');
    await new Promise<void>((resolve, reject) => {
      this.db = new sqlite3.Database(sqlitePath, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    const tableExists = (tableName: string): Promise<boolean> => {
      return new Promise((resolve) => {
        this.db!.get(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`, [tableName], (err, row) => {
          if (err || !row) resolve(false);
          else resolve(true);
        });
      });
    };

    const runSql = (sql: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        this.db!.run(sql, [], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    };

    const hasUsers = await tableExists('users');
    if (!hasUsers) {
      await runSql('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, role TEXT)');
      await runSql(`INSERT INTO users (id, name, email, role) VALUES 
        (1, 'Alice Smith', 'alice@example.com', 'admin'),
        (2, 'Bob Jones', 'bob@example.com', 'user'),
        (3, 'Charlie Brown', 'charlie@example.com', 'guest'),
        (4, 'Diana Prince', 'diana@example.com', 'admin'),
        (5, 'Evan Wright', 'evan@example.com', 'user')`);
    }

    const hasProducts = await tableExists('products');
    if (!hasProducts) {
      await runSql('CREATE TABLE products (id INTEGER PRIMARY KEY, title TEXT, price NUMERIC)');
      await runSql(`INSERT INTO products (id, title, price) VALUES 
        (1, 'Laptop', 999.99),
        (2, 'Mouse', 29.99)`);
    }
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      return new Promise((resolve, reject) => {
        this.db!.close((err) => {
          if (err) reject(err);
          else {
            this.db = null;
            resolve();
          }
        });
      });
    }
  }

  async ping(): Promise<boolean> {
    if (!this.db) return false;
    return new Promise((resolve) => {
      this.db!.get('SELECT 1', [], (err) => {
        if (err) resolve(false);
        else resolve(true);
      });
    });
  }

  async executeQuery(sql: string, options?: QueryOptions): Promise<QueryResult> {
    if (!this.db) throw new Error('Database not connected');
    const startTime = Date.now();
    const cleanSql = cleanSqlQuery(sql);
    const isSelectOrWith = /^\s*(select|with)\b/i.test(cleanSql);

    if (isSelectOrWith && options && (options.limit !== undefined || options.offset !== undefined)) {
      const limit = options.limit !== undefined ? options.limit : -1;
      const offset = options.offset !== undefined ? options.offset : 0;

      const countSql = `SELECT COUNT(*) AS total FROM (${cleanSql}) AS temp_count`;
      const paginatedSql = `SELECT * FROM (${cleanSql}) AS temp_limit LIMIT ${limit} OFFSET ${offset}`;

      try {
        const totalCount = await new Promise<number>((resolve, reject) => {
          this.db!.get(countSql, [], (err, row: any) => {
            if (err) reject(err);
            else resolve(row ? row.total : 0);
          });
        });

        const rows = await new Promise<any[]>((resolve, reject) => {
          this.db!.all(paginatedSql, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
          });
        });

        const endTime = Date.now();
        const columns: { name: string; type: string }[] = [];
        if (rows && rows.length > 0) {
          Object.keys(rows[0]).forEach(key => {
            columns.push({ name: key, type: 'text' });
          });
        }

        return {
          columns,
          rows,
          totalCount,
          executionTimeMs: endTime - startTime
        };
      } catch (err) {
        // Fallback or rethrow
        throw err;
      }
    }

    let executeSql = cleanSql;
    if (isSelectOrWith && options) {
      if (options.limit !== undefined) {
        executeSql += ` LIMIT ${options.limit}`;
      }
      if (options.offset !== undefined) {
        executeSql += ` OFFSET ${options.offset}`;
      }
    }

    return new Promise((resolve, reject) => {
      const isQuery = /^\s*(select|pragma|show|explain|with)\b/i.test(executeSql);

      if (isQuery) {
        this.db!.all(executeSql, [], (err, rows: any[]) => {
          if (err) {
            reject(err);
            return;
          }
          const endTime = Date.now();
          const columns: { name: string; type: string }[] = [];
          if (rows && rows.length > 0) {
            Object.keys(rows[0]).forEach(key => {
              columns.push({ name: key, type: 'text' });
            });
          }
          resolve({
            columns,
            rows: rows || [],
            executionTimeMs: endTime - startTime
          });
        });
      } else {
        this.db!.run(executeSql, [], function(err) {
          if (err) {
            reject(err);
            return;
          }
          const endTime = Date.now();
          resolve({
            columns: [],
            rows: [],
            affectedRows: this.changes,
            executionTimeMs: endTime - startTime
          });
        });
      }
    });
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.db) throw new Error('Database not connected');

    const tables = await new Promise<any[]>((resolve, reject) => {
      this.db!.all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows || []);
      });
    });

    const schemaTables: DatabaseSchema['tables'] = [];

    for (const t of tables) {
      const tableName = t.name;
      const columns = await new Promise<any[]>((resolve, reject) => {
        this.db!.all(`PRAGMA table_info("${tableName}")`, [], (err, rows) => {
          if (err) reject(err);
          else resolve(rows || []);
        });
      });

      schemaTables.push({
        name: tableName,
        columns: columns.map(c => ({
          name: c.name,
          type: c.type || 'text',
          isNullable: c.notnull === 0,
          isPrimaryKey: c.pk > 0
        }))
      });
    }

    return { tables: schemaTables, databases: ['main'] };
  }
}
