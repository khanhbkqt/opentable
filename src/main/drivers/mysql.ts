import mysql from 'mysql2/promise';
import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';
import { cleanSqlQuery } from '../../shared/sqlUtils';

export class MysqlDriver {
  private connection: mysql.Connection | null = null;

  async connect(config: ConnectionConfig): Promise<void> {
    this.connection = await mysql.createConnection({
      host: config.host,
      port: config.port || 3306,
      database: config.database,
      user: config.user,
      password: config.password,
      ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
    });
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.end();
      this.connection = null;
    }
  }

  async ping(): Promise<boolean> {
    if (!this.connection) return false;
    try {
      await this.connection.ping();
      return true;
    } catch (e) {
      return false;
    }
  }

  async executeQuery(sql: string, options?: QueryOptions): Promise<QueryResult> {
    if (!this.connection) throw new Error('Database not connected');
    const startTime = Date.now();
    const cleanSql = cleanSqlQuery(sql);
    const isSelectOrWith = /^\s*(select|with)\b/i.test(cleanSql);

    if (isSelectOrWith && options && (options.limit !== undefined || options.offset !== undefined)) {
      const limit = options.limit !== undefined ? options.limit : '18446744073709551615';
      const offset = options.offset !== undefined ? options.offset : 0;

      const countSql = `SELECT COUNT(*) AS total FROM (${cleanSql}) AS temp_count`;
      const paginatedSql = `SELECT * FROM (${cleanSql}) AS temp_limit LIMIT ${limit} OFFSET ${offset}`;

      const [countRes, paginatedRes] = await Promise.all([
        this.connection.execute(countSql),
        this.connection.execute(paginatedSql)
      ]);

      const endTime = Date.now();

      const [countRows] = countRes;
      const [paginatedRows, fields] = paginatedRes;

      const cols = fields ? fields.map((f: any) => ({
        name: f.name,
        type: this.formatDataType(f.columnType)
      })) : [];

      const totalCount = Array.isArray(countRows) ? parseInt((countRows as any[])[0]?.total ?? (countRows as any[])[0]?.TOTAL ?? '0', 10) : 0;
      const finalRows = Array.isArray(paginatedRows) ? (paginatedRows as Record<string, any>[]) : [];

      return {
        columns: cols,
        rows: finalRows,
        totalCount,
        executionTimeMs: endTime - startTime,
      };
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

    const [rows, fields] = await this.connection.execute(executeSql);
    const endTime = Date.now();

    const cols = fields ? fields.map((f: any) => ({
      name: f.name,
      type: this.formatDataType(f.columnType)
    })) : [];

    const isResultSetHeader = rows && !Array.isArray(rows);
    const finalRows = Array.isArray(rows) ? (rows as Record<string, any>[]) : [];
    const affectedRows = isResultSetHeader ? (rows as mysql.ResultSetHeader).affectedRows : undefined;

    return {
      columns: cols,
      rows: finalRows,
      affectedRows,
      executionTimeMs: endTime - startTime,
    };
  }

  private formatDataType(typeId: number): string {
    switch (typeId) {
      case 1:
      case 2:
      case 3:
      case 8:
      case 9:
        return 'integer';
      case 0:
      case 4:
      case 5:
      case 246:
        return 'numeric';
      default:
        return 'text';
    }
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.connection) throw new Error('Database not connected');
    
    // Fetch databases list first
    let databases: string[] = [];
    try {
      const [dbRows] = await this.connection.query('SHOW DATABASES');
      databases = (dbRows as any[]).map(r => r.Database || r.database || Object.values(r)[0]);
    } catch (e) {
      console.error('Failed to list databases in mysql getSchema', e);
    }

    const [dbNameRow] = await this.connection.query('SELECT DATABASE() as db');
    const currentDb = (dbNameRow as any)[0]?.db;
    if (!currentDb) {
      return { tables: [], databases };
    }

    const columnsQuery = `
      SELECT 
        TABLE_NAME, 
        COLUMN_NAME, 
        DATA_TYPE, 
        IS_NULLABLE, 
        COLUMN_KEY
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ?
      ORDER BY TABLE_NAME, ORDINAL_POSITION;
    `;

    const [rows] = await this.connection.query(columnsQuery, [currentDb]);
    const cols = rows as any[];

    const tablesMap = new Map<string, { name: string; columns: { name: string; type: string; isNullable: boolean; isPrimaryKey: boolean }[] }>();

    for (const row of cols) {
      const tableName = row.TABLE_NAME;
      const columnName = row.COLUMN_NAME;
      const dataType = row.DATA_TYPE;
      const isNullable = row.IS_NULLABLE === 'YES';
      const isPrimaryKey = row.COLUMN_KEY === 'PRI';

      if (!tablesMap.has(tableName)) {
        tablesMap.set(tableName, { name: tableName, columns: [] });
      }

      tablesMap.get(tableName)!.columns.push({
        name: columnName,
        type: dataType,
        isNullable,
        isPrimaryKey
      });
    }

    return {
      tables: Array.from(tablesMap.values()),
      databases
    };
  }
}
