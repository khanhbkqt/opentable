import React from 'react'
import { X } from 'lucide-react'
import { useTabStore } from '../stores/useTabStore'
import { useUIStore } from '../stores/useUIStore'
import { useQueryExecutor } from '../hooks/useQueryExecutor'

export function InsertRowModal() {
  const { theme } = useUIStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()
  const { handleInsertRow } = useQueryExecutor()

  const isDarkTheme = theme === 'dark'
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]

  const showInsertModal = activeTab?.showInsertModal || false
  const setShowInsertModal = (show: boolean) => updateActiveTab({ showInsertModal: show })
  const insertRowData = activeTab?.insertRowData || {}
  const setInsertRowData = (data: Record<string, string>) => updateActiveTab({ insertRowData: data })

  if (!showInsertModal || !activeTab || !activeTab.results) return null

  return (
    <div className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto">
      <div className={`w-[32rem] max-h-[28rem] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${isDarkTheme ? 'border-zinc-800 bg-zinc-900 text-zinc-100' : 'border-zinc-200 bg-white text-zinc-800'}`}>
        <div className={`p-4 border-b flex justify-between items-center ${isDarkTheme ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-zinc-50'}`}>
          <h3 className="text-xs font-bold font-outfit uppercase tracking-wider">Insert Row: {activeTab.selectedTable}</h3>
          <button 
            onClick={() => setShowInsertModal(false)}
            className={`p-1.5 rounded-lg transition ${isDarkTheme ? 'hover:bg-zinc-800 text-zinc-450 hover:text-white' : 'hover:bg-zinc-200 text-zinc-500 hover:text-black'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleInsertRow} className="flex-1 overflow-y-auto p-5 space-y-3.5">
          <div className="max-h-[16rem] overflow-y-auto pr-1 space-y-3">
            {activeTab.results.columns.map(col => (
              <div key={col.name} className="grid grid-cols-3 items-center gap-4 text-xs">
                <label className={`font-mono text-right truncate ${isDarkTheme ? 'text-zinc-400' : 'text-zinc-650'}`}>
                  {col.name}
                  <span className={`text-[10px] ml-1 opacity-60 ${isDarkTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>({col.type})</span>
                </label>
                <input 
                  type="text"
                  value={insertRowData[col.name] || ''}
                  onChange={(e) => setInsertRowData({ ...insertRowData, [col.name]: e.target.value })}
                  className={`col-span-2 rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDarkTheme ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                  placeholder={col.name === 'id' ? 'Auto-generated if blank' : `Enter ${col.name}`}
                  data-testid={`insert-input-${col.name}`}
                />
              </div>
            ))}
          </div>
          <div className="flex space-x-3 pt-3 border-t border-zinc-800">
            <button 
              type="button"
              onClick={() => setShowInsertModal(false)}
              className={`flex-1 rounded-lg py-2 font-semibold text-center text-xs transition border ${
                isDarkTheme
                  ? 'bg-zinc-800 hover:bg-zinc-750 border-zinc-750 text-zinc-300'
                  : 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-700'
              }`}
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded-lg py-2 font-semibold text-center transition shadow-md"
              data-testid="insert-submit-btn"
            >
              Insert
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
