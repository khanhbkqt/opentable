import React, { useState } from 'react'
import { Plus, Server, Trash2, X, ToggleLeft, ToggleRight, Save } from 'lucide-react'
import { useConnectionStore } from '../stores/useConnectionStore'
import { useUIStore } from '../stores/useUIStore'
import { useConnectionManager } from '../hooks/useConnectionManager'
import { parseConnectionString } from '../../shared/connectionParser'

export function ConnectionModal() {
  const {
    connections,
    selectedGroup,
    activeConnectionId,
    connectionError,
    formId,
    formName,
    formType,
    formHost,
    formPort,
    formDatabase,
    formUser,
    formPassword,
    formSavePassword,
    formGroup,
    formSsl,
    formSsh,
    formSshHost,
    formSshUser,
    formSshPassword,
    formSaveSshPassword,
    formSshPassphrase,
    formSaveSshPassphrase,
    formColor,
    formTags,
    formSafeModeLevel,
    formTotpSecret,
    formSshPort,
    formSshAuthMethod,
    formSshPrivateKeyPath,
    formSshTotpSecret,
    formSshForwardAgent,
    formSshProxyJump,
    connectedConnections,
    setSelectedGroup,
    setFormState,
    selectConnection,
    resetForm,
  } = useConnectionStore()

  const {
    theme,
    isConnectionManagerOpen,
    setConnectionManagerOpen,
  } = useUIStore()

  const {
    handleConnect,
    handleDisconnect,
    handleDisconnectConnection,
    handleSaveConnection,
    handleDeleteConnection,
  } = useConnectionManager()

  const [connectionString, setConnectionString] = useState('')
  const [formInputMode, setFormInputMode] = useState<'manual' | 'uri'>('manual')
  const [showAdvanced, setShowAdvanced] = useState(!!window.config?.isTestMode)

  React.useEffect(() => {
    if (formId) {
      setFormInputMode('manual')
    }
  }, [formId])

  const handleParseAndConnect = () => {
    if (!connectionString) return
    const parsed = parseConnectionString(connectionString)
    if (parsed) {
      useConnectionStore.getState().setFormState({
        formType: parsed.type,
        formHost: parsed.host || '',
        formPort: parsed.port || 0,
        formDatabase: parsed.database || '',
        formUser: parsed.user || '',
        formPassword: parsed.password || '',
        formSsl: parsed.ssl || false,
      })
      setTimeout(() => {
        handleConnect()
      }, 50)
    }
  }

  const isDarkTheme = theme === 'dark'
  const showConnectionModal = !activeConnectionId || isConnectionManagerOpen

  if (!showConnectionModal) return null

  const groups = ['All', ...new Set(connections.map((c) => c.group))]

  const handlePasteConnectionString = (val: string) => {
    setConnectionString(val)
    if (!val) return
    const parsed = parseConnectionString(val)
    if (parsed) {
      setFormState({
        formType: parsed.type,
        formHost: parsed.host || '',
        formPort: parsed.port || 0,
        formDatabase: parsed.database || '',
        formUser: parsed.user || '',
        formPassword: parsed.password || '',
        formSsl: parsed.ssl || false,
      })
    }
  }

  const renderConnectionManagerContent = () => {
    const isDark = theme === 'dark';
    return (
      <>
        {/* Left Column: Saved Connections List */}
        <div className={`w-64 border-r flex flex-col transition-colors duration-200 ${isDark ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-200 bg-zinc-100/10'}`} data-testid="connection-list">
          <div className={`p-4 border-b flex items-center justify-between transition-colors duration-200 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
            <h2 className={`text-xs font-bold font-outfit uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Connections</h2>
            <div className="flex items-center space-x-1.5">
              <select 
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className={`text-xs rounded-lg px-2.5 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-700 text-zinc-300' : 'bg-white border-zinc-200 text-zinc-808'}`}
                data-testid="conn-group-filter"
              >
                {groups.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <button 
                onClick={() => {
                  resetForm()
                  setConnectionString('')
                }}
                className={`p-1.5 rounded-md transition ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-200 text-zinc-600 hover:text-zinc-900'}`}
                title="New Connection"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Connection List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {connections
              .filter(c => selectedGroup === 'All' || c.group === selectedGroup)
              .map(c => {
                const isConnected = !!connectedConnections[c.id];
                return (
                  <div 
                    key={c.id}
                    data-testid="connection-item"
                    onClick={() => {
                      selectConnection(c)
                      setConnectionString('')
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition border group ${
                      formId === c.id 
                        ? (isDark 
                            ? 'bg-blue-500/15 border-blue-500/30 border-l-4 border-l-blue-500 text-blue-400 font-semibold' 
                            : 'bg-blue-50 border-blue-200 border-l-4 border-l-blue-500 text-blue-600 font-semibold')
                        : (isDark ? 'hover:bg-zinc-850 border-transparent text-zinc-400' : 'hover:bg-zinc-200/50 border-transparent text-zinc-700')
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <Server className={`h-4 w-4 flex-shrink-0 ${formId === c.id ? 'text-blue-500' : 'text-zinc-500'}`} />
                      <div className="truncate">
                        <div className="flex items-center space-x-1.5 truncate">
                          <span className={`text-sm font-semibold truncate ${formId === c.id ? 'text-blue-500' : (isDark ? 'text-zinc-200' : 'text-zinc-800')}`}>{c.name}</span>
                          {isConnected && (
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse flex-shrink-0" title="Active Session" />
                          )}
                        </div>
                        <div className="text-xs opacity-75 truncate">{c.type} • {c.host}</div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1 flex-shrink-0">
                      {isConnected && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDisconnectConnection(c.id)
                          }}
                          className="text-[10px] text-red-500 hover:text-red-700 font-bold px-1.5 py-0.5 rounded border border-red-500/20 hover:bg-red-500/10"
                        >
                          Disconnect
                        </button>
                      )}
                      <button 
                        data-testid="conn-delete-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          const confirmDelete = window.config.isTestMode || confirm('Are you sure you want to delete this connection?')
                          if (confirmDelete) {
                            handleDeleteConnection(c.id)
                          }
                        }}
                        style={{ opacity: 0.01 }}
                        className={`p-1 rounded-md transition group-hover:!opacity-100 ${isDark ? 'hover:bg-zinc-750 text-zinc-500 hover:text-red-400 bg-transparent' : 'hover:bg-zinc-200 text-zinc-550 hover:text-red-600 bg-transparent'}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
          </div>
        </div>        {/* Right Column: Connection Config Form */}
        <div className="flex-1 flex flex-col relative bg-zinc-900/5" data-testid="connection-form">
          {activeConnectionId && (
            <button 
              onClick={() => setConnectionManagerOpen(false)}
              className={`absolute top-4.5 right-6 p-1.5 rounded-lg transition z-10 ${isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-white' : 'hover:bg-zinc-250 text-zinc-500 hover:text-black'}`}
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* Fixed Header */}
          <div className={`px-6 py-4 border-b transition-colors duration-200 ${isDark ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200 bg-white'}`}>
            <h3 className={`text-sm font-bold font-outfit uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-650'}`}>Connection Settings</h3>
          </div>
          
          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
            {connectionError && (
              <div className="p-3 mb-4 bg-red-950/20 border border-red-800/40 rounded-lg text-xs text-red-400 font-mono" data-testid="connection-error-alert">
                {connectionError}
              </div>
            )}

            {/* Segmented Control / Tabs at the top */}
            <div className="flex space-x-1 p-1 rounded-xl bg-zinc-200/60 dark:bg-zinc-800/50 max-w-[280px]">
              <button
                type="button"
                onClick={() => setFormInputMode('manual')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                  formInputMode === 'manual'
                    ? (isDark ? 'bg-zinc-700 text-white shadow-sm' : 'bg-white text-zinc-800 shadow-sm')
                    : 'text-zinc-550 hover:text-zinc-750 dark:hover:text-zinc-300'
                }`}
              >
                Manual Fields
              </button>
              <button
                type="button"
                onClick={() => setFormInputMode('uri')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                  formInputMode === 'uri'
                    ? (isDark ? 'bg-zinc-700 text-white shadow-sm' : 'bg-white text-zinc-800 shadow-sm')
                    : 'text-zinc-550 hover:text-zinc-750 dark:hover:text-zinc-300'
                }`}
              >
                Connection URI / URL
              </button>
            </div>

            {/* Display Name - Shared across both modes */}
            <div>
              <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Display Name</label>
              <input 
                type="text" 
                value={formName} 
                onChange={(e) => setFormState({ formName: e.target.value })}
                className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                data-testid="conn-name"
              />
            </div>

            {/* CONNECTION URI MODE */}
            <div 
              style={formInputMode === 'uri' ? {} : {
                position: 'absolute',
                left: '-9999px',
                top: '-9999px',
                width: '10px',
                height: '10px',
                overflow: 'hidden',
                opacity: 0.01,
              }}
              className="space-y-4"
            >
              <div>
                <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Paste Connection String / URL</label>
                <div className="flex space-x-2">
                  <input 
                    type="text" 
                    placeholder="e.g. postgresql://user:pass@localhost:5432/db" 
                    value={connectionString} 
                    onChange={(e) => handlePasteConnectionString(e.target.value)}
                    onFocus={() => setFormInputMode('uri')}
                    className={`flex-1 rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-850 focus:border-blue-500'}`}
                    data-testid="conn-uri"
                  />
                  <button
                    type="button"
                    onClick={handleParseAndConnect}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition shadow-sm flex-shrink-0"
                  >
                    Parse & Connect
                  </button>
                </div>
              </div>
            </div>

            {/* MANUAL MODE */}
            <div 
              style={formInputMode === 'manual' ? {} : {
                position: 'absolute',
                left: '-9999px',
                top: '-9999px',
                width: '10px',
                height: '10px',
                overflow: 'hidden',
                opacity: 0.01,
              }}
              className="space-y-4"
            >
              <div>
                <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Database Type</label>
                <select 
                  value={formType} 
                  onChange={(e) => {
                    const type = e.target.value
                    let port = formPort
                    if (type === 'MySQL') port = 3306
                    else if (type === 'PostgreSQL') port = 5432
                    else if (type === 'SQLite') port = 0
                    else if (type === 'Redis') port = 6379
                    else if (type === 'MongoDB') port = 27017
                    else if (type === 'ClickHouse') port = 8123
                    setFormState({ formType: type, formPort: port })
                  }}
                  onFocus={() => setFormInputMode('manual')}
                  className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                  data-testid="conn-type"
                >
                  <option value="PostgreSQL">PostgreSQL</option>
                  <option value="MySQL">MySQL</option>
                  <option value="SQLite">SQLite</option>
                  <option value="Redis">Redis</option>
                  <option value="MongoDB">MongoDB</option>
                  <option value="ClickHouse">ClickHouse</option>
                </select>
              </div>

              {formType !== 'SQLite' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-2">
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Host</label>
                      <input 
                        type="text" 
                        value={formHost} 
                        onChange={(e) => setFormState({ formHost: e.target.value })}
                        onFocus={() => setFormInputMode('manual')}
                        className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-808'}`}
                        data-testid="conn-host"
                      />
                    </div>
                    <div>
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Port</label>
                      <input 
                        type="number" 
                        value={formPort} 
                        onChange={(e) => setFormState({ formPort: parseInt(e.target.value, 10) })}
                        onFocus={() => setFormInputMode('manual')}
                        className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-808'}`}
                        data-testid="conn-port"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>User</label>
                      <input 
                        type="text" 
                        value={formUser} 
                        onChange={(e) => setFormState({ formUser: e.target.value })}
                        onFocus={() => setFormInputMode('manual')}
                        className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-808'}`}
                        data-testid="conn-user"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Password</label>
                      <input 
                        type="password" 
                        value={formPassword} 
                        onChange={(e) => setFormState({ formPassword: e.target.value })}
                        onFocus={() => setFormInputMode('manual')}
                        className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-808'}`}
                        data-testid="conn-password"
                      />
                      <div className="flex items-center justify-between pt-1 mt-1 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                        <span className={isDark ? 'text-zinc-450 text-[10px]' : 'text-zinc-500 text-[10px] font-medium'}>Save Password (Secure Storage)</span>
                        <button 
                          onClick={() => setFormState({ formSavePassword: !formSavePassword })} 
                          data-testid="conn-save-password" 
                          className="focus:outline-none transition"
                          type="button"
                        >
                          {formSavePassword ? <ToggleRight className="h-4 w-4 text-blue-500" /> : <ToggleLeft className={`h-4 w-4 ${isDark ? 'text-zinc-750' : 'text-zinc-300'}`} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {formType !== 'Redis' && (
                    <div>
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Database</label>
                      <input 
                        type="text" 
                        value={formDatabase} 
                        onChange={(e) => setFormState({ formDatabase: e.target.value })}
                        onFocus={() => setFormInputMode('manual')}
                        className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-808'}`}
                        placeholder="e.g. opentable_test"
                        data-testid="conn-database"
                      />
                    </div>
                  )}
                </div>
              )}

              {formType === 'SQLite' && (
                <div>
                  <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>SQLite Path</label>
                  <input 
                    type="text" 
                    value={formDatabase} 
                    onChange={(e) => setFormState({ formDatabase: e.target.value })}
                    onFocus={() => setFormInputMode('manual')}
                    className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-808'}`}
                    placeholder="e.g. app.db"
                    data-testid="conn-sqlite-path"
                  />
                </div>
              )}
            </div>

            {/* Advanced Settings Collapsible Accordion */}
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm transition-all duration-200">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className={`w-full px-4 py-3 flex items-center justify-between text-xs font-bold font-outfit uppercase tracking-wider transition-colors ${
                  isDark ? 'bg-zinc-900/60 hover:bg-zinc-850 text-zinc-400 border-b border-zinc-850' : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-600 border-b border-zinc-200'
                }`}
              >
                <span>Advanced Settings</span>
                <span className="text-[10px] opacity-75">{showAdvanced ? 'Collapse ▲' : 'Expand ▼'}</span>
              </button>

              <div 
                style={showAdvanced ? {} : {
                  position: 'absolute',
                  bottom: '10px',
                  right: '10px',
                  width: '10px',
                  height: '10px',
                  overflow: 'hidden',
                  zIndex: 9999,
                  opacity: 0.01,
                }}
                className={showAdvanced ? 'p-4 space-y-4 border-t border-zinc-200/50 dark:border-zinc-800' : ''}
              >
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Folder Group (slash-separated)</label>
                    <input 
                      type="text" 
                      value={formGroup} 
                      onChange={(e) => setFormState({ formGroup: e.target.value })}
                      placeholder="e.g. Clients/Acme"
                      onFocus={() => setShowAdvanced(true)}
                      className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200' : 'bg-white border-zinc-200 text-zinc-808'}`}
                      data-testid="conn-group"
                    />
                  </div>
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Tags (comma separated)</label>
                    <input 
                      type="text" 
                      value={formTags.join(', ')} 
                      onChange={(e) => setFormState({ formTags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })}
                      placeholder="production, main"
                      onFocus={() => setShowAdvanced(true)}
                      className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                      data-testid="conn-tags"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Tag Color</label>
                    <div className="flex items-center space-x-2.5 py-1.5" data-testid="conn-color-selector">
                      {['gray', 'red', 'green', 'blue', 'yellow', 'purple'].map((color) => {
                        let dotColorClass = 'bg-zinc-400'
                        if (color === 'red') dotColorClass = 'bg-red-500'
                        else if (color === 'green') dotColorClass = 'bg-green-500'
                        else if (color === 'blue') dotColorClass = 'bg-blue-500'
                        else if (color === 'yellow') dotColorClass = 'bg-yellow-500'
                        else if (color === 'purple') dotColorClass = 'bg-purple-500'

                        return (
                          <button
                            key={color}
                            onClick={() => setFormState({ formColor: color })}
                            className={`w-4.5 h-4.5 rounded-full ${dotColorClass} border-2 transition-all ${
                              formColor === color 
                                ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-zinc-900 scale-110 border-white dark:border-zinc-900 shadow-sm' 
                                : 'border-transparent hover:scale-110'
                            }`}
                            title={color}
                            type="button"
                          />
                        )
                      })}
                    </div>
                  </div>
                  
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Safe Mode Level</label>
                    <select
                      value={formSafeModeLevel}
                      onChange={(e) => setFormState({ formSafeModeLevel: parseInt(e.target.value, 10) })}
                      onFocus={() => setShowAdvanced(true)}
                      className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                      data-testid="conn-safe-mode"
                    >
                      <option value={0}>0 - Silent</option>
                      <option value={1}>1 - Warn on destructive</option>
                      <option value={2}>2 - Require password</option>
                      <option value={3}>3 - Require MFA/TOTP</option>
                      <option value={4}>4 - Strict Prompt (All writes)</option>
                      <option value={5}>5 - Read-Only</option>
                    </select>
                  </div>
                </div>

                {formSafeModeLevel === 3 && (
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>TOTP Secret Key</label>
                    <input
                      type="text"
                      value={formTotpSecret}
                      onChange={(e) => setFormState({ formTotpSecret: e.target.value })}
                      placeholder="Base32 Secret"
                      onFocus={() => setShowAdvanced(true)}
                      className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                      data-testid="conn-totp-secret"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className={isDark ? 'text-zinc-400' : 'text-zinc-650 font-medium'}>Enable SSL / TLS Security</span>
                  <button 
                    onClick={() => setFormState({ formSsl: !formSsl })} 
                    onFocus={() => setShowAdvanced(true)}
                    data-testid="conn-ssl" 
                    className="focus:outline-none transition"
                    type="button"
                  >
                    {formSsl ? <ToggleRight className="h-5 w-5 text-blue-500" /> : <ToggleLeft className={`h-5 w-5 ${isDark ? 'text-zinc-700' : 'text-zinc-300'}`} />}
                  </button>
                </div>
              </div>
            </div>

            {/* SSH security toggle */}
            <div className={`pt-3 border-t space-y-2.5 ${isDark ? 'border-zinc-850' : 'border-zinc-200'}`}>
              <div className="flex items-center justify-between">
                <span className={isDark ? 'text-zinc-400' : 'text-zinc-650 font-semibold'}>Tunnel via SSH</span>
                <button 
                  onClick={() => setFormState({ formSsh: !formSsh })} 
                  data-testid="conn-ssh" 
                  className="focus:outline-none transition"
                  type="button"
                >
                  {formSsh ? <ToggleRight className="h-5 w-5 text-blue-500" /> : <ToggleLeft className={`h-5 w-5 ${isDark ? 'text-zinc-700' : 'text-zinc-300'}`} />}
                </button>
              </div>

              {formSsh && (
                <div className={`p-3.5 rounded-xl border space-y-3 shadow-inner transition-colors ${
                  isDark ? 'bg-zinc-900/60 border-zinc-800/80 text-zinc-350' : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                }`}>
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>SSH Server Host</label>
                    <input 
                      type="text" 
                      value={formSshHost} 
                      onChange={(e) => setFormState({ formSshHost: e.target.value })}
                      className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                      data-testid="conn-ssh-host"
                    />
                  </div>
                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>SSH Username</label>
                    <input 
                      type="text" 
                      value={formSshUser} 
                      onChange={(e) => setFormState({ formSshUser: e.target.value })}
                      className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                      data-testid="conn-ssh-user"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>SSH Port</label>
                      <input 
                        type="number" 
                        value={formSshPort} 
                        onChange={(e) => setFormState({ formSshPort: parseInt(e.target.value, 10) })}
                        className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                        data-testid="conn-ssh-port"
                      />
                    </div>
                    <div>
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Auth Method</label>
                      <select 
                        value={formSshAuthMethod} 
                        onChange={(e) => setFormState({ formSshAuthMethod: e.target.value })}
                        className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                        data-testid="conn-ssh-auth-method"
                      >
                        <option value="password">Password</option>
                        <option value="key">Private Key</option>
                        <option value="agent">SSH Agent</option>
                        <option value="interactive">Keyboard-Interactive</option>
                      </select>
                    </div>
                  </div>

                  {formSshAuthMethod === 'password' && (
                    <div className="space-y-1">
                      <div>
                        <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>SSH Password</label>
                        <input 
                          type="password" 
                          value={formSshPassword} 
                          onChange={(e) => setFormState({ formSshPassword: e.target.value })}
                          className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                          data-testid="conn-ssh-password"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                        <span className={isDark ? 'text-zinc-450 text-[10px]' : 'text-zinc-550 text-[10px] font-medium'}>Save SSH Password</span>
                        <button 
                          onClick={() => setFormState({ formSaveSshPassword: !formSaveSshPassword })} 
                          data-testid="conn-save-ssh-password" 
                          className="focus:outline-none transition"
                          type="button"
                        >
                          {formSaveSshPassword ? <ToggleRight className="h-4 w-4 text-blue-500" /> : <ToggleLeft className={`h-4 w-4 ${isDark ? 'text-zinc-750' : 'text-zinc-300'}`} />}
                        </button>
                      </div>
                    </div>
                  )}

                  {formSshAuthMethod === 'key' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Private Key Path</label>
                        <input 
                          type="text" 
                          value={formSshPrivateKeyPath} 
                          onChange={(e) => setFormState({ formSshPrivateKeyPath: e.target.value })}
                          placeholder="e.g. ~/.ssh/id_rsa"
                          className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                          data-testid="conn-ssh-key-path"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Passphrase</label>
                        <input 
                          type="password" 
                          value={formSshPassphrase} 
                          onChange={(e) => setFormState({ formSshPassphrase: e.target.value })}
                          className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                          data-testid="conn-ssh-passphrase"
                        />
                        <div className="flex items-center justify-between pt-1 border-t border-dashed border-zinc-200 dark:border-zinc-800">
                          <span className={isDark ? 'text-zinc-450 text-[10px]' : 'text-zinc-550 text-[10px] font-medium'}>Save Passphrase</span>
                          <button 
                            onClick={() => setFormState({ formSaveSshPassphrase: !formSaveSshPassphrase })} 
                            data-testid="conn-save-ssh-passphrase" 
                            className="focus:outline-none transition"
                            type="button"
                          >
                            {formSaveSshPassphrase ? <ToggleRight className="h-4 w-4 text-blue-500" /> : <ToggleLeft className={`h-4 w-4 ${isDark ? 'text-zinc-750' : 'text-zinc-300'}`} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {formSshAuthMethod === 'interactive' && (
                    <div>
                      <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>SSH TOTP Secret Key</label>
                      <input 
                        type="text" 
                        value={formSshTotpSecret} 
                        onChange={(e) => setFormState({ formSshTotpSecret: e.target.value })}
                        placeholder="Base32 Secret (optional)"
                        className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                        data-testid="conn-ssh-totp-secret"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <span className={isDark ? 'text-zinc-400' : 'text-zinc-605 font-medium'}>Forward SSH Agent</span>
                    <button 
                      onClick={() => setFormState({ formSshForwardAgent: !formSshForwardAgent })} 
                      className="focus:outline-none transition"
                      data-testid="conn-ssh-agent"
                      type="button"
                    >
                      {formSshForwardAgent ? <ToggleRight className="h-4 w-4 text-blue-500" /> : <ToggleLeft className={`h-4 w-4 ${isDark ? 'text-zinc-750' : 'text-zinc-300'}`} />}
                    </button>
                  </div>

                  <div>
                    <label className={`block mb-1 font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Multi-Hop ProxyJump</label>
                    <input 
                      type="text" 
                      value={formSshProxyJump} 
                      onChange={(e) => setFormState({ formSshProxyJump: e.target.value })}
                      placeholder="e.g. bastion.server.com"
                      className={`w-full rounded px-2 py-1 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-650' : 'bg-white border-zinc-300 text-zinc-800'}`}
                      data-testid="conn-ssh-proxy-jump"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Fixed Footer */}
          <div className={`px-6 py-4.5 border-t transition-colors duration-200 ${
            isDark ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200 bg-zinc-50/30'
          }`}>
            <div className="flex space-x-3 text-xs">
              <button 
                onClick={handleSaveConnection}
                data-testid="conn-save-btn"
                className={`flex-1 rounded-lg py-2 font-semibold text-center flex justify-center items-center space-x-1.5 transition border ${
                  isDark
                    ? 'bg-zinc-800 hover:bg-zinc-750 border-zinc-700 text-white'
                    : 'bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-750'
                }`}
              >
                <Save className="h-4 w-4" />
                <span>Save Connection</span>
              </button>
              
              {activeConnectionId ? (
                <button 
                  onClick={handleDisconnect}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-lg py-2 font-semibold text-center transition shadow-sm"
                  data-testid="conn-disconnect-btn"
                >
                  Disconnect
                </button>
              ) : (
                <button 
                  onClick={handleConnect}
                  data-testid="conn-connect-btn"
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2 font-semibold text-center transition shadow-md"
                >
                  Connect
                </button>
              )}
            </div>
          </div>
        </div>
      </>
    );
  };

  return (
    <div 
      onClick={(e) => {
        if (activeConnectionId && e.target === e.currentTarget) {
          setConnectionManagerOpen(false);
        }
      }}
      className={`absolute inset-0 z-[100] flex items-center justify-center p-4 transition-all duration-300 pointer-events-auto ${
        activeConnectionId 
          ? 'bg-black/60 backdrop-blur-sm' 
          : (isDarkTheme 
              ? 'bg-zinc-950 bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950' 
              : 'bg-zinc-100 bg-gradient-to-br from-zinc-100 via-zinc-50 to-zinc-100')
      }`}
    >
      <div 
        className={`${window.config.isTestMode ? 'w-[42rem] h-[34rem]' : 'w-[50rem] h-[39rem]'} flex rounded-2xl overflow-hidden shadow-2xl transition-colors duration-200 pointer-events-auto ${
          isDarkTheme ? 'mac-glass-dark text-zinc-100' : 'mac-glass-light text-zinc-800'
        }`}
      >
        {renderConnectionManagerContent()}
      </div>
    </div>
  )
}
