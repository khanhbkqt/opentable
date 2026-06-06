import { useState, useMemo } from 'react'
import { useConnectionStore } from '../stores/useConnectionStore'
import { useTabStore } from '../stores/useTabStore'
import { 
  extractNamedParams, substituteParams, splitSqlStatements, compileWhereClause, cleanSqlQuery, extractTableNameFromSelect,
  isWriteQuery, isDestructiveQuery
} from '../../shared/sqlUtils'
import { QueryResult } from '../../shared/types'

function formatSqlValue(val: any, type: string): string {
  if (val === null || val === undefined) return 'NULL';
  const cleanType = type.toLowerCase();
  const isNumeric =
    cleanType.includes('int') ||
    cleanType.includes('num') ||
    cleanType.includes('double') ||
    cleanType.includes('float') ||
    cleanType.includes('decimal') ||
    cleanType.includes('real');

  if (typeof val === 'string' && val.trim() === '') {
    if (isNumeric) {
      return 'NULL';
    }
  }

  if (isNumeric) {
    return isNaN(Number(val)) ? 'NULL' : String(val);
  }
  if (cleanType.includes('bool')) {
    return val === 'true' || val === true || val === 1 || val === '1' ? 'TRUE' : 'FALSE';
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

const compileTransactionSql = (
  pendingChanges: any,
  originalRows: any[],
  columns: { name: string; type: string }[],
  tableName: string,
  dialect: string
): string => {
  const { schemaTables } = useConnectionStore.getState()
  const cleanTableName = tableName.replace(/[`"]/g, '')
  const tableSchema = schemaTables.find((t) => t.name.replace(/[`"]/g, '') === cleanTableName)
  const pkColumns = tableSchema?.columns.filter((c) => c.isPrimaryKey) || []
  const pkNames = pkColumns.length > 0 ? pkColumns.map((c) => c.name) : ['id']

  const statements: string[] = []

  // Deletions
  pendingChanges.deletedRowIndices.forEach((idx: number) => {
    const row = originalRows[idx]
    const where = pkNames.map(pk => {
      const colType = columns.find(c => c.name === pk)?.type || 'integer'
      return `"${pk}" = ${formatSqlValue(row[pk], colType)}`
    }).join(' AND ')
    statements.push(`DELETE FROM "${tableName}" WHERE ${where};`)
  })

  // Insertions
  Object.values(pendingChanges.insertedRows).forEach((rowData: any) => {
    const cols = Object.keys(rowData).filter(c => rowData[c].trim() !== '')
    if (cols.length === 0) {
      if (/mysql/i.test(dialect)) {
        statements.push(`INSERT INTO "${tableName}" () VALUES ();`)
      } else {
        statements.push(`INSERT INTO "${tableName}" DEFAULT VALUES;`)
      }
      return
    }
    const colsEscaped = cols.map(c => `"${c}"`)
    const vals = cols.map(colName => {
      const val = rowData[colName]
      const colType = columns.find(c => c.name === colName)?.type || 'text'
      return formatSqlValue(val, colType)
    })
    statements.push(`INSERT INTO "${tableName}" (${colsEscaped.join(', ')}) VALUES (${vals.join(', ')});`)
  })

  // Updates
  const groupedUpdates: Record<number, Record<string, any>> = {}
  Object.entries(pendingChanges.updatedCells).forEach(([key, change]: [string, any]) => {
    const [rowIdxStr, colName] = key.split('-')
    const rowIdx = Number(rowIdxStr)
    if (!groupedUpdates[rowIdx]) groupedUpdates[rowIdx] = {}
    groupedUpdates[rowIdx][colName] = change.newValue
  })

  Object.entries(groupedUpdates).forEach(([rowIdxStr, changes]) => {
    const rowIdx = Number(rowIdxStr)
    const row = originalRows[rowIdx]
    const setClause = Object.entries(changes).map(([col, val]) => {
      const colType = columns.find(c => c.name === col)?.type || 'text'
      return `"${col}" = ${formatSqlValue(val, colType)}`
    }).join(', ')
    const where = pkNames.map(pk => {
      const colType = columns.find(c => c.name === pk)?.type || 'integer'
      return `"${pk}" = ${formatSqlValue(row[pk], colType)}`
    }).join(' AND ')
    statements.push(`UPDATE "${tableName}" SET ${setClause} WHERE ${where};`)
  })

  if (statements.length === 0) return ''

  // Dialect specific blocks
  let begin = 'BEGIN TRANSACTION;'
  let commit = 'COMMIT;'
  if (/postgres/i.test(dialect)) {
    begin = 'BEGIN;'
  } else if (/mysql/i.test(dialect)) {
    begin = 'START TRANSACTION;'
  }

  return `${begin}\n${statements.join('\n')}\n${commit}`
}

export function useQueryExecutor() {
  const { activeConnectionId, formType } = useConnectionStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]

  const editingCell = activeTab.editingCell || null
  const setEditingCell = (cell: any) => updateActiveTab({ editingCell: cell })
  const showInsertModal = activeTab.showInsertModal || false
  const setShowInsertModal = (show: boolean) => updateActiveTab({ showInsertModal: show })
  const insertRowData = activeTab.insertRowData || {}
  const setInsertRowData = (data: Record<string, string>) => updateActiveTab({ insertRowData: data })
  const undoStack = activeTab.undoStack || []
  const redoStack = activeTab.redoStack || []
  const sortColumn = activeTab.sortColumn || ''
  const sortDirection = activeTab.sortDirection || ''
  const selectedRowIdx = activeTab.selectedRowIdx !== undefined ? activeTab.selectedRowIdx : null

  const setUndoStack = (val: any[]) => {
    updateActiveTab({ undoStack: val })
  }
  const setRedoStack = (val: any[]) => {
    updateActiveTab({ redoStack: val })
  }
  const pushUndo = (action: any) => {
    updateActiveTab({ undoStack: [...undoStack, action] })
  }
  const pushRedo = (action: any) => {
    updateActiveTab({ redoStack: [...redoStack, action] })
  }
  const clearUndoRedo = () => {
    updateActiveTab({ undoStack: [], redoStack: [] })
  }
  const setSortColumn = (col: string) => {
    updateActiveTab({ sortColumn: col })
  }
  const setSortDirection = (dir: 'asc' | 'desc' | '') => {
    updateActiveTab({ sortDirection: dir })
  }
  const setSelectedRowIdx = (idx: number | null) => {
    updateActiveTab({ selectedRowIdx: idx })
  }

  // tab-store backed state for parameter prompting
  const paramModalOpen = activeTab.paramModalOpen || false
  const pendingParamNames = activeTab.pendingParamNames || []
  const pendingQueryText = activeTab.pendingQueryText || ''
  const pendingQueryOptions = activeTab.pendingQueryOptions || null

  const setParamModalOpen = (open: boolean) => updateActiveTab({ paramModalOpen: open })
  const setPendingParamNames = (names: string[]) => updateActiveTab({ pendingParamNames: names })
  const setPendingQueryText = (text: string) => updateActiveTab({ pendingQueryText: text })
  const setPendingQueryOptions = (options: any) => updateActiveTab({ pendingQueryOptions: options })

  // tab-store backed state for SQL reviewing
  const sqlReviewModalOpen = activeTab.sqlReviewModalOpen || false
  const generatedSql = activeTab.generatedSql || ''

  const setSqlReviewModalOpen = (open: boolean) => updateActiveTab({ sqlReviewModalOpen: open })
  const setGeneratedSql = (sql: string) => updateActiveTab({ generatedSql: sql })

  // Local state for execution & cancellation
  const [isExecuting, setIsExecuting] = useState(false)
  const [activeQueryId, setActiveQueryId] = useState('')

  // Local state for autocomplete
  const [autocompleteVisible, setAutocompleteVisible] = useState(false)
  const [autocompleteQuery, setAutocompleteQuery] = useState('')
  const allKeywords = [
    'SELECT * FROM users;',
    'SELECT * FROM products;',
    "INSERT INTO users (name, email, role) VALUES ('', '', '');",
    'UPDATE users SET ',
    'DELETE FROM users WHERE ',
  ]

  const results = activeTab.results
  const gridRows = results ? results.rows : []
  const gridFilter = activeTab.gridFilter || ''

  const gridPage = activeTab.gridPage ?? 0
  const gridPageSize = activeTab.gridPageSize ?? 5

  // Client-side quick filter for custom queries where selectedTable is null
  const paginatedRows = useMemo(() => {
    if (!gridFilter.trim() || activeTab.selectedTable) return gridRows
    const lowerFilter = gridFilter.toLowerCase()
    return gridRows.filter((row) =>
      Object.values(row).some((val) =>
        String(val).toLowerCase().includes(lowerFilter)
      )
    )
  }, [gridRows, gridFilter, activeTab.selectedTable])

  // Derive Display Rows overlaying pending edits, inserts, and deletes
  const displayRows = useMemo(() => {
    const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
    const updatedCells = pendingChanges.updatedCells || {}
    const deletedRowIndices = pendingChanges.deletedRowIndices || []
    
    // 1. Map original rows with status and updates
    const mappedOriginals = paginatedRows.map((row) => {
      const originalIdx = gridRows.indexOf(row);
      const updatedRow: any = { ...row, _grid_row_status: 'original', _grid_row_index: originalIdx };
      results?.columns.forEach((col) => {
        const cellKey = `${originalIdx}-${col.name}`;
        if (updatedCells[cellKey] !== undefined) {
          updatedRow[col.name] = updatedCells[cellKey].newValue;
        }
      });
      if (deletedRowIndices.includes(originalIdx)) {
        updatedRow._grid_row_status = 'deleted';
      }
      return updatedRow;
    });

    // 2. Map inserted rows
    const insertedRows = pendingChanges.insertedRows || {};
    const mappedInserted = Object.entries(insertedRows)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([key, data]) => ({
        ...data,
        _grid_row_status: 'inserted',
        _grid_row_index: Number(key)
      }));

    return [...mappedInserted, ...mappedOriginals];
  }, [paginatedRows, activeTab.pendingChanges, results?.columns]);

  const handleGridFilterChange = async (filterText: string) => {
    updateActiveTab({ gridFilter: filterText })
  }

  const handleGridFilterSearch = async () => {
    if (!activeTab.selectedTable) {
      return
    }
    
    const tableName = activeTab.selectedTable
    const filterText = activeTab.gridFilter || ''
    
    let query = ''
    if (formType && /mongo/i.test(formType)) {
      if (!filterText.trim()) {
        query = `find ${tableName}`
      } else if (filterText.trim().startsWith('{')) {
        query = `find ${tableName} ${filterText.trim()}`
      } else {
        const cols = results?.columns || []
        const regexFilter: Record<string, any> = {}
        if (cols.length > 0) {
          regexFilter['$or'] = cols.map(c => ({
            [c.name]: { $regex: filterText, $options: 'i' }
          }))
          query = `find ${tableName} ${JSON.stringify(regexFilter)}`
        } else {
          query = `find ${tableName}`
        }
      }
    } else {
      // Compile using rules if rules are defined, otherwise quick search text
      const rules = activeTab.filterRules || []
      const conjunction = activeTab.filterConjunction || 'AND'
      const isRaw = activeTab.filterIsRaw || false
      const rawSql = activeTab.filterRawSql || ''
      const columns = results?.columns || []

      const compiledWhere = compileWhereClause(rules, conjunction, isRaw, rawSql, columns)
      if (compiledWhere.trim()) {
        query = `SELECT * FROM ${tableName} WHERE ${compiledWhere};`
      } else if (filterText.trim()) {
        const cols = results?.columns || []
        const searchConditions = cols
          .filter(c => {
            const type = c.type.toLowerCase()
            return type.includes('char') || type.includes('text') || type.includes('string') || type.includes('varchar')
          })
          .map(c => `${c.name} LIKE '%${filterText.replace(/'/g, "''")}%'`)
        
        if (searchConditions.length === 0 && cols.length > 0) {
          const fallbackConditions = cols.map(c => `CAST(${c.name} AS TEXT) LIKE '%${filterText.replace(/'/g, "''")}%'`)
          query = `SELECT * FROM ${tableName} WHERE ${fallbackConditions.join(' OR ')};`
        } else if (searchConditions.length > 0) {
          query = `SELECT * FROM ${tableName} WHERE ${searchConditions.join(' OR ')};`
        } else {
          query = `SELECT * FROM ${tableName};`
        }
      } else {
        query = `SELECT * FROM ${tableName};`
      }
    }
    
    updateActiveTab({ query, gridPage: 0 })
    await executeQuery(query)
  }

  const setGridPage = async (page: number | ((prev: number) => number)) => {
    const tabStore = useTabStore.getState()
    const currentActiveTab = tabStore.tabs.find((t) => t.id === tabStore.activeTabId) || tabStore.tabs[0]
    const nextVal = typeof page === 'function' ? page(currentActiveTab.gridPage ?? 0) : page
    
    const updatedTabs = tabStore.tabs.map(t => t.id === currentActiveTab.id ? { ...t, gridPage: nextVal } : t)
    tabStore.setTabs(updatedTabs)
    
    await executeQuery(undefined, { keepPage: true, keepPendingChanges: true })
  }

  const setGridPageSize = async (size: number | ((prev: number) => number)) => {
    const tabStore = useTabStore.getState()
    const currentActiveTab = tabStore.tabs.find((t) => t.id === tabStore.activeTabId) || tabStore.tabs[0]
    const nextVal = typeof size === 'function' ? size(currentActiveTab.gridPageSize ?? 5) : size
    
    const updatedTabs = tabStore.tabs.map(t => t.id === currentActiveTab.id ? { ...t, gridPageSize: nextVal, gridPage: 0 } : t)
    tabStore.setTabs(updatedTabs)
    
    await executeQuery(undefined, { keepPage: true, keepPendingChanges: true })
  }

  const executeQuery = async (
    queryText?: string,
    options?: {
      keepPage?: boolean;
      keepPendingChanges?: boolean;
      paramValues?: Record<string, string>;
      safeModeBypass?: boolean;
    }
  ) => {
    const tabStore = useTabStore.getState()
    const currentActiveTab = tabStore.tabs.find((t) => t.id === tabStore.activeTabId) || tabStore.tabs[0]
    const targetTabId = currentActiveTab.id
    
    let queryToRun = queryText || currentActiveTab.query
    if (!queryToRun || queryToRun.trim() === '') {
      const fallbackTable = currentActiveTab.selectedTable || 'users'
      queryToRun = `SELECT * FROM ${fallbackTable};`
    }
    const connId = currentActiveTab.connectionId || activeConnectionId
    if (!connId) {
      alert('Please connect to a database first!')
      return
    }

    // Safe Mode Interceptor
    if (!options || !options.safeModeBypass) {
      const isWrite = isWriteQuery(queryToRun)
      const isDestructive = isDestructiveQuery(queryToRun)
      
      const store = useConnectionStore.getState()
      let savedConn = store.connections.find(
        (c) => c.id === connId || store.connectedConnections[c.id] === connId
      )
      if (!savedConn && store.activeConnectionId) {
        savedConn = store.connections.find(
          (c) => c.id === store.activeConnectionId || store.connectedConnections[c.id] === store.activeConnectionId
        )
      }
      const safeModeLevel = savedConn?.safeModeLevel !== undefined ? savedConn.safeModeLevel : 0

      if (safeModeLevel === 5 && isWrite) {
        alert('Execution Blocked: Database connection is in Read-Only mode.')
        return
      }

      let promptType: 'confirm' | 'password' | 'totp' | null = null
      if (safeModeLevel === 4 && isWrite) {
        promptType = 'confirm'
      } else if (isDestructive) {
        if (safeModeLevel === 3) {
          promptType = 'totp'
        } else if (safeModeLevel === 2) {
          promptType = 'password'
        } else if (safeModeLevel === 1) {
          promptType = 'confirm'
        }
      }

      if (promptType) {
        updateActiveTab({
          safeModeModalOpen: true,
          safeModePromptType: promptType,
          safeModeConnectionId: savedConn?.id || connId,
          pendingSafeModeQueryText: queryToRun,
          pendingSafeModeOptions: options || null,
          safeModeActionType: 'query',
        })
        return
      }
    }

    // Named Parameter variables parsing
    const paramNames = extractNamedParams(queryToRun)
    if (paramNames.length > 0 && !options?.paramValues && !options?.keepPage) {
      setPendingParamNames(paramNames)
      setPendingQueryText(queryToRun)
      setPendingQueryOptions(options)
      setParamModalOpen(true)
      return
    }

    setIsExecuting(true)
    const queryId = `q_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`
    setActiveQueryId(queryId)

    const isExplain = queryToRun.trim().toLowerCase().startsWith('explain')

    const page = options?.keepPage ? (currentActiveTab.gridPage ?? 0) : 0
    const limit = currentActiveTab.gridPageSize ?? 5
    const offset = page * limit

    try {
      // Split statements on semicolon for sequential execution
      const statements = splitSqlStatements(queryToRun)
      const resultsList: QueryResult[] = []

      for (let stmt of statements) {
        if (options?.paramValues) {
          stmt = substituteParams(stmt, options.paramValues)
        }
        const cleaned = cleanSqlQuery(stmt)
        if (!cleaned) continue // Skip comments / empty statements
        const result = await window.db.executeQuery(
          connId,
          stmt,
          { limit, offset, queryId }
        )
        resultsList.push(result)
      }

      if (resultsList.length === 0) {
        resultsList.push({
          columns: [],
          rows: [],
          executionTimeMs: 0
        })
      }

      const finalResult = resultsList[0]
      const latestTabStore = useTabStore.getState()

      let substitutedQuery = queryToRun
      if (options?.paramValues) {
        substitutedQuery = substituteParams(queryToRun, options.paramValues)
      }

      const updatedTabs = latestTabStore.tabs.map((t) => 
        t.id === targetTabId 
          ? { 
              ...t, 
              results: finalResult,
              resultsList,
              activeResultIdx: 0,
              columnOrder: finalResult.columns.map(c => c.name), // reset column order
              history: [...(t.history || []), substitutedQuery],
              gridPage: page,
              pendingChanges: options?.keepPendingChanges ? t.pendingChanges : { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
            } 
          : t
      )
      latestTabStore.setTabs(updatedTabs)

      // Persist query to history (non-blocking, best-effort)
      if (!options?.keepPage && !options?.keepPendingChanges) {
        const connStore = useConnectionStore.getState()
        const savedConn = connStore.connections.find(
          (c) => c.id === connId || connStore.connectedConnections[c.id] === connId
        )
        window.queryHistory?.save({
          query: substitutedQuery.slice(0, 100000),
          connectionType: savedConn?.type || '',
          connectionName: savedConn?.name || connId,
          executedAt: new Date().toISOString(),
          durationMs: finalResult.executionTimeMs || 0,
          rowCount: (finalResult.rows?.length ?? 0),
        }).catch(() => {})
      }

      // Reset grid sorting, and selection
      setSortColumn('')
      setSelectedRowIdx(null)
      if (!options?.keepPage && !options?.keepPendingChanges) {
        clearUndoRedo()
      }
      if (isExplain) {
        updateActiveTab({ subTab: 'queryplan' })
      } else {
        updateActiveTab({ subTab: 'data' })
      }

    } catch (err: any) {
      if (err.message === 'Query cancelled') {
        alert('Query execution cancelled.')
      } else {
        const latestTabStore = useTabStore.getState()
        const updatedTabs = latestTabStore.tabs.map((t) => 
          t.id === targetTabId 
            ? { 
                ...t, 
                results: {
                  columns: [{ name: 'Error', type: 'text' }],
                  rows: [{ Error: err.message || 'Query failed' }],
                  executionTimeMs: 0,
                },
                resultsList: [],
                activeResultIdx: 0
              } 
            : t
        )
        latestTabStore.setTabs(updatedTabs)
      }
    } finally {
      setIsExecuting(false)
      setActiveQueryId('')
    }
  }

  const cancelCurrentQuery = async () => {
    const connId = activeTab?.connectionId || activeConnectionId
    if (connId && activeQueryId) {
      await window.db.cancelQuery(connId, activeQueryId)
    }
  }

  const handleConfirmParams = async (values: Record<string, string>) => {
    setParamModalOpen(false)
    await executeQuery(pendingQueryText, { ...pendingQueryOptions, paramValues: values })
  }

  const handleCancelParams = () => {
    setParamModalOpen(false)
    setPendingQueryText('')
    setPendingQueryOptions(null)
  }

  const handleQueryChange = (text: string) => {
    updateActiveTab({ query: text })
    if (text.length > 0) {
      const lastWord = text.split(/\s+/).pop() || ''
      if (lastWord.length > 0) {
        setAutocompleteQuery(lastWord)
        setAutocompleteVisible(true)
      } else {
        setAutocompleteVisible(false)
      }
    } else {
      setAutocompleteVisible(false)
    }
  }

  const selectAutocomplete = (suggestion: string) => {
    updateActiveTab({ query: suggestion })
    setAutocompleteVisible(false)
  }

  const handleCellDoubleClick = (
    rowIdx: number,
    rowStatus: 'original' | 'inserted' | 'deleted',
    colName: string,
    value: any
  ) => {
    setEditingCell({ rowIdx, rowStatus, colName, value })
  }

  // Buffer cell edits locally in pendingChanges
  const handleCellSave = async () => {
    const results = activeTab.results
    if (!editingCell) return

    const { rowIdx, rowStatus, colName, value } = editingCell
    const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }

    if (rowStatus === 'inserted') {
      const insertedRows = { ...pendingChanges.insertedRows }
      const oldRow = insertedRows[rowIdx] || {}
      const oldValue = oldRow[colName]
      insertedRows[rowIdx] = {
        ...oldRow,
        [colName]: value
      }
      
      const undoAction = {
        type: 'edit-inserted',
        rowIdx,
        colName,
        oldValue,
        newValue: value,
      }
      pushUndo(undoAction)
      setRedoStack([])

      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          insertedRows,
        }
      })
      setEditingCell(null)
      return
    }

    if (!results) return
    const oldRow = results.rows[rowIdx]
    if (!oldRow) {
      setEditingCell(null)
      return
    }

    // Verify row has id primary key for inline editing compatibility
    const id = oldRow.id
    if (id === undefined) {
      alert('Cannot update row: primary key "id" not found in result columns.')
      setEditingCell(null)
      return
    }

    const cellKey = `${rowIdx}-${colName}`
    const oldValue = oldRow[colName]
    const updatedCells = { ...pendingChanges.updatedCells }

    if (oldValue === value) {
      delete updatedCells[cellKey]
    } else {
      updatedCells[cellKey] = { oldValue, newValue: value }
    }

    const undoAction = {
      type: 'edit',
      cellKey,
      oldValue,
      newValue: value,
    }
    pushUndo(undoAction)
    setRedoStack([])

    updateActiveTab({
      pendingChanges: {
        ...pendingChanges,
        updatedCells,
      }
    })

    setEditingCell(null)
  }

  const handleUndo = async () => {
    if (undoStack.length === 0) return
    const action = undoStack[undoStack.length - 1]
    setUndoStack(undoStack.slice(0, -1))
    pushRedo(action)

    const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
    if (action.type === 'edit') {
      const updatedCells = { ...pendingChanges.updatedCells }
      if (action.oldValue === action.newValue) {
        delete updatedCells[action.cellKey]
      } else {
        updatedCells[action.cellKey] = { oldValue: action.newValue, newValue: action.oldValue }
      }
      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          updatedCells,
        }
      })
    } else if (action.type === 'edit-inserted') {
      const insertedRows = { ...pendingChanges.insertedRows }
      const oldRow = insertedRows[action.rowIdx] || {}
      insertedRows[action.rowIdx] = {
        ...oldRow,
        [action.colName]: action.oldValue
      }
      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          insertedRows,
        }
      })
    }
  }

  const handleRedo = async () => {
    if (redoStack.length === 0) return
    const action = redoStack[redoStack.length - 1]
    setRedoStack(redoStack.slice(0, -1))
    pushUndo(action)

    const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
    if (action.type === 'edit') {
      const updatedCells = { ...pendingChanges.updatedCells }
      updatedCells[action.cellKey] = { oldValue: action.oldValue, newValue: action.newValue }
      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          updatedCells,
        }
      })
    } else if (action.type === 'edit-inserted') {
      const insertedRows = { ...pendingChanges.insertedRows }
      const oldRow = insertedRows[action.rowIdx] || {}
      insertedRows[action.rowIdx] = {
        ...oldRow,
        [action.colName]: action.newValue
      }
      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          insertedRows,
        }
      })
    }
  }

  const handleOpenInsertModal = () => {
    if (!activeTab.results) return
    const initialData: Record<string, string> = {}
    activeTab.results.columns.forEach((col) => {
      initialData[col.name] = ''
    })
    setInsertRowData(initialData)
    setShowInsertModal(true)
  }

  // Buffer insertions locally
  const handleInsertRow = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeTab.selectedTable) return

    const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
    const insertedRows = { ...pendingChanges.insertedRows }
    const nextIdx = Object.keys(insertedRows).length > 0
      ? Math.max(...Object.keys(insertedRows).map(k => parseInt(k, 10))) + 1
      : 0

    insertedRows[nextIdx] = { ...insertRowData }

    updateActiveTab({
      pendingChanges: {
        ...pendingChanges,
        insertedRows,
      }
    })

    setShowInsertModal(false)
  }

  // Buffer deletions locally
  const handleDeleteRow = async () => {
    if (
      selectedRowIdx === null ||
      !activeTab.selectedTable ||
      !activeTab.results
    )
      return

    const rowToDelete = displayRows[selectedRowIdx]
    if (!rowToDelete) return

    const rowStatus = rowToDelete._grid_row_status
    const origRowIdx = rowToDelete._grid_row_index

    const pendingChanges = activeTab.pendingChanges || { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }

    if (rowStatus === 'inserted') {
      const insertedRows = { ...pendingChanges.insertedRows }
      delete insertedRows[origRowIdx]
      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          insertedRows,
        }
      })
    } else if (rowStatus === 'original') {
      const deletedRowIndices = [...pendingChanges.deletedRowIndices]
      if (!deletedRowIndices.includes(origRowIdx)) {
        deletedRowIndices.push(origRowIdx)
      }
      updateActiveTab({
        pendingChanges: {
          ...pendingChanges,
          deletedRowIndices,
        }
      })
    }

    setSelectedRowIdx(null)
  }

  const handleSaveChanges = () => {
    const pendingChanges = activeTab.pendingChanges
    if (!pendingChanges || (
      Object.keys(pendingChanges.updatedCells).length === 0 &&
      Object.keys(pendingChanges.insertedRows).length === 0 &&
      pendingChanges.deletedRowIndices.length === 0
    )) {
      alert('No pending changes to save.')
      return
    }

    const tableName = activeTab.selectedTable || extractTableNameFromSelect(activeTab.query) || 'users'
    const dialect = formType || 'PostgreSQL'
    const sql = compileTransactionSql(
      pendingChanges,
      results?.rows || [],
      results?.columns || [],
      tableName,
      dialect
    )

    setGeneratedSql(sql)
    setSqlReviewModalOpen(true)
  }

  const handleConfirmSave = async (options?: { safeModeBypass?: boolean }) => {
    setSqlReviewModalOpen(false)
    const connId = activeTab.connectionId || activeConnectionId

    // Safe Mode Interceptor for Grid Save
    if (!options || !options.safeModeBypass) {
      const isWrite = isWriteQuery(generatedSql)
      const isDestructive = isDestructiveQuery(generatedSql)
      
      const store = useConnectionStore.getState()
      let savedConn = store.connections.find(
        (c) => c.id === connId || store.connectedConnections[c.id] === connId
      )
      if (!savedConn && store.activeConnectionId) {
        savedConn = store.connections.find(
          (c) => c.id === store.activeConnectionId || store.connectedConnections[c.id] === store.activeConnectionId
        )
      }
      const safeModeLevel = savedConn?.safeModeLevel !== undefined ? savedConn.safeModeLevel : 0

      if (safeModeLevel === 5 && isWrite) {
        alert('Execution Blocked: Database connection is in Read-Only mode.')
        return
      }

      let promptType: 'confirm' | 'password' | 'totp' | null = null
      if (safeModeLevel === 4 && isWrite) {
        promptType = 'confirm'
      } else if (isDestructive) {
        if (safeModeLevel === 3) {
          promptType = 'totp'
        } else if (safeModeLevel === 2) {
          promptType = 'password'
        } else if (safeModeLevel === 1) {
          promptType = 'confirm'
        }
      }

      if (promptType) {
        updateActiveTab({
          safeModeModalOpen: true,
          safeModePromptType: promptType,
          safeModeConnectionId: savedConn?.id || connId,
          pendingSafeModeQueryText: generatedSql,
          safeModeActionType: 'gridsave',
        })
        return
      }
    }

    try {
      const statements = splitSqlStatements(generatedSql)
      for (const stmt of statements) {
        await window.db.executeQuery(connId, stmt)
      }
      
      updateActiveTab({
        pendingChanges: { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
      })
      alert('Changes saved successfully.')
      await executeQuery(undefined, { keepPage: true, keepPendingChanges: false })
    } catch (err: any) {
      alert(`Save failed: ${err.message}`)
    }
  }

  const handleCancelSave = () => {
    setSqlReviewModalOpen(false)
  }

  const handleDiscardChanges = () => {
    if (!confirm('Are you sure you want to discard all pending changes?')) return
    updateActiveTab({
      pendingChanges: { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] }
    })
    clearUndoRedo()
  }

  const handleImport = () => {
    if (!activeTab.selectedTable) {
      alert('Please select a table to import data into.')
      return
    }
    const connId = activeTab.connectionId || activeConnectionId
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.csv,.json'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return

      const reader = new FileReader()
      reader.onload = async (evt) => {
        const text = evt.target?.result as string
        try {
          if (file.name.endsWith('.json')) {
            const data = JSON.parse(text)
            const rows = Array.isArray(data) ? data : [data]
            if (rows.length === 0) {
              alert('JSON file is empty.')
              return
            }

            for (const row of rows) {
              const cols = Object.keys(row).join(', ')
              const vals = Object.values(row)
                .map((val) => {
                  if (val === null || val === undefined) return 'NULL'
                  if (typeof val === 'string')
                    return `'${val.replace(/'/g, "''")}'`
                  return String(val)
                })
                .join(', ')

              await window.db.executeQuery(
                connId,
                `INSERT INTO ${activeTab.selectedTable} (${cols}) VALUES (${vals});`
              )
            }
          } else {
            const lines = text
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
            if (lines.length < 2) {
              alert(
                'CSV file must contain a header row and at least one data row.'
              )
              return
            }
            const headers = lines[0].split(',').map((h) => h.trim())
            for (let i = 1; i < lines.length; i++) {
              const vals = lines[i]
                .split(',')
                .map((v) => {
                  let trimmed = v.trim()
                  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
                    trimmed = trimmed
                      .substring(1, trimmed.length - 1)
                      .replace(/""/g, '"')
                  }
                  if (trimmed === '' || trimmed === 'NULL') return 'NULL'
                  return `'${trimmed.replace(/'/g, "''")}'`
                })
                .join(', ')

              await window.db.executeQuery(
                connId,
                `INSERT INTO ${activeTab.selectedTable} (${headers.join(
                  ', '
                )}) VALUES (${vals});`
              )
            }
          }
          await executeQuery()
          alert('Import completed successfully!')
        } catch (err: any) {
          alert(`Import failed: ${err.message}`)
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }

  const handleExport = (format: 'csv' | 'json') => {
    if (!results || results.rows.length === 0) {
      alert('No data to export.')
      return
    }

    let content = ''
    let mimeType = ''
    const filename = `${activeTab.selectedTable || 'query_export'}.${format}`

    if (format === 'json') {
      content = JSON.stringify(results.rows, null, 2)
      mimeType = 'application/json'
    } else {
      const headers = results.columns.map((c) => c.name)
      const csvRows = results.rows.map((row) =>
        headers
          .map((h) => {
            const val = row[h]
            if (val === null || val === undefined) return ''
            if (
              typeof val === 'string' &&
              (val.includes(',') || val.includes('"') || val.includes('\n'))
            ) {
              return `"${val.replace(/"/g, '""')}"`
            }
            return String(val)
          })
          .join(',')
      )
      content = [headers.join(','), ...csvRows].join('\n')
      mimeType = 'text/csv'
    }

    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleSort = (colName: string) => {
    const currentResults = activeTab.results
    if (!currentResults) return
    let direction: 'asc' | 'desc' = 'asc'
    if (sortColumn === colName && sortDirection === 'asc') {
      direction = 'desc'
    }
    setSortColumn(colName)
    setSortDirection(direction)

    const query = activeTab.query.replace(/order\s+by\s+.+$/i, '').trim()
    const sortedQuery = `${
      query.endsWith(';') ? query.slice(0, -1) : query
    } ORDER BY ${colName} ${direction};`
    updateActiveTab({ query: sortedQuery })
    executeQuery(sortedQuery, { keepPendingChanges: true })
  }

  const handleSelectTable = (tableName: string) => {
    const tabStore = useTabStore.getState()
    const connState = useConnectionStore.getState()
    const type = connState.formType || ''
    
    let query = `SELECT * FROM ${tableName};`
    if (type === 'MongoDB') {
      query = `find ${tableName}`
    } else if (type === 'Redis') {
      query = `GET ${tableName}`
    }

    const matchingTab = tabStore.tabs.find((t) => t.selectedTable === tableName)

    if (matchingTab) {
      tabStore.setActiveTabId(matchingTab.id)
      updateActiveTab({ query })
      executeQuery(query)
    } else {
      tabStore.newTab({
        name: tableName,
        selectedTable: tableName,
        query
      })
      executeQuery(query)
    }
  }

  return {
    editingCell,
    setEditingCell,
    undoStack,
    redoStack,
    sortColumn,
    sortDirection,
    selectedRowIdx,
    setSelectedRowIdx,
    showInsertModal,
    setShowInsertModal,
    insertRowData,
    setInsertRowData,
    activeTab,
    gridRows,
    paginatedRows,
    displayRows,
    gridPage,
    gridPageSize,
    setGridPage,
    setGridPageSize,
    handleGridFilterChange,
    handleGridFilterSearch,
    autocompleteVisible,
    autocompleteQuery,
    allKeywords,
    executeQuery,
    handleQueryChange,
    selectAutocomplete,
    handleCellDoubleClick,
    handleCellSave,
    handleUndo,
    handleRedo,
    handleOpenInsertModal,
    handleInsertRow,
    handleDeleteRow,
    handleImport,
    handleExport,
    handleSort,
    handleSelectTable,
    pendingParamNames,
    setPendingParamNames,
    paramModalOpen,
    setParamModalOpen,
    sqlReviewModalOpen,
    setSqlReviewModalOpen,
    generatedSql,
    setGeneratedSql,
    isExecuting,
    cancelCurrentQuery,
    handleConfirmParams,
    handleCancelParams,
    handleSaveChanges,
    handleConfirmSave,
    handleCancelSave,
    handleDiscardChanges,
  }
}
