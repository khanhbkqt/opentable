import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { FavoritesService, FavoritesMap } from '../../../src/main/services/favorites'
import fs from 'fs'
import path from 'path'
import os from 'os'

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('FavoritesService', () => {
  let tmpDir: string
  let svc: FavoritesService

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fav-test-'))
    svc = new FavoritesService(tmpDir)
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  // -------------------------------------------------------------------------
  // getFavorites() — initial / missing file
  // -------------------------------------------------------------------------

  it('returns an empty record when no favorites file exists', () => {
    expect(svc.getFavorites()).toEqual({})
  })

  // -------------------------------------------------------------------------
  // saveFavorites() + getFavorites() — round-trip
  // -------------------------------------------------------------------------

  it('saves and retrieves a favorites map faithfully', () => {
    const map: FavoritesMap = { conn1: ['users', 'orders'], conn2: ['products'] }
    svc.saveFavorites(map)
    expect(svc.getFavorites()).toEqual(map)
  })

  it('overwrites with an empty map when saveFavorites is called with {}', () => {
    svc.saveFavorites({ conn1: ['users'] })
    svc.saveFavorites({})
    expect(svc.getFavorites()).toEqual({})
  })

  // -------------------------------------------------------------------------
  // toggleFavorite() — add behavior
  // -------------------------------------------------------------------------

  it('adds a table to favorites for a new connectionId', () => {
    const result = svc.toggleFavorite('conn1', 'users')
    expect(result['conn1']).toContain('users')
  })

  it('adds a second table to an existing connectionId', () => {
    svc.toggleFavorite('conn1', 'users')
    const result = svc.toggleFavorite('conn1', 'orders')
    expect(result['conn1']).toContain('users')
    expect(result['conn1']).toContain('orders')
  })

  it('returns the full updated favorites map from toggleFavorite', () => {
    svc.saveFavorites({ conn2: ['existing'] })
    const result = svc.toggleFavorite('conn1', 'new_table')
    expect(result['conn2']).toContain('existing')
    expect(result['conn1']).toContain('new_table')
  })

  // -------------------------------------------------------------------------
  // toggleFavorite() — remove behavior (second call on same table)
  // -------------------------------------------------------------------------

  it('removes a table from favorites when toggled a second time', () => {
    svc.toggleFavorite('conn1', 'users')
    const result = svc.toggleFavorite('conn1', 'users')
    expect(result['conn1']).not.toContain('users')
  })

  it('leaves an empty array for the connectionId after removing its only table', () => {
    svc.toggleFavorite('conn1', 'users')
    const result = svc.toggleFavorite('conn1', 'users')
    expect(result['conn1']).toEqual([])
  })

  it('only removes the targeted table, not others', () => {
    svc.toggleFavorite('conn1', 'users')
    svc.toggleFavorite('conn1', 'orders')
    const result = svc.toggleFavorite('conn1', 'users')
    expect(result['conn1']).not.toContain('users')
    expect(result['conn1']).toContain('orders')
  })

  // -------------------------------------------------------------------------
  // toggleFavorite() — persistence
  // -------------------------------------------------------------------------

  it('persists after toggleFavorite (getFavorites reflects the change)', () => {
    svc.toggleFavorite('conn1', 'users')
    // Re-read from disk state via getFavorites
    const loaded = svc.getFavorites()
    expect(loaded['conn1']).toContain('users')
  })

  it('toggle-add is reflected by a second service instance', () => {
    svc.toggleFavorite('conn1', 'users')
    const svc2 = new FavoritesService(tmpDir)
    expect(svc2.getFavorites()['conn1']).toContain('users')
  })

  it('toggle-remove is reflected by a second service instance', () => {
    svc.toggleFavorite('conn1', 'users')
    svc.toggleFavorite('conn1', 'users') // removes it
    const svc2 = new FavoritesService(tmpDir)
    expect(svc2.getFavorites()['conn1']).toEqual([])
  })

  // -------------------------------------------------------------------------
  // Multiple connections are isolated
  // -------------------------------------------------------------------------

  it('toggling a table on conn1 does not affect conn2', () => {
    svc.saveFavorites({ conn2: ['products'] })
    svc.toggleFavorite('conn1', 'users')
    const fav = svc.getFavorites()
    expect(fav['conn2']).toContain('products')
    expect(fav['conn1']).toContain('users')
  })

  // -------------------------------------------------------------------------
  // Error resilience
  // -------------------------------------------------------------------------

  it('getFavorites returns {} for corrupted JSON', () => {
    const filePath = path.join(tmpDir, 'favorites.json')
    fs.writeFileSync(filePath, '{INVALID JSON')
    expect(svc.getFavorites()).toEqual({})
  })

  it('toggleFavorite succeeds even after file corruption (starts fresh)', () => {
    const filePath = path.join(tmpDir, 'favorites.json')
    fs.writeFileSync(filePath, '{INVALID JSON')
    // Should not throw
    const result = svc.toggleFavorite('conn1', 'users')
    expect(result['conn1']).toContain('users')
  })
})
