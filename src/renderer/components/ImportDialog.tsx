import React, { useState } from 'react'
import { X, Upload, FileText } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'

interface ImportDialogProps {
  isOpen: boolean
  onClose: () => void
  connectionId: string
  tableName: string
  onSuccess?: () => void
}

export const ImportDialog: React.FC<ImportDialogProps> = ({
  isOpen,
  onClose,
  connectionId,
  tableName,
  onSuccess,
}) => {
  const { theme } = useUIStore()
  const isDark = theme === 'dark'
  const [hasHeader, setHasHeader] = useState(true)
  const [isImporting, setIsImporting] = useState(false)
  const [result, setResult] = useState<{
    rowsInserted?: number
    statementsExecuted?: number
    errors: string[]
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleImport = async () => {
    setIsImporting(true)
    setError(null)
    setResult(null)
    try {
      const res = await window.data.importFile({
        connectionId,
        tableName,
        hasHeader,
      })
      if (res.error === 'Cancelled') {
        // User dismissed the file dialog — do nothing
        return
      }
      setResult({
        rowsInserted: res.rowsInserted,
        statementsExecuted: res.statementsExecuted,
        errors: res.errors,
      })
      if (res.success && onSuccess) {
        onSuccess()
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setIsImporting(false)
    }
  }

  const handleClose = () => {
    setResult(null)
    setError(null)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" data-testid="import-dialog">
      <div
        className={`w-[440px] rounded-lg shadow-xl ${
          isDark
            ? 'bg-zinc-900 text-zinc-100 border border-zinc-800'
            : 'bg-white text-zinc-900 border border-zinc-200'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between p-4 border-b ${
            isDark ? 'border-zinc-800' : 'border-zinc-200'
          }`}
        >
          <h2 className="text-sm font-semibold">Import into &ldquo;{tableName}&rdquo;</h2>
          <button
            onClick={handleClose}
            className={`p-1 rounded transition ${
              isDark
                ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white'
                : 'hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {/* File type info */}
          <div
            className={`flex items-start gap-3 p-3 rounded border text-xs ${
              isDark
                ? 'bg-zinc-800 border-zinc-700 text-zinc-400'
                : 'bg-zinc-50 border-zinc-200 text-zinc-600'
            }`}
          >
            <FileText size={14} className="mt-0.5 flex-shrink-0 text-blue-500" />
            <span>
              Select a <strong>.csv</strong> or <strong>.sql</strong> file to import. A native file
              picker will open after clicking Import.
            </span>
          </div>

          {/* CSV-specific option */}
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hasHeader}
              onChange={e => setHasHeader(e.target.checked)}
              data-testid="import-has-header-checkbox"
              className="rounded"
            />
            <span className="text-xs">
              CSV has header row{' '}
              <span className={`${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                (ignored for SQL files)
              </span>
            </span>
          </label>

          {/* Result display */}
          {result && (
            <div
              className={`rounded border p-3 text-xs space-y-1 ${
                result.errors.length === 0
                  ? isDark
                    ? 'bg-emerald-950/40 border-emerald-900 text-emerald-400'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : isDark
                  ? 'bg-amber-950/40 border-amber-900 text-amber-400'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
            >
              {result.rowsInserted !== undefined && (
                <div>
                  ✓ Inserted <strong>{result.rowsInserted.toLocaleString()}</strong> rows
                </div>
              )}
              {result.statementsExecuted !== undefined && (
                <div>
                  ✓ Executed <strong>{result.statementsExecuted.toLocaleString()}</strong> statements
                </div>
              )}
              {result.errors.length > 0 && (
                <div className="mt-1.5">
                  <div className="font-semibold mb-1">{result.errors.length} error(s):</div>
                  <div
                    className={`max-h-32 overflow-y-auto font-mono space-y-0.5 ${
                      isDark ? 'text-red-400' : 'text-red-600'
                    }`}
                  >
                    {result.errors.map((err, i) => (
                      <div key={i} className="truncate" title={err}>
                        {err}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && <div className="text-xs text-red-500">{error}</div>}
        </div>

        {/* Footer */}
        <div
          className={`flex justify-end gap-2 p-4 border-t ${
            isDark ? 'border-zinc-800' : 'border-zinc-200'
          }`}
        >
          <button
            onClick={handleClose}
            data-testid="import-cancel-btn"
            className={`px-3 py-1.5 rounded text-xs transition ${
              isDark
                ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
            }`}
          >
            {result ? 'Close' : 'Cancel'}
          </button>
          <button
            onClick={handleImport}
            disabled={isImporting}
            data-testid="import-submit-btn"
            className="px-3 py-1.5 rounded text-xs bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <Upload size={13} />
            {isImporting ? 'Importing…' : 'Choose File & Import'}
          </button>
        </div>
      </div>
    </div>
  )
}
