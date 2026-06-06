import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { QueryHistoryService } from '../../../src/main/services/queryHistory'
import fs from 'fs'
import path from 'path'
import os from 'os'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal valid entry – callers may override individual fields. */
function makeEntry(overrides: Partial<{
  query: string
  connectionType: string
  connectionName: string
  executedAt: string
  durationMs: number
  rowCount: number
  error: string
}> = {}) {
  return {
    query: 'SELECT 1',
    connectionType: 'postgres',
    connectionName: 'test-conn',
    executedAt: new Date().toISOString(),
    durationMs: 10,
    rowCount: 1,
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('QueryHistoryService', () => {
  let tmpDir: string
  let svc: QueryHistoryService

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-test-'))
    svc = new QueryHistoryService(tmpDir)
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  // -------------------------------------------------------------------------
  // Initial state
  // -------------------------------------------------------------------------

  it('starts with an empty history', () => {
    expect(svc.getRecent(10)).toEqual([])
  })

  // -------------------------------------------------------------------------
  // save() + getRecent()
  // -------------------------------------------------------------------------

  it('saves an entry and assigns a numeric id', () => {
    svc.save(makeEntry({ query: 'SELECT 1' }))
    const entries = svc.getRecent(10)
    expect(entries).toHaveLength(1)
    expect(entries[0].query).toBe('SELECT 1')
    expect(entries[0].id).toBeTypeOf('number')
  })

  it('increments id for successive saves', () => {
    svc.save(makeEntry({ query: 'A' }))
    svc.save(makeEntry({ query: 'B' }))
    const [first, second] = svc.getRecent(10)
    // getRecent returns newest first
    expect(first.id).toBeGreaterThan(second.id)
  })

  it('stores all fields faithfully', () => {
    const entry = makeEntry({
      query: 'SELECT * FROM users',
      connectionType: 'mysql',
      connectionName: 'prod',
      durationMs: 42,
      rowCount: 99,
      error: 'timeout',
    })
    svc.save(entry)
    const [saved] = svc.getRecent(1)
    expect(saved.connectionType).toBe('mysql')
    expect(saved.connectionName).toBe('prod')
    expect(saved.durationMs).toBe(42)
    expect(saved.rowCount).toBe(99)
    expect(saved.error).toBe('timeout')
  })

  // -------------------------------------------------------------------------
  // Ordering — newest first
  // -------------------------------------------------------------------------

  it('returns entries in reverse-chronological order (newest first)', () => {
    svc.save(makeEntry({ query: 'SELECT 1' }))
    svc.save(makeEntry({ query: 'SELECT 2' }))
    svc.save(makeEntry({ query: 'SELECT 3' }))
    const entries = svc.getRecent(10)
    expect(entries[0].query).toBe('SELECT 3')
    expect(entries[1].query).toBe('SELECT 2')
    expect(entries[2].query).toBe('SELECT 1')
  })

  it('respects the limit argument of getRecent', () => {
    for (let i = 0; i < 5; i++) {
      svc.save(makeEntry({ query: `SELECT ${i}` }))
    }
    expect(svc.getRecent(3)).toHaveLength(3)
    expect(svc.getRecent(100)).toHaveLength(5)
  })

  // -------------------------------------------------------------------------
  // search()
  // -------------------------------------------------------------------------

  it('search() filters by query substring (case-insensitive)', () => {
    svc.save(makeEntry({ query: 'SELECT * FROM users' }))
    svc.save(makeEntry({ query: 'DELETE FROM orders' }))
    const results = svc.search('USERS', 10)
    expect(results).toHaveLength(1)
    expect(results[0].query).toContain('users')
  })

  it('search() filters by connectionName substring', () => {
    svc.save(makeEntry({ connectionName: 'prod-db', query: 'SELECT 1' }))
    svc.save(makeEntry({ connectionName: 'staging-db', query: 'SELECT 2' }))
    const results = svc.search('prod', 10)
    expect(results).toHaveLength(1)
    expect(results[0].connectionName).toBe('prod-db')
  })

  it('search() with empty string returns recent entries', () => {
    svc.save(makeEntry({ query: 'SELECT 1' }))
    svc.save(makeEntry({ query: 'SELECT 2' }))
    const results = svc.search('', 10)
    expect(results).toHaveLength(2)
  })

  it('search() returns empty array when nothing matches', () => {
    svc.save(makeEntry({ query: 'SELECT 1' }))
    expect(svc.search('no-match-xyz', 10)).toEqual([])
  })

  it('search() respects the limit parameter', () => {
    for (let i = 0; i < 10; i++) {
      svc.save(makeEntry({ query: `SELECT ${i} FROM users` }))
    }
    expect(svc.search('users', 4)).toHaveLength(4)
  })

  // -------------------------------------------------------------------------
  // delete()
  // -------------------------------------------------------------------------

  it('delete() removes the entry with the given id', () => {
    svc.save(makeEntry({ query: 'A' }))
    svc.save(makeEntry({ query: 'B' }))
    const before = svc.getRecent(10)
    const idToDelete = before.find(e => e.query === 'A')!.id
    svc.delete(idToDelete)
    const after = svc.getRecent(10)
    expect(after).toHaveLength(1)
    expect(after[0].query).toBe('B')
  })

  it('delete() is a no-op for an unknown id', () => {
    svc.save(makeEntry())
    svc.delete(99999)
    expect(svc.getRecent(10)).toHaveLength(1)
  })

  // -------------------------------------------------------------------------
  // clear()
  // -------------------------------------------------------------------------

  it('clear() empties all history', () => {
    svc.save(makeEntry({ query: 'Q1' }))
    svc.save(makeEntry({ query: 'Q2' }))
    svc.clear()
    expect(svc.getRecent(10)).toHaveLength(0)
  })

  it('clear() resets nextId so new entries get id 1', () => {
    svc.save(makeEntry())
    svc.clear()
    svc.save(makeEntry({ query: 'After clear' }))
    const [entry] = svc.getRecent(1)
    expect(entry.id).toBe(1)
  })

  // -------------------------------------------------------------------------
  // Persistence across instances
  // -------------------------------------------------------------------------

  it('data survives across service instances (persists to disk)', () => {
    svc.save(makeEntry({ query: 'PERSISTED' }))
    const svc2 = new QueryHistoryService(tmpDir)
    const entries = svc2.getRecent(10)
    expect(entries).toHaveLength(1)
    expect(entries[0].query).toBe('PERSISTED')
  })

  it('new instance increments id from the max persisted id', () => {
    svc.save(makeEntry({ query: 'A' }))
    svc.save(makeEntry({ query: 'B' }))
    const maxId = Math.max(...svc.getRecent(10).map(e => e.id))
    const svc2 = new QueryHistoryService(tmpDir)
    svc2.save(makeEntry({ query: 'C' }))
    const [newest] = svc2.getRecent(1)
    expect(newest.id).toBe(maxId + 1)
  })

  it('handles corrupted JSON gracefully (starts fresh)', () => {
    const filePath = path.join(tmpDir, 'query_history.json')
    fs.writeFileSync(filePath, '{INVALID JSON')
    const svc2 = new QueryHistoryService(tmpDir)
    expect(svc2.getRecent(10)).toEqual([])
  })

  // -------------------------------------------------------------------------
  // Capacity cap (1000 entries, FIFO)
  // -------------------------------------------------------------------------

  it('caps stored entries at 1000 (FIFO – oldest dropped)', () => {
    for (let i = 0; i < 1005; i++) {
      svc.save(makeEntry({ query: `SELECT ${i}` }))
    }
    const all = svc.getRecent(2000)
    expect(all).toHaveLength(1000)
    // Newest 1000 should be SELECT 5..SELECT 1004 (i = 5..1004)
    expect(all[0].query).toBe('SELECT 1004')
    expect(all[999].query).toBe('SELECT 5')
  })

  // -------------------------------------------------------------------------
  // Query size guard (100 KB cap inside save)
  // -------------------------------------------------------------------------

  it('truncates queries longer than 100 KB', () => {
    const big = 'X'.repeat(150 * 1024) // 150 KB
    svc.save(makeEntry({ query: big }))
    const [entry] = svc.getRecent(1)
    expect(entry.query.length).toBeLessThan(big.length)
    expect(entry.query.length).toBeLessThanOrEqual(100 * 1024)
  })
})
