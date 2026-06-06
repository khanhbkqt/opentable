import { create } from 'zustand'
import { QueryResult } from '../../shared/types'
import { useConnectionStore } from './useConnectionStore'

export interface FilterRule {
  id: string
  column: string
  operator: string
  value: string
  value2?: string
}

export interface FilterPreset {
  id: string
  name: string
  rules: FilterRule[]
  conjunction: 'AND' | 'OR'
  isRaw: boolean
  rawSql: string
}

export interface TabCellChange {
  oldValue: any
  newValue: any
}

export interface PendingChanges {
  updatedCells: Record<string, TabCellChange>
  insertedRows: Record<number, Record<string, any>>
  deletedRowIndices: number[]
}

export interface Tab {
  id: string
  name: string
  query: string
  type?: 'query' | 'table' | 'er' | 'dashboard' | 'queryplan'
  isVimMode: boolean
  history: string[]
  results: QueryResult | null
  selectedTable: string | null
  gridPage?: number
  gridPageSize?: number
  gridFilter?: string
  undoStack?: any[]
  redoStack?: any[]
  sortColumn?: string
  sortDirection?: 'asc' | 'desc' | ''
  selectedRowIdx?: number | null
  filterRules?: FilterRule[]
  filterConjunction?: 'AND' | 'OR'
  filterIsRaw?: boolean
  filterRawSql?: string
  filterPresets?: FilterPreset[]
  showFilterPanel?: boolean
  pendingChanges?: PendingChanges
  subTab?: 'data' | 'structure' | 'queryplan'
  columnOrder?: string[]
  columnWidths?: Record<string, number>
  hiddenColumns?: string[]
  rowHeightPreset?: 'short' | 'medium' | 'tall'
  resultsList?: QueryResult[]
  activeResultIdx?: number
  paramModalOpen?: boolean
  pendingParamNames?: string[]
  pendingQueryText?: string
  pendingQueryOptions?: any
  sqlReviewModalOpen?: boolean
  generatedSql?: string
  editingCell?: {
    rowIdx: number
    rowStatus?: 'original' | 'inserted' | 'deleted'
    colName: string
    value: any
  } | null
  showInsertModal?: boolean
  insertRowData?: Record<string, string>
  connectionId?: string
  database?: string
  safeModeModalOpen?: boolean
  safeModePromptType?: 'confirm' | 'password' | 'totp'
  safeModeConnectionId?: string
  pendingSafeModeQueryText?: string
  pendingSafeModeOptions?: any
  safeModeActionType?: 'query' | 'gridsave'
}

export interface TabState {
  tabs: Tab[]
  activeTabId: string
}

export interface TabActions {
  setTabs: (tabs: Tab[]) => void
  setActiveTabId: (id: string) => void
  newTab: (init?: Partial<Tab>) => void
  closeTab: (id: string) => void
  updateActiveTab: (updates: Partial<Tab>) => void
}

