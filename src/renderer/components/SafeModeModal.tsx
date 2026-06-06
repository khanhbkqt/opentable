import React, { useState } from 'react'
import { Shield, X, AlertTriangle } from 'lucide-react'
import { useTabStore } from '../stores/useTabStore'
import { useUIStore } from '../stores/useUIStore'

interface SafeModeModalProps {
  onResumeQuery: (query: string, options: any) => void
  onResumeGridSave: () => void
}

export function SafeModeModal({ onResumeQuery, onResumeGridSave }: SafeModeModalProps) {
  const { theme } = useUIStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()
  const activeTab = tabs.find((t) => t.id === activeTabId)

  const [inputVal, setInputVal] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [isValidating, setIsValidating] = useState(false)

  if (!activeTab || !activeTab.safeModeModalOpen) return null

  const isDark = theme === 'dark'
  const promptType = activeTab.safeModePromptType || 'confirm'
  const connectionId = activeTab.safeModeConnectionId || ''

  const handleCancel = () => {
    updateActiveTab({
      safeModeModalOpen: false,
      pendingSafeModeQueryText: '',
      pendingSafeModeOptions: null,
    })
    setInputVal('')
    setErrorMsg('')
  }

  const handleConfirm = async () => {
    setErrorMsg('')
    setIsValidating(true)
    try {
      let isVerified = false

      if (promptType === 'confirm') {
        isVerified = true
      } else if (promptType === 'password') {
        isVerified = await window.config.verifyPassword(connectionId, inputVal)
        if (!isVerified) {
          setErrorMsg('Invalid password. Please try again.')
        }
      } else if (promptType === 'totp') {
        isVerified = await window.config.verifyTotp(connectionId, inputVal)
        if (!isVerified) {
          setErrorMsg('Invalid TOTP verification code. Please try again.')
        }
      }

      if (isVerified) {
        // Success: Close modal and resume execution
        updateActiveTab({ safeModeModalOpen: false })
        setInputVal('')
        setErrorMsg('')

        if (activeTab.safeModeActionType === 'gridsave') {
          onResumeGridSave()
        } else {
          onResumeQuery(activeTab.pendingSafeModeQueryText || '', {
            ...activeTab.pendingSafeModeOptions,
            safeModeBypass: true,
          })
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Verification failed.')
    } finally {
      setIsValidating(false)
    }
  }

  return (
    <div 
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel()
      }}
      data-testid="safe-mode-modal"
    >
      <div 
        className={`w-[28rem] rounded-2xl flex flex-col overflow-hidden shadow-2xl transition-colors duration-200 border ${
          isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-800'
        }`}
      >
        {/* Header */}
        <div className={`p-4 border-b flex items-center space-x-2.5 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="p-1.5 bg-amber-500/10 rounded-lg text-amber-500">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-bold tracking-wide uppercase font-outfit">Safe Mode Interception</h3>
          </div>
          <button 
            onClick={handleCancel}
            className={`p-1 rounded-lg transition ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-550'}`}
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs">
          <div className={`p-3 rounded-xl border text-[11px] font-mono leading-relaxed ${isDark ? 'bg-zinc-950/40 border-zinc-850 text-zinc-400' : 'bg-zinc-50 border-zinc-200 text-zinc-600'}`}>
            <span className="font-semibold text-amber-500">Warning:</span> You are attempting to run a potentially destructive or modifying query.
            <div className="mt-2 p-1.5 bg-black/10 rounded overflow-x-auto select-all max-h-24 text-[10px]">
              {activeTab.pendingSafeModeQueryText || activeTab.query}
            </div>
          </div>

          {promptType === 'password' && (
            <div className="space-y-1.5">
              <label className="block font-medium text-zinc-500">Enter Database Connection Password</label>
              <input 
                type="password"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder="Password"
                disabled={isValidating}
                className={`w-full rounded-lg px-3 py-2 transition border focus:outline-none focus:ring-1 ${
                  isDark 
                    ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700 focus:ring-zinc-700' 
                    : 'bg-white border-zinc-300 text-zinc-800 focus:border-blue-500 focus:ring-blue-500'
                }`}
                data-testid="safe-mode-password-input"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirm()
                }}
                autoFocus
              />
            </div>
          )}

          {promptType === 'totp' && (
            <div className="space-y-1.5">
              <label className="block font-medium text-zinc-500">Enter 6-Digit TOTP verification Code</label>
              <input 
                type="text"
                maxLength={6}
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                disabled={isValidating}
                className={`w-full rounded-lg px-3 py-2 text-center text-lg tracking-[0.5em] transition border focus:outline-none focus:ring-1 ${
                  isDark 
                    ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700 focus:ring-zinc-700' 
                    : 'bg-white border-zinc-300 text-zinc-800 focus:border-blue-500 focus:ring-blue-500'
                }`}
                data-testid="safe-mode-totp-input"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirm()
                }}
                autoFocus
              />
            </div>
          )}

          {promptType === 'confirm' && (
            <p className="text-zinc-500 leading-normal">
              Are you sure you want to proceed with executing this query?
            </p>
          )}

          {errorMsg && (
            <div className="text-rose-500 font-medium text-[11px]" data-testid="safe-mode-error-alert">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`p-4 border-t flex justify-end space-x-3 ${isDark ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-zinc-50'}`}>
          <button 
            onClick={handleCancel}
            disabled={isValidating}
            className={`px-4 py-2 rounded-lg font-semibold transition border ${
              isDark 
                ? 'border-zinc-800 hover:bg-zinc-800 text-zinc-300' 
                : 'border-zinc-200 hover:bg-zinc-100 text-zinc-700'
            }`}
            data-testid="safe-mode-cancel-btn"
          >
            Cancel
          </button>
          <button 
            onClick={handleConfirm}
            disabled={isValidating || ((promptType === 'password' || promptType === 'totp') && !inputVal)}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold transition shadow"
            data-testid="safe-mode-confirm-btn"
          >
            {isValidating ? 'Verifying...' : 'Proceed'}
          </button>
        </div>
      </div>
    </div>
  )
}
