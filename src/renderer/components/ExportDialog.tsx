import React, { useState } from 'react'
import { X, Download } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'

interface ExportDialogProps {
  isOpen: boolean
  onClose: () => void
  connectionId: string
  tableName: string
  filterSql?: string
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  isOpen,
  onClose,
  connectionId,
  tableName,
  filterSql,
}) => {
  const { theme } = useUIStore()
  const isDark = theme === 'dark'
  const [format, setFormat] = useState<'csv' | 'json' | 'sql' | 'xml'>('csv')
  const [isExporting, setIsExporting] = useState(false)
  const [result, setResult] = useState<{ rowCount: number; filePath: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    setResult(null)
    try {
      const res = await window.data.exportTable({
        connectionId,
        tableName,
        format,
        filterSql,
      })
      if (res.success) {
        setResult({ rowCount: res.rowCount, filePath: res.filePath })
      } else {
        setError(res.error || 'Export failed')
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setIsExporting(false)
    }
  }

  const handleClose = () => {
    setResult(null)
    setError(null)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" data-testid="export-dialog">
      <div
        className={`w-96 rounded-lg shadow-xl ${
          isDark ? 'bg-zinc-900 text-zinc-100 border border-zinc-800' : 'bg-white text-zinc-900 border border-zinc-200'
        }`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between p-4 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <h2 className="text-sm font-semibold">Export &ldquo;{tableName}&rdquo;</h2>
          <button
            onClick={handleClose}
            className={`p-1 rounded transition ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-100 text-zinc-500 hover:text-zinc-900'}`}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          <div>
            <label className={`block text-xs font-medium mb-2 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              Export Format
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(['csv', 'json', 'sql', 'xml'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  data-testid={`export-format-${f}`}
                  className={`py-2 rounded text-xs font-semibold uppercase transition ${
                    format === f
                      ? 'bg-blue-600 text-white'
                      : isDark
                      ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                      : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filterSql && (
            <div
              className={`text-xs p-2.5 rounded border ${
                isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-400' : 'bg-zinc-50 border-zinc-200 text-zinc-600'
              }`}
            >
              <span className="font-semibold">Active filter:</span> {filterSql}
            </div>
          )}

          {result && (
            <div className="text-xs text-emerald-500 flex items-start gap-2">
              <span className="mt-0.5">✓</span>
              <span>
                Exported <strong>{result.rowCount.toLocaleString()}</strong> rows to{' '}
                <span className="font-mono break-all">{result.filePath}</span>
              </span>
            </div>
          )}

          {error && (
            <div className="text-xs text-red-500">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`flex justify-end gap-2 p-4 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <button
            onClick={handleClose}
            data-testid="export-cancel-btn"
            className={`px-3 py-1.5 rounded text-xs transition ${
              isDark ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300' : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
            }`}
          >
            {result ? 'Close' : 'Cancel'}
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting}
            data-testid="export-submit-btn"
            className="px-3 py-1.5 rounded text-xs bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <Download size={13} />
            {isExporting ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>
    </div>
  )
}
