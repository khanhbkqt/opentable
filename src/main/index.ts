import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join, basename } from 'path'
import fs from 'fs'
import { 
  ConnectionConfig, QueryOptions, TerminalOptions, 
  ChatMessage, AIConfig 
} from '../shared/types'

function debugLog(msg: string) {
  try {
    const debugLogPath = join(app.getPath('userData'), 'main-debug.log')
    fs.appendFileSync(debugLogPath, `[${new Date().toISOString()}] ${msg}\n`)
  } catch (e) {}
}


import {
  mockConnect, mockDisconnect, mockExecuteQuery, mockGetSchema,
  mockAiChat, mockAiExplainQuery, MockTerminalSession,
  setMockState, resetMockState, getActiveMockState
} from './mocks'
import { dbConnect, dbDisconnect, dbExecuteQuery, dbGetSchema, dbPing, dbReconnect, dbGetActiveConnections } from './drivers'
import { TerminalSession } from './services/terminal'
import { AiClient } from './services/ai'
import { importSettings, exportSettings, loadLocalSettings, saveLocalSettings, loadWindowState, saveWindowState } from './services/config'
import { WatcherService } from './services/WatcherService'
import { MCPServer } from './services/MCPServer'
import { SshTunnel } from './services/ssh'
import { keychain } from './services/keychain'
import { runPgDump, runPgRestore, cancelBackupRestore } from './services/backupRestore'
import { TabPersistenceService } from './services/tabPersistence'
import { FavoritesService } from './services/favorites'
import { QueryHistoryService } from './services/queryHistory'
import { exportTableData } from './services/export'
import { importCsv, importSql } from './services/import'
import crypto from 'crypto'

let mainWindow: BrowserWindow | null = null

function safeSend(channel: string, ...args: any[]) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    mainWindow.webContents.send(channel, ...args)
  }
}

const watcherService = new WatcherService(
  (event, filePath, rootDir) => {
    safeSend('watcher:files-changed', { event, path: filePath, rootDir })
  },
  (warningMsg) => {
    safeSend('watcher:warning', warningMsg)
  }
)

const mcpServer = new MCPServer()


function debounce(fn: (...args: any[]) => void, delay: number) {
  let timeoutId: NodeJS.Timeout | null = null;
  return (...args: any[]) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
    }, delay);
  };
}

function createWindow(windowState?: { width: number; height: number; x?: number; y?: number; isMaximized?: boolean }) {
  const width = windowState?.width || 1200;
  const height = windowState?.height || 800;
  const x = windowState?.x;
  const y = windowState?.y;

  mainWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hidden' : 'default',
    frame: process.platform !== 'win32',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  if (windowState?.isMaximized) {
    mainWindow.maximize()
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Show window only when fully rendered to prevent white flickering
  mainWindow.once('ready-to-show', () => {
    if (process.env.PLAYWRIGHT_HEADLESS === 'true') {
      // Keep hidden for true headless run
    } else if (process.env.TEST_MODE !== undefined) {
      mainWindow?.showInactive()
    } else {
      mainWindow?.show()
    }
  })

  if (app.isPackaged || process.env.TEST_MODE !== undefined) {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  } else {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] || 'http://localhost:5173')
  }

  // Security Hardenings
  
  // 1. Block navigation to untrusted pages
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })

  // 2. Control popup window creation
  mainWindow.webContents.setWindowOpenHandler(() => {
    return { action: 'deny' }
  })

  // Window State Persistence listeners
  const saveState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      const isMaximized = mainWindow.isMaximized();
      const bounds = isMaximized ? null : mainWindow.getBounds();
      saveWindowState({
        width: bounds ? bounds.width : (width || 1200),
        height: bounds ? bounds.height : (height || 800),
        x: bounds ? bounds.x : undefined,
        y: bounds ? bounds.y : undefined,
        isMaximized
      }).catch(console.error);
    } catch (e) {
      console.error('Failed to save window state during event:', e);
    }
  };

  const debouncedSaveState = debounce(saveState, 500);

  mainWindow.on('resize', debouncedSaveState);
  mainWindow.on('move', debouncedSaveState);
  mainWindow.on('close', saveState);
}

