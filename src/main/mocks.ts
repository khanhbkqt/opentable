import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema, TerminalOptions, ChatMessage, AIConfig } from '../shared/types'
import { EventEmitter } from 'events'

// Dynamic override configs
export interface DbMockState {
  shouldFail: boolean;
  errorMessage: string;
  latency: number;
  queryShouldFail: boolean;
  queryErrorMessage: string;
  queryLatency: number;
  tables: {
    name: string;
    columns: { name: string; type: string; isNullable: boolean; isPrimaryKey: boolean }[];
    rows: Record<string, any>[];
  }[];
}

export interface AiMockState {
  shouldFail: boolean;
  errorMessage: string;
  chatLatency: number;
  responseOverride: string;
  explainOverride: string;
}

export interface TerminalMockState {
  sshShouldFail: boolean;
  sshErrorMessage: string;
  outputOverride: string;
}

export interface ConfigMockState {
  importShouldFail: boolean;
  importErrorMessage: string;
  exportShouldFail: boolean;
  exportErrorMessage: string;
  settingsData: Record<string, any>;
  hasSaved?: boolean;
  saveQueryShouldFail?: boolean;
  saveQueryErrorMessage?: string;
  openQueryShouldFail?: boolean;
  openQueryErrorMessage?: string;
}

export interface FullMockState {
  db: DbMockState;
  ai: AiMockState;
  terminal: TerminalMockState;
  config: ConfigMockState;
}

const DEFAULT_STATE: FullMockState = {
  db: {
    shouldFail: false,
    errorMessage: 'Failed to connect to database',
    latency: 50,
    queryShouldFail: false,
    queryErrorMessage: 'Query execution failed',
    queryLatency: 20,
    tables: [
      {
        name: 'users',
        columns: [
          { name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true },
          { name: 'name', type: 'text', isNullable: true, isPrimaryKey: false },
          { name: 'email', type: 'text', isNullable: true, isPrimaryKey: false },
          { name: 'role', type: 'text', isNullable: true, isPrimaryKey: false }
        ],
        rows: [
          { id: 1, name: 'Alice Smith', email: 'alice@example.com', role: 'admin' },
          { id: 2, name: 'Bob Jones', email: 'bob@example.com', role: 'user' },
          { id: 3, name: 'Charlie Brown', email: 'charlie@example.com', role: 'guest' },
          { id: 4, name: 'Diana Prince', email: 'diana@example.com', role: 'admin' },
          { id: 5, name: 'Evan Wright', email: 'evan@example.com', role: 'user' }
        ]
      },
      {
        name: 'products',
        columns: [
          { name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true },
          { name: 'title', type: 'text', isNullable: true, isPrimaryKey: false },
          { name: 'price', type: 'numeric', isNullable: true, isPrimaryKey: false }
        ],
        rows: [
          { id: 1, title: 'Laptop', price: 999.99 },
          { id: 2, title: 'Mouse', price: 29.99 }
        ]
      }
    ]
  },
  ai: {
    shouldFail: false,
    errorMessage: 'AI API quota exceeded',
    chatLatency: 50,
    responseOverride: '',
    explainOverride: ''
  },
  terminal: {
    sshShouldFail: false,
    sshErrorMessage: 'SSH handshake failed: connection refused',
    outputOverride: ''
  },
  config: {
    importShouldFail: false,
    importErrorMessage: 'Settings file invalid or corrupted',
    exportShouldFail: false,
    exportErrorMessage: 'Failed to write settings file to path',
    settingsData: {
      connections: [
        { name: 'Saved PG', type: 'PostgreSQL', host: 'localhost', port: 5432, database: 'postgres' }
      ]
    },
    hasSaved: false,
    saveQueryShouldFail: false,
    saveQueryErrorMessage: 'Failed to save query file to path',
    openQueryShouldFail: false,
    openQueryErrorMessage: 'Failed to read query file from path'
  }
};

// Global mutable mock state
let activeState: FullMockState = JSON.parse(JSON.stringify(DEFAULT_STATE));
let lastConnectedConfig: ConnectionConfig | null = null;

