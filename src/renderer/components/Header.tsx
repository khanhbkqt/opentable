import React from 'react'
import { Database, Play, Plus, Server, ChevronRight, User, Sun, Moon, Settings as SettingsIcon } from 'lucide-react'
import { useConnectionStore } from '../stores/useConnectionStore'
import { useUIStore } from '../stores/useUIStore'
import { useTabStore } from '../stores/useTabStore'
import { useConnectionManager } from '../hooks/useConnectionManager'
import { useQueryExecutor } from '../hooks/useQueryExecutor'

export function Header() {
  const { activeConnectionId, formName } = useConnectionStore()
  const {
    theme,
    setTheme,
    setConnectionManagerOpen,
    settingsStatus,
    isSidebarOpen,
    setSidebarOpen,
    isTerminalOpen,
    setTerminalOpen,
    isAiOpen,
    setAiOpen,
    setSettingsOpen,
  } = useUIStore()

  const { newTab } = useTabStore()

  const {
    handleDisconnect,
    handleSettingsImport,
    handleSettingsExport,
  } = useConnectionManager()

  const { executeQuery } = useQueryExecutor()

  const isDarkTheme = theme === 'dark'
  const isMac = window.config?.platform === 'darwin'
  const noDragStyle = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

  return (
    <header 
      className={`flex items-center justify-between border-b px-6 py-2.5 transition-colors duration-300 z-[90] select-none ${
        isMac ? 'pl-[80px]' : ''
      } ${isDarkTheme ? 'border-zinc-800 bg-zinc-900/80 backdrop-blur' : 'border-zinc-200 bg-white/80 backdrop-blur'}`}
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      <div className="flex items-center space-x-6" style={noDragStyle}>
        {/* Logo */}
        <div 
          className="flex items-center space-x-2.5 cursor-pointer hover:opacity-80 transition-opacity" 
          onClick={() => { if (activeConnectionId) setConnectionManagerOpen(true); }}
        >
          <div className="p-1.5 rounded-lg bg-blue-600/10 text-blue-500 shadow-inner">
            <Database className="h-4.5 w-4.5" />
          </div>
          <span className={`text-md font-bold font-outfit tracking-tight ${isDarkTheme ? 'text-white' : 'text-zinc-900'}`}>OpenTable</span>
        </div>
      </div>



      {/* Right Toggle Controls */}
      <div className="flex items-center space-x-2" style={noDragStyle}>
        {activeConnectionId && (
          <>
            {/* Toggle Sidebar */}
            <button 
              onClick={() => setSidebarOpen(!isSidebarOpen)}
              className={`p-1.5 rounded-lg transition-all duration-200 ${isSidebarOpen ? 'bg-blue-600/10 text-blue-500' : (isDarkTheme ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-650 hover:text-black hover:bg-zinc-100')}`}
              title="Toggle Tables Sidebar"
            >
              <Server className="h-4 w-4" />
            </button>

            {/* Toggle Terminal */}
            <button 
              onClick={() => setTerminalOpen(!isTerminalOpen)}
              className={`p-1.5 rounded-lg transition-all duration-200 ${isTerminalOpen ? 'bg-blue-600/10 text-blue-500' : (isDarkTheme ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-650 hover:text-black hover:bg-zinc-100')}`}
              title="Toggle Terminal"
            >
              <ChevronRight className="h-4 w-4 transform rotate-90" />
            </button>

            {/* Toggle AI Chat */}
            <button 
              onClick={() => setAiOpen(!isAiOpen)}
              className={`p-1.5 rounded-lg transition-all duration-200 ${isAiOpen ? 'bg-blue-600/10 text-blue-500' : (isDarkTheme ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-650 hover:text-black hover:bg-zinc-100')}`}
              title="Toggle AI Chat Panel"
            >
              <User className="h-4 w-4" />
            </button>

          </>
        )}

        {/* Toggle Settings */}
        <button 
          onClick={() => setSettingsOpen(true)}
          className={`p-1.5 rounded-lg transition-all duration-200 ${isDarkTheme ? 'text-zinc-400 hover:text-white hover:bg-zinc-800' : 'text-zinc-650 hover:text-black hover:bg-zinc-100'}`}
          title="Settings"
          data-testid="settings-toggle-btn"
        >
          <SettingsIcon className="h-4 w-4" />
        </button>

        {/* Theme Toggle Button */}
        <button 
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className={`p-1.5 rounded-lg border transition-all duration-200 ${isDarkTheme ? 'bg-zinc-850 border-zinc-750 text-zinc-300 hover:text-white hover:bg-zinc-800' : 'bg-white border-zinc-200 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'}`}
          title="Toggle Dark/Light Mode"
        >
          {isDarkTheme ? <Sun className="h-4 w-4 text-yellow-400" /> : <Moon className="h-4 w-4 text-indigo-650" />}
        </button>
      </div>
    </header>
  )
}
