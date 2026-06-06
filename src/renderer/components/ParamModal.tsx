import React, { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'

interface ParamModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (values: Record<string, string>) => void
  paramNames: string[]
}

export function ParamModal({ isOpen, onClose, onSubmit, paramNames }: ParamModalProps) {
  const { theme } = useUIStore()
  const isDarkTheme = theme === 'dark'
  const [values, setValues] = useState<Record<string, string>>({})

  useEffect(() => {
    if (isOpen) {
      const initialValues: Record<string, string> = {}
      paramNames.forEach(p => {
        initialValues[p] = ''
      })
      setValues(initialValues)
    }
  }, [isOpen, paramNames])

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(values)
  }

  return (
    <div className="absolute inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto">
      <div className={`w-96 max-h-[28rem] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${isDarkTheme ? 'border-zinc-800 bg-zinc-900 text-zinc-100' : 'border-zinc-200 bg-white text-zinc-800'}`}>
        <div className={`p-4 border-b flex justify-between items-center ${isDarkTheme ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-zinc-50'}`}>
          <h3 className="text-xs font-bold uppercase tracking-wider">Named Parameters Required</h3>
          <button 
            onClick={onClose}
            className={`p-1.5 rounded-lg transition ${isDarkTheme ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-200 text-zinc-550 hover:text-black'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-xs text-zinc-400">
            Please enter values for the named parameters detected in your query:
          </p>
          <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
            {paramNames.map(name => (
              <div key={name} className="flex flex-col space-y-1">
                <label className="text-xs font-mono text-zinc-400">:{name}</label>
                <input 
                  type="text"
                  required
                  value={values[name] || ''}
                  onChange={(e) => setValues(prev => ({ ...prev, [name]: e.target.value }))}
                  className={`rounded-lg px-2.5 py-1.5 text-xs transition border focus:outline-none focus:ring-1 ${isDarkTheme ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:ring-zinc-650' : 'bg-white border-zinc-200 text-zinc-800 focus:ring-blue-500'}`}
                  placeholder={`Value for :${name}`}
                  data-testid={`param-input-${name}`}
                />
              </div>
            ))}
          </div>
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
              type="submit"
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded-lg py-2 font-semibold text-center transition shadow-md"
              data-testid="param-submit-btn"
            >
              Execute
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