app.whenReady().then(async () => {
  setupIpcHandlers()
  mcpServer.start().catch(err => {
    console.error('Failed to start MCP server:', err)
  })

  if (!process.argv.includes('--mcp')) {
    loadWindowState().then((state) => {
      createWindow(state || undefined);
    }).catch((err) => {
      console.error('Failed to load window state on start:', err);
      createWindow();
    });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && !process.argv.includes('--mcp')) {
      loadWindowState().then((state) => {
        createWindow(state || undefined);
      }).catch(() => {
        createWindow();
      });
    }
  })
})

app.on('window-all-closed', () => {
  for (const session of realSessions.values()) {
    session.kill()
  }
  realSessions.clear()
  for (const session of mockSessions.values()) {
    session.kill()
  }
  mockSessions.clear()

  if (process.platform !== 'darwin' || process.env.TEST_MODE === 'true') {
    app.quit()
  }
})

const mockSessions = new Map<string, MockTerminalSession>()
const realSessions = new Map<string, TerminalSession>()
const aiClient = new AiClient()
const tabPersistence = new TabPersistenceService(app.getPath('userData'))
const favoritesService = new FavoritesService(app.getPath('userData'))
const queryHistoryService = new QueryHistoryService(app.getPath('userData'))

if (process.env.TEST_MODE === 'true') {
  try {
    tabPersistence.clear()
    queryHistoryService.clear()
    favoritesService.saveFavorites({})
  } catch (err) {
    console.error('Failed to clear persistence files in test mode:', err)
  }
}

app.on('will-quit', () => {
  watcherService.stopAll()
  for (const session of realSessions.values()) {
    session.kill()
  }
  realSessions.clear()
  for (const session of mockSessions.values()) {
    session.kill()
  }
  mockSessions.clear()
})


