import { create } from 'zustand'

export interface UIState {
  theme: 'dark' | 'light'
  isConnectionManagerOpen: boolean
  isAiOpen: boolean
  isTerminalOpen: boolean
  isSidebarOpen: boolean
  activeView: 'editor' | 'er' | 'dashboard' | 'queryplan'
  isCommandPaletteOpen: boolean
  splitWorkspace: 'none' | 'vertical' | 'horizontal'
  openaiKey: string
  anthropicKey: string
  geminiKey: string
  settingsStatus: string
  importedSettingsPath: string
  isSettingsOpen: boolean
  backupRestoreTaskId: string
  backupRestoreKind: 'backup' | 'restore'
  backupRestoreDb: string
  isBackupRestoreOpen: boolean
  favorites: Record<string, string[]>
  sidebarWidth: number
  aiPanelWidth: number
  aiProvider: string
  aiModel: string
  aiCustomEndpoint: string
  aiCustomKey: string
}

export interface UIActions {
  setTheme: (theme: 'dark' | 'light') => void
  toggleTheme: () => void
  setConnectionManagerOpen: (isOpen: boolean) => void
  setAiOpen: (isOpen: boolean) => void
  setTerminalOpen: (isOpen: boolean) => void
  setSidebarOpen: (isOpen: boolean) => void
  setActiveView: (view: 'editor' | 'er' | 'dashboard' | 'queryplan') => void
  setCommandPaletteOpen: (isOpen: boolean) => void
  setSplitWorkspace: (split: 'none' | 'vertical' | 'horizontal') => void
  setOpenaiKey: (key: string) => void
  setAnthropicKey: (key: string) => void
  setGeminiKey: (key: string) => void
  setSettingsStatus: (status: string) => void
  setImportedSettingsPath: (path: string) => void
  setSettingsOpen: (isOpen: boolean) => void
  setBackupRestore: (taskId: string, kind: 'backup' | 'restore', db: string) => void
  setBackupRestoreOpen: (isOpen: boolean) => void
  setFavorites: (favorites: Record<string, string[]>) => void
  toggleFavorite: (connectionId: string, tableName: string) => void
  setSidebarWidth: (width: number) => void
  setAiPanelWidth: (width: number) => void
  setAiProvider: (provider: string) => void
  setAiModel: (model: string) => void
  setAiCustomEndpoint: (endpoint: string) => void
  setAiCustomKey: (key: string) => void
}

export const useUIStore = create<UIState & UIActions>((set) => ({
  theme: 'dark',
  isConnectionManagerOpen: true,
  isAiOpen: true,
  isTerminalOpen: true,
  isSidebarOpen: true,
  activeView: 'editor',
  isCommandPaletteOpen: false,
  splitWorkspace: 'none',
  openaiKey: '',
  anthropicKey: '',
  geminiKey: '',
  settingsStatus: 'Settings: Synced',
  importedSettingsPath: '',
  isSettingsOpen: false,
  backupRestoreTaskId: '',
  backupRestoreKind: 'backup',
  backupRestoreDb: '',
  isBackupRestoreOpen: false,
  favorites: {},
  sidebarWidth: 256,
  aiPanelWidth: 320,
  aiProvider: 'Ollama',
  aiModel: 'llama3:latest',
  aiCustomEndpoint: '',
  aiCustomKey: '',

  setTheme: (theme) => set({ theme }),
  toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
  setConnectionManagerOpen: (isOpen) => set({ isConnectionManagerOpen: isOpen }),
  setAiOpen: (isOpen) => set({ isAiOpen: isOpen }),
  setTerminalOpen: (isOpen) => set({ isTerminalOpen: isOpen }),
  setSidebarOpen: (isOpen) => set({ isSidebarOpen: isOpen }),
  setActiveView: (view) => set({ activeView: view }),
  setCommandPaletteOpen: (isOpen) => set({ isCommandPaletteOpen: isOpen }),
  setSplitWorkspace: (split) => set({ splitWorkspace: split }),
  setOpenaiKey: (key) => set({ openaiKey: key }),
  setAnthropicKey: (key) => set({ anthropicKey: key }),
  setGeminiKey: (key) => set({ geminiKey: key }),
  setSettingsStatus: (status) => set({ settingsStatus: status }),
  setImportedSettingsPath: (path) => set({ importedSettingsPath: path }),
  setSettingsOpen: (isOpen) => set({ isSettingsOpen: isOpen }),
  setBackupRestore: (taskId, kind, db) => set({ backupRestoreTaskId: taskId, backupRestoreKind: kind, backupRestoreDb: db, isBackupRestoreOpen: true }),
  setBackupRestoreOpen: (isOpen) => set({ isBackupRestoreOpen: isOpen }),
  setFavorites: (favorites) => set({ favorites }),
  toggleFavorite: (connectionId, tableName) => set((state) => {
    const current = state.favorites[connectionId] || []
    const idx = current.indexOf(tableName)
    const next = idx >= 0
      ? current.filter((t) => t !== tableName)
      : [...current, tableName]
    return { favorites: { ...state.favorites, [connectionId]: next } }
  }),
  setSidebarWidth: (width) => set({ sidebarWidth: width }),
  setAiPanelWidth: (width) => set({ aiPanelWidth: width }),
  setAiProvider: (provider) => set({ aiProvider: provider }),
  setAiModel: (model) => set({ aiModel: model }),
  setAiCustomEndpoint: (endpoint) => set({ aiCustomEndpoint: endpoint }),
  setAiCustomKey: (key) => set({ aiCustomKey: key }),
}))

