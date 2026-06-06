import chokidar, { FSWatcher } from 'chokidar'
import path from 'path'
import fs from 'fs'

export class WatcherService {
  private watchers = new Map<string, FSWatcher>()
  private onEventCallback: (event: string, path: string, rootDir: string) => void
  private onWarningCallback: (message: string) => void

  constructor(
    onEvent: (event: string, path: string, rootDir: string) => void,
    onWarning: (message: string) => void
  ) {
    this.onEventCallback = onEvent
    this.onWarningCallback = onWarning
  }

  public startWatch(dirPath: string) {
    if (this.watchers.has(dirPath)) {
      return
    }

    const watcher = chokidar.watch(dirPath, {
      ignored: [
        '**/node_modules/**',
        '**/.git/**',
        '**/dist/**',
        '**/out/**',
        /(^|[\/\\])\../ // ignore hidden files
      ],
      persistent: true,
      depth: 3,
      ignoreInitial: false
    })

    watcher
      .on('add', (filePath) => {
        this.onEventCallback('add', filePath, dirPath)
        this.checkFileCount(dirPath)
      })
      .on('change', (filePath) => {
        this.onEventCallback('change', filePath, dirPath)
      })
      .on('unlink', (filePath) => {
        this.onEventCallback('unlink', filePath, dirPath)
        this.checkFileCount(dirPath)
      })
      .on('error', (error) => {
        console.error(`Watcher error for path ${dirPath}:`, error)
      })

    this.watchers.set(dirPath, watcher)
  }

  public stopWatch(dirPath: string) {
    const watcher = this.watchers.get(dirPath)
    if (watcher) {
      watcher.close()
      this.watchers.delete(dirPath)
    }
  }

  public stopAll() {
    for (const [dirPath, watcher] of this.watchers.entries()) {
      watcher.close()
    }
    this.watchers.clear()
  }

  private checkFileCount(dirPath: string) {
    const watcher = this.watchers.get(dirPath)
    if (!watcher) return

    const watched = watcher.getWatched()
    let count = 0
    for (const dir of Object.keys(watched)) {
      count += watched[dir].length
    }

    if (count > 500) {
      this.onWarningCallback(`Warning: Watched file count in folder "${dirPath}" has exceeded 500 (${count} files). This may cause performance degradation.`)
    }
  }

  public getWatchedFiles(dirPath: string): string[] {
    const files: string[] = []
    const watcher = this.watchers.get(dirPath)
    if (!watcher) {
      return []
    }

    const watched = watcher.getWatched()
    for (const parentDir of Object.keys(watched)) {
      for (const item of watched[parentDir]) {
        const fullPath = path.join(parentDir, item)
        try {
          const stats = fs.statSync(fullPath)
          if (stats.isFile() && item.endsWith('.sql')) {
            files.push(fullPath)
          }
        } catch (e) {}
      }
    }
    return files
  }
}