// IPC Bridge handlers with mock logs conforming to interface contracts
function setupIpcHandlers() {
  // Check test mode synchronously
  ipcMain.on('test:check-mode', (event) => {
    event.returnValue = process.env.TEST_MODE === 'true'
  })

  // Dynamic overrides for Playwright test runner
  ipcMain.handle('test:set-mock-state', async (_event, state: any) => {
    if (process.env.TEST_MODE !== 'true') {
      throw new Error('Not allowed outside test mode')
    }
    setMockState(state)
  })

  ipcMain.handle('test:reset-mock-state', async (_event) => {
    if (process.env.TEST_MODE !== 'true') {
      throw new Error('Not allowed outside test mode')
    }
    resetMockState()
  })
  
  // Database handlers
  ipcMain.handle('db:connect', async (_event, config: ConnectionConfig) => {
    debugLog(`db:connect requested for ${config.type} with host=${config.host}, port=${config.port}, user=${config.user}, password=${config.password}, database=${config.database}`);
    if (process.env.TEST_MODE === 'true') {
      debugLog(`db:connect routed to mock for ${config.type}`);
      return mockConnect(config)
    }
    try {
      const res = await dbConnect(config);
      debugLog(`db:connect completed for ${config.type}: success=${res.success}, connectionId=${res.connectionId}, error=${res.error}`);
      return res;
    } catch (e: any) {
      debugLog(`db:connect threw error: ${e.message}`);
      throw e;
    }
  })

  ipcMain.handle('db:disconnect', async (_event, connectionId: string) => {
    debugLog(`db:disconnect called for ${connectionId}`);
    if (process.env.TEST_MODE === 'true') {
      return mockDisconnect(connectionId)
    }
    return dbDisconnect(connectionId)
  })

const activeQueries = new Map<string, { reject: (err: any) => void }>()

  ipcMain.handle('db:execute-query', async (_event, connectionId: string, sql: string, options?: QueryOptions) => {
    debugLog(`db:execute-query called for ${connectionId} with SQL: ${sql}`);
    
    const queryId = options?.queryId;
    let queryPromise: Promise<any>;

    if (process.env.TEST_MODE === 'true') {
      queryPromise = mockExecuteQuery(connectionId, sql, options)
    } else {
      queryPromise = dbExecuteQuery(connectionId, sql, options);
    }

    if (queryId) {
      const cancelPromise = new Promise((_, reject) => {
        activeQueries.set(queryId, { reject });
      });

      try {
        const res = await Promise.race([queryPromise, cancelPromise]);
        activeQueries.delete(queryId);
        if (res && res.rows) {
          debugLog(`db:execute-query completed with ${res.rows.length} rows`);
        }
        return res;
      } catch (e: any) {
        activeQueries.delete(queryId);
        debugLog(`db:execute-query failed or cancelled: ${e.message}`);
        throw e;
      }
    } else {
      try {
        const res = await queryPromise;
        if (res && res.rows) {
          debugLog(`db:execute-query completed with ${res.rows.length} rows`);
        }
        return res;
      } catch (e: any) {
        debugLog(`db:execute-query failed: ${e.message}`);
        throw e;
      }
    }
  })

  ipcMain.handle('db:cancel-query', async (_event, connectionId: string, queryId: string) => {
    debugLog(`db:cancel-query called for ${connectionId} and queryId=${queryId}`);
    const activeQuery = activeQueries.get(queryId);
    if (activeQuery) {
      activeQuery.reject(new Error('Query cancelled'));
      activeQueries.delete(queryId);
    }
  })

  ipcMain.handle('db:get-schema', async (_event, connectionId: string) => {
    debugLog(`db:get-schema called for ${connectionId}`);
    if (process.env.TEST_MODE === 'true') {
      return mockGetSchema(connectionId)
    }
    try {
      const res = await dbGetSchema(connectionId);
      debugLog(`db:get-schema completed with ${res.tables?.length} tables`);
      return res;
    } catch (e: any) {
      debugLog(`db:get-schema failed: ${e.message}`);
      throw e;
    }
  })

  // Terminal handlers
  ipcMain.handle('terminal:create-session', async (_event, options: TerminalOptions) => {
    if (process.env.TEST_MODE === 'true') {
      const sessionId = `mock_term_${Date.now()}`
      const session = new MockTerminalSession(sessionId, options)
      mockSessions.set(sessionId, session)
      session.start((data) => {
        safeSend(`terminal:data:${sessionId}`, data)
      })
      session.on('exit', () => {
        mockSessions.delete(sessionId)
      })
      return { sessionId }
    }

    const sessionId = `term_${Date.now()}`
    const session = new TerminalSession(sessionId, options)
    realSessions.set(sessionId, session)
    session.start((data) => {
      safeSend(`terminal:data:${sessionId}`, data)
    })
    session.on('exit', () => {
      realSessions.delete(sessionId)
    })
    return { sessionId }
  })

  ipcMain.on('terminal:write', (_event, sessionId: string, data: string) => {
    if (process.env.TEST_MODE === 'true') {
      const session = mockSessions.get(sessionId)
      if (session) {
        session.write(data)
      }
      return
    }

    const session = realSessions.get(sessionId)
    if (session) {
      session.write(data)
    }
  })

  ipcMain.on('terminal:resize', (_event, sessionId: string, cols: number, rows: number) => {
    if (process.env.TEST_MODE === 'true') {
      return
    }
    const session = realSessions.get(sessionId)
    if (session) {
      session.resize(cols, rows)
    }
  })

  ipcMain.on('terminal:close-session', (_event, sessionId: string) => {
    if (process.env.TEST_MODE === 'true') {
      const session = mockSessions.get(sessionId)
      if (session) {
        session.kill()
        mockSessions.delete(sessionId)
      }
      return
    }

    const session = realSessions.get(sessionId)
    if (session) {
      session.kill()
      realSessions.delete(sessionId)
    }
  })

  // AI handlers
  ipcMain.handle('ai:chat', async (_event, messages: ChatMessage[], config: AIConfig) => {
    if (process.env.TEST_MODE === 'true' && config.provider.toLowerCase() === 'mock') {
      return mockAiChat(messages, config)
    }
    return aiClient.chat(messages, config)
  })

  ipcMain.handle('ai:explain-query', async (_event, query: string, schema: string, config: AIConfig) => {
    if (process.env.TEST_MODE === 'true') {
      return mockAiExplainQuery(query, schema, config)
    }
    return aiClient.explainQuery(query, schema, config)
  })

  ipcMain.handle('ai:fetch-models', async (_event, config: AIConfig) => {
    if (process.env.TEST_MODE === 'true') {
      return { models: ['custom-gpt-4o', 'custom-claude', 'custom-llama3'] }
    }
    return aiClient.fetchModels(config)
  })

  // Config handlers
  ipcMain.handle('config:import-settings', async (_event, filePath: string) => {
    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState()
      if (activeState.config.importShouldFail) {
        return { success: false, error: activeState.config.importErrorMessage }
      }
      return { 
        success: true, 
        settings: {
          connections: [
            { name: 'Saved PG', type: 'PostgreSQL', host: 'localhost', port: 5432, database: 'postgres' }
          ]
        },
        filePath: filePath || '/dummy/path/settings.json'
      }
    }

    let targetPath = filePath
    if (!filePath || filePath.toLowerCase().includes('dummy') || filePath === '') {
      const dialogResult = mainWindow
        ? await dialog.showOpenDialog(mainWindow, {
            title: 'Import Settings',
            filters: [{ name: 'JSON Files', extensions: ['json'] }],
            properties: ['openFile']
          })
        : await dialog.showOpenDialog({
            title: 'Import Settings',
            filters: [{ name: 'JSON Files', extensions: ['json'] }],
            properties: ['openFile']
          })
      if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
        return { success: false, error: 'Import cancelled by user' }
      }
      targetPath = dialogResult.filePaths[0]
    }
    const result = await importSettings(targetPath)
    return { ...result, filePath: targetPath }
  })

  ipcMain.handle('config:export-settings', async (_event, filePath: string) => {
    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState()
      if (activeState.config.exportShouldFail) {
        return { success: false, error: activeState.config.exportErrorMessage }
      }
      return { 
        success: true,
        filePath: filePath || '/dummy/path/settings_export.json'
      }
    }

    let targetPath = filePath
    if (!filePath || filePath.toLowerCase().includes('dummy') || filePath === '') {
      const dialogResult = mainWindow
        ? await dialog.showSaveDialog(mainWindow, {
            title: 'Export Settings',
            filters: [{ name: 'JSON Files', extensions: ['json'] }],
            defaultPath: 'settings.json'
          })
        : await dialog.showSaveDialog({
            title: 'Export Settings',
            filters: [{ name: 'JSON Files', extensions: ['json'] }],
            defaultPath: 'settings.json'
          })
      if (dialogResult.canceled || !dialogResult.filePath) {
        return { success: false, error: 'Export cancelled by user' }
      }
      targetPath = dialogResult.filePath
    }
    const result = await exportSettings(targetPath)
    return { ...result, filePath: targetPath }
  })

  ipcMain.handle('config:load-settings', async () => {
    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState()
      if (!activeState.config.hasSaved) {
        return {
          connections: [
            { id: '1', name: 'Local Postgres', type: 'PostgreSQL', host: 'localhost', port: 5432, database: 'production', user: 'postgres', group: 'Production' },
            { id: '2', name: 'SQLite DB', type: 'SQLite', host: 'localhost', port: 0, database: 'app.db', user: '', group: 'Development' }
          ]
        }
      }
      return activeState.config.settingsData
    }
    return loadLocalSettings()
  })

  ipcMain.handle('config:save-settings', async (_event, settings: Record<string, any>) => {
    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState()
      activeState.config.settingsData = settings
      activeState.config.hasSaved = true
      return
    }
    await saveLocalSettings(settings)
  })

  ipcMain.handle('config:save-query-to-file', async (_event, query: string) => {
    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState()
      if (activeState.config.saveQueryShouldFail) {
        return { success: false, error: activeState.config.saveQueryErrorMessage || 'Mock Save Query Error' }
      }
      return { success: true, filePath: '/mock/path/query.sql' }
    }
    try {
      const dialogResult = mainWindow
        ? await dialog.showSaveDialog(mainWindow, {
            title: 'Save Query',
            filters: [{ name: 'SQL Files', extensions: ['sql'] }],
            defaultPath: 'query.sql'
          })
        : await dialog.showSaveDialog({
            title: 'Save Query',
            filters: [{ name: 'SQL Files', extensions: ['sql'] }],
            defaultPath: 'query.sql'
          })
      if (dialogResult.canceled || !dialogResult.filePath) {
        return { success: false, error: 'Save cancelled by user' }
      }
      await fs.promises.writeFile(dialogResult.filePath, query, 'utf-8')
      return { success: true, filePath: dialogResult.filePath }
    } catch (err: any) {
      return { success: false, error: err.message || String(err) }
    }
  })

  ipcMain.handle('config:open-query-from-file', async () => {
    if (process.env.TEST_MODE === 'true') {
      const activeState = getActiveMockState()
      if (activeState.config.openQueryShouldFail) {
        return { success: false, error: activeState.config.openQueryErrorMessage || 'Mock Open Query Error' }
      }
      return { success: true, content: 'SELECT * FROM mock_table;', filePath: '/mock/path/query.sql' }
    }
    try {
      const dialogResult = mainWindow
        ? await dialog.showOpenDialog(mainWindow, {
            title: 'Open Query',
            filters: [{ name: 'SQL Files', extensions: ['sql'] }],
            properties: ['openFile']
          })
        : await dialog.showOpenDialog({
            title: 'Open Query',
            filters: [{ name: 'SQL Files', extensions: ['sql'] }],
            properties: ['openFile']
          })
      if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
        return { success: false, error: 'Open cancelled by user' }
      }
      const filePath = dialogResult.filePaths[0]
      const content = await fs.promises.readFile(filePath, 'utf-8')
      return { success: true, content, filePath }
    } catch (err: any) {
      return { success: false, error: err.message || String(err) }
    }
  })

  ipcMain.handle('watcher:start', (_event, dirPath: string) => {
    watcherService.startWatch(dirPath)
  })

  ipcMain.handle('watcher:stop', (_event, dirPath: string) => {
    watcherService.stopWatch(dirPath)
  })

  ipcMain.handle('watcher:get-files', (_event, dirPath: string) => {
    return watcherService.getWatchedFiles(dirPath)
  })

  ipcMain.handle('mcp:get-port', () => {
    return mcpServer.getActivePort()
  })

  ipcMain.handle('mcp:get-token', () => {
    return mcpServer.getBearerToken()
  })

  // Database Health checks & Auto-reconnect IPCs
  ipcMain.handle('db:ping', async (_event, connectionId: string) => {
    if (process.env.TEST_MODE === 'true') {
      return true
    }
    return dbPing(connectionId)
  })

  ipcMain.handle('db:reconnect', async (_event, connectionId: string) => {
    if (process.env.TEST_MODE === 'true') {
      return true
    }
    return dbReconnect(connectionId)
  })

  // Secure credential verification handlers
  ipcMain.handle('config:verify-password', async (_event, connectionId: string, passwordInput: string) => {
    if (process.env.TEST_MODE === 'true') {
      return passwordInput === 'password'
    }
    const dbPassword = await keychain.getPassword('OpenTable', `connection:${connectionId}:dbPassword`)
    return dbPassword === passwordInput
  })

  ipcMain.handle('config:verify-totp', async (_event, connectionId: string, totpInput: string) => {
    if (process.env.TEST_MODE === 'true') {
      return totpInput === '123456'
    }
    const totpSecret = await keychain.getPassword('OpenTable', `connection:${connectionId}:totpSecret`)
    if (!totpSecret) return false

    // Standard HMAC-SHA1 TOTP verification
    const cleanSecret = totpSecret.replace(/\s+/g, '').toUpperCase()
    const base32chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    let bits = ''
    for (let i = 0; i < cleanSecret.length; i++) {
      const val = base32chars.indexOf(cleanSecret[i])
      if (val === -1) continue
      bits += val.toString(2).padStart(5, '0')
    }

    const buffer = Buffer.alloc(Math.floor(bits.length / 8))
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] = parseInt(bits.substring(i * 8, (i + 1) * 8), 2)
    }

    const timeStep = 30
    const epoch = Math.floor(Date.now() / 1000)
    const currentTime = Math.floor(epoch / timeStep)

    for (let step = currentTime - 1; step <= currentTime + 1; step++) {
      const timeBuffer = Buffer.alloc(8)
      timeBuffer.writeUInt32BE(Math.floor(step / 0x100000000), 0)
      timeBuffer.writeUInt32BE(step & 0xffffffff, 4)

      const hmac = crypto.createHmac('sha1', buffer)
      hmac.update(timeBuffer)
      const hmacResult = hmac.digest()

      const offset = hmacResult[hmacResult.length - 1] & 0xf
      const binary =
        ((hmacResult[offset] & 0x7f) << 24) |
        ((hmacResult[offset + 1] & 0xff) << 16) |
        ((hmacResult[offset + 2] & 0xff) << 8) |
        (hmacResult[offset + 3] & 0xff)

      const generatedToken = String(binary % 1000000).padStart(6, '0')
      if (generatedToken === totpInput) {
        return true
      }
    }
    return false
  })

  // Backup & Restore Progress IPCs
  ipcMain.handle('db:get-db-size', async (_event, connectionId: string, database: string) => {
    if (process.env.TEST_MODE === 'true') {
      return 5000000
    }
    try {
      const res = await dbExecuteQuery(connectionId, `SELECT pg_database_size('${database.replace(/'/g, "''")}') as size;`, { limit: 1 })
      return parseInt(res.rows[0]?.size || '0', 10)
    } catch (e) {
      return 0
    }
  })

  ipcMain.handle('db:start-backup', async (_event, connectionId: string, database: string, destPath: string) => {
    const taskId = `backup_${Date.now()}`

    let targetPath = destPath
    if (!targetPath || targetPath === '') {
      if (process.env.TEST_MODE === 'true') {
        targetPath = '/dummy/path/backup.dump'
      } else {
        const dialogResult = mainWindow
          ? await dialog.showSaveDialog(mainWindow, {
              title: 'Backup Database',
              defaultPath: `${database}_backup.dump`,
              filters: [{ name: 'Backup Files', extensions: ['dump', 'sql'] }]
            })
          : await dialog.showSaveDialog({
              title: 'Backup Database',
              defaultPath: `${database}_backup.dump`,
              filters: [{ name: 'Backup Files', extensions: ['dump', 'sql'] }]
            })
        if (dialogResult.canceled || !dialogResult.filePath) {
          throw new Error('Backup cancelled by user')
        }
        targetPath = dialogResult.filePath
      }
    }

    let size = 0
    if (process.env.TEST_MODE === 'true') {
      size = 5000000
    } else {
      try {
        const res = await dbExecuteQuery(connectionId, `SELECT pg_database_size('${database.replace(/'/g, "''")}') as size;`, { limit: 1 })
        size = parseInt(res.rows[0]?.size || '0', 10)
      } catch (e) {
        size = 0
      }
    }

    runPgDump(taskId, connectionId, database, targetPath, size, (progress: any) => {
      safeSend(`db:backup-progress:${taskId}`, progress)
    }).catch(console.error)

    return { taskId }
  })

  ipcMain.handle('db:start-restore', async (_event, connectionId: string, database: string, sourcePath: string) => {
    const taskId = `restore_${Date.now()}`

    let targetPath = sourcePath
    if (!targetPath || targetPath === '') {
      if (process.env.TEST_MODE === 'true') {
        targetPath = '/dummy/path/backup.dump'
      } else {
        const dialogResult = mainWindow
          ? await dialog.showOpenDialog(mainWindow, {
              title: 'Restore Database',
              filters: [{ name: 'Backup Files', extensions: ['dump', 'sql', 'tar'] }],
              properties: ['openFile']
            })
          : await dialog.showOpenDialog({
              title: 'Restore Database',
              filters: [{ name: 'Backup Files', extensions: ['dump', 'sql', 'tar'] }],
              properties: ['openFile']
            })
        if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
          throw new Error('Restore cancelled by user')
        }
        targetPath = dialogResult.filePaths[0]
      }
    }

    runPgRestore(taskId, connectionId, database, targetPath, (progress: any) => {
      safeSend(`db:restore-progress:${taskId}`, progress)
    }).catch(console.error)

    return { taskId }
  })

  ipcMain.handle('db:cancel-backup-restore', async (_event, taskId: string) => {
    cancelBackupRestore(taskId)
    return { success: true }
  })

  // SshTunnel keyboard-interactive challenges handler
  SshTunnel.onKeyboardPromptHandler = (prompt: string, callback: (answer: string) => void) => {
    const requestId = `ssh_prompt_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`
    safeSend('ssh:keyboard-interactive-prompt', {
      requestId,
      prompt,
      echo: true
    })
    ipcMain.once(`ssh:keyboard-interactive-response:${requestId}`, (_event, value: string) => {
      callback(value)
    })
  }

  // 30-second ping background loop
  setInterval(async () => {
    if (process.env.TEST_MODE === 'true') {
      return
    }
    const activeIds = dbGetActiveConnections()
    for (const connId of activeIds) {
      const isHealthy = await dbPing(connId)
      if (!isHealthy) {
        safeSend('db:health-changed', { connectionId: connId, status: 'unhealthy' })
        const success = await dbReconnect(connId)
        if (success) {
          safeSend('db:health-changed', { connectionId: connId, status: 'healthy' })
        } else {
          safeSend('db:health-changed', { connectionId: connId, status: 'disconnected' })
        }
      }
    }
  }, 30000)

  // Tab persistence handlers
  ipcMain.handle('tabs:save', async (_event, tabs: any[]) => {
    try {
      tabPersistence.saveTabs(tabs)
    } catch (e: any) {
      console.error('Failed to save tabs:', e)
    }
  })

  ipcMain.handle('tabs:load', async () => {
    return tabPersistence.loadTabs()
  })

  ipcMain.handle('tabs:clear', async () => {
    tabPersistence.clear()
  })

  // Favorites handlers
  ipcMain.handle('favorites:get', async () => {
    return favoritesService.getFavorites()
  })

  ipcMain.handle('favorites:toggle', async (_event, connectionId: string, tableName: string) => {
    return favoritesService.toggleFavorite(connectionId, tableName)
  })

  ipcMain.handle('favorites:save', async (_event, favorites: any) => {
    favoritesService.saveFavorites(favorites)
  })

  // Query history handlers
  ipcMain.handle('history:save', async (_event, entry: any) => {
    queryHistoryService.save(entry)
  })

  ipcMain.handle('history:search', async (_event, query: string, limit?: number) => {
    return queryHistoryService.search(query, limit)
  })

  ipcMain.handle('history:recent', async (_event, limit?: number) => {
    return queryHistoryService.getRecent(limit)
  })

  ipcMain.handle('history:delete', async (_event, id: number) => {
    queryHistoryService.delete(id)
  })

  ipcMain.handle('history:clear', async () => {
    queryHistoryService.clear()
  })

  // Import / Export handlers
  ipcMain.handle('data:export-table', async (_event, params: any) => {
    try {
      let destPath: string = params.destPath || ''
      if (!destPath) {
        const ext: string = params.format
        const saveResult = mainWindow
          ? await dialog.showSaveDialog(mainWindow, {
              title: 'Export Data',
              defaultPath: `${params.tableName}.${ext}`,
              filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
            })
          : await dialog.showSaveDialog({
              title: 'Export Data',
              defaultPath: `${params.tableName}.${ext}`,
              filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
            })
        if (saveResult.canceled || !saveResult.filePath) {
          return { success: false, error: 'Cancelled', rowCount: 0, filePath: '' }
        }
        destPath = saveResult.filePath
      }
      return await exportTableData({ ...params, destPath })
    } catch (e: any) {
      return { success: false, error: e.message, rowCount: 0, filePath: '' }
    }
  })

  ipcMain.handle('data:import-file', async (_event, params: any) => {
    try {
      let filePath: string = params.filePath || ''
      if (!filePath) {
        const openResult = mainWindow
          ? await dialog.showOpenDialog(mainWindow, {
              title: 'Import File',
              filters: [
                { name: 'CSV Files', extensions: ['csv'] },
                { name: 'SQL Files', extensions: ['sql'] },
                { name: 'All Files', extensions: ['*'] },
              ],
              properties: ['openFile'],
            })
          : await dialog.showOpenDialog({
              title: 'Import File',
              filters: [
                { name: 'CSV Files', extensions: ['csv'] },
                { name: 'SQL Files', extensions: ['sql'] },
                { name: 'All Files', extensions: ['*'] },
              ],
              properties: ['openFile'],
            })
        if (openResult.canceled || openResult.filePaths.length === 0) {
          return { success: false, error: 'Cancelled', errors: [] }
        }
        filePath = openResult.filePaths[0]
      }
      const ext = filePath.toLowerCase().split('.').pop()
      if (ext === 'sql') {
        return await importSql({ connectionId: params.connectionId, filePath })
      }
      return await importCsv({
        connectionId: params.connectionId,
        tableName: params.tableName,
        filePath,
        hasHeader: params.hasHeader ?? true,
      })
    } catch (e: any) {
      return { success: false, error: e.message, errors: [e.message] }
    }
  })
}
