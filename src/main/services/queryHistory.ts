import fs from 'fs'
import path from 'path'

export interface QueryHistoryEntry {
  id: number
  query: string
  connectionType: string
  connectionName: string
  executedAt: string
  durationMs: number
  rowCount: number
  error?: string
}

const MAX_ENTRIES = 1000
const MAX_QUERY_SIZE = 100 * 1024 // 100 KB

export class QueryHistoryService {
  private filePath: string
  private data: QueryHistoryEntry[] = []
  private nextId: number = 1

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'query_history.json')
    this.load()
  }

  private load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'))
        if (Array.isArray(parsed)) {
          this.data = parsed
          const maxId = this.data.reduce((m, e) => (e.id > m ? e.id : m), 0)
          this.nextId = maxId + 1
        }
      }
    } catch {
      this.data = []
      this.nextId = 1
    }
  }

  private persist(): void {
    try {
      fs.writeFileSync(
        this.filePath,
        JSON.stringify(this.data.slice(0, MAX_ENTRIES), null, 2),
        'utf-8'
      )
    } catch {
      // Persist failures are non-fatal — history is best-effort
    }
  }

  save(entry: Omit<QueryHistoryEntry, 'id'>): void {
    const safeQuery =
      entry.query.length > MAX_QUERY_SIZE
        ? entry.query.slice(0, MAX_QUERY_SIZE)
        : entry.query

    const newEntry: QueryHistoryEntry = {
      ...entry,
      query: safeQuery,
      id: this.nextId++,
    }

    this.data.unshift(newEntry)

    if (this.data.length > MAX_ENTRIES) {
      this.data = this.data.slice(0, MAX_ENTRIES)
    }

    this.persist()
  }

  search(searchQuery: string, limit = 50): QueryHistoryEntry[] {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return this.getRecent(limit)

    return this.data
      .filter(
        (e) =>
          e.query.toLowerCase().includes(q) ||
          e.connectionName.toLowerCase().includes(q)
      )
      .slice(0, limit)
  }

  getRecent(limit = 50): QueryHistoryEntry[] {
    return this.data.slice(0, limit)
  }

  delete(id: number): void {
    this.data = this.data.filter((e) => e.id !== id)
    this.persist()
  }

  clear(): void {
    this.data = []
    this.nextId = 1
    this.persist()
  }
}
