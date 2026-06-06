import React, { useEffect, useState } from 'react'
import { X, AlertCircle, CheckCircle2, Loader2, HardDrive } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'

interface BackupProgressModalProps {
  taskId: string
  kind: 'backup' | 'restore'
  database: string
  onClose: () => void
}

export function BackupProgressModal({ taskId, kind, database, onClose }: BackupProgressModalProps) {
  const { theme } = useUIStore()
  const isDark = theme === 'dark'

  const [progress, setProgress] = useState(0)
  const [bytes, setBytes] = useState(0)
  const [status, setStatus] = useState<'Running' | 'Completed' | 'Failed' | 'Cancelled'>('Running')
  const [errorLog, setErrorLog] = useState('')

  useEffect(() => {
    let active = true

    const removeListener = window.db[kind === 'backup' ? 'onBackupProgress' : 'onRestoreProgress'](
      taskId,
      (data: any) => {
        if (!active) return

        setBytes(data.bytesProcessed)
        if (data.totalBytesEstimate) {
          setProgress(Math.min(100, Math.round((data.bytesProcessed / data.totalBytesEstimate) * 100)))
        }

        if (data.status === 'finished') {
          setStatus('Completed')
          setProgress(100)
        } else if (data.status === 'failed') {
          setStatus('Failed')
          setErrorLog(data.error || 'Unknown execution error')
        } else if (data.status === 'cancelled') {
          setStatus('Cancelled')
        }
      }
    )

    return () => {
      active = false
      removeListener()
    }
  }, [taskId, kind])

  const handleCancel = async () => {
    try {
      await window.db.cancelBackupRestore(taskId)
      setStatus('Cancelled')
    } catch (err) {
      console.error('Failed to cancel backup/restore task:', err)
    }
  }

  return (
    <div 
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      data-testid="backup-progress-modal"
    >
      <div 
        className={`w-[26rem] rounded-2xl flex flex-col overflow-hidden shadow-2xl transition-colors duration-200 border ${
          isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-800'
        }`}
      >
        {/* Header */}
        <div className={`p-4 border-b flex items-center justify-between ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <h3 className="text-sm font-bold uppercase tracking-wider font-outfit flex items-center gap-1.5">
            <HardDrive className="h-4 w-4 text-blue-500" />
            <span>Database {kind === 'backup' ? 'Backup' : 'Restore'}</span>
          </h3>
          {status !== 'Running' && (
            <button 
              onClick={onClose}
              className={`p-1 rounded-lg transition ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-550'}`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between text-zinc-500 font-mono">
            <span>Database:</span>
            <span className="font-semibold text-zinc-300" data-testid="backup-db-name">{database}</span>
          </div>

          <div className="flex items-center justify-between text-zinc-500 font-mono">
            <span>Processed:</span>
            <span className="font-semibold text-zinc-300">{(bytes / 1024 / 1024).toFixed(2)} MB</span>
          </div>

          {/* Progress / Status display */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-[11px] font-mono text-zinc-400">
              <span className="flex items-center gap-1">
                {status === 'Running' && <Loader2 className="h-3 w-3 animate-spin text-blue-500" />}
                {status === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />}
                {status === 'Failed' && <AlertCircle className="h-3.5 w-3.5 text-rose-500" />}
                <span data-testid="backup-status">{status}</span>
              </span>
              {kind === 'backup' && <span>{progress}%</span>}
            </div>

            {kind === 'backup' && (
              <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
                <div 
                  className="h-full bg-blue-600 rounded-full transition-all duration-200"
                  style={{ width: `${progress}%` }}
                  data-testid="backup-progress-bar"
                ></div>
              </div>
            )}
          </div>

          {status === 'Failed' && errorLog && (
            <div className="space-y-1">
              <span className="text-zinc-500 font-semibold">Error Log:</span>
              <textarea 
                readOnly 
                value={errorLog} 
                className={`w-full h-24 font-mono text-[10px] p-2 rounded-lg border focus:outline-none resize-none ${
                  isDark ? 'bg-zinc-950 border-zinc-800 text-rose-400' : 'bg-zinc-50 border-zinc-200 text-rose-600'
                }`} 
                data-testid="backup-error-console"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`p-4 border-t flex justify-end space-x-3 ${isDark ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-zinc-50'}`}>
          {status === 'Running' ? (
            <button 
              onClick={handleCancel}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold text-xs transition shadow"
              data-testid="backup-cancel-btn"
            >
              Cancel
            </button>
          ) : (
            <button 
              onClick={onClose}
              className={`px-4 py-2 rounded-lg font-semibold text-xs transition border ${
                isDark 
                  ? 'bg-zinc-800 hover:bg-zinc-750 border-zinc-700 text-white' 
                  : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700'
              }`}
              data-testid="backup-dismiss-btn"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