export function getActiveMockState(): FullMockState {
  return activeState;
}

export function setMockState(state: Partial<FullMockState>) {
  if (state.db) activeState.db = { ...activeState.db, ...state.db };
  if (state.ai) activeState.ai = { ...activeState.ai, ...state.ai };
  if (state.terminal) activeState.terminal = { ...activeState.terminal, ...state.terminal };
  if (state.config) activeState.config = { ...activeState.config, ...state.config };
}

export function resetMockState() {
  activeState = JSON.parse(JSON.stringify(DEFAULT_STATE));
  lastConnectedConfig = null;
}

// Helpers for stateful DB simulation
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function mockConnect(config: ConnectionConfig): Promise<{ success: boolean; error?: string; connectionId: string }> {
  await sleep(activeState.db.latency);
  
  if (activeState.db.shouldFail || config.host === 'fail.db') {
    return { success: false, error: activeState.db.errorMessage, connectionId: '' };
  }
  
  lastConnectedConfig = config;
  return { success: true, connectionId: `conn_${Date.now()}` };
}

export async function mockDisconnect(_connectionId: string): Promise<void> {
  return;
}

function resolveMockTables(): typeof activeState.db.tables {
  const dbName = lastConnectedConfig?.database || 'postgres';
  if (dbName === 'mysql_db') {
    return [
      {
        name: 'orders',
        columns: [
          { name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true },
          { name: 'user_id', type: 'integer', isNullable: false, isPrimaryKey: false },
          { name: 'amount', type: 'numeric', isNullable: false, isPrimaryKey: false },
          { name: 'status', type: 'text', isNullable: false, isPrimaryKey: false }
        ],
        rows: [
          { id: 101, user_id: 1, amount: 250.00, status: 'completed' },
          { id: 102, user_id: 2, amount: 45.50, status: 'pending' }
        ]
      },
      {
        name: 'customers',
        columns: [
          { name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true },
          { name: 'name', type: 'text', isNullable: false, isPrimaryKey: false },
          { name: 'company', type: 'text', isNullable: true, isPrimaryKey: false }
        ],
        rows: [
          { id: 1, name: 'Alice Smith', company: 'Google' },
          { id: 2, name: 'Bob Jones', company: 'DeepMind' }
        ]
      }
    ];
  } else if (dbName === 'test_mongodb') {
    return [
      {
        name: 'logs',
        columns: [
          { name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true },
          { name: 'level', type: 'text', isNullable: false, isPrimaryKey: false },
          { name: 'message', type: 'text', isNullable: false, isPrimaryKey: false }
        ],
        rows: [
          { id: 1, level: 'info', message: 'System startup' },
          { id: 2, level: 'error', message: 'Database failure' }
        ]
      }
    ];
  }
  return activeState.db.tables;
}

export async function mockGetSchema(_connectionId: string): Promise<DatabaseSchema> {
  const tables = resolveMockTables();
  return {
    tables: tables.map(t => ({
      name: t.name,
      columns: t.columns
    })),
    databases: ['postgres', 'mysql_db', 'test_mongodb', 'production']
  };
}

