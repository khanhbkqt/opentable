import React, { useState } from 'react'
import { Plus, Trash2, Save, FolderOpen, RefreshCw, X } from 'lucide-react'
import { useTabStore, FilterRule, FilterPreset } from '../stores/useTabStore'
import { useUIStore } from '../stores/useUIStore'
import { compileWhereClause } from '../../shared/sqlUtils'
import { useQueryExecutor } from '../hooks/useQueryExecutor'

export function FilterPanel() {
  const { theme } = useUIStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()
  const { handleGridFilterSearch } = useQueryExecutor()

  const isDark = theme === 'dark'
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
  const columns = activeTab.results?.columns || []

  const rules = activeTab.filterRules || []
  const conjunction = activeTab.filterConjunction || 'AND'
  const isRaw = activeTab.filterIsRaw || false
  const rawSql = activeTab.filterRawSql || ''
  const presets = activeTab.filterPresets || []

  const [newPresetName, setNewPresetName] = useState('')
  const [showPresetModal, setShowPresetModal] = useState(false)
  const [showLoadModal, setShowLoadModal] = useState(false)

  const liveWhere = compileWhereClause(rules, conjunction, isRaw, rawSql, columns)

  const handleAddRule = () => {
    const firstCol = columns[0]?.name || ''
    const newRule: FilterRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      column: firstCol,
      operator: '=',
      value: '',
    }
    updateActiveTab({ filterRules: [...rules, newRule] })
  }

  const handleRemoveRule = (id: string) => {
    updateActiveTab({ filterRules: rules.filter((r) => r.id !== id) })
  }

  const handleRuleChange = (id: string, updates: Partial<FilterRule>) => {
    updateActiveTab({
      filterRules: rules.map((r) => (r.id === id ? { ...r, ...updates } : r)),
    })
  }

  const handleSavePreset = () => {
    if (!newPresetName.trim()) return
    const newPreset: FilterPreset = {
      id: `preset_${Date.now()}`,
      name: newPresetName.trim(),
      rules,
      conjunction,
      isRaw,
      rawSql,
    }
    updateActiveTab({
      filterPresets: [...presets, newPreset],
    })
    setNewPresetName('')
    setShowPresetModal(false)
  }

  const handleLoadPreset = (preset: FilterPreset) => {
    updateActiveTab({
      filterRules: preset.rules,
      filterConjunction: preset.conjunction,
      filterIsRaw: preset.isRaw,
      filterRawSql: preset.rawSql,
    })
    setShowLoadModal(false)
  }

  const handleDeletePreset = (e: React.MouseEvent, presetId: string) => {
    e.stopPropagation()
    updateActiveTab({
      filterPresets: presets.filter(p => p.id !== presetId)
    })
  }

  const handleApplyFilters = () => {
    handleGridFilterSearch()
  }

  const operators = [
    { value: '=', label: 'Equals (=)' },
    { value: '!=', label: 'Not Equals (!=)' },
    { value: '>', label: 'Greater Than (>)' },
    { value: '>=', label: 'Greater Than or Equal (>=)' },
    { value: '<', label: 'Less Than (<)' },
    { value: '<=', label: 'Less Than or Equal (<=)' },
    { value: 'LIKE', label: 'Contains (LIKE)' },
    { value: 'NOT LIKE', label: 'Does Not Contain (NOT LIKE)' },
    { value: 'STARTS WITH', label: 'Starts With' },
    { value: 'ENDS WITH', label: 'Ends With' },
    { value: 'IS NULL', label: 'Is NULL' },
    { value: 'IS NOT NULL', label: 'Is Not NULL' },
    { value: 'IN', label: 'In List (Comma separated)' },
    { value: 'NOT IN', label: 'Not In List (Comma separated)' },
    { value: 'BETWEEN', label: 'Between (Range)' },
    { value: 'NOT BETWEEN', label: 'Not Between (Range)' },
    { value: 'IS EMPTY', label: 'Is Empty' },
    { value: 'IS NOT EMPTY', label: 'Is Not Empty' },
  ]

  return (
    <div className={`p-4 border-b text-xs flex flex-col space-y-3 relative ${isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-300' : 'bg-zinc-50 border-zinc-200 text-zinc-700'}`}>
      
      {/* Conjunction, Presets and Raw Mode Toggle */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center space-x-2">
          <span className="font-bold">Match:</span>
          <select
            value={conjunction}
            onChange={(e) => updateActiveTab({ filterConjunction: e.target.value as 'AND' | 'OR' })}
            disabled={isRaw}
            className={`rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-850'}`}
            data-testid="filter-conjunction-select"
          >
            <option value="AND">All Rules (AND)</option>
            <option value="OR">Any Rule (OR)</option>
          </select>

          <label className="flex items-center space-x-1.5 ml-4 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isRaw}
              onChange={(e) => updateActiveTab({ filterIsRaw: e.target.checked })}
              className="rounded text-blue-600 focus:ring-blue-500"
              data-testid="filter-raw-override-checkbox"
            />
            <span className="font-medium">Raw SQL Override</span>
          </label>
        </div>

        <div className="flex items-center space-x-1">
          {/* Preset Buttons */}
          <button
            onClick={() => setShowLoadModal(true)}
            className={`flex items-center space-x-1.5 px-2.5 py-1 rounded border transition ${isDark ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750' : 'border-zinc-200 bg-white hover:bg-zinc-100'}`}
            title="Load Filter Preset"
          >
            <FolderOpen className="h-3 w-3" />
            <span>Load Preset ({presets.length})</span>
          </button>
          <button
            onClick={() => setShowPresetModal(true)}
            className={`flex items-center space-x-1.5 px-2.5 py-1 rounded border transition ${isDark ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750' : 'border-zinc-200 bg-white hover:bg-zinc-100'}`}
            title="Save Filter Preset"
          >
            <Save className="h-3 w-3" />
            <span>Save Preset</span>
          </button>
        </div>
      </div>

      {/* Rules Builder or Raw Editor */}
      {isRaw ? (
        <div className="space-y-1.5">
          <label className="font-bold block">Raw SQL WHERE Clause:</label>
          <textarea
            value={rawSql}
            onChange={(e) => updateActiveTab({ filterRawSql: e.target.value })}
            placeholder="e.g. status = 'active' AND (age > 21 OR role = 'admin')"
            className={`w-full h-20 rounded p-2 text-xs font-mono border focus:outline-none focus:ring-1 focus:ring-blue-500 ${isDark ? 'bg-zinc-950 border-zinc-850 text-green-400' : 'bg-white border-zinc-250 text-green-700'}`}
          />
        </div>
      ) : (
        <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
          {rules.length === 0 ? (
            <div className="py-2 italic opacity-60 text-center">
              No filter rules applied. Click "Add Rule" to begin.
            </div>
          ) : (
            rules.map((rule) => {
              const showSecondInput = rule.operator === 'BETWEEN' || rule.operator === 'NOT BETWEEN'
              const noValInput = rule.operator === 'IS NULL' || rule.operator === 'IS NOT NULL' || rule.operator === 'IS EMPTY' || rule.operator === 'IS NOT EMPTY'
              return (
                <div key={rule.id} className="flex items-center space-x-2 bg-zinc-950/5 p-1.5 rounded-lg border border-zinc-500/10">
                  <select
                    value={rule.column}
                    onChange={(e) => handleRuleChange(rule.id, { column: e.target.value })}
                    className={`rounded px-1.5 py-0.5 border ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-850'}`}
                    data-testid="filter-rule-column"
                  >
                    {columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.type})
                      </option>
                    ))}
                  </select>

                  <select
                    value={rule.operator}
                    onChange={(e) => handleRuleChange(rule.id, { operator: e.target.value })}
                    className={`rounded px-1.5 py-0.5 border ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-850'}`}
                    data-testid="filter-rule-operator"
                  >
                    {operators.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {!noValInput && (
                    <input
                      type="text"
                      value={rule.value}
                      onChange={(e) => handleRuleChange(rule.id, { value: e.target.value })}
                      placeholder="Value"
                      className={`rounded px-2 py-0.5 border ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800'}`}
                      data-testid="filter-rule-value"
                    />
                  )}

                  {showSecondInput && (
                    <>
                      <span>AND</span>
                      <input
                        type="text"
                        value={rule.value2 || ''}
                        onChange={(e) => handleRuleChange(rule.id, { value2: e.target.value })}
                        placeholder="End Value"
                        className={`rounded px-2 py-0.5 border ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800'}`}
                        data-testid="filter-rule-value-2"
                      />
                    </>
                  )}

                  <button
                    onClick={() => handleRemoveRule(rule.id)}
                    className="p-1 rounded text-red-500 hover:bg-red-500/10 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Live Preview & Apply Actions */}
      <div className="flex items-center justify-between border-t border-zinc-550/10 pt-2 flex-wrap gap-2">
        <div className="flex-1 min-w-0 pr-4">
          <span className="font-bold block text-[10px] uppercase tracking-wider text-zinc-500">WHERE Preview:</span>
          <code className={`block truncate text-[10px] font-mono select-all ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
            {liveWhere ? `WHERE ${liveWhere}` : '-- No WHERE clause (selects all)'}
          </code>
        </div>

        <div className="flex items-center space-x-1">
          {!isRaw && (
            <button
              onClick={handleAddRule}
              className={`flex items-center space-x-1 px-2.5 py-1 rounded border transition ${isDark ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-750' : 'border-zinc-200 bg-white hover:bg-zinc-100'}`}
            >
              <Plus className="h-3 w-3" />
              <span>Add Rule</span>
            </button>
          )}
          <button
            onClick={handleApplyFilters}
            className="bg-blue-600 hover:bg-blue-700 text-white rounded px-3 py-1 font-bold shadow transition flex items-center space-x-1"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Apply Filters</span>
          </button>
        </div>
      </div>

      {/* Save Preset Dialog */}
      {showPresetModal && (
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm rounded-lg flex items-center justify-center p-4 z-20">
          <div className={`p-4 rounded-xl border w-72 space-y-3 shadow-xl ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}>
            <h4 className="font-bold">Save Filter Preset</h4>
            <input
              type="text"
              required
              placeholder="Preset Name"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              className={`w-full rounded px-2.5 py-1.5 border focus:outline-none focus:ring-1 focus:ring-blue-500 ${isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-800'}`}
            />
            <div className="flex space-x-2 justify-end">
              <button
                onClick={() => setShowPresetModal(false)}
                className={`px-3 py-1.5 rounded border ${isDark ? 'border-zinc-700 hover:bg-zinc-800' : 'border-zinc-200 hover:bg-zinc-100'}`}
              >
                Cancel
              </button>
              <button
                onClick={handleSavePreset}
                disabled={!newPresetName.trim()}
                className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded disabled:opacity-50 font-bold"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Load Preset Dialog */}
      {showLoadModal && (
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm rounded-lg flex items-center justify-center p-4 z-20">
          <div className={`p-4 rounded-xl border w-72 space-y-3 shadow-xl max-h-64 flex flex-col ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}>
            <div className="flex justify-between items-center pb-2 border-b border-zinc-850">
              <h4 className="font-bold">Load Filter Preset</h4>
              <button onClick={() => setShowLoadModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {presets.length === 0 ? (
                <div className="py-4 text-center italic opacity-60">No saved presets.</div>
              ) : (
                presets.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => handleLoadPreset(p)}
                    className={`p-2 rounded border cursor-pointer flex justify-between items-center transition ${isDark ? 'border-zinc-800 hover:bg-zinc-800 text-zinc-300' : 'border-zinc-200 hover:bg-zinc-100 text-zinc-700'}`}
                  >
                    <span className="font-medium truncate pr-2">{p.name}</span>
                    <button
                      onClick={(e) => handleDeletePreset(e, p.id)}
                      className="text-red-500 hover:bg-red-550/10 p-1 rounded"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
