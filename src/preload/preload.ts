import { contextBridge, ipcRenderer } from 'electron'
import { 
  ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema,
  TerminalOptions, ChatMessage, AIConfig 
} from '../shared/types'

// Expose safe, scoped, and typed database IPCs
contextBridge.exposeInMainWorld('db', {
  connect: (config: ConnectionConfig): Promise<{ success: boolean; error?: string; connectionId: string }> => {
    return ipcRenderer.invoke('db:connect', config)
  },
  disconnect: (connectionId: string): Promise<void> => {
    return ipcRenderer.invoke('db:disconnect', connectionId)
  },
  executeQuery: (connectionId: string, sql: string, options?: QueryOptions): Promise<QueryResult> => {
    return ipcRenderer.invoke('db:execute-query', connectionId, sql, options)
  },
  getSchema: (connectionId: string): Promise<DatabaseSchema> => {
    return ipcRenderer.invoke('db:get-schema', connectionId)
  },
  cancelQuery: (connectionId: string, queryId: string): Promise<void> => {
    return ipcRenderer.invoke('db:cancel-query', connectionId, queryId)
  },
  ping: (connectionId: string): Promise<boolean> => {
    return ipcRenderer.invoke('db:ping', connectionId)
  },
  reconnect: (connectionId: string): Promise<boolean> => {
    return ipcRenderer.invoke('db:reconnect', connectionId)
  },
  getDbSize: (connectionId: string, database: string): Promise<number> => {
    return ipcRenderer.invoke('db:get-db-size', connectionId, database)
  },
  startBackup: (connectionId: string, database: string, destPath: string): Promise<{ taskId: string }> => {
    return ipcRenderer.invoke('db:start-backup', connectionId, database, destPath)
  },
  startRestore: (connectionId: string, database: string, sourcePath: string): Promise<{ taskId: string }> => {
    return ipcRenderer.invoke('db:start-restore', connectionId, database, sourcePath)
  },
  cancelBackupRestore: (taskId: string): Promise<{ success: boolean }> => {
    return ipcRenderer.invoke('db:cancel-backup-restore', taskId)
  },
  onBackupProgress: (taskId: string, callback: (progress: any) => void): (() => void) => {
    const channel = `db:backup-progress:${taskId}`
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.off(channel, listener) }
  },
  onRestoreProgress: (taskId: string, callback: (progress: any) => void): (() => void) => {
    const channel = `db:restore-progress:${taskId}`
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.off(channel, listener) }
  },
  onHealthChanged: (callback: (payload: { connectionId: string; status: string }) => void): (() => void) => {
    const channel = 'db:health-changed'
    const listener = (_event: any, payload: any) => callback(payload)
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.off(channel, listener) }
  }
})

// Expose safe terminal session mappings
contextBridge.exposeInMainWorld('terminal', {
  createSession: (options: TerminalOptions): Promise<{ sessionId: string }> => {
    return ipcRenderer.invoke('terminal:create-session', options)
  },
  write: (sessionId: string, data: string): void => {
    ipcRenderer.send('terminal:write', sessionId, data)
  },
  resize: (sessionId: string, cols: number, rows: number): void => {
    ipcRenderer.send('terminal:resize', sessionId, cols, rows)
  },
  closeSession: (sessionId: string): void => {
    ipcRenderer.send('terminal:close-session', sessionId)
  },
  onData: (sessionId: string, callback: (data: string) => void): (() => void) => {
    const channel = `terminal:data:${sessionId}`
    const listener = (_event: any, data: string) => callback(data)
    ipcRenderer.on(channel, listener)
    
    // Return cleanup function to prevent memory leaks in React
    return () => {
      ipcRenderer.off(channel, listener)
    }
  }
})

