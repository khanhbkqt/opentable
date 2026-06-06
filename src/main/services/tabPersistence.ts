import fs from 'fs'
import path from 'path'

export interface PersistedTab {
  id: string
  name: string
  query: string      // max 500KB
  selectedTable: string | null
  type?: 'query' | 'table' | 'er' | 'dashboard' | 'queryplan'
  connectionId?: string
  database?: string
  subTab?: 'data' | 'structure' | 'queryplan'
}

const MAX_QUERY_SIZE = 512 * 1024 // 500KB

export class TabPersistenceService {
  private filePath: string

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'tabs.json')
  }

  saveTabs(tabs: PersistedTab[]): void {
    const safeTabs = tabs.map(t => ({
      ...t,
      query: Buffer.byteLength(t.query, 'utf8') > MAX_QUERY_SIZE
        ? t.query.slice(0, MAX_QUERY_SIZE) + '\n-- [truncated: query too large]'
        : t.query,
    }))
    fs.writeFileSync(this.filePath, JSON.stringify(safeTabs, null, 2), 'utf-8')
  }

  loadTabs(): PersistedTab[] {
    try {
      if (!fs.existsSync(this.filePath)) return []
      const data = fs.readFileSync(this.filePath, 'utf-8')
      const parsed = JSON.parse(data)
      if (!Array.isArray(parsed)) return []
      return parsed
    } catch {
      return []
    }
  }

  clear(): void {
    try { fs.unlinkSync(this.filePath) } catch { /* ignore */ }
  }
}
