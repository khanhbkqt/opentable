import { Client } from 'pg';
import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';
import { cleanSqlQuery } from '../../shared/sqlUtils';

export class PostgresDriver {
  private client: Client | null = null;
  
  async connect(config: ConnectionConfig): Promise<void> {
    this.client = new Client({
      host: config.host,
      port: config.port || 5432,
      database: config.database,
      user: config.user,
      password: config.password,
      ssl: config.ssl ? { rejectUnauthorized: false } : undefined,
    });
    await this.client.connect();
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.end();
      this.client = null;
    }
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.query('SELECT 1;');
      return true;
    } catch (e) {
      return false;
    }
  }

  async executeQuery(sql: string, options?: QueryOptions): Promise<QueryResult> {
    if (!this.client) throw new Error('Database not connected');
    const startTime = Date.now();
    const cleanSql = cleanSqlQuery(sql);
    const isSelectOrWith = /^\s*(select|with)\b/i.test(cleanSql);

    if (isSelectOrWith && options && (options.limit !== undefined || options.offset !== undefined)) {
      const limit = options.limit !== undefined ? options.limit : 'ALL';
      const offset = options.offset !== undefined ? options.offset : 0;

      const countSql = `SELECT COUNT(*) AS total FROM (${cleanSql}) AS temp_count`;
      const paginatedSql = `SELECT * FROM (${cleanSql}) AS temp_limit LIMIT ${limit} OFFSET ${offset}`;

      const [countRes, paginatedRes] = await Promise.all([
        this.client.query(countSql),
        this.client.query(paginatedSql)
      ]);

      const endTime = Date.now();

      const columns = paginatedRes.fields ? paginatedRes.fields.map(f => ({
        name: f.name,
        type: this.formatDataType(f.dataTypeID),
      })) : [];

      const totalCount = parseInt(countRes.rows[0]?.total ?? countRes.rows[0]?.TOTAL ?? '0', 10);

      return {
        columns,
        rows: paginatedRes.rows || [],
        affectedRows: paginatedRes.rowCount ?? undefined,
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
    const resObj = await this.client.query(executeSql);
    const endTime = Date.now();

    const columns = resObj.fields ? resObj.fields.map(f => ({
      name: f.name,
      type: this.formatDataType(f.dataTypeID),
    })) : [];

    return {
      columns,
      rows: resObj.rows || [],
      affectedRows: resObj.rowCount ?? undefined,
      executionTimeMs: endTime - startTime,
    };
  }

  private formatDataType(oid: number): string {
    switch (oid) {
      case 20:
      case 21:
      case 23:
        return 'integer';
      case 700:
      case 701:
      case 1700:
        return 'numeric';
      case 16:
        return 'boolean';
      default:
        return 'text';
    }
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.client) throw new Error('Database not connected');
    const tablesQuery = `
      SELECT 
        table_name,
        column_name,
        data_type,
        is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position;
    `;
    
    const pkQuery = `
      SELECT 
        tc.table_name, 
        kcu.column_name
      FROM 
        information_schema.table_constraints AS tc 
        JOIN information_schema.key_column_usage AS kcu
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
      WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public';
    `;

    const dbsQuery = `
      SELECT datname FROM pg_database 
      WHERE datistemplate = false AND datallowconn = true 
      ORDER BY datname;
    `;

    const [colsRes, pksRes, dbsRes] = await Promise.all([
      this.client.query(tablesQuery).catch(() => ({ rows: [] })),
      this.client.query(pkQuery).catch(() => ({ rows: [] })),
      this.client.query(dbsQuery).catch(() => ({ rows: [] }))
    ]);

    const pks = new Set(pksRes.rows.map(r => `${r.table_name}.${r.column_name}`));

    const tablesMap = new Map<string, { name: string; columns: { name: string; type: string; isNullable: boolean; isPrimaryKey: boolean }[] }>();

    for (const row of colsRes.rows) {
      const tableName = row.table_name;
      const columnName = row.column_name;
      const dataType = row.data_type;
      const isNullable = row.is_nullable === 'YES';
      const isPrimaryKey = pks.has(`${tableName}.${columnName}`);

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

    const databases = dbsRes.rows.map(r => r.datname);

    return {
      tables: Array.from(tablesMap.values()),
      databases
    };
  }
}