// Expose AI features
contextBridge.exposeInMainWorld('ai', {
  chat: (messages: ChatMessage[], config: AIConfig): Promise<{ message: string }> => {
    return ipcRenderer.invoke('ai:chat', messages, config)
  },
  explainQuery: (query: string, schema: string, config: AIConfig): Promise<{ explanation: string }> => {
    return ipcRenderer.invoke('ai:explain-query', query, schema, config)
  },
  fetchModels: (config: AIConfig): Promise<{ models: string[] }> => {
    return ipcRenderer.invoke('ai:fetch-models', config)
  }
})

// Expose settings configurations
contextBridge.exposeInMainWorld('config', {
  isTestMode: process.env.TEST_MODE === 'true',
  platform: process.platform,
  importSettings: (filePath: string): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke('config:import-settings', filePath)
  },
  exportSettings: (filePath: string): Promise<{ success: boolean; error?: string }> => {
    return ipcRenderer.invoke('config:export-settings', filePath)
  },
  loadSettings: (): Promise<Record<string, any>> => {
    return ipcRenderer.invoke('config:load-settings')
  },
  saveSettings: (settings: Record<string, any>): Promise<void> => {
    return ipcRenderer.invoke('config:save-settings', settings)
  },
  saveQueryToFile: (query: string): Promise<{ success: boolean; filePath?: string; error?: string }> => {
    return ipcRenderer.invoke('config:save-query-to-file', query)
  },
  openQueryFromFile: (): Promise<{ success: boolean; content?: string; filePath?: string; error?: string }> => {
    return ipcRenderer.invoke('config:open-query-from-file')
  },
  verifyPassword: (connectionId: string, passwordInput: string): Promise<boolean> => {
    return ipcRenderer.invoke('config:verify-password', connectionId, passwordInput)
  },
  verifyTotp: (connectionId: string, totpInput: string): Promise<boolean> => {
    return ipcRenderer.invoke('config:verify-totp', connectionId, totpInput)
  }
})

// Expose safe SSH keyboard-interactive challenge APIs
contextBridge.exposeInMainWorld('ssh', {
  onKeyboardPrompt: (callback: (payload: { requestId: string; prompt: string; echo: boolean }) => void): (() => void) => {
    const channel = 'ssh:keyboard-interactive-prompt'
    const listener = (_event: any, payload: any) => callback(payload)
    ipcRenderer.on(channel, listener)
    return () => { ipcRenderer.off(channel, listener) }
  },
  sendKeyboardResponse: (requestId: string, value: string): void => {
    ipcRenderer.send(`ssh:keyboard-interactive-response:${requestId}`, value)
  }
})

// Expose local file watcher APIs
contextBridge.exposeInMainWorld('watcher', {
  startWatch: (dirPath: string): Promise<void> => {
    return ipcRenderer.invoke('watcher:start', dirPath)
  },
  stopWatch: (dirPath: string): Promise<void> => {
    return ipcRenderer.invoke('watcher:stop', dirPath)
  },
  getWatchedFiles: (dirPath: string): Promise<string[]> => {
    return ipcRenderer.invoke('watcher:get-files', dirPath)
  },
  onFilesChanged: (callback: (payload: { event: string; path: string; rootDir: string }) => void): (() => void) => {
    const channel = 'watcher:files-changed'
    const listener = (_event: any, payload: any) => callback(payload)
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.off(channel, listener)
    }
  },
  onWarning: (callback: (message: string) => void): (() => void) => {
    const channel = 'watcher:warning'
    const listener = (_event: any, message: string) => callback(message)
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.off(channel, listener)
    }
  }
})

