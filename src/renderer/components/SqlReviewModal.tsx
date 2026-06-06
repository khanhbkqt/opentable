import React from 'react'
import { X } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'

interface SqlReviewModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  sqlText: string
}

export function SqlReviewModal({ isOpen, onClose, onConfirm, sqlText }: SqlReviewModalProps) {
  const { theme } = useUIStore()
  const isDarkTheme = theme === 'dark'

  if (!isOpen) return null

  return (
    <div className="absolute inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto">
      <div className={`w-[36rem] max-h-[30rem] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${isDarkTheme ? 'border-zinc-800 bg-zinc-900 text-zinc-100' : 'border-zinc-200 bg-white text-zinc-800'}`}>
        <div className={`p-4 border-b flex justify-between items-center ${isDarkTheme ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-zinc-50'}`}>
          <h3 className="text-xs font-bold uppercase tracking-wider">Review Pending Changes SQL</h3>
          <button 
            onClick={onClose}
            className={`p-1.5 rounded-lg transition ${isDarkTheme ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-200 text-zinc-550 hover:text-black'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-xs text-zinc-400">
            Below is the SQL script generated to apply your pending changes to the database.
          </p>
          <pre className={`p-4 rounded-lg overflow-x-auto text-[11px] font-mono border max-h-[14rem] ${isDarkTheme ? 'bg-zinc-950 border-zinc-800 text-green-400' : 'bg-zinc-50 border-zinc-200 text-green-700'}`}>
            {sqlText || '-- No changes to save.'}
          </pre>
          <div className="flex space-x-3 pt-3 border-t border-zinc-800">
            <button 
              type="button"
              onClick={onClose}
              className={`flex-1 rounded-lg py-2 font-semibold text-center text-xs transition border ${
                isDarkTheme
                  ? 'bg-zinc-800 hover:bg-zinc-750 border-zinc-750 text-zinc-300'
                  : 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-700'
              }`}
            >
              Cancel
            </button>
            <button 
              onClick={onConfirm}
              disabled={!sqlText}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs rounded-lg py-2 font-semibold text-center transition shadow-md"
              data-testid="sql-review-confirm-btn"
            >
              Commit
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
