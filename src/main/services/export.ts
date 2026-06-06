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
  const writeStream = fs.createWriteStream(destPath, { encoding: 'utf-8' })

  let writeError: any = null
  writeStream.on('error', (err) => {
    writeError = err
  })

  let columns: { name: string; type: string }[] = []
  let rowCount = 0
  let offset = 0
  const batchSize = 1000
  let isFirstBatch = true

  try {
    if (format === 'json') {
      writeStream.write('[\n')
    } else if (format === 'xml') {
      writeStream.write(`<?xml version="1.0" encoding="UTF-8"?>\n<table name="${xmlEscape(tableName)}">\n`)
    } else if (format === 'sql') {
      writeStream.write(`-- Export of ${tableName}\n-- Generated: ${new Date().toISOString()}\n\n`)
    }

    while (true) {
      if (writeError) throw writeError

      const whereClause = filterSql ? `WHERE ${filterSql}` : ''
      const safeName = tableName.replace(/"/g, '""')
      const sql = `SELECT * FROM "${safeName}" ${whereClause} LIMIT ${batchSize} OFFSET ${offset}`
      const result = await dbExecuteQuery(connectionId, sql)
      
      if (columns.length === 0) {
        columns = result.columns
        if (format === 'csv') {
          const header = columns.map(c => csvEscape(c.name)).join(',')
          writeStream.write(header + '\n')
        }
      }

      const rows = result.rows
      if (format === 'csv') {
        const csvLines = rows.map(row =>
          columns.map(c => csvEscape(String(row[c.name] ?? ''))).join(',')
        ).join('\n')
        if (csvLines.length > 0) {
          writeStream.write(csvLines + '\n')
        }
      } else if (format === 'json') {
        const jsonLines = rows.map((row, idx) => {
          const comma = (isFirstBatch && idx === 0) ? '' : ',\n'
          return comma + '  ' + JSON.stringify(row)
        }).join('')
        writeStream.write(jsonLines)
      } else if (format === 'sql') {
        const colNames = columns.map(c => `"${c.name.replace(/"/g, '""')}"`).join(', ')
        const sqlLines = rows.map(row => {
          const vals = columns.map(c => sqlEscapeValue(row[c.name])).join(', ')
          return `INSERT INTO "${tableName.replace(/"/g, '""')}" (${colNames}) VALUES (${vals});`
        }).join('\n')
        if (sqlLines.length > 0) {
          writeStream.write(sqlLines + '\n')
        }
      } else if (format === 'xml') {
        const xmlLines = rows.map(row => {
          const fields = columns
            .map(c => `    <${xmlTagName(c.name)}>${xmlEscape(String(row[c.name] ?? ''))}</${xmlTagName(c.name)}>`)
            .join('\n')
          return `  <row>\n${fields}\n  </row>`
        }).join('\n')
        if (xmlLines.length > 0) {
          writeStream.write(xmlLines + '\n')
        }
      }

      rowCount += rows.length
      if (rows.length < batchSize) break
      offset += batchSize
      isFirstBatch = false
    }

    if (format === 'json') {
      writeStream.write('\n]\n')
    } else if (format === 'xml') {
      writeStream.write('</table>')
    }

    await new Promise<void>((resolve, reject) => {
      writeStream.end(() => {
        if (writeError) reject(writeError)
        else resolve()
      })
    })

    return { success: true, rowCount, filePath: destPath }

  } catch (err: any) {
    writeStream.destroy()
    try {
      if (fs.existsSync(destPath)) {
        fs.unlinkSync(destPath)
      }
    } catch (e) {}
    return { success: false, rowCount: 0, filePath: destPath, error: err.message || String(err) }
  }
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
