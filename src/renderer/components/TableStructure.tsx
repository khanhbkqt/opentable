import React from 'react'
import { useTabStore } from '../stores/useTabStore'
import { useConnectionStore } from '../stores/useConnectionStore'
import { useUIStore } from '../stores/useUIStore'
import { useQueryExecutor } from '../hooks/useQueryExecutor'
import { AlertTriangle, Edit3, Copy, Trash2, RefreshCw } from 'lucide-react'

export function TableStructure() {
  const { theme } = useUIStore()
  const { tabs, activeTabId } = useTabStore()
  const { schemaTables, activeConnectionId, formType } = useConnectionStore()
  const { executeQuery } = useQueryExecutor()

  const isDark = theme === 'dark'
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
  const tableName = activeTab.selectedTable

  if (!tableName) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center p-8 text-center">
        <span className={`text-xs ${isDark ? 'text-zinc-650' : 'text-zinc-400'}`}>
          Select a table to view its structure.
        </span>
      </div>
    )
  }

  const tableSchema = schemaTables.find((t) => t.name === tableName)

  // Deduce FK target target table/column
  const getFkTarget = (colName: string) => {
    const nameLower = colName.toLowerCase()
    if (nameLower.endsWith('_id') || nameLower.endsWith('id')) {
      const targetPrefix = nameLower.endsWith('_id') ? nameLower.slice(0, -3) : nameLower.slice(0, -2)
      const targetTable = schemaTables.find(t => {
        const tName = t.name.toLowerCase()
        return tName === targetPrefix || tName === targetPrefix + 's' || tName === targetPrefix + 'es'
      })
      if (targetTable) {
        const pkCol = targetTable.columns?.find(c => c.isPrimaryKey) || targetTable.columns?.[0]
        return { table: targetTable.name, col: pkCol?.name || 'id' }
      }
    }
    return null
  }

  const handleRename = async () => {
    const newName = prompt(`Enter new name for table "${tableName}":`, tableName)
    if (!newName || newName === tableName) return
    const sql = `ALTER TABLE "${tableName}" RENAME TO "${newName}";`
    try {
      await window.db.executeQuery(activeConnectionId, sql)
      // Refresh schema
      const schema = await window.db.getSchema(activeConnectionId)
      useConnectionStore.getState().setSchemaTables(schema.tables)
      // Switch active tab select table
      const tabStore = useTabStore.getState()
      tabStore.updateActiveTab({ selectedTable: newName, name: newName })
      alert('Table renamed successfully.')
    } catch (err: any) {
      alert(`Rename failed: ${err.message}`)
    }
  }

  const handleDuplicate = async () => {
    const newName = prompt(`Enter duplicate table name for "${tableName}":`, `${tableName}_copy`)
    if (!newName || newName === tableName) return
    let sql = ''
    if (/mysql/i.test(formType || '')) {
      sql = `CREATE TABLE "${newName}" LIKE "${tableName}"; INSERT INTO "${newName}" SELECT * FROM "${tableName}";`
    } else {
      sql = `CREATE TABLE "${newName}" AS SELECT * FROM "${tableName}";`
    }
    try {
      // Split on semicolons and run each
      const statements = sql.split(';').map(s => s.trim()).filter(Boolean)
      for (const stmt of statements) {
        await window.db.executeQuery(activeConnectionId, stmt)
      }
      // Refresh schema
      const schema = await window.db.getSchema(activeConnectionId)
      useConnectionStore.getState().setSchemaTables(schema.tables)
      alert('Table duplicated successfully.')
    } catch (err: any) {
      alert(`Duplication failed: ${err.message}`)
    }
  }

  const handleTruncate = async () => {
    if (!confirm(`Are you sure you want to truncate/clear all data in table "${tableName}"?`)) return
    const sql = /postgres|mysql/i.test(formType || '')
      ? `TRUNCATE TABLE "${tableName}";`
      : `DELETE FROM "${tableName}";`
    try {
      await window.db.executeQuery(activeConnectionId, sql)
      alert('Table truncated successfully.')
      await executeQuery()
    } catch (err: any) {
      alert(`Truncate failed: ${err.message}`)
    }
  }

  const handleDrop = async () => {
    if (!confirm(`WARNING: Are you sure you want to DROP table "${tableName}"? All data will be lost.`)) return
    const sql = `DROP TABLE "${tableName}";`
    try {
      await window.db.executeQuery(activeConnectionId, sql)
      // Refresh schema
      const schema = await window.db.getSchema(activeConnectionId)
      useConnectionStore.getState().setSchemaTables(schema.tables)
      // Close tab or reset active tab
      const tabStore = useTabStore.getState()
      tabStore.updateActiveTab({ selectedTable: null, name: 'Query' })
      alert('Table dropped successfully.')
    } catch (err: any) {
      alert(`Drop failed: ${err.message}`)
    }
  }

  return (
    <div className={`flex-1 flex flex-col min-h-0 ${isDark ? 'text-zinc-350' : 'text-zinc-700'}`} data-testid="table-structure">
      {/* Actions Toolbar */}
      <div className={`px-4 py-2 border-b flex items-center justify-between text-xs transition-colors ${isDark ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200 bg-[#f5f5f7]'}`}>
        <div className="flex items-center space-x-1.5">
          <button
            onClick={handleRename}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg border transition ${
              isDark ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750' : 'border-zinc-200 bg-white hover:bg-zinc-50'
            }`}
            data-testid="structure-rename-btn"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Rename</span>
          </button>
          <button
            onClick={handleDuplicate}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg border transition ${
              isDark ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750' : 'border-zinc-200 bg-white hover:bg-zinc-50'
            }`}
            data-testid="structure-duplicate-btn"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Duplicate</span>
          </button>
          <button
            onClick={handleTruncate}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg border transition ${
              isDark ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750 text-amber-500' : 'border-zinc-200 bg-white hover:bg-zinc-50 text-amber-600'
            }`}
            data-testid="structure-truncate-btn"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Truncate</span>
          </button>
          <button
            onClick={handleDrop}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg border transition ${
              isDark ? 'border-red-950 bg-red-950/20 text-red-400 hover:bg-red-900/30' : 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
            }`}
            data-testid="structure-drop-btn"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Drop Table</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4">
        <div className="flex items-center space-x-2">
          <h3 className="font-bold text-sm text-zinc-100">Schema for table: {tableName}</h3>
        </div>

        {tableSchema?.columns ? (
          <table className={`w-full border-collapse border font-mono text-xs text-left rounded-lg overflow-hidden transition-colors ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
            <thead>
              <tr className={`transition-colors ${isDark ? 'bg-zinc-900 border-b border-zinc-850' : 'bg-[#fafafa] border-b border-zinc-200'}`}>
                <th className={`p-2.5 border font-bold ${isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'}`}>Column Name</th>
                <th className={`p-2.5 border font-bold ${isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'}`}>Data Type</th>
                <th className={`p-2.5 border font-bold ${isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'}`}>Nullable</th>
                <th className={`p-2.5 border font-bold ${isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'}`}>Default Value</th>
                <th className={`p-2.5 border font-bold ${isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'}`}>Constraint / FK</th>
              </tr>
            </thead>
            <tbody>
              {tableSchema.columns.map((col, idx) => {
                const fkTarget = getFkTarget(col.name)
                return (
                  <tr key={idx} className={`${isDark ? 'hover:bg-zinc-900/40 border-b border-zinc-800/50' : 'hover:bg-[#f6f8fa]/60 border-b border-zinc-200/60'}`}>
                    <td className={`p-2.5 border ${isDark ? 'border-zinc-800/80 text-zinc-100' : 'border-zinc-200 text-zinc-800'} font-bold`}>
                      {col.name}
                    </td>
                    <td className={`p-2.5 border ${isDark ? 'border-zinc-800/80 text-zinc-400' : 'border-zinc-200 text-zinc-800'}`}>
                      {col.type}
                    </td>
                    <td className={`p-2.5 border ${isDark ? 'border-zinc-800/80 text-zinc-400' : 'border-zinc-200 text-zinc-800'}`}>
                      {col.isNullable ? 'YES' : 'NO'}
                    </td>
                    <td className={`p-2.5 border ${isDark ? 'border-zinc-800/80 text-zinc-400' : 'border-zinc-200 text-zinc-800'} italic`}>
                      {col.defaultValue !== undefined ? String(col.defaultValue) : (col.isNullable ? 'NULL' : 'none')}
                    </td>
                    <td className={`p-2.5 border ${isDark ? 'border-zinc-800/80 text-zinc-400' : 'border-zinc-200 text-zinc-800'}`}>
                      {col.isPrimaryKey && (
                        <span className="bg-yellow-500/10 text-yellow-500 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-yellow-500/20 mr-1.5">
                          PRIMARY KEY
                        </span>
                      )}
                      {fkTarget && (
                        <span className="bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-blue-500/20">
                          FOREIGN KEY ➔ {fkTarget.table}({fkTarget.col})
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <div className="flex flex-col items-center justify-center py-8">
            <AlertTriangle className="h-6 w-6 text-amber-500 mb-1" />
            <span className="text-xs">No schema information loaded.</span>
          </div>
        )}
      </div>
    </div>
  )
}
