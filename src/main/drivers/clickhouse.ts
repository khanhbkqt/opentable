import { createClient, ClickHouseClient } from '@clickhouse/client';
import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';
import { cleanSqlQuery } from '../../shared/sqlUtils';

export class ClickhouseDriver {
  private client: ClickHouseClient | null = null;
  private database: string = 'default';

  async connect(config: ConnectionConfig): Promise<void> {
    this.database = config.database || 'default';
    const clientOpts: any = {
      host: `http://${config.host || 'localhost'}:${config.port || 8123}`,
      database: this.database,
    };
    
    if (config.user && config.user !== 'default') {
      clientOpts.username = config.user;
    }
    
    if (config.password) {
      clientOpts.username = config.user || 'default';
      clientOpts.password = config.password;
    }
    
    this.client = createClient(clientOpts);
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
    }
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.ping();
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
      const limit = options.limit !== undefined ? options.limit : '18446744073709551615';
      const offset = options.offset !== undefined ? options.offset : 0;

      const countSql = `SELECT count() AS total FROM (${cleanSql}) AS temp_count`;
      const paginatedSql = `SELECT * FROM (${cleanSql}) AS temp_limit LIMIT ${limit} OFFSET ${offset}`;

      const [countResultSet, paginatedResultSet] = await Promise.all([
        this.client.query({ query: countSql, format: 'JSON' }),
        this.client.query({ query: paginatedSql, format: 'JSON' })
      ]);

      const endTime = Date.now();

      const countJson = await countResultSet.json() as { data: any[] };
      const paginatedJson = await paginatedResultSet.json() as { meta: { name: string; type: string }[]; data: any[]; rows: number };

      const columns = paginatedJson.meta ? paginatedJson.meta.map(m => ({
        name: m.name,
        type: m.type
      })) : [];

      const totalCount = countJson.data && countJson.data.length > 0 ? parseInt(countJson.data[0].total ?? countJson.data[0].TOTAL ?? '0', 10) : 0;

      return {
        columns,
        rows: paginatedJson.data || [],
        affectedRows: paginatedJson.rows,
        totalCount,
        executionTimeMs: endTime - startTime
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

    const isQuery = /^\s*(select|show|describe|explain|with)\b/i.test(executeSql);

    if (isQuery) {
      const resultSet = await this.client.query({
        query: executeSql,
        format: 'JSON',
      });

      const resultJson = await resultSet.json() as { meta: { name: string; type: string }[]; data: any[]; rows: number };
      const endTime = Date.now();

      const columns = resultJson.meta ? resultJson.meta.map(m => ({
        name: m.name,
        type: m.type
      })) : [];

      return {
        columns,
        rows: resultJson.data || [],
        affectedRows: resultJson.rows,
        executionTimeMs: endTime - startTime
      };
    } else {
      await this.client.exec({
        query: executeSql,
      });
      const endTime = Date.now();
      return {
        columns: [],
        rows: [],
        executionTimeMs: endTime - startTime
      };
    }
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.client) throw new Error('Database not connected');

    const sql = `
      SELECT 
        table, 
        name, 
        type, 
        is_in_primary_key
      FROM system.columns
      WHERE database = {db:String}
      ORDER BY table, position;
    `;

    const resultSet = await this.client.query({
      query: sql,
      query_params: { db: this.database },
      format: 'JSON'
    });

    const resultJson = await resultSet.json() as { data: { table: string; name: string; type: string; is_in_primary_key: number }[] };

    const tablesMap = new Map<string, { name: string; columns: { name: string; type: string; isNullable: boolean; isPrimaryKey: boolean }[] }>();

    for (const row of resultJson.data) {
      const tableName = row.table;
      const columnName = row.name;
      const dataType = row.type;
      const isNullable = dataType.startsWith('Nullable(');
      const isPrimaryKey = row.is_in_primary_key === 1;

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

    let databases: string[] = [];
    try {
      const dbResultSet = await this.client.query({ query: 'SHOW DATABASES', format: 'JSON' });
      const dbJson = await dbResultSet.json() as { data: { name: string }[] };
      databases = dbJson.data.map(r => r.name);
    } catch (e) {
      console.error('Failed to list databases in clickhouse getSchema', e);
    }

    return {
      tables: Array.from(tablesMap.values()),
      databases
    };
  }
}
