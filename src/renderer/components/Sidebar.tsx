import React, { useState, useEffect, useRef } from 'react'
import { Search, Database, RefreshCw, Layers, Plus, Folder, ChevronDown, ChevronRight, Link2, Star, LayoutGrid } from 'lucide-react'
import { Tab, useTabStore } from '../stores/useTabStore'
import { useUIStore } from '../stores/useUIStore'
import { useConnectionStore, SavedConnection } from '../stores/useConnectionStore'
import { useQueryExecutor } from '../hooks/useQueryExecutor'
import { useConnectionManager } from '../hooks/useConnectionManager'
import { ImportDialog } from './ImportDialog'

interface ConnectionNode {
  name: string
  isFolder: boolean
  children: Record<string, ConnectionNode>
  connections: SavedConnection[]
}

interface ContextMenu {
  connId: string
  x: number
  y: number
}

export const Sidebar: React.FC = () => {
  const { theme, favorites, setFavorites, toggleFavorite } = useUIStore()
  const {
    connections,
    connectedConnections,
    activeConnectionId,
    setActiveConnectionId,
    connectionStatus,
    setConnectionStatus,
    schemaFilter,
    setSchemaFilter,
    schemaTables,
    setSchemaTables,
    databases,
    setDatabases,
    formDatabase,
    setFormState,
    selectConnection,
    schemaCache,
    setSchemaCache,
    moveConnectionToGroup,
  } = useConnectionStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()
  const { handleSelectTable } = useQueryExecutor()
  const { handleConnect, handleDisconnectConnection } = useConnectionManager()

  const isDark = theme === 'dark'
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
  const tabConnectionId = activeTab?.connectionId || activeConnectionId

  const currentSchema = schemaCache[tabConnectionId] || { tables: schemaTables, databases }
  const filteredTables = currentSchema.tables.filter((t) =>
    t.name.toLowerCase().includes(schemaFilter.toLowerCase())
  )

  const myFavorites = favorites[tabConnectionId] || []
  const favoriteTables = filteredTables.filter((t) => myFavorites.includes(t.name))
  const regularTables = filteredTables.filter((t) => !myFavorites.includes(t.name))

  const [activeMenuTable, setActiveMenuTable] = useState<string | null>(null)
  const [isConnectionsExpanded, setIsConnectionsExpanded] = useState(true)
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    'Root': true
  })
  const [importTarget, setImportTarget] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)

  const [tableContextMenu, setTableContextMenu] = useState<{
    tableName: string
    isFav: boolean
    x: number
    y: number
  } | null>(null)
  const tableContextMenuRef = useRef<HTMLDivElement>(null)

  // Load favorites from backend on mount
  useEffect(() => {
    window.favorites?.get().then((favs) => {
      if (favs) setFavorites(favs)
    }).catch(console.error)
  }, [])

  // Close context menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
      }
      if (tableContextMenuRef.current && !tableContextMenuRef.current.contains(e.target as Node)) {
        setTableContextMenu(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleToggleFavorite = (tableName: string) => {
    toggleFavorite(tabConnectionId, tableName)
    window.favorites?.toggle(tabConnectionId, tableName).catch(console.error)
  }

  const handleCreateTable = async () => {
    const tableName = prompt('Enter name for the new table:')
    if (!tableName) return
    let sql = `CREATE TABLE "${tableName}" (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT);`
    if (/mysql/i.test(useConnectionStore.getState().formType || '')) {
      sql = `CREATE TABLE "${tableName}" (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255));`
    }
    try {
      await window.db.executeQuery(tabConnectionId, sql)
      const schema = await window.db.getSchema(tabConnectionId)
      setSchemaCache(tabConnectionId, schema.tables, schema.databases || [])
      setSchemaTables(schema.tables)
      alert(`Table "${tableName}" created successfully.`)
    } catch (err: any) {
      alert(`Create table failed: ${err.message}`)
    }
  }

  const handleRenameTable = async (tName: string) => {
    const newName = prompt(`Rename table "${tName}" to:`, tName)
    if (!newName || newName === tName) return
    const sql = `ALTER TABLE "${tName}" RENAME TO "${newName}";`
    try {
      await window.db.executeQuery(tabConnectionId, sql)
      const schema = await window.db.getSchema(tabConnectionId)
      setSchemaCache(tabConnectionId, schema.tables, schema.databases || [])
      setSchemaTables(schema.tables)
      if (activeTab.selectedTable === tName) {
        updateActiveTab({ selectedTable: newName, name: newName })
      }
      alert('Table renamed successfully.')
    } catch (err: any) {
      alert(`Rename failed: ${err.message}`)
    }
  }

  const handleDuplicateTable = async (tName: string) => {
    const copyName = prompt(`Duplicate table "${tName}" to:`, `${tName}_copy`)
    if (!copyName || copyName === tName) return
    let sql = ''
    const type = useConnectionStore.getState().formType || ''
    if (/mysql/i.test(type)) {
      sql = `CREATE TABLE "${copyName}" LIKE "${tName}"; INSERT INTO "${copyName}" SELECT * FROM "${tName}";`
    } else {
      sql = `CREATE TABLE "${copyName}" AS SELECT * FROM "${tName}";`
    }
    try {
      const statements = sql.split(';').map(s => s.trim()).filter(Boolean)
      for (const stmt of statements) {
        await window.db.executeQuery(tabConnectionId, stmt)
      }
      const schema = await window.db.getSchema(tabConnectionId)
      setSchemaCache(tabConnectionId, schema.tables, schema.databases || [])
      setSchemaTables(schema.tables)
      alert('Table duplicated successfully.')
    } catch (err: any) {
      alert(`Duplicate failed: ${err.message}`)
    }
  }

  const handleTruncateTable = async (tName: string) => {
    if (!confirm(`Are you sure you want to truncate table "${tName}"?`)) return
    const type = useConnectionStore.getState().formType || ''
    const sql = /postgres|mysql/i.test(type)
      ? `TRUNCATE TABLE "${tName}";`
      : `DELETE FROM "${tName}";`
    try {
      await window.db.executeQuery(tabConnectionId, sql)
      alert('Table truncated successfully.')
    } catch (err: any) {
      alert(`Truncate failed: ${err.message}`)
    }
  }

  const handleDropTable = async (tName: string) => {
    if (!confirm(`WARNING: Are you sure you want to DROP table "${tName}"? All data will be deleted.`)) return
    const sql = `DROP TABLE "${tName}";`
    try {
      await window.db.executeQuery(tabConnectionId, sql)
      const schema = await window.db.getSchema(tabConnectionId)
      setSchemaCache(tabConnectionId, schema.tables, schema.databases || [])
      setSchemaTables(schema.tables)
      if (activeTab.selectedTable === tName) {
        updateActiveTab({ selectedTable: null, name: 'Query' })
      }
      alert('Table dropped successfully.')
    } catch (err: any) {
      alert(`Drop failed: ${err.message}`)
    }
  }

  const handleDbSelect = async (dbName: string) => {
    setFormState({ formDatabase: dbName })
    setTimeout(async () => {
      try {
        await handleConnect(true)
      } catch (err) {
        console.error('Failed to switch database', err)
      }
    }, 0)
  }

  const handleSelectSidebarConnection = async (conn: SavedConnection) => {
    selectConnection(conn)
    setTimeout(async () => {
      try {
        await handleConnect()
      } catch (e) {
        console.error(e)
      }
    }, 0)
  }

  const handleContextMenuMoveToGroup = (connId: string) => {
    setContextMenu(null)
    const newGroup = prompt('Enter new group name (leave empty to remove from group):')
    if (newGroup === null) return
    moveConnectionToGroup(connId, newGroup.trim())
  }

  const buildTree = (conns: SavedConnection[]): ConnectionNode => {
    const root: ConnectionNode = { name: 'Root', isFolder: true, children: {}, connections: [] }
    for (const conn of conns) {
      const path = conn.group ? conn.group.split('/').filter(Boolean) : []
      let current = root
      for (const segment of path) {
        if (!current.children[segment]) {
          current.children[segment] = {
            name: segment,
            isFolder: true,
            children: {},
            connections: []
          }
        }
        current = current.children[segment]
      }
      current.connections.push(conn)
    }
    return root
  }

  const toggleFolder = (path: string) => {
    // default undefined = expanded (true); first click collapses (false)
    setExpandedFolders(prev => ({ ...prev, [path]: prev[path] !== false ? false : true }))
  }

  const renderNode = (node: ConnectionNode, currentPath: string, depth: number) => {
    const isExpanded = expandedFolders[currentPath] !== false
    return (
      <div key={currentPath} className="space-y-1">
        {node.name !== 'Root' && (
          <div
            data-testid={`sidebar-folder-${node.name}`}
            onClick={() => toggleFolder(currentPath)}
            className={`flex items-center space-x-1.5 py-1 px-1.5 rounded cursor-pointer select-none text-xs font-semibold ${isDark ? 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200' : 'text-zinc-650 hover:bg-zinc-200 hover:text-zinc-900'}`}
            style={{ paddingLeft: `${depth * 10}px` }}
          >
            {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Folder className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500/10" />
            <span className="truncate">{node.name}</span>
          </div>
        )}

        {isExpanded && (
          <div className="space-y-0.5">
            {Object.keys(node.children).sort().map(childKey =>
              renderNode(node.children[childKey], currentPath === 'Root' ? childKey : `${currentPath}/${childKey}`, depth + 1)
            )}
            {node.connections.map(conn => {
              const activeId = connectedConnections[conn.id]
              const isConnected = !!activeId
              const isCurrent = tabConnectionId === activeId

              let dotColorClass = 'bg-zinc-400'
              if (conn.color === 'red') dotColorClass = 'bg-red-500'
              else if (conn.color === 'green') dotColorClass = 'bg-green-500'
              else if (conn.color === 'blue') dotColorClass = 'bg-blue-500'
              else if (conn.color === 'yellow') dotColorClass = 'bg-yellow-500'
              else if (conn.color === 'purple') dotColorClass = 'bg-purple-500'

              return (
                <div
                  key={conn.id}
                  data-testid={`sidebar-connection-${conn.id}`}
                  onClick={() => handleSelectSidebarConnection(conn)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setContextMenu({ connId: conn.id, x: e.clientX, y: e.clientY })
                  }}
                  className={`flex items-center justify-between py-1 px-2 rounded cursor-pointer text-xs font-mono group ${isCurrent ? (isDark ? 'bg-zinc-800 text-white' : 'bg-blue-100 text-blue-900') : (isDark ? 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200' : 'text-zinc-600 hover:bg-zinc-250 hover:text-zinc-900')}`}
                  style={{ paddingLeft: `${(depth + 1) * 12}px` }}
                >
                  <div className="flex items-center space-x-1.5 truncate">
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotColorClass}`} />
                    <span className="truncate">{conn.name}</span>
                    {isConnected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse flex-shrink-0" title="Connected" />
                    )}
                  </div>
                  {isConnected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDisconnectConnection(conn.id)
                      }}
                      className="opacity-0 group-hover:opacity-100 text-[10px] text-red-500 hover:text-red-700 px-1 rounded flex-shrink-0"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const renderTableRow = (t: { name: string; columns: any[] }, isFav: boolean) => (
    <div
      key={t.name}
      data-testid={`sidebar-table-${t.name}`}
      onClick={() => {
        handleSelectTable(t.name)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setTableContextMenu({
          tableName: t.name,
          isFav,
          x: e.clientX,
          y: e.clientY
        })
      }}
      className={`group flex items-center justify-between px-2.5 py-1.5 rounded-md cursor-pointer transition text-xs font-mono ${activeTab.selectedTable === t.name ? (isDark ? 'bg-zinc-800 text-white' : 'bg-blue-600 text-white') : (isDark ? 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200' : 'text-zinc-650 hover:bg-zinc-200 hover:text-zinc-900')}`}
    >
      <div className="flex items-center space-x-2 truncate">
        <Database className={`h-3.5 w-3.5 flex-shrink-0 ${activeTab.selectedTable === t.name ? 'text-white' : 'text-zinc-400'}`} />
        <span className={`truncate ${activeTab.selectedTable === t.name ? 'text-white' : (isDark ? 'text-zinc-300' : 'text-zinc-700')}`}>{t.name}</span>
      </div>
      <div className="relative flex items-center space-x-0.5">
        <button
          data-testid={`sidebar-table-star-${t.name}`}
          onClick={(e) => {
            e.stopPropagation()
            handleToggleFavorite(t.name)
          }}
          title={isFav ? 'Remove from favorites' : 'Add to favorites'}
          className={`p-0.5 rounded transition-opacity ${isFav ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} ${activeTab.selectedTable === t.name ? 'hover:bg-blue-700' : 'hover:bg-zinc-700/40'}`}
        >
          <Star
            className={`h-3 w-3 ${isFav ? 'text-yellow-400 fill-yellow-400' : (isDark ? 'text-zinc-400' : 'text-zinc-500')}`}
          />
        </button>
        <button
          data-testid={`sidebar-table-menu-trigger-${t.name}`}
          onClick={(e) => {
            e.stopPropagation()
            setActiveMenuTable(activeMenuTable === t.name ? null : t.name)
          }}
          className={`opacity-0 group-hover:opacity-100 p-0.5 rounded transition ${activeTab.selectedTable === t.name ? 'hover:bg-blue-700 text-white' : 'hover:bg-zinc-800 text-zinc-400'}`}
        >
          <span className="font-bold">⋮</span>
        </button>
        {activeMenuTable === t.name && (
          <div
            className={`absolute right-0 top-6 w-32 rounded-lg border shadow-xl z-[60] py-1 ${isDark ? 'bg-zinc-900 border-zinc-850 text-zinc-300' : 'bg-white border-zinc-200 text-zinc-700'}`}
            data-testid={`sidebar-table-menu-${t.name}`}
          >
            <button
              onClick={(e) => {
                e.stopPropagation()
                setActiveMenuTable(null)
                handleRenameTable(t.name)
              }}
              className={`w-full text-left px-3 py-1.5 transition text-[11px] ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
              data-testid={`sidebar-table-rename-${t.name}`}
            >
              Rename
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setActiveMenuTable(null)
                handleDuplicateTable(t.name)
              }}
              className={`w-full text-left px-3 py-1.5 transition text-[11px] ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
              data-testid={`sidebar-table-duplicate-${t.name}`}
            >
              Duplicate
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setActiveMenuTable(null)
                handleTruncateTable(t.name)
              }}
              className={`w-full text-left px-3 py-1.5 transition text-[11px] ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
              data-testid={`sidebar-table-truncate-${t.name}`}
            >
              Truncate
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setActiveMenuTable(null)
                handleDropTable(t.name)
              }}
              className="w-full text-left px-3 py-1.5 text-red-500 hover:bg-red-500/10 transition text-[11px]"
              data-testid={`sidebar-table-drop-${t.name}`}
            >
              Drop
            </button>
            <div className={`my-1 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`} />
            <button
              onClick={(e) => {
                e.stopPropagation()
                setActiveMenuTable(null)
                setImportTarget(t.name)
              }}
              className={`w-full text-left px-3 py-1.5 transition text-[11px] ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
              data-testid={`sidebar-table-import-${t.name}`}
            >
              Import Data…
            </button>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <aside
      className={`w-full flex flex-col transition-colors duration-200 ${isDark ? 'bg-zinc-900/10' : 'bg-[#f6f6f6]'}`}
      data-testid="sidebar-table-list"
      onClick={() => setActiveMenuTable(null)}
    >
      {tableContextMenu && (
        <div
          ref={tableContextMenuRef}
          className={`fixed z-[100] rounded-lg border shadow-xl py-1 text-xs w-36 ${isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-300' : 'bg-white border-zinc-200 text-zinc-700'}`}
          style={{ top: tableContextMenu.y, left: tableContextMenu.x }}
          data-testid="sidebar-table-context-menu"
        >
          <button
            onClick={() => {
              const name = tableContextMenu.tableName
              setTableContextMenu(null)
              handleRenameTable(name)
            }}
            className={`w-full text-left px-3 py-1.5 transition text-[11px] font-medium ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
            data-testid="sidebar-table-context-rename"
          >
            Rename
          </button>
          <button
            onClick={() => {
              const name = tableContextMenu.tableName
              setTableContextMenu(null)
              handleDuplicateTable(name)
            }}
            className={`w-full text-left px-3 py-1.5 transition text-[11px] font-medium ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
            data-testid="sidebar-table-context-duplicate"
          >
            Duplicate
          </button>
          <button
            onClick={() => {
              const name = tableContextMenu.tableName
              setTableContextMenu(null)
              handleTruncateTable(name)
            }}
            className={`w-full text-left px-3 py-1.5 transition text-[11px] font-medium ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
            data-testid="sidebar-table-context-truncate"
          >
            Truncate
          </button>
          <button
            onClick={() => {
              const name = tableContextMenu.tableName
              setTableContextMenu(null)
              handleDropTable(name)
            }}
            className="w-full text-left px-3 py-1.5 text-red-500 hover:bg-red-500/10 transition text-[11px] font-medium"
            data-testid="sidebar-table-context-drop"
          >
            Drop
          </button>
          <div className={`my-1 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`} />
          <button
            onClick={() => {
              const name = tableContextMenu.tableName
              setTableContextMenu(null)
              handleToggleFavorite(name)
            }}
            className={`w-full text-left px-3 py-1.5 transition text-[11px] font-medium ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
            data-testid="sidebar-table-context-favorite"
          >
            {tableContextMenu.isFav ? 'Unfavorite' : 'Favorite'}
          </button>
        </div>
      )}

      {contextMenu && (
        <div
          ref={contextMenuRef}
          className={`fixed z-[100] rounded-lg border shadow-xl py-1 text-xs ${isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-300' : 'bg-white border-zinc-200 text-zinc-700'}`}
          style={{ top: contextMenu.y, left: contextMenu.x, minWidth: 160 }}
        >
          {(() => {
            const conn = connections.find((c) => c.id === contextMenu.connId)
            const activeId = conn ? connectedConnections[conn.id] : undefined
            const isConnected = !!activeId
            return (
              <>
                {isConnected ? (
                  <button
                    className={`w-full text-left px-3 py-1.5 transition ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
                    onClick={() => {
                      setContextMenu(null)
                      if (conn) handleDisconnectConnection(conn.id)
                    }}
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    className={`w-full text-left px-3 py-1.5 transition ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
                    onClick={() => {
                      setContextMenu(null)
                      if (conn) handleSelectSidebarConnection(conn)
                    }}
                  >
                    Connect
                  </button>
                )}
                <button
                  className={`w-full text-left px-3 py-1.5 transition ${isDark ? 'hover:bg-zinc-800 hover:text-white' : 'hover:bg-zinc-100'}`}
                  onClick={() => handleContextMenuMoveToGroup(contextMenu.connId)}
                >
                  Move to Group…
                </button>
              </>
            )
          })()}
        </div>
      )}

      {/* Workspace Views Section */}
      <div className={`border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`} data-testid="sidebar-views-section">
        <div className="p-3.5 flex items-center space-x-2">
          <LayoutGrid className="h-4 w-4 text-blue-500" />
          <div className={`text-xs font-bold font-outfit uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Workspace Views
          </div>
        </div>
        <div className="px-2 pb-3.5 space-y-1">
          <button
            onClick={() => {
              const tabStore = useTabStore.getState()
              const erTab = tabStore.tabs.find(t => t.type === 'er')
              if (erTab) {
                tabStore.setActiveTabId(erTab.id)
              } else {
                tabStore.newTab({
                  name: 'ER Diagram',
                  type: 'er',
                  query: ''
                })
              }
            }}
            data-testid="sidebar-open-er-btn"
            className={`w-full text-left py-1 px-2 rounded cursor-pointer text-xs font-mono transition ${isDark ? 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200' : 'text-zinc-600 hover:bg-zinc-250 hover:text-zinc-900'}`}
          >
            ER Diagram
          </button>
          <button
            onClick={() => {
              const tabStore = useTabStore.getState()
              const dbTab = tabStore.tabs.find(t => t.type === 'dashboard')
              if (dbTab) {
                tabStore.setActiveTabId(dbTab.id)
              } else {
                tabStore.newTab({
                  name: 'Dashboard',
                  type: 'dashboard',
                  query: ''
                })
              }
            }}
            data-testid="sidebar-open-dashboard-btn"
            className={`w-full text-left py-1 px-2 rounded cursor-pointer text-xs font-mono transition ${isDark ? 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200' : 'text-zinc-600 hover:bg-zinc-250 hover:text-zinc-900'}`}
          >
            Telemetry Dashboard
          </button>
        </div>
      </div>

      <div className={`border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`} data-testid="sidebar-connections-section">
        <div
          onClick={() => setIsConnectionsExpanded(!isConnectionsExpanded)}
          className={`p-3.5 flex items-center justify-between cursor-pointer select-none ${isDark ? 'hover:bg-zinc-800/20' : 'hover:bg-zinc-200/40'}`}
          data-testid="sidebar-connections-header"
        >
          <div className="flex items-center space-x-2">
            <Link2 className="h-4 w-4 text-blue-500" />
            <div className={`text-xs font-bold font-outfit uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Connections
            </div>
          </div>
          {isConnectionsExpanded ? <ChevronDown className="h-3.5 w-3.5 text-zinc-500" /> : <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />}
        </div>
        {isConnectionsExpanded && (
          <div className="px-2 pb-3.5 space-y-1 max-h-60 overflow-y-auto" data-testid="sidebar-connections-tree">
            {renderNode(buildTree(connections), 'Root', 0)}
          </div>
        )}
      </div>

      <div className={`p-4 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
        <div className="flex items-center justify-between mb-2.5">
          <div className={`text-xs font-bold font-outfit uppercase tracking-wider ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>Database Schema</div>
          {tabConnectionId && (
            <button
              onClick={handleCreateTable}
              title="Create Table"
              data-testid="sidebar-create-table-btn"
              className={`p-1 rounded transition hover:bg-zinc-800 ${isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-black'}`}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="relative">
          <input
            type="text"
            placeholder="Search tables..."
            value={schemaFilter}
            onChange={(e) => setSchemaFilter(e.target.value)}
            className={`w-full text-xs rounded-lg pl-8 pr-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-300 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
            data-testid="sidebar-filter-input"
          />
          <Search className={`absolute left-2.5 top-2.5 h-3.5 w-3.5 ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`} />
        </div>
      </div>

      <div className={`px-4 py-2 border-b flex flex-col items-start gap-1 text-xs font-mono transition-colors ${isDark ? 'border-zinc-800 bg-zinc-900/20 text-zinc-400' : 'border-zinc-200 bg-zinc-100/55 text-zinc-600'}`}>
        <div className="flex items-center gap-1.5 font-semibold">
          <span className={`h-2 w-2 rounded-full ${tabConnectionId ? 'bg-green-500 animate-pulse' : (isDark ? 'bg-zinc-700' : 'bg-zinc-400')}`} />
          <span>Status:</span>
        </div>
        <span className={`${tabConnectionId ? (isDark ? 'text-zinc-200' : 'text-zinc-800') : (isDark ? 'text-zinc-500' : 'text-zinc-400')} truncate w-full`} data-testid="connection-status-span">
          {connectionStatus}
        </span>
      </div>

      {tabConnectionId && currentSchema.databases && currentSchema.databases.length > 0 && (
        <div className={`px-4 py-2 border-b flex items-center justify-between text-xs font-mono transition-colors ${isDark ? 'border-zinc-800 bg-zinc-900/10 text-zinc-400' : 'border-zinc-200 bg-zinc-100/30 text-zinc-600'}`}>
          <span className="font-semibold flex items-center gap-1">
            <Layers className="h-3 w-3" /> DB:
          </span>
          <select
            value={formDatabase}
            onChange={(e) => handleDbSelect(e.target.value)}
            className={`text-xs font-mono rounded px-1.5 py-0.5 border focus:outline-none max-w-[130px] truncate ${isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-355 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-700 focus:border-blue-500'}`}
            data-testid="sidebar-database-select"
          >
            <option value="">-- Select DB --</option>
            {currentSchema.databases.map(db => (
              <option key={db} value={db}>{db}</option>
            ))}
          </select>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {tabConnectionId && !formDatabase ? (
          <>
            <div className={`px-2 py-1 text-[10px] font-bold font-outfit uppercase tracking-wider mb-1 ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>
              Available Databases
            </div>
            {currentSchema.databases && currentSchema.databases.length > 0 ? (
              currentSchema.databases.map((db) => (
                <div
                  key={db}
                  data-testid={`sidebar-db-item-${db}`}
                  onClick={() => handleDbSelect(db)}
                  className={`group flex items-center justify-between px-2.5 py-1.5 rounded-md cursor-pointer transition text-xs font-mono ${isDark ? 'text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200' : 'text-zinc-650 hover:bg-zinc-200 hover:text-zinc-900'}`}
                >
                  <div className="flex items-center space-x-2 truncate">
                    <Database className="h-3.5 w-3.5 text-blue-500" />
                    <span className="truncate">{db}</span>
                  </div>
                  <div className="hidden group-hover:flex items-center space-x-1">
                    <button
                      onClick={async (e) => {
                        e.stopPropagation()
                        try {
                          const { taskId } = await window.db.startBackup(tabConnectionId, db, '')
                          useUIStore.getState().setBackupRestore(taskId, 'backup', db)
                        } catch (err: any) {
                          alert(err.message)
                        }
                      }}
                      data-testid={`db-backup-${db}`}
                      className="px-1.5 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[9px]"
                    >
                      Backup
                    </button>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation()
                        try {
                          const { taskId } = await window.db.startRestore(tabConnectionId, db, '')
                          useUIStore.getState().setBackupRestore(taskId, 'restore', db)
                        } catch (err: any) {
                          alert(err.message)
                        }
                      }}
                      data-testid={`db-restore-${db}`}
                      className="px-1.5 py-0.5 rounded bg-zinc-650 hover:bg-zinc-700 text-white font-semibold text-[9px]"
                    >
                      Restore
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className={`text-xs p-4 text-center ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>
                Fetching database list...
              </div>
            )}
          </>
        ) : filteredTables.length > 0 ? (
          <>
            {favoriteTables.length > 0 && (
              <>
                <div className={`px-2 py-1 text-[10px] font-bold font-outfit uppercase tracking-wider flex items-center gap-1 ${isDark ? 'text-yellow-500/70' : 'text-yellow-600'}`}>
                  <Star className="h-2.5 w-2.5 fill-current" />
                  Favorites
                </div>
                {favoriteTables.map((t) => renderTableRow(t, true))}
                <div className={`my-1 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`} />
              </>
            )}
            {regularTables.map((t) => renderTableRow(t, false))}
          </>
        ) : (
          <div className={`text-xs p-4 text-center ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`}>
            {tabConnectionId ? 'No matching tables found.' : 'Connect to a DB to load schemas.'}
          </div>
        )}
      </div>

      <div className={`p-3 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
        <button
          data-testid="sidebar-refresh-btn"
          onClick={async () => {
            if (tabConnectionId) {
              const schema = await window.db.getSchema(tabConnectionId)
              setSchemaCache(tabConnectionId, schema.tables, schema.databases || [])
              setSchemaTables(schema.tables)
            }
          }}
          className={`w-full border rounded-lg py-1.5 text-xs font-medium flex items-center justify-center space-x-1.5 transition ${isDark ? 'border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'border-zinc-200 hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900'}`}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Schema</span>
        </button>
      </div>

      {importTarget && (
        <ImportDialog
          isOpen={!!importTarget}
          onClose={() => setImportTarget(null)}
          connectionId={tabConnectionId}
          tableName={importTarget}
          onSuccess={async () => {
            if (tabConnectionId) {
              const schema = await window.db.getSchema(tabConnectionId)
              setSchemaCache(tabConnectionId, schema.tables, schema.databases || [])
              setSchemaTables(schema.tables)
            }
          }}
        />
      )}
    </aside>
  )
}
