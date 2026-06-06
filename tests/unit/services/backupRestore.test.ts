import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'fs/promises'
import { spawn } from 'child_process'
import { runPgDump, cancelBackupRestore } from '../../../src/main/services/backupRestore'
import { dbGetConfig } from '../../../src/main/drivers'

vi.mock('child_process', () => ({
  spawn: vi.fn()
}))

vi.mock('../../../src/main/drivers', () => ({
  dbGetConfig: vi.fn()
}))

vi.mock('fs/promises', () => ({
  default: {
    stat: vi.fn(),
    unlink: vi.fn().mockResolvedValue(undefined)
  }
}))

describe('backupRestore service', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runs pg_dump with correct arguments and signals progress', async () => {
    vi.mocked(dbGetConfig).mockReturnValue({
      id: 'conn1',
      name: 'Test DB',
      type: 'PostgreSQL',
      host: 'my-host',
      port: 5432,
      database: 'my-db',
      user: 'my-user',
      password: 'my-password'
    })

    const mockProcess: any = {
      stderr: {
        on: vi.fn()
      },
      on: vi.fn((event, callback) => {
        if (event === 'close') {
          setTimeout(() => callback(0), 10)
        }
      }),
      kill: vi.fn()
    }
    vi.mocked(spawn).mockReturnValue(mockProcess)
    vi.mocked(fs.stat).mockResolvedValue({ size: 100 } as any)

    const progressLogs: any[] = []
    const onProgress = (p: any) => progressLogs.push(p)

    const promise = runPgDump(
      'task1',
      'conn1',
      'my-db',
      '/path/to/backup.sql',
      500,
      onProgress
    )

    await promise

    expect(spawn).toHaveBeenCalledWith(
      expect.stringContaining('pg_dump'),
      expect.arrayContaining([
        '--no-password',
        '-h', 'my-host',
        '-p', '5432',
        '-Fc',
        '-d', 'my-db',
        '-f', '/path/to/backup.sql',
        '-U', 'my-user'
      ]),
      expect.objectContaining({
        env: expect.objectContaining({ PGPASSWORD: 'my-password' })
      })
    )

    expect(progressLogs.some(p => p.status === 'finished')).toBe(true)
  })

  it('handles cancellation and deletes temporary backup file', async () => {
    vi.mocked(dbGetConfig).mockReturnValue({
      id: 'conn1',
      name: 'Test DB',
      type: 'PostgreSQL',
      host: 'my-host',
      user: 'my-user'
    })

    const mockProcess: any = {
      stderr: {
        on: vi.fn()
      },
      on: vi.fn(),
      kill: vi.fn()
    }
    vi.mocked(spawn).mockReturnValue(mockProcess)

    const progressLogs: any[] = []
    const onProgress = (p: any) => progressLogs.push(p)

    runPgDump(
      'task2',
      'conn1',
      'my-db',
      '/path/to/backup.sql',
      500,
      onProgress
    ).catch(() => {})

    cancelBackupRestore('task2')

    expect(mockProcess.kill).toHaveBeenCalledWith('SIGTERM')
    expect(fs.unlink).toHaveBeenCalledWith('/path/to/backup.sql')
  })
})
