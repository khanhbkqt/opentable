import fs from 'fs'
import { dbExecuteQuery } from '../drivers'
import { splitSqlStatements } from '../../shared/sqlUtils'

export interface ImportResult {
  success: boolean
  rowsInserted?: number
  statementsExecuted?: number
  errors: string[]
}

export function parseCsvContent(content: string): string[][] {
  const result: string[][] = []
  let currentField = ''
  let currentRow: string[] = []
  let inQuotes = false

  for (let i = 0; i < content.length; i++) {
    const ch = content[i]
    if (ch === '"') {
      if (inQuotes && content[i + 1] === '"') {
        currentField += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      currentRow.push(currentField)
      currentField = ''
    } else if ((ch === '\r' || ch === '\n') && !inQuotes) {
      currentRow.push(currentField)
      currentField = ''
      
      const isBlank = currentRow.length === 0 || (currentRow.length === 1 && currentRow[0].trim() === '')
      if (!isBlank) {
        result.push(currentRow)
      }
      currentRow = []
      
      if (ch === '\r' && content[i + 1] === '\n') {
        i++
      }
    } else {
      currentField += ch
    }
  }

  if (currentRow.length > 0 || currentField !== '') {
    currentRow.push(currentField)
    const isBlank = currentRow.length === 0 || (currentRow.length === 1 && currentRow[0].trim() === '')
    if (!isBlank) {
      result.push(currentRow)
    }
  }

  return result
}

export async function importCsv(params: {
  connectionId: string
  tableName: string
  filePath: string
  hasHeader: boolean
}): Promise<ImportResult> {
  const { connectionId, tableName, filePath, hasHeader } = params
  const content = fs.readFileSync(filePath, 'utf-8')
  const rows = parseCsvContent(content)

  if (rows.length === 0) return { success: true, rowsInserted: 0, errors: [] }

  const headers = hasHeader ? rows[0] : null
  const dataRows = hasHeader ? rows.slice(1) : rows

  const errors: string[] = []
  let rowsInserted = 0

  for (let i = 0; i < dataRows.length; i++) {
    const vals = dataRows[i]
    const escapedVals = vals.map(v =>
      v === '' ? 'NULL' : `'${v.replace(/'/g, "''")}'`
    )
    let stmt: string
    if (headers) {
      const cols = headers.map(h => `"${h.replace(/"/g, '""')}"`).join(', ')
      stmt = `INSERT INTO "${tableName.replace(/"/g, '""')}" (${cols}) VALUES (${escapedVals.join(', ')});`
    } else {
      stmt = `INSERT INTO "${tableName.replace(/"/g, '""')}" VALUES (${escapedVals.join(', ')});`
    }
    try {
      await dbExecuteQuery(connectionId, stmt)
      rowsInserted++
    } catch (e: any) {
      errors.push(`Row ${i + 1}: ${e.message}`)
    }
  }

  return { success: errors.length === 0, rowsInserted, errors }
}

export async function importSql(params: {
  connectionId: string
  filePath: string
}): Promise<ImportResult> {
  const { connectionId, filePath } = params
  const content = fs.readFileSync(filePath, 'utf-8')

  const statements = splitSqlStatements(content)

  const errors: string[] = []
  let statementsExecuted = 0

  for (const stmt of statements) {
    try {
      await dbExecuteQuery(connectionId, stmt + ';')
      statementsExecuted++
    } catch (e: any) {
      errors.push(`Statement "${stmt.slice(0, 60)}...": ${e.message}`)
    }
  }

  return { success: errors.length === 0, statementsExecuted, errors }
}
