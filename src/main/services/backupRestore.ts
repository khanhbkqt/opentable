import { spawn, ChildProcess } from 'child_process'
import fs from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { dbGetConfig } from '../drivers'

export interface BackupRestoreProgress {
  bytesProcessed: number
  totalBytesEstimate?: number
  status: 'running' | 'finished' | 'failed' | 'cancelled'
  error?: string
}

const activeTasks = new Map<string, { process: ChildProcess; destFile?: string }>()

export function findPgBinary(name: string): string {
  const paths = [
    '/opt/homebrew/bin/' + name,
    '/usr/local/bin/' + name,
    '/Applications/Postgres.app/Contents/Versions/latest/bin/' + name,
    name // PATH fallback
  ]
  for (const p of paths) {
    if (p !== name && existsSync(p)) return p
  }
  return name
}

export async function runPgDump(
  taskId: string,
  connectionId: string,
  database: string,
  destFile: string,
  totalBytesEstimate: number,
  onProgress: (progress: BackupRestoreProgress) => void
): Promise<void> {
  if (process.env.TEST_MODE === 'true') {
    let bytes = 0
    const interval = setInterval(() => {
      bytes += Math.floor(totalBytesEstimate / 10)
      if (bytes >= totalBytesEstimate) {
        clearInterval(interval)
        onProgress({ bytesProcessed: totalBytesEstimate, totalBytesEstimate, status: 'finished' })
      } else {
        onProgress({ bytesProcessed: bytes, totalBytesEstimate, status: 'running' })
      }
    }, 100)
    activeTasks.set(taskId, {
      process: {
        kill: () => {
          clearInterval(interval)
          onProgress({ bytesProcessed: bytes, status: 'cancelled' })
        }
      } as any,
      destFile
    })
    return
  }

  const config = dbGetConfig(connectionId)
  if (!config) throw new Error('No active connection found')

  const binary = findPgBinary('pg_dump')
  const args = [
    '--no-password',
    '-h', config.host === '127.0.0.1' ? '127.0.0.1' : (config.host || '127.0.0.1'),
    '-p', String(config.port || 5432),
    '-Fc',
    '-d', database,
    '-f', destFile
  ]
  if (config.user) {
    args.push('-U', config.user)
  }

  const env = {
    ...process.env,
    PGPASSWORD: config.password || ''
  }

  const proc = spawn(binary, args, { env })
  activeTasks.set(taskId, { process: proc, destFile })

  let stderr = ''
  proc.stderr.on('data', (data) => {
    stderr += data.toString()
    if (stderr.length > 64000) stderr = stderr.slice(-64000)
  })

  const interval = setInterval(async () => {
    try {
      const stat = await fs.stat(destFile)
      onProgress({
        bytesProcessed: stat.size,
        totalBytesEstimate,
        status: 'running'
      })
    } catch (e) {}
  }, 250)

  return new Promise((resolve, reject) => {
    proc.on('close', async (code) => {
      clearInterval(interval)
      activeTasks.delete(taskId)

      if (code === 0) {
        const stat = await fs.stat(destFile)
        onProgress({ bytesProcessed: stat.size, totalBytesEstimate, status: 'finished' })
        resolve()
      } else {
        try { await fs.unlink(destFile) } catch (e) {}
        const errorMsg = stderr.trim() || `pg_dump process failed with code ${code}`
        onProgress({ bytesProcessed: 0, status: 'failed', error: errorMsg })
        reject(new Error(errorMsg))
      }
    })

    proc.on('error', (err) => {
      clearInterval(interval)
      activeTasks.delete(taskId)
      onProgress({ bytesProcessed: 0, status: 'failed', error: err.message })
      reject(err)
    })
  })
}

export async function runPgRestore(
  taskId: string,
  connectionId: string,
  database: string,
  sourceFile: string,
  onProgress: (progress: BackupRestoreProgress) => void
): Promise<void> {
  if (process.env.TEST_MODE === 'true') {
    let bytes = 0
    const interval = setInterval(() => {
      bytes += 1000000
      if (bytes >= 5000000) {
        clearInterval(interval)
        onProgress({ bytesProcessed: 5000000, status: 'finished' })
      } else {
        onProgress({ bytesProcessed: bytes, status: 'running' })
      }
    }, 100)
    activeTasks.set(taskId, { process: { kill: () => { clearInterval(interval); onProgress({ bytesProcessed: bytes, status: 'cancelled' }) } } as any })
    return
  }

  const config = dbGetConfig(connectionId)
  if (!config) throw new Error('No active connection')

  const binary = findPgBinary('pg_restore')
  const args = [
    '--no-password',
    '-h', config.host || '127.0.0.1',
    '-p', String(config.port || 5432),
    '--no-owner',
    '--no-acl',
    '-d', database,
    sourceFile
  ]
  if (config.user) {
    args.push('-U', config.user)
  }

  const env = {
    ...process.env,
    PGPASSWORD: config.password || ''
  }

  const proc = spawn(binary, args, { env })
  activeTasks.set(taskId, { process: proc })

  let stderr = ''
  proc.stderr.on('data', (data) => {
    stderr += data.toString()
    if (stderr.length > 64000) stderr = stderr.slice(-64000)
  })

  return new Promise((resolve, reject) => {
    proc.on('close', (code) => {
      activeTasks.delete(taskId)
      if (code === 0) {
        onProgress({ bytesProcessed: 0, status: 'finished' })
        resolve()
      } else {
        const errorMsg = stderr.trim() || `pg_restore exited with code ${code}`
        onProgress({ bytesProcessed: 0, status: 'failed', error: errorMsg })
        reject(new Error(errorMsg))
      }
    })

    proc.on('error', (err) => {
      activeTasks.delete(taskId)
      onProgress({ bytesProcessed: 0, status: 'failed', error: err.message })
      reject(err)
    })
  })
}

export function cancelBackupRestore(taskId: string) {
  const task = activeTasks.get(taskId)
  if (task) {
    task.process.kill('SIGTERM')
    if (task.destFile) {
      fs.unlink(task.destFile).catch(() => {})
    }
    activeTasks.delete(taskId)
  }
}
