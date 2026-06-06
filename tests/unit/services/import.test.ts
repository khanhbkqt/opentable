import { describe, it, expect } from 'vitest'
import { parseCsvContent } from '../../../src/main/services/import'

describe('parseCsvContent', () => {
  it('parses simple CSV correctly', () => {
    const csv = 'id,name,age\n1,Alice,20\n2,Bob,25'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name', 'age'],
      ['1', 'Alice', '20'],
      ['2', 'Bob', '25']
    ])
  })

  it('handles carriage returns CRLF correctly', () => {
    const csv = 'id,name\r\n1,Alice\r\n2,Bob\r\n'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name'],
      ['1', 'Alice'],
      ['2', 'Bob']
    ])
  })

  it('handles quoted values with commas correctly', () => {
    const csv = 'id,name,description\n1,"Doe, John",Developer\n2,"Smith, Jane",Designer'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name', 'description'],
      ['1', 'Doe, John', 'Developer'],
      ['2', 'Smith, Jane', 'Designer']
    ])
  })

  it('handles quoted values with newlines correctly', () => {
    const csv = 'id,name,notes\n1,Alice,"Line 1\nLine 2"\n2,Bob,"Notes"'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name', 'notes'],
      ['1', 'Alice', 'Line 1\nLine 2'],
      ['2', 'Bob', 'Notes']
    ])
  })

  it('handles escaped quotes inside quotes correctly', () => {
    const csv = 'id,name\n1,"John ""Agent"" Doe"\n2,"Jane"'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name'],
      ['1', 'John "Agent" Doe'],
      ['2', 'Jane']
    ])
  })

  it('handles empty fields correctly', () => {
    const csv = 'id,name,email\n1,Alice,\n2,,bob@example.com'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name', 'email'],
      ['1', 'Alice', ''],
      ['2', '', 'bob@example.com']
    ])
  })

  it('skips empty/blank lines', () => {
    const csv = '\n\nid,name\n\n1,Alice\n   \n2,Bob\n\n'
    const result = parseCsvContent(csv)
    expect(result).toEqual([
      ['id', 'name'],
      ['1', 'Alice'],
      ['2', 'Bob']
    ])
  })
})