// Expose MCP approval APIs
contextBridge.exposeInMainWorld('mcp', {
  onRequestApproval: (callback: (request: { requestId: string; toolName: string; detail: string }) => void): (() => void) => {
    const channel = 'mcp:request-approval'
    const listener = (_event: any, request: any) => callback(request)
    ipcRenderer.on(channel, listener)
    return () => {
      ipcRenderer.off(channel, listener)
    }
  },
  approve: (requestId: string): void => {
    ipcRenderer.send('mcp:approve-response', { requestId })
  },
  deny: (requestId: string): void => {
    ipcRenderer.send('mcp:deny-response', { requestId })
  },
  getPort: (): Promise<number> => {
    return ipcRenderer.invoke('mcp:get-port')
  },
  getToken: (): Promise<string> => {
    return ipcRenderer.invoke('mcp:get-token')
  },
  onListTabs: (callback: (payload: { requestId: string }) => void): (() => void) => {
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on('mcp:list-tabs', listener)
    return () => { ipcRenderer.off('mcp:list-tabs', listener) }
  },
  sendListTabsReply: (requestId: string, tabs: any[]): void => {
    ipcRenderer.send(`mcp:list-tabs:reply:${requestId}`, tabs)
  },
  onFocusTab: (callback: (payload: { requestId: string; payload: { tabId: string } }) => void): (() => void) => {
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on('mcp:focus-tab', listener)
    return () => { ipcRenderer.off('mcp:focus-tab', listener) }
  },
  sendFocusTabReply: (requestId: string, success: boolean): void => {
    ipcRenderer.send(`mcp:focus-tab:reply:${requestId}`, success)
  },
  onTabSnapshot: (callback: (payload: { requestId: string; payload: { tabId: string } }) => void): (() => void) => {
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on('mcp:tab-snapshot', listener)
    return () => { ipcRenderer.off('mcp:tab-snapshot', listener) }
  },
  sendTabSnapshotReply: (requestId: string, snapshot: any): void => {
    ipcRenderer.send(`mcp:tab-snapshot:reply:${requestId}`, snapshot)
  }
})

// Expose test control APIs unconditionally, validation is handled in the main process
contextBridge.exposeInMainWorld('__test_control__', {
  setMockState: (state: any): Promise<void> => {
    return ipcRenderer.invoke('test:set-mock-state', state)
  },
  resetMockState: (): Promise<void> => {
    return ipcRenderer.invoke('test:reset-mock-state')
  }
})

// Expose tab persistence APIs
contextBridge.exposeInMainWorld('tabs', {
  save: (tabs: any[]): Promise<void> => {
    return ipcRenderer.invoke('tabs:save', tabs)
  },
  load: (): Promise<any[]> => {
    return ipcRenderer.invoke('tabs:load')
  },
  clear: (): Promise<void> => {
    return ipcRenderer.invoke('tabs:clear')
  }
})

// Expose import/export data APIs
contextBridge.exposeInMainWorld('data', {
  exportTable: (params: any): Promise<any> => {
    return ipcRenderer.invoke('data:export-table', params)
  },
  importFile: (params: any): Promise<any> => {
    return ipcRenderer.invoke('data:import-file', params)
  },
})


// Expose favorites APIs
contextBridge.exposeInMainWorld('favorites', {
  get: (): Promise<Record<string, string[]>> => {
    return ipcRenderer.invoke('favorites:get')
  },
  toggle: (connectionId: string, tableName: string): Promise<Record<string, string[]>> => {
    return ipcRenderer.invoke('favorites:toggle', connectionId, tableName)
  },
  save: (favorites: Record<string, string[]>): Promise<void> => {
    return ipcRenderer.invoke('favorites:save', favorites)
  }
})

// Expose query history APIs
contextBridge.exposeInMainWorld('queryHistory', {
  save: (entry: any): Promise<void> => {
    return ipcRenderer.invoke('history:save', entry)
  },
  search: (query: string, limit?: number): Promise<any[]> => {
    return ipcRenderer.invoke('history:search', query, limit)
  },
  recent: (limit?: number): Promise<any[]> => {
    return ipcRenderer.invoke('history:recent', limit)
  },
  delete: (id: number): Promise<void> => {
    return ipcRenderer.invoke('history:delete', id)
  },
  clear: (): Promise<void> => {
    return ipcRenderer.invoke('history:clear')
  }
})