export const useTabStore = create<TabState & TabActions>((set) => ({
  tabs: [
    {
      id: 'tab_1',
      name: 'Query 1',
      query: 'SELECT * FROM users;',
      type: 'query',
      isVimMode: false,
      history: [],
      results: null,
      selectedTable: null,
      gridPage: 0,
      gridPageSize: 5,
      gridFilter: '',
      undoStack: [],
      redoStack: [],
      sortColumn: '',
      sortDirection: '',
      selectedRowIdx: null,
      filterRules: [],
      filterConjunction: 'AND',
      filterIsRaw: false,
      filterRawSql: '',
      filterPresets: [],
      showFilterPanel: false,
      pendingChanges: { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] },
      subTab: 'data',
      columnOrder: [],
      columnWidths: {},
      hiddenColumns: [],
      rowHeightPreset: 'medium',
      resultsList: [],
      activeResultIdx: 0,
      paramModalOpen: false,
      pendingParamNames: [],
      pendingQueryText: '',
      pendingQueryOptions: null,
      sqlReviewModalOpen: false,
      generatedSql: '',
      editingCell: null,
      showInsertModal: false,
      insertRowData: {},
      connectionId: undefined,
      database: undefined,
      safeModeModalOpen: false,
      safeModePromptType: 'confirm',
      safeModeConnectionId: undefined,
      pendingSafeModeQueryText: '',
      pendingSafeModeOptions: null,
      safeModeActionType: 'query',
    },
  ],
  activeTabId: 'tab_1',

  setTabs: (tabs) => set({ tabs }),
  setActiveTabId: (activeTabId) => set({ activeTabId }),
  newTab: (init) => set((state) => {
    const newId = `tab_${Date.now()}`
    const activeConnId = useConnectionStore.getState().activeConnectionId
    const activeDb = useConnectionStore.getState().formDatabase
    const newTabObj: Tab = {
      id: newId,
      name: init?.name || `Query ${state.tabs.length + 1}`,
      query: init?.query || 'SELECT * FROM users;',
      type: init?.type || (init?.selectedTable ? 'table' : 'query'),
      isVimMode: init?.isVimMode || false,
      history: init?.history || [],
      results: init?.results || null,
      selectedTable: init?.selectedTable || null,
      gridPage: init?.gridPage !== undefined ? init.gridPage : 0,
      gridPageSize: init?.gridPageSize !== undefined ? init.gridPageSize : 5,
      gridFilter: init?.gridFilter || '',
      undoStack: init?.undoStack || [],
      redoStack: init?.redoStack || [],
      sortColumn: init?.sortColumn || '',
      sortDirection: init?.sortDirection || '',
      selectedRowIdx: init?.selectedRowIdx !== undefined ? init.selectedRowIdx : null,
      filterRules: init?.filterRules || [],
      filterConjunction: init?.filterConjunction || 'AND',
      filterIsRaw: init?.filterIsRaw || false,
      filterRawSql: init?.filterRawSql || '',
      filterPresets: init?.filterPresets || [],
      showFilterPanel: init?.showFilterPanel || false,
      pendingChanges: init?.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] },
      subTab: init?.subTab || 'data',
      columnOrder: init?.columnOrder || [],
      columnWidths: init?.columnWidths || {},
      hiddenColumns: init?.hiddenColumns || [],
      rowHeightPreset: init?.rowHeightPreset || 'medium',
      resultsList: init?.resultsList || [],
      activeResultIdx: init?.activeResultIdx || 0,
      paramModalOpen: init?.paramModalOpen || false,
      pendingParamNames: init?.pendingParamNames || [],
      pendingQueryText: init?.pendingQueryText || '',
      pendingQueryOptions: init?.pendingQueryOptions || null,
      sqlReviewModalOpen: init?.sqlReviewModalOpen || false,
      generatedSql: '',
      editingCell: null,
      showInsertModal: false,
      insertRowData: {},
      connectionId: init?.connectionId || activeConnId || undefined,
      database: init?.database || activeDb || undefined,
      safeModeModalOpen: init?.safeModeModalOpen || false,
      safeModePromptType: init?.safeModePromptType || 'confirm',
      safeModeConnectionId: init?.safeModeConnectionId || undefined,
      pendingSafeModeQueryText: init?.pendingSafeModeQueryText || '',
      pendingSafeModeOptions: init?.pendingSafeModeOptions || null,
      safeModeActionType: init?.safeModeActionType || 'query',
    }
    return {
      tabs: [...state.tabs, newTabObj],
      activeTabId: newId,
    }
  }),
  closeTab: (id) => set((state) => {
    if (state.tabs.length === 1) return {}
    const index = state.tabs.findIndex((t) => t.id === id)
    const targetTab = state.tabs[index]
    const newTabs = state.tabs.filter((t) => t.id !== id)
    let nextActiveTabId = state.activeTabId
    if (state.activeTabId === id) {
      const nextActive = state.tabs[index === 0 ? 1 : index - 1]
      nextActiveTabId = nextActive.id
    }

    if (targetTab?.connectionId) {
      const isConnectionStillUsed = newTabs.some((t) => t.connectionId === targetTab.connectionId)
      if (!isConnectionStillUsed) {
        window.db.disconnect(targetTab.connectionId).catch(console.error)
        const connStore = useConnectionStore.getState()
        const savedConn = connStore.connections.find(
          (c) => connStore.connectedConnections[c.id] === targetTab.connectionId
        )
        if (savedConn) {
          connStore.removeConnectedConnection(savedConn.id)
        }
      }
    }

    return {
      tabs: newTabs,
      activeTabId: nextActiveTabId,
    }
  }),
  updateActiveTab: (updates) => set((state) => ({
    tabs: state.tabs.map((t) => (t.id === state.activeTabId ? { ...t, ...updates } : t)),
  })),
}))
