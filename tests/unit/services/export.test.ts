import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import { exportTableData } from '../../../src/main/services/export'
import { dbExecuteQuery } from '../../../src/main/drivers'

vi.mock('../../../src/main/drivers', () => ({
  dbExecuteQuery: vi.fn()
}))

describe('exportTableData', () => {
  const destDir = path.join(__dirname, 'scratch')
  const csvPath = path.join(destDir, 'export_test.csv')
  const jsonPath = path.join(destDir, 'export_test.json')
  const sqlPath = path.join(destDir, 'export_test.sql')
  const xmlPath = path.join(destDir, 'export_test.xml')

  beforeEach(() => {
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true })
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
    for (const p of [csvPath, jsonPath, sqlPath, xmlPath]) {
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p)
        } catch (e) {}
      }
    }
  })

  it('exports CSV correctly with escaping', async () => {
    vi.mocked(dbExecuteQuery).mockResolvedValue({
      columns: [{ name: 'id', type: 'integer' }, { name: 'name', type: 'text' }],
      rows: [
        { id: 1, name: 'Alice, Wonder' },
        { id: 2, name: 'Bob "Builder"' }
      ]
    })

    const result = await exportTableData({
      connectionId: 'conn1',
      tableName: 'users',
      format: 'csv',
      destPath: csvPath
    })

    expect(result.success).toBe(true)
    expect(result.rowCount).toBe(2)

    const content = fs.readFileSync(csvPath, 'utf8')
    expect(content).toContain('id,name')
    expect(content).toContain('1,"Alice, Wonder"')
    expect(content).toContain('2,"Bob ""Builder"""')
  })

  it('exports JSON correctly', async () => {
    vi.mocked(dbExecuteQuery).mockResolvedValue({
      columns: [{ name: 'id', type: 'integer' }, { name: 'name', type: 'text' }],
      rows: [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' }
      ]
    })

    const result = await exportTableData({
      connectionId: 'conn1',
      tableName: 'users',
      format: 'json',
      destPath: jsonPath
    })

    expect(result.success).toBe(true)
    expect(result.rowCount).toBe(2)

    const content = fs.readFileSync(jsonPath, 'utf8')
    const parsed = JSON.parse(content)
    expect(parsed).toEqual([
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' }
    ])
  })

  it('exports SQL insert statements correctly with escape quotes', async () => {
    vi.mocked(dbExecuteQuery).mockResolvedValue({
      columns: [{ name: 'id', type: 'integer' }, { name: 'name', type: 'text' }],
      rows: [
        { id: 1, name: "Alice's Key" }
      ]
    })

    const result = await exportTableData({
      connectionId: 'conn1',
      tableName: 'users',
      format: 'sql',
      destPath: sqlPath
    })

    expect(result.success).toBe(true)
    expect(result.rowCount).toBe(1)

    const content = fs.readFileSync(sqlPath, 'utf8')
    expect(content).toContain('INSERT INTO "users" ("id", "name") VALUES (1, \'Alice\'\'s Key\');')
  })
})
