import React, { useState, useEffect, useCallback } from 'react'
import { Search, Trash2, Trash, Clock, X } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'
import { useTabStore } from '../stores/useTabStore'

interface HistoryEntry {
  id: number
  query: string
  connectionType: string
  connectionName: string
  executedAt: string
  durationMs: number
  rowCount: number
  error?: string
}

interface QueryHistoryPanelProps {
  isOpen: boolean
  onClose: () => void
}

export const QueryHistoryPanel: React.FC<QueryHistoryPanelProps> = ({ isOpen, onClose }) => {
  const { theme } = useUIStore()
  const isDark = theme === 'dark'
  const { updateActiveTab } = useTabStore()
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const loadEntries = useCallback(async () => {
    setIsLoading(true)
    try {
      const result = search.trim()
        ? await window.queryHistory?.search(search, 50)
        : await window.queryHistory?.recent(50)
      setEntries(result || [])
    } finally {
      setIsLoading(false)
    }
  }, [search])

  useEffect(() => {
    if (!isOpen) return
    const timer = setTimeout(loadEntries, 300)
    return () => clearTimeout(timer)
  }, [isOpen, search, loadEntries])

  const handleUseQuery = (query: string) => {
    updateActiveTab({ query })
    onClose()
  }

  const handleDelete = async (id: number) => {
    await window.queryHistory?.delete(id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  const handleClear = async () => {
    if (!confirm('Clear all query history?')) return
    await window.queryHistory?.clear()
    setEntries([])
  }

  const formatTimeAgo = (isoStr: string): string => {
    const diff = Date.now() - new Date(isoStr).getTime()
    if (diff < 60000) return 'just now'
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return `${Math.floor(diff / 86400000)}d ago`
  }

  if (!isOpen) return null

  return (
    <div
      data-testid="query-history-panel"
      className={`fixed right-0 top-[53px] h-[calc(100%-53px)] w-80 shadow-2xl z-40 flex flex-col ${
        isDark
          ? 'bg-gray-900 text-gray-100 border-l border-gray-700'
          : 'bg-white text-gray-900 border-l border-gray-200'
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between p-3 border-b ${
          isDark ? 'border-gray-700' : 'border-gray-200'
        }`}
      >
        <div className="flex items-center gap-2">
          <Clock size={16} />
          <span className="font-semibold text-sm">Query History</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleClear}
            title="Clear all history"
            className="hover:opacity-70 transition-opacity"
          >
            <Trash size={14} className="text-red-400" />
          </button>
          <button data-testid="query-history-panel-close" onClick={onClose} className="hover:opacity-70 transition-opacity">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="p-2">
        <div
          className={`flex items-center gap-2 px-2 py-1.5 rounded border ${
            isDark ? 'border-gray-600 bg-gray-800' : 'border-gray-300 bg-gray-50'
          }`}
        >
          <Search size={12} className="opacity-50 flex-shrink-0" />
          <input
            data-testid="query-history-panel-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history..."
            className="flex-1 bg-transparent text-sm outline-none min-w-0"
          />
          {search && (
            <button onClick={() => setSearch('')} className="hover:opacity-70 flex-shrink-0">
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Entries */}
      <div data-testid="query-history-panel-entries" className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="p-4 text-center text-sm opacity-50">Loading…</div>
        ) : entries.length === 0 ? (
          <div className="p-4 text-center text-sm opacity-50">
            {search ? 'No results found' : 'No history yet'}
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              data-testid="query-history-panel-entry"
              className={`group p-3 border-b cursor-pointer transition-colors ${
                isDark
                  ? 'border-gray-800 hover:bg-gray-800'
                  : 'border-gray-100 hover:bg-gray-50'
              } ${entry.error ? 'border-l-2 border-l-red-500' : ''}`}
              onClick={() => handleUseQuery(entry.query)}
            >
              <div className="flex items-start justify-between gap-2">
                <pre
                  className={`text-xs flex-1 truncate font-mono leading-relaxed ${
                    entry.error ? 'text-red-400' : isDark ? 'text-gray-300' : 'text-gray-700'
                  }`}
                >
                  {entry.query}
                </pre>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDelete(entry.id)
                  }}
                  title="Delete entry"
                  className={`opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 hover:text-red-400 ${
                    isDark ? 'text-gray-400' : 'text-gray-500'
                  }`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <div
                className={`flex items-center gap-1.5 mt-1.5 text-xs ${
                  isDark ? 'text-gray-500' : 'text-gray-400'
                }`}
              >
                {entry.connectionName && <span>{entry.connectionName}</span>}
                {entry.connectionName && <span>·</span>}
                <span>{formatTimeAgo(entry.executedAt)}</span>
                {entry.durationMs > 0 && (
                  <>
                    <span>·</span>
                    <span>{entry.durationMs}ms</span>
                  </>
                )}
                {entry.rowCount > 0 && (
                  <>
                    <span>·</span>
                    <span>{entry.rowCount} rows</span>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
