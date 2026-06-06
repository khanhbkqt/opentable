import React, { useEffect, useRef } from 'react'
import { X, Split, Plus } from 'lucide-react'
import { Header } from './Header'
import { ConnectionModal } from './ConnectionModal'
import { SettingsModal } from './SettingsModal'
import { SafeModeModal } from './SafeModeModal'
import { BackupProgressModal } from './BackupProgressModal'
import { InsertRowModal } from './InsertRowModal'
import { Sidebar } from './Sidebar'
import { DataGrid } from './DataGrid'
import { SqlEditor } from './SqlEditor'
import { Terminal as TerminalComponent } from './Terminal'
import { AIWindow } from './AIWindow'
import { CommandPalette } from './CommandPalette'
import { ErDiagram } from './ErDiagram'
import { QueryPlan } from './QueryPlan'
import { Dashboard } from './Dashboard'
import { McpApprovalModal } from './McpApprovalModal'
import { TableStructure } from './TableStructure'
import { ResizeHandle } from './ResizeHandle'

import { useConnectionStore } from '../stores/useConnectionStore'
import { useUIStore } from '../stores/useUIStore'
import { useTabStore } from '../stores/useTabStore'
import { useQueryExecutor } from '../hooks/useQueryExecutor'

export function Layout() {
  const {
    theme,
    isSidebarOpen,
    isTerminalOpen,
    isAiOpen,
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    splitWorkspace,
    setSplitWorkspace,
    isBackupRestoreOpen,
    backupRestoreTaskId,
    backupRestoreKind,
    backupRestoreDb,
    setBackupRestoreOpen,
    sidebarWidth,
    setSidebarWidth,
    aiPanelWidth,
    setAiPanelWidth,
  } = useUIStore()

  const {
    formName,
  } = useConnectionStore()

  const {
    tabs,
    activeTabId,
    setActiveTabId,
    newTab,
    closeTab,
    updateActiveTab,
  } = useTabStore()

  const {
    executeQuery,
    handleConfirmSave,
  } = useQueryExecutor()

  const isDarkTheme = theme === 'dark'
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]

  // Hotkey listeners
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(!isCommandPaletteOpen)
      }
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault()
        executeQuery()
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        const tabStore = useTabStore.getState()
        const currentActiveTab = tabStore.tabs.find((t) => t.id === tabStore.activeTabId) || tabStore.tabs[0]
        window.config.saveQueryToFile(currentActiveTab.query).catch(err => {
          console.error('Save shortcut failed', err)
        })
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [isCommandPaletteOpen, setCommandPaletteOpen, executeQuery])

  // Listen for MCP commands
  useEffect(() => {
    if (!window.mcp) return

    const unsubList = window.mcp.onListTabs((data) => {
      const tabStore = useTabStore.getState()
      const tabsList = tabStore.tabs.map(t => ({ id: t.id, name: t.name }))
      window.mcp.sendListTabsReply(data.requestId, tabsList)
    })

    const unsubFocus = window.mcp.onFocusTab((data) => {
      const tabStore = useTabStore.getState()
      const { tabId } = data.payload || {}
      const exists = tabStore.tabs.some(t => t.id === tabId)
      if (exists) {
        tabStore.setActiveTabId(tabId)
        window.mcp.sendFocusTabReply(data.requestId, true)
      } else {
        window.mcp.sendFocusTabReply(data.requestId, false)
      }
    })

    const unsubSnapshot = window.mcp.onTabSnapshot((data) => {
      const tabStore = useTabStore.getState()
      const { tabId } = data.payload || {}
      const tab = tabStore.tabs.find(t => t.id === tabId)
      if (tab) {
        window.mcp.sendTabSnapshotReply(data.requestId, {
          id: tab.id,
          name: tab.name,
          query: tab.query,
          selectedTable: tab.selectedTable,
          resultsCount: tab.results?.rows?.length || 0
        })
      } else {
        window.mcp.sendTabSnapshotReply(data.requestId, null)
      }
    })

    return () => {
      unsubList()
      unsubFocus()
      unsubSnapshot()
    }
  }, [])

  // Restore persisted tabs on mount
  const setTabs = useTabStore(s => s.setTabs)
  useEffect(() => {
    ;(async () => {
      const persisted = await window.tabs?.load()
      if (persisted && persisted.length > 0) {
        const restoredTabs = persisted.map((t: any) => ({
          id: t.id,
          name: t.name,
          query: t.query || '',
          isVimMode: false,
          history: [],
          results: null,
          selectedTable: t.selectedTable || null,
          // Don't restore connectionId/database — connections don't survive app restart
          // and stale IDs cause repeated db:get-schema errors
          connectionId: undefined,
          database: undefined,
          subTab: t.subTab || 'data',
          gridPage: 0,
          gridPageSize: 5,
          gridFilter: '',
          undoStack: [],
          redoStack: [],
          sortColumn: '',
          sortDirection: '' as '' | 'asc' | 'desc',
          selectedRowIdx: null,
          filterRules: [],
          filterConjunction: 'AND' as 'AND' | 'OR',
          filterIsRaw: false,
          filterRawSql: '',
          filterPresets: [],
          showFilterPanel: false,
          pendingChanges: { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] },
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
          safeModeModalOpen: false,
          safeModePromptType: 'confirm',
          safeModeConnectionId: undefined,
          pendingSafeModeQueryText: '',
          pendingSafeModeOptions: null,
          safeModeActionType: 'query',
        }))
        setTabs(restoredTabs as import('../stores/useTabStore').Tab[])
      }
    })()
  }, [])

  // Debounced save — persist tabs 2s after last mutation
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => {
    clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => {
      const toSave = tabs.map(t => ({
        id: t.id,
        name: t.name,
        query: t.query,
        selectedTable: t.selectedTable,
        connectionId: t.connectionId,
        database: t.database,
        subTab: t.subTab,
      }))
      window.tabs?.save(toSave).catch(console.error)
    }, 2000)
    return () => clearTimeout(saveTimeoutRef.current)
  }, [tabs])

  return (
    <div className={`flex flex-col h-screen overflow-hidden font-sans transition-colors duration-300 ${isDarkTheme ? 'bg-zinc-950 text-zinc-100' : 'bg-[#f3f3f6] text-zinc-800'}`}>
      
      {/* Header component */}
      <Header />

      {/* Main Workspace Workspace */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* ConnectionModal component */}
        <ConnectionModal />

        {/* SettingsModal component */}
        <SettingsModal />

        {/* SafeModeModal component */}
        <SafeModeModal 
          onResumeQuery={(q, opts) => executeQuery(q, opts)}
          onResumeGridSave={() => handleConfirmSave()}
        />

        {/* BackupProgressModal component */}
        {isBackupRestoreOpen && (
          <BackupProgressModal 
            taskId={backupRestoreTaskId}
            kind={backupRestoreKind}
            database={backupRestoreDb}
            onClose={() => setBackupRestoreOpen(false)}
          />
        )}

        <div className="flex flex-1 overflow-hidden relative">
          {/* Left Tables Schema Sidebar Navigation */}
          {isSidebarOpen && (
            <div 
              style={{ width: sidebarWidth }} 
              className={`flex flex-row flex-shrink-0 min-w-0 border-r ${isDarkTheme ? 'border-zinc-800' : 'border-zinc-200'}`}
            >
              <Sidebar />
              <ResizeHandle 
                direction="right" 
                testId="sidebar-resize-handle"
                onResize={(delta) => {
                  const newWidth = Math.min(Math.max(sidebarWidth + delta, 180), 450)
                  setSidebarWidth(newWidth)
                }}
              />
            </div>
          )}

          {/* Center Panel (Tabs, Monaco Editor, Data Grid, Terminal) */}
          <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
            
            {/* Workspace Tabs Bar */}
            <div className={`flex items-center justify-between border-b px-4 transition-colors duration-200 ${isDarkTheme ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-200 bg-[#f5f5f7]'}`}>
              <div className="flex items-center space-x-1.5 overflow-x-auto scrollbar-none py-1.5">
                {tabs.map((t) => (
                  <div 
                    key={t.id}
                    data-testid={`workspace-tab-${t.id}`}
                    onClick={() => setActiveTabId(t.id)}
                    className={`flex items-center space-x-2 px-3 py-1.5 rounded-t-lg border-t-2 text-xs font-medium cursor-pointer transition ${
                      activeTabId === t.id 
                        ? (isDarkTheme ? 'bg-zinc-950 border-blue-500 text-white' : 'bg-white border-blue-500 text-zinc-900') 
                        : (isDarkTheme ? 'border-transparent text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900/40' : 'border-transparent text-zinc-500 hover:text-zinc-850 hover:bg-zinc-200/40')
                    }`}
                  >
                    <span>{t.name}</span>
                    {tabs.length > 1 && (
                      <button 
                        data-testid={`workspace-tab-close-${t.id}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          closeTab(t.id)
                        }}
                        className={`p-0.5 rounded-full transition ${isDarkTheme ? 'hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300' : 'hover:bg-zinc-200 text-zinc-400 hover:text-zinc-700'}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
                <button 
                  data-testid="workspace-new-tab"
                  onClick={() => newTab()}
                  className={`p-1.5 rounded-md transition ${isDarkTheme ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-200 text-zinc-500 hover:text-zinc-850'}`}
                  title="New Query Tab"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Split controls */}
              <div className="flex items-center space-x-1 py-1.5">
                <button 
                  data-testid="workspace-split-v"
                  onClick={() => setSplitWorkspace(splitWorkspace === 'vertical' ? 'none' : 'vertical')}
                  className={`p-1 rounded-md transition ${splitWorkspace === 'vertical' ? 'bg-blue-600/30 text-blue-400' : (isDarkTheme ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-655 hover:text-black hover:bg-zinc-200')}`}
                  title="Split Vertically"
                >
                  <Split className="h-3.5 w-3.5" />
                </button>
                <button 
                  data-testid="workspace-split-h"
                  onClick={() => setSplitWorkspace(splitWorkspace === 'horizontal' ? 'none' : 'horizontal')}
                  className={`p-1 rounded-md transition rotate-90 ${splitWorkspace === 'horizontal' ? 'bg-blue-600/30 text-blue-400' : (isDarkTheme ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-655 hover:text-black hover:bg-zinc-200')}`}
                  title="Split Horizontally"
                >
                  <Split className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Editors / Grid Workspace */}
            <div className={`flex-1 flex overflow-hidden ${splitWorkspace === 'vertical' ? 'flex-row' : 'flex-col'}`}>
              
              {/* Primary/Split Pane 1 */}
              <div className={`flex-1 flex flex-col min-w-0 min-h-0 border-r border-b overflow-hidden ${isDarkTheme ? 'border-zinc-800' : 'border-zinc-200'}`}>
                {activeTab && activeTab.type === 'queryplan' ? (
                  <QueryPlan />
                ) : activeTab && activeTab.type === 'er' ? (
                  <ErDiagram />
                ) : activeTab && activeTab.type === 'dashboard' ? (
                  <Dashboard />
                ) : (
                  <>
                    {/* SQL Editor Area - hidden visually if viewing a table to preserve E2E query text area checks */}
                    <div className={activeTab.selectedTable ? 'hidden' : 'block'}>
                      <SqlEditor />
                    </div>

                    {/* Sub-tab selector for Data Grid vs Table Structure when table is selected */}
                    {activeTab.selectedTable ? (
                      <div className="flex-1 flex flex-col min-h-0">
                        <div className={`px-4 py-1.5 border-b flex items-center space-x-4 text-xs font-semibold select-none transition-colors ${
                          isDarkTheme ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-[#f5f5f7]'
                        }`}>
                          <button
                            onClick={() => updateActiveTab({ subTab: 'data' })}
                            className={`transition ${activeTab.subTab === 'data' ? 'text-blue-500 font-bold' : (isDarkTheme ? 'text-zinc-550 hover:text-zinc-200' : 'text-zinc-500 hover:text-black')}`}
                            data-testid="subtab-data-btn"
                          >
                            Data Grid
                          </button>
                          <button
                            onClick={() => updateActiveTab({ subTab: 'structure' })}
                            className={`transition ${activeTab.subTab === 'structure' ? 'text-blue-500 font-bold' : (isDarkTheme ? 'text-zinc-555 hover:text-zinc-200' : 'text-zinc-500 hover:text-black')}`}
                            data-testid="subtab-structure-btn"
                          >
                            Table Structure
                          </button>
                        </div>
                        {activeTab.subTab === 'structure' ? <TableStructure /> : <DataGrid />}
                      </div>
                    ) : (
                      <DataGrid />
                    )}
                  </>
                )}
              </div>

              {/* Split Workspace Pane 2 (if active) */}
              {splitWorkspace !== 'none' && (
                <div className={`flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden transition-colors ${isDarkTheme ? 'bg-zinc-900/10' : 'bg-zinc-50'}`}>
                  <div className={`p-4 border-b flex justify-between items-center transition-colors ${isDarkTheme ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-200 bg-white'}`}>
                    <span className={`text-xs font-bold font-outfit uppercase tracking-wider ${isDarkTheme ? 'text-zinc-555' : 'text-zinc-400'}`}>Split View Workspace</span>
                    <button onClick={() => setSplitWorkspace('none')} className={`transition ${isDarkTheme ? 'text-zinc-500 hover:text-white' : 'text-zinc-400 hover:text-black'}`} data-testid="close-split-btn">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex-1 p-4 flex flex-col justify-center items-center text-xs font-mono">
                    <span className={isDarkTheme ? 'text-zinc-500' : 'text-zinc-405'}>Interactive Split workspace active.</span>
                    <span className={`mt-1 text-[10px] opacity-70 ${isDarkTheme ? 'text-zinc-650' : 'text-zinc-400'}`}>Queries execute against connection: {formName}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Terminal Panel */}
            {isTerminalOpen && (
              <TerminalComponent />
            )}
          </main>

          {/* AI Assistant Side Panel (Right Sidebar) */}
          {isAiOpen && (
            <div 
              style={{ width: aiPanelWidth }} 
              className={`flex flex-row flex-shrink-0 min-w-0 border-l ${isDarkTheme ? 'border-zinc-800' : 'border-zinc-200'}`}
            >
              <ResizeHandle 
                direction="left" 
                testId="ai-resize-handle"
                onResize={(delta) => {
                  const newWidth = Math.min(Math.max(aiPanelWidth + delta, 240), 600)
                  setAiPanelWidth(newWidth)
                }}
              />
              <div className="flex-1 min-w-0 h-full flex flex-col">
                <AIWindow />
              </div>
            </div>
          )}

          {/* Command Palette Overlay */}
          <CommandPalette />

          {/* Insert Row Modal Overlay */}
          <InsertRowModal />

          {/* MCP Approval Modal Overlay */}
          <McpApprovalModal />
        </div>
      </div>
    </div>
  )
}
