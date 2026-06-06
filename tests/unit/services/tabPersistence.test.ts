import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { TabPersistenceService, PersistedTab } from '../../../src/main/services/tabPersistence'
import fs from 'fs'
import path from 'path'
import os from 'os'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeTab(overrides: Partial<PersistedTab> = {}): PersistedTab {
  return {
    id: 'tab-1',
    name: 'Tab 1',
    query: 'SELECT 1',
    selectedTable: 'users',
    connectionId: 'conn-1',
    database: 'mydb',
    subTab: 'data',
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('TabPersistenceService', () => {
  let tmpDir: string
  let svc: TabPersistenceService

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tab-test-'))
    svc = new TabPersistenceService(tmpDir)
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  // -------------------------------------------------------------------------
  // loadTabs() — initial / missing file
  // -------------------------------------------------------------------------

  it('returns empty array when no file exists', () => {
    expect(svc.loadTabs()).toEqual([])
  })

  // -------------------------------------------------------------------------
  // saveTabs() + loadTabs() — round-trip
  // -------------------------------------------------------------------------

  it('saves and reloads a single tab faithfully', () => {
    const tab = makeTab()
    svc.saveTabs([tab])
    const [loaded] = svc.loadTabs()
    expect(loaded.id).toBe('tab-1')
    expect(loaded.name).toBe('Tab 1')
    expect(loaded.query).toBe('SELECT 1')
    expect(loaded.selectedTable).toBe('users')
    expect(loaded.connectionId).toBe('conn-1')
    expect(loaded.database).toBe('mydb')
    expect(loaded.subTab).toBe('data')
  })

  it('saves and reloads multiple tabs in order', () => {
    const tabs = [
      makeTab({ id: 't1', name: 'First' }),
      makeTab({ id: 't2', name: 'Second' }),
      makeTab({ id: 't3', name: 'Third' }),
    ]
    svc.saveTabs(tabs)
    const loaded = svc.loadTabs()
    expect(loaded).toHaveLength(3)
    expect(loaded.map(t => t.id)).toEqual(['t1', 't2', 't3'])
  })

  it('overwrites previous save when called again', () => {
    svc.saveTabs([makeTab({ id: 'old', name: 'Old' })])
    svc.saveTabs([makeTab({ id: 'new', name: 'New' })])
    const loaded = svc.loadTabs()
    expect(loaded).toHaveLength(1)
    expect(loaded[0].id).toBe('new')
  })

  it('saves an empty array and reloads as empty array', () => {
    svc.saveTabs([])
    expect(svc.loadTabs()).toEqual([])
  })

  it('handles null selectedTable', () => {
    svc.saveTabs([makeTab({ selectedTable: null })])
    const [loaded] = svc.loadTabs()
    expect(loaded.selectedTable).toBeNull()
  })

  it('preserves optional fields when omitted', () => {
    const tab: PersistedTab = { id: 'x', name: 'X', query: '', selectedTable: null }
    svc.saveTabs([tab])
    const [loaded] = svc.loadTabs()
    expect(loaded.connectionId).toBeUndefined()
    expect(loaded.database).toBeUndefined()
    expect(loaded.subTab).toBeUndefined()
  })

  // -------------------------------------------------------------------------
  // Query truncation (> 512 KB)
  // -------------------------------------------------------------------------

  it('truncates query that exceeds 512 KB in byte length', () => {
    // 600 KB of ASCII text = 600 KB bytes
    const longQuery = 'X'.repeat(600 * 1024)
    svc.saveTabs([makeTab({ query: longQuery })])
    const [loaded] = svc.loadTabs()
    expect(loaded.query.length).toBeLessThan(longQuery.length)
    expect(loaded.query).toContain('[truncated')
  })

  it('does not truncate a query exactly at the 512 KB boundary', () => {
    const exactQuery = 'A'.repeat(512 * 1024)
    svc.saveTabs([makeTab({ query: exactQuery })])
    const [loaded] = svc.loadTabs()
    // No truncation marker — the query is stored as-is
    expect(loaded.query).not.toContain('[truncated')
    expect(loaded.query.length).toBe(512 * 1024)
  })

  it('only truncates the oversized tab, leaving normal tabs intact', () => {
    const normal = makeTab({ id: 'n', query: 'SELECT 1' })
    const big = makeTab({ id: 'b', query: 'Y'.repeat(600 * 1024) })
    svc.saveTabs([normal, big])
    const loaded = svc.loadTabs()
    expect(loaded.find(t => t.id === 'n')!.query).toBe('SELECT 1')
    expect(loaded.find(t => t.id === 'b')!.query).toContain('[truncated')
  })

  // -------------------------------------------------------------------------
  // clear()
  // -------------------------------------------------------------------------

  it('clear() removes the persisted file so loadTabs returns []', () => {
    svc.saveTabs([makeTab()])
    svc.clear()
    expect(svc.loadTabs()).toEqual([])
  })

  it('clear() on a missing file does not throw', () => {
    expect(() => svc.clear()).not.toThrow()
  })

  // -------------------------------------------------------------------------
  // Error resilience
  // -------------------------------------------------------------------------

  it('returns empty array when file contains invalid JSON', () => {
    const filePath = path.join(tmpDir, 'tabs.json')
    fs.writeFileSync(filePath, '{INVALID JSON')
    expect(svc.loadTabs()).toEqual([])
  })

  it('returns empty array when file contains a JSON object (not array)', () => {
    const filePath = path.join(tmpDir, 'tabs.json')
    fs.writeFileSync(filePath, JSON.stringify({ id: 'oops' }))
    expect(svc.loadTabs()).toEqual([])
  })

  // -------------------------------------------------------------------------
  // Persistence across instances
  // -------------------------------------------------------------------------

  it('a second service instance reads the same data', () => {
    svc.saveTabs([makeTab({ id: 'persist-me', name: 'Persistent' })])
    const svc2 = new TabPersistenceService(tmpDir)
    const [loaded] = svc2.loadTabs()
    expect(loaded.id).toBe('persist-me')
  })
})
