import fs from 'fs'
import { dbExecuteQuery } from '../drivers'

export interface ExportParams {
  connectionId: string
  tableName: string
  format: 'csv' | 'json' | 'sql' | 'xml'
  filterSql?: string
  destPath: string
}

export interface ExportResult {
  success: boolean
  rowCount: number
  filePath: string
  error?: string
}

export async function exportTableData(params: ExportParams): Promise<ExportResult> {
  const { connectionId, tableName, format, filterSql, destPath } = params
  let allRows: any[] = []
  let columns: { name: string; type: string }[] = []

  // Fetch all rows in batches to avoid memory pressure on large tables
  let offset = 0
  const batchSize = 1000
  while (true) {
    const whereClause = filterSql ? `WHERE ${filterSql}` : ''
    const safeName = tableName.replace(/"/g, '""')
    const sql = `SELECT * FROM "${safeName}" ${whereClause} LIMIT ${batchSize} OFFSET ${offset}`
    const result = await dbExecuteQuery(connectionId, sql)
    if (columns.length === 0) columns = result.columns
    allRows.push(...result.rows)
    if (result.rows.length < batchSize) break
    offset += batchSize
  }

  let content = ''

  switch (format) {
    case 'csv': {
      const header = columns.map(c => csvEscape(c.name)).join(',')
      const rows = allRows.map(row =>
        columns.map(c => csvEscape(String(row[c.name] ?? ''))).join(',')
      )
      content = [header, ...rows].join('\n')
      break
    }
    case 'json': {
      content = JSON.stringify(allRows, null, 2)
      break
    }
    case 'sql': {
      const colNames = columns.map(c => `"${c.name.replace(/"/g, '""')}"`).join(', ')
      const stmts = allRows.map(row => {
        const vals = columns.map(c => sqlEscapeValue(row[c.name])).join(', ')
        return `INSERT INTO "${tableName.replace(/"/g, '""')}" (${colNames}) VALUES (${vals});`
      })
      content =
        `-- Export of ${tableName}\n` +
        `-- Generated: ${new Date().toISOString()}\n\n` +
        stmts.join('\n')
      break
    }
    case 'xml': {
      const rowXml = allRows.map(row => {
        const fields = columns
          .map(c => `    <${xmlTagName(c.name)}>${xmlEscape(String(row[c.name] ?? ''))}</${xmlTagName(c.name)}>`)
          .join('\n')
        return `  <row>\n${fields}\n  </row>`
      }).join('\n')
      content =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<table name="${xmlEscape(tableName)}">\n` +
        `${rowXml}\n` +
        `</table>`
      break
    }
    default:
      return { success: false, rowCount: 0, filePath: destPath, error: `Unknown format: ${format}` }
  }

  fs.writeFileSync(destPath, content, 'utf-8')
  return { success: true, rowCount: allRows.length, filePath: destPath }
}

function csvEscape(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    return `"${val.replace(/"/g, '""')}"`
  }
  return val
}

function sqlEscapeValue(val: any): string {
  if (val === null || val === undefined) return 'NULL'
  if (typeof val === 'number') return String(val)
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE'
  return `'${String(val).replace(/'/g, "''")}'`
}

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

// Convert a column name to a valid XML tag (replace non-alphanumeric with underscores)
function xmlTagName(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9_\-\.]/g, '_')
  // XML tags cannot start with a digit
  return /^\d/.test(clean) ? `_${clean}` : clean
}
