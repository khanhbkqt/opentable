// --- Database Interfaces ---
export interface ConnectionConfig {
  type: string;
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  sqlitePath?: string;
  ssl?: boolean;
  sshTunnelId?: string;
  ssh?: boolean;
  sshHost?: string;
  sshUser?: string;
  sshPassword?: string;
  sshPort?: number;
  sshPrivateKeyPath?: string;
  sshPassphrase?: string;
  sshAuthMethod?: string;
  sshTotpSecret?: string;
  sshForwardAgent?: boolean;
  sshProxyJump?: string;
}

export interface QueryOptions {
  limit?: number;
  offset?: number;
  queryId?: string;
}

export interface QueryResult {
  columns: { name: string; type: string }[];
  rows: Record<string, any>[];
  affectedRows?: number;
  executionTimeMs: number;
  totalCount?: number;
}

export interface DatabaseSchema {
  tables: {
    name: string;
    columns: { name: string; type: string; isNullable: boolean; isPrimaryKey: boolean }[];
  }[];
  databases?: string[];
}

// --- Terminal Interfaces ---
export interface TerminalOptions {
  cols: number;
  rows: number;
  cwd?: string;
  env?: Record<string, string>;
}

// --- AI Interfaces ---
export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  approvalRequest?: {
    requestId: string;
    toolName: string;
    detail: string;
    status: 'pending' | 'approved' | 'denied';
  };
}

export interface AIConfig {
  provider: string;
  model: string;
  apiKey?: string;
  endpoint?: string;
  activeConnectionId?: string;
}

// --- Connection Grouping ---
export interface SavedConnectionGroup {
  name: string;
  connectionIds: string[];  // connection IDs in this group
  isExpanded: boolean;
}

// --- Export / Import ---
export interface ExportOptions {
  format: 'csv' | 'json' | 'sql' | 'xml';
  scope: 'page' | 'all' | 'filtered';
  filterSql?: string;
  includeHeader?: boolean;   // CSV
  prettyPrint?: boolean;     // JSON
}

export interface ImportResult {
  rowsInserted?: number;
  statementsExecuted?: number;
  errors: string[];
  success: boolean;
}

// --- Query History ---
export interface QueryHistoryEntry {
  id: number;
  query: string;
  connectionType: string;
  connectionName: string;
  executedAt: string;
  durationMs: number;
  rowCount: number;
  error?: string;
}

// --- Tab Persistence ---
export interface PersistedTab {
  id: string;
  name: string;
  query: string;
  selectedTable: string | null;
  connectionId?: string;
  database?: string;
  subTab?: 'data' | 'structure';
}

// --- Favorites ---
export interface FavoritesMap {
  [connectionId: string]: string[];  // table names
}
