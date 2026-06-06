import React, { useState, useMemo, useEffect, useRef } from 'react'
import { 
  RotateCcw, ChevronLeft, ChevronRight, Database, 
  Plus, Trash2, RefreshCw, Upload, Search, Save, Trash, Eye, EyeOff, LayoutGrid, CheckSquare, Square,
  Download, ChevronDown
} from 'lucide-react'
import { useTabStore, TabCellChange, PendingChanges } from '../stores/useTabStore'
import { useUIStore } from '../stores/useUIStore'
import { useQueryExecutor } from '../hooks/useQueryExecutor'
import { useConnectionStore } from '../stores/useConnectionStore'
import { FilterPanel } from './FilterPanel'
import { SqlReviewModal } from './SqlReviewModal'
import { ParamModal } from './ParamModal'
import { ExportDialog } from './ExportDialog'
import { QueryPlan } from './QueryPlan'


const isDateTimeType = (type: string) => {
  if (!type) return false;
  const t = type.toLowerCase();
  return t.includes('date') || t.includes('time') || t.includes('timestamp');
};

const formatDateTime = (val: any): string => {
  if (val === null || val === undefined) return '';
  
  let d: Date;
  if (val instanceof Date) {
    d = val;
  } else if (typeof val === 'string') {
    if (!isNaN(Date.parse(val)) && (val.includes('GMT') || val.includes('T') || val.match(/^\d{4}-\d{2}-\d{2}/))) {
      d = new Date(val);
    } else {
      return val;
    }
  } else if (typeof val === 'number' && val > 1000000000000 && val < 20000000000000) {
    d = new Date(val);
  } else {
    return String(val);
  }

  if (isNaN(d.getTime())) {
    return String(val);
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const date = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  const seconds = pad(d.getSeconds());
  
  return `${year}-${month}-${date} ${hours}:${minutes}:${seconds}`;
};

// PHP Unserialize Helper
function unserializePhp(data: string): any {
  let offset = 0;
  function readUntil(char: string): string {
    const start = offset;
    const end = data.indexOf(char, start);
    if (end === -1) throw new Error('Invalid format');
    offset = end + char.length;
    return data.substring(start, end);
  }
  function readChars(count: number): string {
    const val = data.substring(offset, offset + count);
    offset += count;
    return val;
  }
  function parseVal(): any {
    if (offset >= data.length) return null;
    const type = data[offset];
    offset += 2; // skip type and ":"
    switch (type) {
      case 'N': return null;
      case 'b': {
        const val = readUntil(';');
        return val === '1';
      }
      case 'i': {
        const val = readUntil(';');
        return parseInt(val, 10);
      }
      case 'd': {
        const val = readUntil(';');
        return parseFloat(val);
      }
      case 's': {
        const len = parseInt(readUntil(':'), 10);
        offset++; // skip '"'
        const val = readChars(len);
        offset += 2; // skip '";'
        return val;
      }
      case 'a': {
        const len = parseInt(readUntil(':'), 10);
        offset++; // skip '{'
        const obj: any = {};
        let isList = true;
        for (let i = 0; i < len; i++) {
          const key = parseVal();
          const val = parseVal();
          obj[key] = val;
          if (key !== i) isList = false;
        }
        offset++; // skip '}'
        if (isList) return Object.values(obj);
        return obj;
      }
      default: return null;
    }
  }
  try {
    return parseVal();
  } catch (err) {
    return null;
  }
}

function isPhpSerialized(val: string): boolean {
  if (typeof val !== 'string') return false;
  return /^[aOisdbN]:\d+:/i.test(val) || val === 'N;';
}

// Collapsible JSON/PHP Tree View component
const JsonTreeView: React.FC<{ data: any; isDark: boolean }> = ({ data, isDark }) => {
  const [collapsed, setCollapsed] = useState(true)
  if (data === null || data === undefined) {
    return <span className="text-zinc-500 italic">null</span>
  }
  if (typeof data !== 'object') {
    return <span className={typeof data === 'string' ? 'text-emerald-500' : 'text-blue-400'}>{String(data)}</span>
  }
  const keys = Object.keys(data)
  const isArray = Array.isArray(data)

  if (collapsed) {
    return (
      <span 
        onClick={(e) => { e.stopPropagation(); setCollapsed(false); }}
        className="cursor-pointer hover:underline text-blue-500 font-bold"
      >
        {isArray ? `[Array(${keys.length})] ⊞` : `{Object(${keys.length})} ⊞`}
      </span>
    )
  }

  return (
    <div className="pl-2 border-l border-zinc-500/25 text-[10px]">
      <span 
        onClick={(e) => { e.stopPropagation(); setCollapsed(true); }}
        className="cursor-pointer hover:underline text-blue-500 font-bold"
      >
        {isArray ? '[Array] ⊟' : '{Object} ⊟'}
      </span>
      <div className="space-y-0.5 mt-1 pl-2 font-mono">
        {keys.map((k) => (
          <div key={k} className="flex flex-wrap items-start">
            <span className="font-semibold text-zinc-500 mr-1.5">{k}:</span>
            <JsonTreeView data={data[k]} isDark={isDark} />
          </div>
        ))}
      </div>
    </div>
  )
}

export const DataGrid: React.FC = () => {
  const { theme } = useUIStore()
  const { activeConnectionId, schemaTables, connectionStatus, formDatabase } = useConnectionStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()
  
  const {
    undoStack,
    redoStack,
    gridPageSize,
    setGridPageSize,
    gridPage,
    setGridPage,
    gridRows,
    paginatedRows,
    displayRows,
    editingCell,
    setEditingCell: setEditingCellHook,
    handleCellDoubleClick,
    handleCellSave,
    handleSort,
    handleUndo,
    handleRedo,
    executeQuery,
    handleOpenInsertModal,
    handleDeleteRow,
    handleExport,
    handleImport,
    selectedRowIdx,
    setSelectedRowIdx,
    handleGridFilterChange,
    handleGridFilterSearch,
    pendingParamNames,
    paramModalOpen,
    setParamModalOpen,
    sqlReviewModalOpen,
    setSqlReviewModalOpen,
    generatedSql,
    isExecuting,
    cancelCurrentQuery,
    handleConfirmParams,
    handleCancelParams,
    handleSaveChanges,
    handleConfirmSave,
    handleCancelSave,
    handleDiscardChanges,
  } = useQueryExecutor()

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
  const results = activeTab.results
  const resultsList = activeTab.resultsList || []
  const activeResultIdx = activeTab.activeResultIdx || 0
  
  const isDark = theme === 'dark'
  const selectedTable = activeTab.selectedTable
  const totalLength = results?.totalCount ?? gridRows.length

  const [showColumnsDropdown, setShowColumnsDropdown] = useState(false)
  const columnsDropdownRef = useRef<HTMLDivElement>(null)
  const [showExportDialog, setShowExportDialog] = useState(false)
  const [showExportDropdown, setShowExportDropdown] = useState(false)
  const exportDropdownRef = useRef<HTMLDivElement>(null)

  const [cellContextMenu, setCellContextMenu] = useState<{
    rowIdx: number
    colName: string
    value: any
    x: number
    y: number
  } | null>(null)
  const cellContextMenuRef = useRef<HTMLDivElement>(null)

  // Copy Cell Helper
  const copyCell = async (value: any) => {
    const text = value !== null && value !== undefined ? String(value) : ''
    await navigator.clipboard.writeText(text)
  }

  // Copy Row Helper
  const copyRow = async (row: any) => {
    const text = visibleColumns.map(col => {
      const val = row[col.name]
      return val !== null && val !== undefined ? String(val) : ''
    }).join('\t')
    await navigator.clipboard.writeText(text)
  }

  // Drag states for column reordering
  const [draggedCol, setDraggedCol] = useState<string | null>(null)

  // Local Rectangular Selection state
  const [selStart, setSelStart] = useState<{ rowIdx: number; colName: string } | null>(null)
  const [selEnd, setSelEnd] = useState<{ rowIdx: number; colName: string } | null>(null)
  const [isSelecting, setIsSelecting] = useState(false)

  // ForeignKey Hover state
  const [hoveredFkCell, setHoveredFkCell] = useState<{
    rowIdx: number;
    colName: string;
    value: any;
    target: { table: string; col: string };
    previewRow: any | null;
    loading: boolean;
    x: number;
    y: number;
  } | null>(null)

  // Sync / Load Persisted Column Widths
  useEffect(() => {
    if (activeConnectionId && selectedTable) {
      const key = `opentable_colwidth_${activeConnectionId}_${selectedTable}`
      const saved = localStorage.getItem(key)
      if (saved) {
        try {
          updateActiveTab({ columnWidths: JSON.parse(saved) })
        } catch (err) {}
      }
    }
  }, [activeConnectionId, selectedTable])

  // Click outside listener for dropdowns and context menu closing
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (columnsDropdownRef.current && !columnsDropdownRef.current.contains(e.target as Node)) {
        setShowColumnsDropdown(false)
      }
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setShowExportDropdown(false)
      }
      if (cellContextMenuRef.current && !cellContextMenuRef.current.contains(e.target as Node)) {
        setCellContextMenu(null)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
    }
  }, [])

  // Drag and Drop Column Reordering Handlers
  const handleDragStart = (e: React.DragEvent, colName: string) => {
    setDraggedCol(colName)
    e.dataTransfer.setData('text/plain', colName)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDropColumn = (e: React.DragEvent, targetCol: string) => {
    const dragged = e.dataTransfer.getData('text/plain') || draggedCol
    if (!dragged || dragged === targetCol) return
    
    const currentOrder = activeTab.columnOrder && activeTab.columnOrder.length > 0
      ? [...activeTab.columnOrder]
      : results?.columns.map(c => c.name) || []
      
    const fromIdx = currentOrder.indexOf(dragged)
    const toIdx = currentOrder.indexOf(targetCol)
    
    if (fromIdx !== -1 && toIdx !== -1) {
      currentOrder.splice(fromIdx, 1)
      currentOrder.splice(toIdx, 0, dragged)
      updateActiveTab({ columnOrder: currentOrder })
    }
    setDraggedCol(null)
  }

  // Column Resizing mouse handler
  const columnWidths = activeTab.columnWidths || {}
  const handleResizeStart = (e: React.MouseEvent, colName: string) => {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startWidth = columnWidths[colName] || 150
    
    const onMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.max(50, startWidth + (moveEvent.clientX - startX))
      const currentWidths = {
        ...(activeTab.columnWidths || {}),
        [colName]: newWidth
      }
      updateActiveTab({ columnWidths: currentWidths })
      if (activeConnectionId && selectedTable) {
        const key = `opentable_colwidth_${activeConnectionId}_${selectedTable}`
        localStorage.setItem(key, JSON.stringify(currentWidths))
      }
    }
    
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
    
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }

  // Column Visibility Handlers
  const hiddenColumns = activeTab.hiddenColumns || []
  const toggleColumnVisibility = (colName: string) => {
    const nextHidden = hiddenColumns.includes(colName)
      ? hiddenColumns.filter(c => c !== colName)
      : [...hiddenColumns, colName]
    updateActiveTab({ hiddenColumns: nextHidden })
  }

  // Compute ordered and visible column definitions
  const visibleColumns = useMemo(() => {
    if (!results) return []
    const baseCols = [...results.columns]
    const order = activeTab.columnOrder || []
    if (order.length > 0) {
      baseCols.sort((a, b) => {
        const idxA = order.indexOf(a.name)
        const idxB = order.indexOf(b.name)
        if (idxA === -1 && idxB === -1) return 0
        if (idxA === -1) return 1
        if (idxB === -1) return -1
        return idxA - idxB
      })
    }
    return baseCols.filter(col => !hiddenColumns.includes(col.name))
  }, [results, activeTab.columnOrder, hiddenColumns])

  // Rectangular Cell Selection Mouse Event Handlers
  const handleCellMouseDown = (e: React.MouseEvent, rowIdx: number, colName: string) => {
    if (e.button !== 0) return
    setIsSelecting(true)
    setSelStart({ rowIdx, colName })
    setSelEnd({ rowIdx, colName })
  }

  const handleCellMouseEnter = (e: React.MouseEvent, rowIdx: number, colName: string) => {
    if (!isSelecting) return
    setSelEnd({ rowIdx, colName })
  }

  useEffect(() => {
    const handleMouseUp = () => {
      setIsSelecting(false)
    }
    window.addEventListener('mouseup', handleMouseUp)
    return () => window.removeEventListener('mouseup', handleMouseUp)
  }, [])

  const isCellSelected = (rowIdx: number, colName: string) => {
    if (!selStart || !selEnd) return false
    const cols = visibleColumns.map(c => c.name)
    const startColIdx = cols.indexOf(selStart.colName)
    const endColIdx = cols.indexOf(selEnd.colName)
    if (startColIdx === -1 || endColIdx === -1) return false
    
    const minCol = Math.min(startColIdx, endColIdx)
    const maxCol = Math.max(startColIdx, endColIdx)
    const minRow = Math.min(selStart.rowIdx, selEnd.rowIdx)
    const maxRow = Math.max(selStart.rowIdx, selEnd.rowIdx)
    
    const colIdx = cols.indexOf(colName)
    return rowIdx >= minRow && rowIdx <= maxRow && colIdx >= minCol && colIdx <= maxCol
  }

  // Handle Ctrl+C / Cmd+C Rectangular Cell Selection Copy
  useEffect(() => {
    const handleCopy = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (!selStart || !selEnd || !results) return
        
        const cols = visibleColumns.map(c => c.name)
        const startColIdx = cols.indexOf(selStart.colName)
        const endColIdx = cols.indexOf(selEnd.colName)
        if (startColIdx === -1 || endColIdx === -1) return
        
        const minCol = Math.min(startColIdx, endColIdx)
        const maxCol = Math.max(startColIdx, endColIdx)
        const minRow = Math.min(selStart.rowIdx, selEnd.rowIdx)
        const maxRow = Math.max(selStart.rowIdx, selEnd.rowIdx)
        
        let textLines = []
        for (let r = minRow; r <= maxRow; r++) {
          const rowData: any = displayRows[r]
          if (!rowData) continue
          const lineParts = []
          for (let c = minCol; c <= maxCol; c++) {
            const colName = cols[c]
            lineParts.push(rowData[colName] !== null && rowData[colName] !== undefined ? String(rowData[colName]) : '')
          }
          textLines.push(lineParts.join('\t'))
        }
        const copyText = textLines.join('\n')
        if (copyText) {
          e.preventDefault()
          await navigator.clipboard.writeText(copyText)
        }
      }
    }
    window.addEventListener('keydown', handleCopy)
    return () => window.removeEventListener('keydown', handleCopy)
  }, [selStart, selEnd, visibleColumns, displayRows, results])

  // FK Column Target Resolver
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

  // FK hover card preview handlers
  const handleFkMouseEnter = async (e: React.MouseEvent, rowIdx: number, colName: string, value: any, target: { table: string; col: string }) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setHoveredFkCell({
      rowIdx,
      colName,
      value,
      target,
      previewRow: null,
      loading: true,
      x: rect.left,
      y: rect.bottom + window.scrollY
    })
    try {
      const sql = `SELECT * FROM "${target.table}" WHERE "${target.col}" = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value} LIMIT 1;`
      const res = await window.db.executeQuery(activeConnectionId, sql)
      if (res && res.rows && res.rows.length > 0) {
        setHoveredFkCell(prev => prev && prev.rowIdx === rowIdx && prev.colName === colName ? { ...prev, previewRow: res.rows[0], loading: false } : prev)
      } else {
        setHoveredFkCell(prev => prev && prev.rowIdx === rowIdx && prev.colName === colName ? { ...prev, previewRow: null, loading: false } : prev)
      }
    } catch (err) {
      setHoveredFkCell(prev => prev && prev.rowIdx === rowIdx && prev.colName === colName ? { ...prev, loading: false } : prev)
    }
  }

  const handleFkMouseLeave = () => {
    setHoveredFkCell(null)
  }

  const handleFkNavigate = (target: { table: string; col: string }, value: any) => {
    setHoveredFkCell(null)
    updateActiveTab({
      selectedTable: target.table,
      query: `SELECT * FROM "${target.table}" WHERE "${target.col}" = ${typeof value === 'string' ? `'${value.replace(/'/g, "''")}'` : value};`
    })
    setTimeout(() => {
      executeQuery()
    }, 50)
  }

  const setEditingCell = (
    value: React.SetStateAction<{ rowIdx: number; rowStatus?: 'original' | 'inserted' | 'deleted'; colName: string; value: any } | null>
  ) => {
    if (typeof value === 'function') {
      const nextValue = value(editingCell)
      setEditingCellHook(nextValue)
    } else {
      setEditingCellHook(value)
    }
  }

  const rowHeightPreset = activeTab.rowHeightPreset || 'medium'
  const paddingClass = 
    rowHeightPreset === 'short' ? 'p-1' :
    rowHeightPreset === 'tall' ? 'p-4' : 'p-2.5';

  const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
  const hasChanges = Object.keys(pendingChanges.updatedCells).length > 0 ||
                     Object.keys(pendingChanges.insertedRows).length > 0 ||
                     pendingChanges.deletedRowIndices.length > 0

  return (
    <div className={`flex-1 flex flex-col min-h-0 transition-colors duration-200 ${isDark ? 'bg-zinc-950/40' : 'bg-white'}`} data-testid="data-grid">
      {/* Grid Controls & Actions Toolbar (Single-Row) */}
      <div className={`px-4 py-2.5 border-b flex items-center justify-between text-xs select-none transition-colors ${isDark ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200 bg-[#f5f5f7]'}`}>
        
        {/* Left Group: Quick search and filter toggle */}
        <div className="flex items-center space-x-2.5">
          {/* Local Search Input */}
          <div className="flex items-center space-x-2 relative">
            <input
              type="text"
              placeholder={selectedTable ? "Search table... (Enter)" : "Filter results..."}
              value={activeTab.gridFilter || ''}
              onChange={(e) => handleGridFilterChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleGridFilterSearch()
              }}
              data-testid="grid-filter-input"
              className={`rounded-lg pl-7 pr-2.5 py-1.5 transition border focus:outline-none focus:ring-1 w-44 text-[11px] ${
                isDark
                  ? 'bg-zinc-900 border-zinc-700 text-zinc-300 focus:ring-zinc-650 focus:border-zinc-600'
                  : 'bg-white border-zinc-200 text-zinc-750 focus:ring-blue-500 focus:border-blue-500'
              }`}
            />
            <Search className={`absolute left-2.5 top-2.5 h-3 w-3 ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`} />
          </div>

          {/* Advanced Filter Toggle */}
          <button
            onClick={() => updateActiveTab({ showFilterPanel: !activeTab.showFilterPanel })}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border transition shadow-sm ${
              activeTab.showFilterPanel
                ? 'bg-blue-600/20 border-blue-500 text-blue-400 font-semibold'
                : (isDark 
                    ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white' 
                    : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-655 hover:text-black')
            }`}
            title="Toggle advanced Filter Panel"
            data-testid="grid-filter-panel-toggle"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Filters</span>
          </button>
        </div>

        {/* Center Group (Data & Actions): Icon-based controls with descriptive tooltips */}
        <div className="flex items-center space-x-2.5">
          {/* Undo/Redo Group */}
          <div className={`flex items-center space-x-1 border rounded-lg p-0.5 ${isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-white'}`}>
            <button 
              data-testid="data-grid-undo"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className={`p-1.5 rounded-md transition disabled:opacity-30 ${isDark ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-655 hover:text-black hover:bg-zinc-105'}`}
              title="Undo cell change"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button 
              data-testid="data-grid-redo"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className={`p-1.5 rounded-md transition disabled:opacity-30 ${isDark ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-655 hover:text-black hover:bg-zinc-105'}`}
              title="Redo cell change"
            >
              <RotateCcw className="h-3.5 w-3.5 transform scale-x-[-1]" />
            </button>
          </div>

          <div className={`h-4 w-[1px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-250'}`} />

          {/* Plus / Minus Row Actions */}
          <div className="flex items-center space-x-1">
            {/* Add Row */}
            <button
              onClick={handleOpenInsertModal}
              disabled={!selectedTable}
              className={`p-1.5 rounded-lg border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                isDark 
                  ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white' 
                  : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-650 hover:text-black'
              }`}
              title={selectedTable ? "Add new row" : "Select a table to add a row"}
              data-testid="grid-action-add-row"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            {/* Delete Row */}
            <button
              onClick={handleDeleteRow}
              disabled={!selectedTable || selectedRowIdx === null}
              className={`p-1.5 rounded-lg border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                isDark 
                  ? 'border-zinc-805 bg-zinc-900 hover:bg-red-950/20 hover:border-red-900/30 text-zinc-400 hover:text-red-400' 
                  : 'border-zinc-200 bg-white hover:bg-red-50 hover:border-red-200 text-zinc-655 hover:text-red-650'
              }`}
              title={selectedRowIdx !== null ? "Delete selected row" : "Select a row to delete"}
              data-testid="grid-action-delete-row"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className={`h-4 w-[1px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-250'}`} />

          {/* Import / Export actions */}
          <div className="flex items-center space-x-1">
            {/* Import */}
            <button
              onClick={handleImport}
              disabled={!selectedTable}
              className={`p-1.5 rounded-lg border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                isDark 
                  ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white' 
                  : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-650 hover:text-black'
              }`}
              title={selectedTable ? "Import CSV/JSON data" : "Select a table to import data"}
              data-testid="grid-action-import"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>

            {/* Export */}
            <div className="relative inline-block text-left" ref={exportDropdownRef}>
              <button
                onClick={() => setShowExportDropdown(!showExportDropdown)}
                className={`flex items-center space-x-1 p-1.5 rounded-lg border transition ${
                  showExportDropdown
                    ? 'bg-blue-600/20 border-blue-500 text-blue-400 font-semibold'
                    : (isDark 
                        ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white' 
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-655 hover:text-black')
                }`}
                title="Export actions"
                data-testid="grid-action-export-dropdown-toggle"
              >
                <Download className="h-3.5 w-3.5" />
                <ChevronDown className="h-3 w-3" />
              </button>
              <div 
                className={`absolute left-0 mt-1.5 w-44 rounded-lg border shadow-xl z-50 py-1.5 px-3 space-y-1 ${
                  showExportDropdown ? 'block' : 'hidden'
                } ${
                  isDark ? 'bg-zinc-900 border-zinc-850 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-800'
                }`}
                data-testid="grid-action-export-dropdown-content"
              >
                <button
                  onClick={() => {
                    handleExport('csv')
                    setShowExportDropdown(false)
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-1.5 ${
                    isDark ? 'hover:bg-zinc-800 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-655 hover:text-black'
                  }`}
                  title="Export current view to CSV"
                  data-testid="grid-action-export-csv"
                >
                  <span>CSV</span>
                </button>
                <button
                  onClick={() => {
                    handleExport('json')
                    setShowExportDropdown(false)
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-1.5 ${
                    isDark ? 'hover:bg-zinc-850 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-655 hover:text-black'
                  }`}
                  title="Export current view to JSON"
                  data-testid="grid-action-export-json"
                >
                  <span>JSON</span>
                </button>
                <button
                  onClick={() => {
                    setShowExportDialog(true)
                    setShowExportDropdown(false)
                  }}
                  disabled={!selectedTable}
                  className={`w-full text-left px-2 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                    isDark ? 'hover:bg-zinc-800 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-600 hover:text-black'
                  }`}
                  title="Export full table as SQL or XML (opens dialog)"
                  data-testid="grid-action-export-dialog"
                >
                  <span>SQL / XML...</span>
                </button>
              </div>
            </div>
          </div>

          <div className={`h-4 w-[1px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-250'}`} />

          {/* Columns dropdown */}
          <div className="relative inline-block text-left" ref={columnsDropdownRef}>
            <button
              onClick={() => setShowColumnsDropdown(!showColumnsDropdown)}
              className={`p-1.5 rounded-lg border transition ${
                isDark 
                  ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white' 
                  : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-655 hover:text-black'
              }`}
              title="Toggle column visibilities"
              data-testid="grid-columns-menu-toggle"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            {showColumnsDropdown && results && (
              <div 
                className={`absolute right-0 mt-1.5 w-48 rounded-lg border shadow-xl z-50 py-1.5 px-3 space-y-1.5 ${
                  isDark ? 'bg-zinc-900 border-zinc-850 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-800'
                }`}
                data-testid="grid-columns-menu-content"
              >
                <span className="font-bold text-[10px] uppercase text-zinc-500 tracking-wide block pb-1 border-b border-zinc-800">Columns Visibility</span>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {results.columns.map(col => {
                    const isVisible = !hiddenColumns.includes(col.name)
                    return (
                      <label key={col.name} className="flex items-center space-x-2 cursor-pointer select-none text-[11px] font-mono">
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() => toggleColumnVisibility(col.name)}
                          data-testid={`column-visibility-checkbox-${col.name}`}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span className="truncate">{col.name}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Row Height Presets (Small icons) */}
          <div className={`flex items-center border rounded-lg p-0.5 ${isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-white'}`}>
            {(['short', 'medium', 'tall'] as const).map(preset => (
              <button
                key={preset}
                onClick={() => updateActiveTab({ rowHeightPreset: preset })}
                data-testid={`row-height-${preset}`}
                className={`p-1.5 rounded transition ${
                  rowHeightPreset === preset 
                    ? 'bg-blue-600/20 text-blue-400' 
                    : (isDark ? 'text-zinc-500 hover:text-zinc-300' : 'text-zinc-550 hover:text-zinc-800')
                }`}
                title={`Row height: ${preset}`}
              >
                <div className={`flex flex-col justify-center items-center w-3 h-3 ${
                  preset === 'short' ? 'gap-0.5' : preset === 'medium' ? 'gap-[3px]' : 'gap-1'
                }`}>
                  <div className="w-3.5 h-[1.5px] bg-current rounded-full" />
                  <div className="w-3.5 h-[1.5px] bg-current rounded-full" />
                  <div className="w-3.5 h-[1.5px] bg-current rounded-full" />
                </div>
              </button>
            ))}
          </div>

          {/* Refresh Action */}
          <button
            onClick={() => executeQuery()}
            className={`flex items-center space-x-1 p-1.5 rounded-lg border transition ${
              isDark 
                ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white' 
                : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-650 hover:text-black'
            }`}
            title="Refresh data"
            data-testid="grid-action-refresh"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          
          {/* Cancel Query button when executing */}
          {isExecuting && (
            <button
              onClick={cancelCurrentQuery}
              className="bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1 rounded shadow text-xs flex items-center space-x-1 animate-pulse"
              data-testid="query-cancel-btn"
            >
              <span>Cancel</span>
            </button>
          )}
        </div>

        {/* Right Group (State Actions): Visual triggers for unsaved grid states */}
        <div className="flex items-center space-x-2">
          <button
            onClick={handleSaveChanges}
            disabled={!hasChanges}
            className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg border font-bold transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed ${
              hasChanges
                ? 'border-emerald-500 bg-emerald-600/10 text-emerald-500 hover:bg-emerald-600 hover:text-white'
                : (isDark ? 'border-zinc-800 text-zinc-600 bg-transparent' : 'border-zinc-250 text-zinc-400 bg-transparent')
            }`}
            data-testid="grid-action-save"
            title="Save changes to database"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
          <button
            onClick={handleDiscardChanges}
            disabled={!hasChanges}
            className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg border font-bold transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed ${
              hasChanges
                ? 'border-rose-500 bg-rose-600/10 text-rose-500 hover:bg-rose-600 hover:text-white'
                : (isDark ? 'border-zinc-800 text-zinc-600 bg-transparent' : 'border-zinc-250 text-zinc-400 bg-transparent')
            }`}
            data-testid="grid-action-discard"
            title="Discard pending changes"
          >
            <Trash className="h-3.5 w-3.5" />
            <span>Discard</span>
          </button>
        </div>

      </div>

      {/* Results Panel tabs for SQL queries (Data Grid vs Query Plan) */}
      {!selectedTable && results && (
        <div className={`px-4 py-1.5 border-b flex items-center space-x-4 text-xs font-semibold select-none transition-colors duration-200 ${
          isDark ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-200 bg-[#f5f5f7]'
        }`}>
          <button
            onClick={() => updateActiveTab({ subTab: 'data' })}
            className={`transition ${activeTab.subTab !== 'queryplan' ? 'text-blue-500 font-bold' : (isDark ? 'text-zinc-500 hover:text-zinc-200' : 'text-zinc-500 hover:text-black')}`}
            data-testid="results-data-btn"
          >
            Data Grid
          </button>
          <button
            onClick={() => updateActiveTab({ subTab: 'queryplan' })}
            className={`transition ${activeTab.subTab === 'queryplan' ? 'text-blue-500 font-bold' : (isDark ? 'text-zinc-500 hover:text-zinc-200' : 'text-zinc-500 hover:text-black')}`}
            data-testid="results-queryplan-btn"
          >
            Query Plan
          </button>
        </div>
      )}

      {/* Advanced Filter Panel Container */}
      {activeTab.showFilterPanel && <FilterPanel />}

      {/* Table Viewport */}
      <div className="flex-1 overflow-auto p-4 relative min-h-0">
        {activeTab.subTab === 'queryplan' && !selectedTable ? (
          <QueryPlan />
        ) : results ? (
          <table 
            style={{ tableLayout: 'fixed', width: 'max-content', minWidth: '100%' }}
            className={`border-collapse border font-mono text-xs text-left rounded-lg overflow-hidden transition-colors ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`} 
            data-testid="data-grid-table"
          >
            <thead>
              <tr className={`transition-colors ${isDark ? 'bg-zinc-900 border-b border-zinc-850' : 'bg-[#fafafa] border-b border-zinc-200'}`}>
                {visibleColumns.map((col) => (
                  <th 
                    key={col.name}
                    style={{ width: columnWidths[col.name] || 150, position: 'relative' }}
                    draggable
                    onDragStart={(e) => handleDragStart(e, col.name)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDropColumn(e, col.name)}
                    data-testid={`data-grid-header-${col.name}`}
                    className={`border font-bold select-none transition ${isDark ? 'border-zinc-800/80 text-zinc-300' : 'border-zinc-200 text-zinc-700'}`}
                  >
                    <div 
                      onClick={() => handleSort(col.name)}
                      className={`cursor-pointer ${paddingClass} flex items-center space-x-1.5 hover:bg-zinc-500/10 h-full w-full`}
                    >
                      <span className="truncate">{col.name}</span>
                      <span className={`text-[9px] font-medium opacity-60 flex-shrink-0 ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>({col.type})</span>
                    </div>
                    {/* Width Resizer Handle */}
                    <div 
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-blue-500 hover:w-2 transition-all z-10" 
                      onMouseDown={(e) => handleResizeStart(e, col.name)}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row, rowIdx) => {
                const isSelected = selectedRowIdx === rowIdx
                const rowStatus = row._grid_row_status // 'original' | 'inserted' | 'deleted'
                const origRowIdx = row._grid_row_index

                const isRowDeleted = rowStatus === 'deleted'
                const isRowInserted = rowStatus === 'inserted'

                let rowBgClass = ''
                if (isSelected) {
                  rowBgClass = isDark ? 'bg-blue-600/15 border-b border-blue-500/30' : 'bg-blue-50/70 border-b border-blue-200'
                } else if (isRowInserted) {
                  rowBgClass = 'bg-emerald-500/10 border-l-4 border-l-emerald-500'
                } else if (isRowDeleted) {
                  rowBgClass = 'bg-rose-500/10 line-through opacity-65 text-zinc-500'
                } else {
                  rowBgClass = isDark ? 'hover:bg-zinc-900/40 border-b border-zinc-800/50' : 'hover:bg-[#f6f8fa]/60 border-b border-zinc-200/60'
                }

                return (
                  <tr 
                    key={rowIdx} 
                    onClick={() => {
                      if (!isRowDeleted) {
                        setSelectedRowIdx(isSelected ? null : rowIdx)
                      }
                    }}
                    className={`transition-colors cursor-pointer ${rowBgClass}`}
                  >
                    {visibleColumns.map((col) => {
                      const isEditing = editingCell?.rowIdx === origRowIdx && editingCell?.rowStatus === rowStatus && editingCell?.colName === col.name
                      const cellKey = `${origRowIdx}-${col.name}`
                      const cellChanges = activeTab.pendingChanges?.updatedCells || {}
                      const isCellModified = cellChanges[cellKey] !== undefined

                      const cellVal = (row as any)[col.name]
                      const fkTarget = getFkTarget(col.name)

                      let cellHighlightClass = ''
                      if (isCellModified) {
                        cellHighlightClass = 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                      }

                      return (
                        <td 
                          key={col.name}
                          data-testid={`data-grid-cell-${rowIdx}-${col.name}`}
                          onDoubleClick={() => {
                            if (!isRowDeleted) {
                              handleCellDoubleClick(origRowIdx, rowStatus, col.name, cellVal)
                            }
                          }}
                          onMouseDown={(e) => handleCellMouseDown(e, rowIdx, col.name)}
                          onMouseEnter={(e) => handleCellMouseEnter(e, rowIdx, col.name)}
                          onContextMenu={(e) => {
                            if (!isRowDeleted) {
                              e.preventDefault()
                              e.stopPropagation()
                              setCellContextMenu({
                                rowIdx,
                                colName: col.name,
                                value: cellVal,
                                x: e.clientX,
                                y: e.clientY
                              })
                            }
                          }}
                          style={{ width: columnWidths[col.name] || 150 }}
                          className={`${paddingClass} border transition select-none ${
                            isCellSelected(rowIdx, col.name) ? 'bg-blue-600/20 border-blue-500/30' : ''
                          } ${cellHighlightClass} ${isDark ? 'border-zinc-800/80 text-zinc-400' : 'border-zinc-200 text-zinc-800'}`}
                        >
                          {isEditing ? (
                            <input 
                              type="text" 
                              value={editingCell.value}
                              onChange={(e) => setEditingCell(prev => prev ? { ...prev, value: e.target.value } : null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCellSave()
                                if (e.key === 'Escape') setEditingCell(null)
                              }}
                              onBlur={handleCellSave}
                              autoFocus
                              data-testid="data-grid-cell-input"
                              className={`w-full border rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 ${isDark ? 'bg-zinc-950 border-blue-500 text-white focus:ring-blue-500' : 'bg-white border-blue-500 text-black focus:ring-blue-500'}`}
                            />
                          ) : (
                            <div className="truncate w-full flex items-center justify-between">
                              {/* Specialized Cell Viewers JSON / PHP */}
                              {typeof cellVal === 'string' && (isPhpSerialized(cellVal) || cellVal.trim().startsWith('{') || cellVal.trim().startsWith('[')) ? (
                                (() => {
                                  let parsed = null
                                  try {
                                    if (isPhpSerialized(cellVal)) {
                                      parsed = unserializePhp(cellVal)
                                    } else {
                                      parsed = JSON.parse(cellVal)
                                    }
                                  } catch (err) {}
                                  if (parsed !== null && typeof parsed === 'object') {
                                    return <JsonTreeView data={parsed} isDark={isDark} />
                                  }
                                  return <span>{cellVal}</span>
                                })()
                              ) : fkTarget && cellVal !== null && cellVal !== undefined ? (
                                <span 
                                  className="text-blue-400 hover:text-blue-300 underline cursor-help transition-all"
                                  onMouseEnter={(e) => handleFkMouseEnter(e, rowIdx, col.name, cellVal, fkTarget)}
                                  onMouseLeave={handleFkMouseLeave}
                                >
                                  {String(cellVal)}
                                </span>
                              ) : (
                                <span>
                                  {cellVal !== null ? (
                                    isDateTimeType(col.type) ? formatDateTime(cellVal) : String(cellVal)
                                  ) : (
                                    <span className={`italic opacity-40 ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>NULL</span>
                                  )}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <Database className={`h-8 w-8 mb-2 transition-colors ${isDark ? 'text-zinc-800' : 'text-zinc-300'}`} />
            <span className={`text-xs ${isDark ? 'text-zinc-650' : 'text-zinc-400'} font-medium`}>Grid Empty. Connect and execute SQL commands to view output.</span>
          </div>
        )}

        {/* ForeignKey Hover Card Preview Modal */}
        {hoveredFkCell && (
          <div 
            style={{ 
              position: 'absolute', 
              left: hoveredFkCell.x, 
              top: hoveredFkCell.y - 120, // offset slightly above mouse/cell coordinates
              zIndex: 100 
            }}
            className={`w-64 rounded-xl border p-3.5 shadow-2xl space-y-2.5 select-text ${
              isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-300' : 'bg-white border-zinc-250 text-zinc-800'
            }`}
            data-testid="fk-hover-card"
          >
            <div className="flex justify-between items-center border-b border-zinc-800 pb-1 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Foreign Key Target</span>
              <span className="text-[9px] font-mono bg-blue-500/10 text-blue-400 px-1 rounded">{hoveredFkCell.target.table}.{hoveredFkCell.target.col} = {String(hoveredFkCell.value)}</span>
            </div>
            <div className="text-[10px] font-mono overflow-y-auto max-h-24">
              {hoveredFkCell.loading ? (
                <span className="italic">Loading target row...</span>
              ) : hoveredFkCell.previewRow ? (
                Object.entries(hoveredFkCell.previewRow).map(([k, v]) => (
                  <div key={k} className="flex justify-between border-b border-zinc-800/40 py-0.5 last:border-b-0">
                    <span className="text-zinc-500">{k}:</span>
                    <span className="font-semibold">{String(v)}</span>
                  </div>
                ))
              ) : (
                <span className="italic text-red-400">Target row not found.</span>
              )}
            </div>
            {!hoveredFkCell.loading && hoveredFkCell.previewRow && (
              <button
                onClick={() => handleFkNavigate(hoveredFkCell.target, hoveredFkCell.value)}
                className="w-full text-center py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-semibold transition"
                data-testid="fk-navigate-btn"
              >
                Jump to Referenced Row
              </button>
            )}
          </div>
        )}
      </div>

      {/* Multiple Bottom Result Tabs */}
      {resultsList.length > 1 && (
        <div className={`px-4 py-1.5 border-t flex items-center space-x-1.5 text-xs select-none transition-colors duration-200 ${
          isDark ? 'border-zinc-800 bg-zinc-900/30' : 'border-zinc-200 bg-[#f5f5f7]'
        }`} data-testid="multi-result-tabs">
          <span className={`text-[10px] font-bold uppercase tracking-wider pr-1.5 ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>Results:</span>
          {resultsList.map((res, idx) => (
            <button
              key={idx}
              onClick={() => {
                updateActiveTab({ 
                  activeResultIdx: idx, 
                  results: res,
                  columnOrder: res.columns.map(c => c.name) 
                })
              }}
              className={`px-3 py-1 rounded transition text-[11px] font-mono ${
                activeResultIdx === idx 
                  ? 'bg-blue-600/20 text-blue-400 font-bold' 
                  : (isDark ? 'text-zinc-400 hover:text-zinc-250 hover:bg-zinc-800' : 'text-zinc-650 hover:text-zinc-900 hover:bg-zinc-200')
              }`}
              data-testid={`multi-result-tab-${idx}`}
            >
              Result {idx + 1} ({res.rows.length} rows)
            </button>
          ))}
        </div>
      )}

      {/* Cell Context Menu */}
      {cellContextMenu && (
        <div
          ref={cellContextMenuRef}
          style={{
            position: 'fixed',
            left: cellContextMenu.x,
            top: cellContextMenu.y,
            zIndex: 1000,
          }}
          className={`w-40 rounded-lg border shadow-xl py-1 px-1.5 space-y-0.5 ${
            isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-800'
          }`}
          data-testid="data-grid-cell-context-menu"
        >
          <button
            onClick={async () => {
              await copyCell(cellContextMenu.value)
              setCellContextMenu(null)
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-2 ${
              isDark ? 'hover:bg-zinc-850 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-650 hover:text-black'
            }`}
            data-testid="cell-context-copy-cell"
          >
            <span>Copy Cell</span>
          </button>
          <button
            onClick={async () => {
              const row = displayRows[cellContextMenu.rowIdx]
              if (row) {
                await copyRow(row)
              }
              setCellContextMenu(null)
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-2 ${
              isDark ? 'hover:bg-zinc-850 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-650 hover:text-black'
            }`}
            data-testid="cell-context-copy-row"
          >
            <span>Copy Row</span>
          </button>
          <button
            onClick={() => {
              handleOpenInsertModal()
              setCellContextMenu(null)
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-2 ${
              isDark ? 'hover:bg-zinc-850 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-650 hover:text-black'
            }`}
            data-testid="cell-context-insert-row"
          >
            <span>Insert Row</span>
          </button>
          <button
            onClick={() => {
              const row = displayRows[cellContextMenu.rowIdx]
              if (row) {
                const rowStatus = row._grid_row_status
                const origRowIdx = row._grid_row_index
                handleCellDoubleClick(origRowIdx, rowStatus, cellContextMenu.colName, cellContextMenu.value)
              }
              setCellContextMenu(null)
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-2 ${
              isDark ? 'hover:bg-zinc-850 text-zinc-300 hover:text-white' : 'hover:bg-zinc-100 text-zinc-650 hover:text-black'
            }`}
            data-testid="cell-context-edit-cell"
          >
            <span>Edit Cell</span>
          </button>
          <div className={`h-[1px] my-1 ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
          <button
            onClick={() => {
              setSelectedRowIdx(cellContextMenu.rowIdx)
              setTimeout(() => {
                handleDeleteRow()
              }, 50)
              setCellContextMenu(null)
            }}
            className={`w-full text-left px-2.5 py-1.5 rounded transition text-[11px] font-medium flex items-center space-x-2 text-rose-500 ${
              isDark ? 'hover:bg-rose-950/20 hover:text-rose-450' : 'hover:bg-rose-50 hover:text-rose-600'
            }`}
            data-testid="cell-context-delete-row"
          >
            <span>Delete Row</span>
          </button>
        </div>
      )}

      {/* SqlReviewModal Overlay */}
      <SqlReviewModal 
        isOpen={sqlReviewModalOpen} 
        onClose={handleCancelSave} 
        onConfirm={handleConfirmSave} 
        sqlText={generatedSql} 
      />

      {/* ParamModal Overlay */}
      <ParamModal 
        isOpen={paramModalOpen} 
        onClose={handleCancelParams} 
        onSubmit={handleConfirmParams} 
        paramNames={pendingParamNames} 
      />

      {/* ExportDialog Overlay */}
      {selectedTable && (
        <ExportDialog
          isOpen={showExportDialog}
          onClose={() => setShowExportDialog(false)}
          connectionId={activeTab.connectionId || activeConnectionId}
          tableName={selectedTable}
        />
      )}

      {/* Bottom Status Bar / Footer */}
      <div className={`px-4 py-2 border-t flex items-center justify-between text-xs font-mono select-none transition-colors duration-200 ${
        isDark ? 'border-zinc-800 bg-zinc-900/40 text-zinc-400' : 'border-zinc-200 bg-[#f5f5f7] text-zinc-650'
      }`}>
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-1.5">
            <span className={`w-2 h-2 rounded-full ${activeConnectionId ? 'bg-green-500 animate-pulse' : 'bg-zinc-400'}`} />
            <span className="font-semibold">Status:</span>
            <span className="truncate max-w-[150px]">{connectionStatus || 'Disconnected'}</span>
          </div>
          {formDatabase && (
            <div className="flex items-center space-x-1.5 border-l pl-4 border-zinc-500/20">
              <Database className="h-3.5 w-3.5 text-blue-500" />
              <span className="font-semibold">DB:</span>
              <span>{formDatabase}</span>
            </div>
          )}
        </div>

        <div className="flex items-center space-x-6">
          {/* Pagination Size Selector */}
          <div className="flex items-center space-x-1.5">
            <span className="font-semibold">Page Size:</span>
            <select 
              data-testid="data-grid-page-size"
              value={gridPageSize}
              onChange={(e) => {
                setGridPageSize(parseInt(e.target.value, 10))
              }}
              className={`rounded px-1.5 py-0.5 transition border focus:outline-none focus:ring-1 text-[11px] ${
                isDark 
                  ? 'bg-zinc-900 border-zinc-700 text-zinc-300 focus:ring-zinc-600' 
                  : 'bg-white border-zinc-200 text-zinc-700 focus:ring-blue-500'
              }`}
            >
              <option value={2}>2</option>
              <option value={5}>5</option>
              <option value={10}>10</option>
            </select>
          </div>

          {/* Pagination Navigation */}
          <div className="flex items-center space-x-1">
            <button 
              data-testid="data-grid-prev"
              disabled={gridPage === 0}
              onClick={() => setGridPage(prev => Math.max(0, prev - 1))}
              className={`p-1 rounded transition disabled:opacity-30 ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-200 text-zinc-655 hover:text-black'}`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className={`font-mono text-[10px] font-semibold min-w-[70px] text-center ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              {totalLength > 0 ? gridPage * gridPageSize + 1 : 0}-{Math.min(totalLength, (gridPage + 1) * gridPageSize)} of {totalLength}
            </span>
            <button 
              data-testid="data-grid-next"
              disabled={(gridPage + 1) * gridPageSize >= totalLength}
              onClick={() => setGridPage(prev => prev + 1)}
              className={`p-1 rounded transition disabled:opacity-30 ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-200 text-zinc-655 hover:text-black'}`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

    </div>
  )
}
