import { MongoClient, ObjectId } from 'mongodb';
import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';

function parseMongoQuery(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'object') {
    if (obj.$oid && typeof obj.$oid === 'string') {
      return new ObjectId(obj.$oid);
    }
    const newObj: any = Array.isArray(obj) ? [] : {};
    for (const key of Object.keys(obj)) {
      newObj[key] = parseMongoQuery(obj[key]);
    }
    return newObj;
  }
  return obj;
}

export class MongodbDriver {
  private client: MongoClient | null = null;
  private defaultDb: string = 'test';

  async connect(config: ConnectionConfig): Promise<void> {
    const credentials = config.user ? `${config.user}:${encodeURIComponent(config.password || '')}@` : '';
    const host = config.host || 'localhost';
    const port = config.port || 27017;
    const database = config.database || 'test';
    this.defaultDb = database;
    
    let uri = `mongodb://${credentials}${host}:${port}/${database}`;
    if (config.host && (config.host.startsWith('mongodb://') || config.host.startsWith('mongodb+srv://'))) {
      uri = config.host;
    }
    
    this.client = new MongoClient(uri);
    await this.client.connect();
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
      await this.client.db(this.defaultDb).command({ ping: 1 });
      return true;
    } catch (e) {
      return false;
    }
  }

  async executeQuery(sql: string, options?: QueryOptions): Promise<QueryResult> {
    if (!this.client) throw new Error('Database not connected');
    const startTime = Date.now();
    const db = this.client.db(this.defaultDb);

    let rows: any[] = [];
    let columns: { name: string; type: string }[] = [];
    let affectedRows: number | undefined;
    let totalCount: number | undefined;

    const queryStr = sql.trim();

    try {
      if (queryStr.startsWith('{')) {
        const cmd = JSON.parse(queryStr);
        const parsedCmd = parseMongoQuery(cmd);
        const res = await db.command(parsedCmd);
        
        if (res.cursor && Array.isArray(res.cursor.firstBatch)) {
          rows = res.cursor.firstBatch;
        } else {
          rows = [res];
        }
      } else {
        const match = queryStr.match(/^find\s+(\w+)(?:\s+(.+))?$/i);
        if (match) {
          const collectionName = match[1];
          const filterStr = match[2] || '{}';
          const filter = JSON.parse(filterStr);
          const limit = options?.limit !== undefined ? options.limit : 100;
          const offset = options?.offset !== undefined ? options.offset : 0;
          
          if (options && (options.limit !== undefined || options.offset !== undefined)) {
            totalCount = await db.collection(collectionName).countDocuments(filter);
          }
          
          rows = await db.collection(collectionName)
            .find(filter)
            .skip(offset)
            .limit(limit)
            .toArray();
        } else {
          const res = await db.command({ [queryStr]: 1 });
          rows = [res];
        }
      }

      if (rows.length > 0) {
        const keys = new Set<string>();
        rows.forEach(r => Object.keys(r).forEach(k => keys.add(k)));
        columns = Array.from(keys).map(k => ({ name: k, type: typeof rows[0][k] }));
      }
    } catch (e: any) {
      throw new Error(`MongoDB Query Execution Error: ${e.message}`);
    }

    const endTime = Date.now();
    return {
      columns,
      rows,
      affectedRows,
      totalCount,
      executionTimeMs: endTime - startTime
    };
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.client) throw new Error('Database not connected');
    const db = this.client.db(this.defaultDb);
    const collections = await db.listCollections().toArray();

    const tables: DatabaseSchema['tables'] = [];

    for (const coll of collections) {
      const collName = coll.name;
      const sample = await db.collection(collName).findOne({});
      const columns: { name: string; type: string; isNullable: boolean; isPrimaryKey: boolean }[] = [];

      if (sample) {
        Object.keys(sample).forEach(key => {
          columns.push({
            name: key,
            type: typeof sample[key],
            isNullable: key !== '_id',
            isPrimaryKey: key === '_id'
          });
        });
      } else {
        columns.push({
          name: '_id',
          type: 'object',
          isNullable: false,
          isPrimaryKey: true
        });
      }

      tables.push({
        name: collName,
        columns
      });
    }
    let databases: string[] = [];
    try {
      const dbList = await this.client.db().admin().listDatabases();
      databases = dbList.databases.map((d: any) => d.name);
    } catch (e) {
      console.error('Failed to list databases in mongodb getSchema', e);
    }

    return { tables, databases };
  }
}
