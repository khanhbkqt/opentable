import fs from 'fs'
import { dbExecuteQuery } from '../drivers'

export interface ImportResult {
  success: boolean
  rowsInserted?: number
  statementsExecuted?: number
  errors: string[]
}

export async function importCsv(params: {
  connectionId: string
  tableName: string
  filePath: string
  hasHeader: boolean
}): Promise<ImportResult> {
  const { connectionId, tableName, filePath, hasHeader } = params
  const content = fs.readFileSync(filePath, 'utf-8')
  const lines = content.split('\n').filter(l => l.trim())

  if (lines.length === 0) return { success: true, rowsInserted: 0, errors: [] }

  const parseCsvLine = (line: string): string[] => {
    const result: string[] = []
    let current = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current)
        current = ''
      } else {
        current += ch
      }
    }
    result.push(current)
    return result
  }

  const headers = hasHeader ? parseCsvLine(lines[0]) : null
  const dataLines = hasHeader ? lines.slice(1) : lines

  const errors: string[] = []
  let rowsInserted = 0
  const BATCH = 100

  for (let i = 0; i < dataLines.length; i += BATCH) {
    const batch = dataLines.slice(i, i + BATCH)
    for (let j = 0; j < batch.length; j++) {
      const line = batch[j]
      const vals = parseCsvLine(line)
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
        errors.push(`Row ${i + j + 1}: ${e.message}`)
      }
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

  // Remove single-line comments, then split on semicolons
  const withoutLineComments = content
    .split('\n')
    .filter(line => !line.trim().startsWith('--'))
    .join('\n')

  const statements = withoutLineComments
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0)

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
