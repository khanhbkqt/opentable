import { 
  ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema,
  TerminalOptions, ChatMessage, AIConfig 
} from '../shared/types'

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

declare global {
  interface Window {
    db: {
      connect(config: ConnectionConfig): Promise<{ success: boolean; error?: string; connectionId: string }>;
      disconnect(connectionId: string): Promise<void>;
      executeQuery(connectionId: string, sql: string, options?: QueryOptions): Promise<QueryResult>;
      getSchema(connectionId: string): Promise<DatabaseSchema>;
      cancelQuery(connectionId: string, queryId: string): Promise<void>;
      ping(connectionId: string): Promise<boolean>;
      reconnect(connectionId: string): Promise<boolean>;
      getDbSize(connectionId: string, database: string): Promise<number>;
      startBackup(connectionId: string, database: string, destPath: string): Promise<{ taskId: string }>;
      startRestore(connectionId: string, database: string, sourcePath: string): Promise<{ taskId: string }>;
      cancelBackupRestore(taskId: string): Promise<{ success: boolean }>;
      onBackupProgress(taskId: string, callback: (progress: any) => void): () => void;
      onRestoreProgress(taskId: string, callback: (progress: any) => void): () => void;
      onHealthChanged(callback: (payload: { connectionId: string; status: string }) => void): () => void;
    };
    terminal: {
      createSession(options: TerminalOptions): Promise<{ sessionId: string }>;
      write(sessionId: string, data: string): void;
      resize(sessionId: string, cols: number, rows: number): void;
      closeSession(sessionId: string): void;
      onData(sessionId: string, callback: (data: string) => void): () => void;
    };
    ai: {
      chat(messages: ChatMessage[], config: AIConfig): Promise<{ message: string }>;
      explainQuery(query: string, schema: string, config: AIConfig): Promise<{ explanation: string }>;
      fetchModels(config: AIConfig): Promise<{ models: string[] }>;
    };
    config: {
      isTestMode: boolean;
      platform: string;
      importSettings(filePath: string): Promise<{ success: boolean; error?: string }>;
      exportSettings(filePath: string): Promise<{ success: boolean; error?: string }>;
      loadSettings(): Promise<Record<string, any>>;
      saveSettings(settings: Record<string, any>): Promise<void>;
      saveQueryToFile(query: string): Promise<{ success: boolean; filePath?: string; error?: string }>;
      openQueryFromFile(): Promise<{ success: boolean; content?: string; filePath?: string; error?: string }>;
      verifyPassword(connectionId: string, passwordInput: string): Promise<boolean>;
      verifyTotp(connectionId: string, totpInput: string): Promise<boolean>;
    };
    ssh: {
      onKeyboardPrompt(callback: (payload: { requestId: string; prompt: string; echo: boolean }) => void): (() => void);
      sendKeyboardResponse(requestId: string, value: string): void;
    };
    watcher: {
      startWatch(dirPath: string): Promise<void>;
      stopWatch(dirPath: string): Promise<void>;
      getWatchedFiles(dirPath: string): Promise<string[]>;
      onFilesChanged(callback: (payload: { event: string; path: string; rootDir: string }) => void): () => void;
      onWarning(callback: (message: string) => void): () => void;
    };
    mcp: {
      onRequestApproval(callback: (request: { requestId: string; toolName: string; detail: string }) => void): (() => void);
      approve(requestId: string): void;
      deny(requestId: string): void;
      getPort(): Promise<number>;
      getToken(): Promise<string>;
      onListTabs(callback: (payload: { requestId: string }) => void): (() => void);
      sendListTabsReply(requestId: string, tabs: any[]): void;
      onFocusTab(callback: (payload: { requestId: string; payload: { tabId: string } }) => void): (() => void);
      sendFocusTabReply(requestId: string, success: boolean): void;
      onTabSnapshot(callback: (payload: { requestId: string; payload: { tabId: string } }) => void): (() => void);
      sendTabSnapshotReply(requestId: string, snapshot: any): void;
    };
    __test_control__?: {
      setMockState(state: any): Promise<void>;
      resetMockState(): Promise<void>;
    };
    tabs: {
      save(tabs: any[]): Promise<void>;
      load(): Promise<any[]>;
      clear(): Promise<void>;
    };
    favorites: {
      get(): Promise<Record<string, string[]>>;
      toggle(connectionId: string, tableName: string): Promise<Record<string, string[]>>;
      save(favorites: Record<string, string[]>): Promise<void>;
    };
    queryHistory: {
      save(entry: { query: string; connectionType: string; connectionName: string; executedAt: string; durationMs: number; rowCount: number; error?: string }): Promise<void>;
      search(query: string, limit?: number): Promise<QueryHistoryEntry[]>;
      recent(limit?: number): Promise<QueryHistoryEntry[]>;
      delete(id: number): Promise<void>;
      clear(): Promise<void>;
    };
    data: {
      exportTable(params: {
        connectionId: string;
        tableName: string;
        format: 'csv' | 'json' | 'sql' | 'xml';
        filterSql?: string;
        destPath?: string;
      }): Promise<{ success: boolean; rowCount: number; filePath: string; error?: string }>;
      importFile(params: {
        connectionId: string;
        tableName: string;
        filePath?: string;
        hasHeader?: boolean;
      }): Promise<{ success: boolean; rowsInserted?: number; statementsExecuted?: number; errors: string[]; error?: string }>;
    };
  }
}