export async function mockExecuteQuery(_connectionId: string, sql: string, options?: QueryOptions): Promise<QueryResult> {
  await sleep(activeState.db.queryLatency);

  if (activeState.db.queryShouldFail || sql.toLowerCase().includes('fail')) {
    throw new Error(activeState.db.queryErrorMessage);
  }

  const cleanSql = sql.trim().replace(/\s+/g, ' ');
  const lowerSql = cleanSql.toLowerCase();

  const tables = resolveMockTables();

  // 1. SELECT queries
  if (lowerSql.startsWith('select')) {
    let tableName = tables[0].name;
    if (lowerSql.includes('from products')) {
      tableName = 'products';
    } else if (lowerSql.includes('from customers')) {
      tableName = 'customers';
    } else if (lowerSql.includes('from orders')) {
      tableName = 'orders';
    } else if (lowerSql.includes('from logs')) {
      tableName = 'logs';
    } else if (lowerSql.includes('from sqlite_master') || lowerSql.includes('from pg_tables')) {
      const mockTables = tables.map(t => ({ name: t.name }));
      let offset = 0;
      let limit = mockTables.length;
      if (options && options.limit !== undefined) {
        limit = options.limit;
      } else {
        const limitMatch = cleanSql.match(/limit\s+(\d+)/i);
        if (limitMatch) limit = parseInt(limitMatch[1], 10);
      }
      if (options && options.offset !== undefined) {
        offset = options.offset;
      } else {
        const offsetMatch = cleanSql.match(/offset\s+(\d+)/i);
        if (offsetMatch) offset = parseInt(offsetMatch[1], 10);
      }
      const totalCount = mockTables.length;
      const slicedTables = mockTables.slice(offset, offset + limit);
      return {
        columns: [{ name: 'name', type: 'text' }],
        rows: slicedTables,
        totalCount,
        executionTimeMs: 1.5
      };
    }

    const table = tables.find(t => t.name === tableName) || tables[0];
    let rows = [...table.rows];

    // Simple sorting support
    if (lowerSql.includes('order by')) {
      const match = cleanSql.match(/order\s+by\s+(\w+)\s*(asc|desc)?/i);
      if (match) {
        const col = match[1];
        const dir = (match[2] || 'asc').toLowerCase();
        rows.sort((a, b) => {
          if (a[col] < b[col]) return dir === 'asc' ? -1 : 1;
          if (a[col] > b[col]) return dir === 'asc' ? 1 : -1;
          return 0;
        });
      }
    }

    // Simple offset/limit logic in sql string or options
    let offset = 0;
    let limit = rows.length;
    if (options && options.limit !== undefined) {
      limit = options.limit;
    } else {
      const limitMatch = cleanSql.match(/limit\s+(\d+)/i);
      if (limitMatch) limit = parseInt(limitMatch[1], 10);
    }

    if (options && options.offset !== undefined) {
      offset = options.offset;
    } else {
      const offsetMatch = cleanSql.match(/offset\s+(\d+)/i);
      if (offsetMatch) offset = parseInt(offsetMatch[1], 10);
    }

    const totalCount = rows.length;
    rows = rows.slice(offset, offset + limit);

    return {
      columns: table.columns.map(c => ({ name: c.name, type: c.type })),
      rows,
      totalCount,
      executionTimeMs: 2.1
    };
  }

  // 2. INSERT queries
  if (lowerSql.startsWith('insert into')) {
    // Expected formats:
    // INSERT INTO users (name, email, role) VALUES ('Alice', 'alice@example.com', 'admin')
    const tableMatch = cleanSql.match(/insert\s+into\s+(\w+)\s*\(([^)]+)\)\s*values\s*\(([^)]+)\)/i);
    if (tableMatch) {
      const tableName = tableMatch[1];
      const cols = tableMatch[2].split(',').map(s => s.trim());
      const vals = tableMatch[3].split(',').map(s => {
        let trimmed = s.trim();
        if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
          return trimmed.slice(1, -1);
        }
        if (!isNaN(Number(trimmed))) {
          return Number(trimmed);
        }
        return trimmed;
      });

      const table = activeState.db.tables.find(t => t.name === tableName);
      if (table) {
        const newRow: Record<string, any> = {};
        // Auto increment id
        const maxId = table.rows.reduce((max, r) => Math.max(max, r.id || 0), 0);
        newRow.id = maxId + 1;
        
        cols.forEach((col, idx) => {
          newRow[col] = vals[idx];
        });
        table.rows.push(newRow);

        return {
          columns: [],
          rows: [],
          affectedRows: 1,
          executionTimeMs: 3.5
        };
      }
    }
  }

  // 3. UPDATE queries
  if (lowerSql.startsWith('update')) {
    // UPDATE users SET name = 'Bob', email = 'bob@example.com' WHERE id = 2
    const tableMatch = cleanSql.match(/update\s+(\w+)\s+set\s+(.+)\s+where\s+(.+)/i);
    if (tableMatch) {
      const tableName = tableMatch[1];
      const setsStr = tableMatch[2];
      const whereStr = tableMatch[3];

      const table = activeState.db.tables.find(t => t.name === tableName);
      if (table) {
        // Parse where id = x
        const idMatch = whereStr.match(/id\s*=\s*(\d+)/i);
        if (idMatch) {
          const targetId = parseInt(idMatch[1], 10);
          const row = table.rows.find(r => r.id === targetId);
          if (row) {
            // Parse sets: name = 'Bob', email = 'bob@example.com'
            const parts = setsStr.split(',');
            parts.forEach(p => {
              const eqIdx = p.indexOf('=');
              if (eqIdx !== -1) {
                const col = p.substring(0, eqIdx).trim();
                let val: any = p.substring(eqIdx + 1).trim();
                if (val.startsWith("'") && val.endsWith("'")) {
                  val = val.slice(1, -1);
                } else if (!isNaN(Number(val))) {
                  val = Number(val);
                }
                row[col] = val;
              }
            });

            return {
              columns: [],
              rows: [],
              affectedRows: 1,
              executionTimeMs: 2.8
            };
          }
        }
      }
    }
  }

  // 4. DELETE queries
  if (lowerSql.startsWith('delete from')) {
    const tableMatch = cleanSql.match(/delete\s+from\s+(\w+)\s+where\s+(.+)/i);
    if (tableMatch) {
      const tableName = tableMatch[1];
      const whereStr = tableMatch[2];

      const table = activeState.db.tables.find(t => t.name === tableName);
      if (table) {
        const idMatch = whereStr.match(/id\s*=\s*(\d+)/i);
        if (idMatch) {
          const targetId = parseInt(idMatch[1], 10);
          const initialLen = table.rows.length;
          table.rows = table.rows.filter(r => r.id !== targetId);
          const affected = initialLen - table.rows.length;

          return {
            columns: [],
            rows: [],
            affectedRows: affected,
            executionTimeMs: 2.2
          };
        }
      }
    }
  }

  // CREATE TABLE / Duplicate
  if (lowerSql.startsWith('create table')) {
    const likeMatch = cleanSql.match(/create\s+table\s+["']?(\w+)["']?\s+like\s+["']?(\w+)["']?/i);
    const asMatch = cleanSql.match(/create\s+table\s+["']?(\w+)["']?\s+as\s+select\s+.*\s+from\s+["']?(\w+)["']?/i);
    const match = likeMatch || asMatch;
    if (match) {
      const newName = match[1];
      const srcName = match[2];
      const srcTable = activeState.db.tables.find(t => t.name === srcName);
      if (srcTable) {
        const newTable = JSON.parse(JSON.stringify(srcTable));
        newTable.name = newName;
        activeState.db.tables.push(newTable);
        return {
          columns: [],
          rows: [],
          affectedRows: 1,
          executionTimeMs: 1.5
        };
      }
    } else {
      const createMatch = cleanSql.match(/create\s+table\s+["']?(\w+)["']?/i);
      if (createMatch) {
        const newName = createMatch[1];
        if (!activeState.db.tables.some(t => t.name === newName)) {
          activeState.db.tables.push({
            name: newName,
            columns: [
              { name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true },
              { name: 'name', type: 'text', isNullable: true, isPrimaryKey: false }
            ],
            rows: []
          });
          return {
            columns: [],
            rows: [],
            affectedRows: 1,
            executionTimeMs: 1.5
          };
        }
      }
    }
  }

  // ALTER TABLE / Rename
  if (lowerSql.startsWith('alter table')) {
    const renameMatch = cleanSql.match(/alter\s+table\s+["']?(\w+)["']?\s+rename\s+to\s+["']?(\w+)["']?/i);
    if (renameMatch) {
      const oldName = renameMatch[1];
      const newName = renameMatch[2];
      const table = activeState.db.tables.find(t => t.name === oldName);
      if (table) {
        table.name = newName;
        return {
          columns: [],
          rows: [],
          affectedRows: 1,
          executionTimeMs: 1.5
        };
      }
    }
  }

  // DROP TABLE
  if (lowerSql.startsWith('drop table')) {
    const dropMatch = cleanSql.match(/drop\s+table\s+["']?(\w+)["']?/i);
    if (dropMatch) {
      const name = dropMatch[1];
      const index = activeState.db.tables.findIndex(t => t.name === name);
      if (index !== -1) {
        activeState.db.tables.splice(index, 1);
        return {
          columns: [],
          rows: [],
          affectedRows: 1,
          executionTimeMs: 1.5
        };
      }
    }
  }

  // TRUNCATE TABLE
  if (lowerSql.startsWith('truncate table')) {
    const truncateMatch = cleanSql.match(/truncate\s+table\s+["']?(\w+)["']?/i);
    if (truncateMatch) {
      const name = truncateMatch[1];
      const table = activeState.db.tables.find(t => t.name === name);
      if (table) {
        table.rows = [];
        return {
          columns: [],
          rows: [],
          affectedRows: 0,
          executionTimeMs: 1.5
        };
      }
    }
  }

  // Generic fallback query response
  return {
    columns: [{ name: 'result', type: 'text' }],
    rows: [{ result: 'SQL Mock executed successfully' }],
    affectedRows: 0,
    executionTimeMs: 1.0
  };
}

export async function mockAiChat(messages: ChatMessage[], config: AIConfig): Promise<{ message: string }> {
  await sleep(activeState.ai.chatLatency);

  if (activeState.ai.shouldFail) {
    throw new Error(activeState.ai.errorMessage);
  }

  if (activeState.ai.responseOverride) {
    return { message: activeState.ai.responseOverride };
  }

  const lastUserMsg = messages.filter(m => m.role === 'user').pop()?.content || '';
  if (lastUserMsg.toLowerCase().includes('fail') || lastUserMsg.toLowerCase().includes('error')) {
    throw new Error('AI execution failure requested by query');
  }

  if (lastUserMsg.toLowerCase().includes('explain')) {
    return { message: 'This query selects columns from users and filters by the specified where clause, optimized via primary key indexing.' };
  }

  return { message: `Mock response using ${config.provider} (${config.model}): Hello! Let me know how I can help with your database queries.` };
}

export async function mockAiExplainQuery(query: string, schema: string, _config: AIConfig): Promise<{ explanation: string }> {
  if (activeState.ai.shouldFail) {
    throw new Error(activeState.ai.errorMessage);
  }

  if (activeState.ai.explainOverride) {
    return { explanation: activeState.ai.explainOverride };
  }

  return { explanation: `Explanation for query "${query}" on schema "${schema}": This query performs a scans or lookups to retrieve records.` };
}

// Terminal Mock Stream Manager
export class MockTerminalSession extends EventEmitter {
  private sessionId: string;
  private isSsh = false;

  constructor(sessionId: string, options: TerminalOptions) {
    super();
    this.sessionId = sessionId;
    if (options.cwd === 'ssh' || (options.env && options.env.SESSION_TYPE === 'ssh')) {
      this.isSsh = true;
    }
  }

  async start(sendFn: (data: string) => void) {
    this.on('data', sendFn);
    
    setTimeout(() => {
      if (this.isSsh) {
        if (activeState.terminal.sshShouldFail) {
          sendFn(`Connecting to remote host...\r\n${activeState.terminal.sshErrorMessage}\r\n`);
          return;
        }
        sendFn('Connecting to remote host...\r\nSSH Connection Established!\r\nssh-user@remote:~$ ');
      } else {
        sendFn('Welcome to OpenTable Local Terminal!\r\n$ ');
      }
    }, 50);
  }

  write(data: string) {
    if (activeState.terminal.outputOverride) {
      this.emit('data', activeState.terminal.outputOverride);
      return;
    }

    if (data === '\r') {
      const prompt = this.isSsh ? '\r\nssh-user@remote:~$ ' : '\r\n$ ';
      this.emit('data', prompt);
    } else {
      this.emit('data', data);
    }
  }

  kill() {
    this.emit('exit', { exitCode: 0, signal: 'SIGTERM' })
    this.removeAllListeners();
  }
}
