import Redis from 'ioredis';
import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';

export class RedisDriver {
  private client: Redis | null = null;

  async connect(config: ConnectionConfig): Promise<void> {
    this.client = new Redis({
      host: config.host || 'localhost',
      port: config.port || 6379,
      password: config.password || undefined,
      connectTimeout: 5000,
    });
    
    await new Promise<void>((resolve, reject) => {
      let isSettled = false;
      this.client!.once('ready', () => {
        if (!isSettled) {
          isSettled = true;
          resolve();
        }
      });
      this.client!.once('error', (err: any) => {
        if (!isSettled) {
          isSettled = true;
          reject(err);
        }
      });
    });
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      this.client.disconnect();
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

    const parts = sql.trim().split(/\s+/);
    if (parts.length === 0 || !parts[0]) {
      throw new Error('No command provided');
    }

    const commandName = parts[0].toUpperCase();
    const args = parts.slice(1);

    const result = await this.client.call(commandName, ...args);
    const endTime = Date.now();

    let rows: Record<string, any>[] = [];
    let columns: { name: string; type: string }[] = [];

    if (Array.isArray(result)) {
      columns = [{ name: 'value', type: 'text' }];
      rows = result.map(item => ({ value: typeof item === 'object' ? JSON.stringify(item) : String(item) }));
    } else if (result !== null && typeof result === 'object') {
      columns = Object.keys(result).map(key => ({ name: key, type: 'text' }));
      rows = [result as any];
    } else {
      columns = [{ name: 'result', type: 'text' }];
      rows = [{ result: result === null ? 'nil' : String(result) }];
    }

    return {
      columns,
      rows,
      executionTimeMs: endTime - startTime
    };
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.client) throw new Error('Database not connected');

    const columns = [
      { name: 'key', type: 'string', isNullable: false, isPrimaryKey: true },
      { name: 'type', type: 'string', isNullable: false, isPrimaryKey: false }
    ];

    const tables = [
      {
        name: 'keys',
        columns
      }
    ];

    const databases = Array.from({ length: 16 }, (_, i) => `db${i}`);

    return { tables, databases };
  }
}
