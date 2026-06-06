import React from 'react'
import { X, Sun, Moon, Key, Shield, HardDrive } from 'lucide-react'
import { useUIStore } from '../stores/useUIStore'
import { useConnectionManager } from '../hooks/useConnectionManager'

export function SettingsModal() {
  const {
    theme,
    toggleTheme,
    openaiKey,
    anthropicKey,
    geminiKey,
    setOpenaiKey,
    setAnthropicKey,
    setGeminiKey,
    isSettingsOpen,
    setSettingsOpen,
    settingsStatus,
    aiProvider,
    setAiProvider,
    aiModel,
    setAiModel,
    aiCustomEndpoint,
    setAiCustomEndpoint,
    aiCustomKey,
    setAiCustomKey,
  } = useUIStore()

  const {
    handleSettingsImport,
    handleSettingsExport,
  } = useConnectionManager()

  const [fetchedModels, setFetchedModels] = React.useState<string[]>([])
  const [isLoadingModels, setIsLoadingModels] = React.useState<boolean>(false)
  const [fetchError, setFetchError] = React.useState<string>('')

  const fetchCustomModels = async (endpoint: string, apiKey: string) => {
    if (!endpoint) return
    setIsLoadingModels(true)
    setFetchError('')
    try {
      const res = await window.ai.fetchModels({
        provider: 'Custom',
        model: '',
        endpoint,
        apiKey
      })
      if (res && Array.isArray(res.models)) {
        setFetchedModels(res.models)
        if (res.models.length > 0 && !res.models.includes(aiModel)) {
          setAiModel(res.models[0])
        }
      }
    } catch (err: any) {
      setFetchError(err.message || 'Failed to fetch models')
    } finally {
      setIsLoadingModels(false)
    }
  }

  React.useEffect(() => {
    if (isSettingsOpen && aiProvider === 'Custom' && aiCustomEndpoint) {
      fetchCustomModels(aiCustomEndpoint, aiCustomKey)
    }
  }, [isSettingsOpen, aiProvider, aiCustomEndpoint, aiCustomKey])

  if (!isSettingsOpen) return null

  const isDark = theme === 'dark'

  return (
    <div 
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false)
      }}
      data-testid="settings-modal"
    >
      <div 
        className={`w-[32rem] max-h-[36rem] rounded-2xl flex flex-col overflow-hidden shadow-2xl transition-colors duration-200 ${
          isDark ? 'bg-zinc-900 border border-zinc-800 text-zinc-100' : 'bg-white border border-zinc-200 text-zinc-808'
        }`}
      >
        {/* Header */}
        <div className={`p-4 border-b flex items-center justify-between ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <h2 className="text-sm font-bold font-outfit uppercase tracking-wider">Application Settings</h2>
          <button 
            data-testid="settings-close-btn"
            onClick={() => setSettingsOpen(false)}
            className={`p-1.5 rounded-lg transition ${isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-650'}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* Theme setting */}
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="font-semibold text-sm">Theme Mode</div>
              <div className="opacity-60 text-[11px]">Switch application theme</div>
            </div>
            <button 
              onClick={toggleTheme}
              className={`p-2 rounded-lg border flex items-center space-x-1.5 transition ${isDark ? 'border-zinc-800 hover:bg-zinc-800' : 'border-zinc-200 hover:bg-zinc-100'}`}
            >
              {isDark ? (
                <>
                  <Moon className="h-4 w-4 text-blue-400" />
                  <span>Dark Mode</span>
                </>
              ) : (
                <>
                  <Sun className="h-4 w-4 text-amber-500" />
                  <span>Light Mode</span>
                </>
              )}
            </button>
          </div>

          <hr className={isDark ? 'border-zinc-800' : 'border-zinc-200'} />

          {/* AI Keys */}
          <div className="space-y-3">
            <div className="font-semibold text-sm flex items-center space-x-1.5">
              <Key className="h-4 w-4 text-blue-500" />
              <span>AI Assistant Settings</span>
            </div>
            <div className="space-y-2.5">
              <div>
                <label className="block mb-1 text-zinc-500">AI Provider</label>
                <select
                  data-testid="settings-ai-provider-select"
                  value={aiProvider}
                  onChange={(e) => {
                    const val = e.target.value
                    setAiProvider(val)
                    if (val === 'OpenAI') setAiModel('gpt-4o')
                    else if (val === 'Anthropic') setAiModel('claude-3-5-sonnet-20240620')
                    else if (val === 'Google') setAiModel('gemini-1.5-pro')
                    else if (val === 'Ollama') setAiModel('llama3:latest')
                    else if (val === 'Custom') setAiModel('custom-model')
                  }}
                  className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'}`}
                >
                  <option value="Ollama">Ollama (Local)</option>
                  <option value="OpenAI">OpenAI</option>
                  <option value="Anthropic">Anthropic</option>
                  <option value="Google">Google Gemini</option>
                  <option value="Custom">Custom Endpoint (OpenAI Compatible)</option>
                </select>
              </div>

              <div>
                <label className="block mb-1 text-zinc-500">Model Name</label>
                {aiProvider === 'Custom' ? (
                  <div className="space-y-2">
                    <div className="flex space-x-2">
                      <select
                        data-testid="settings-ai-model-select"
                        value={aiModel}
                        onChange={(e) => setAiModel(e.target.value)}
                        className={`flex-1 rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-700' : 'bg-white border-zinc-200 text-zinc-850 focus:border-blue-500'}`}
                      >
                        {fetchedModels.length > 0 ? (
                          fetchedModels.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))
                        ) : (
                          <>
                            <option value="custom-model">custom-model (Default)</option>
                            <option value="meta-llama/llama-3-8b-instruct">llama-3-8b-instruct</option>
                            <option value="meta-llama/llama-3-70b-instruct">llama-3-70b-instruct</option>
                            <option value="mistralai/mixtral-8x7b-instruct">mixtral-8x7b-instruct</option>
                          </>
                        )}
                      </select>
                      <button
                        type="button"
                        onClick={() => fetchCustomModels(aiCustomEndpoint, aiCustomKey)}
                        disabled={isLoadingModels || !aiCustomEndpoint}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition ${
                          isDark
                            ? 'border-zinc-700 hover:bg-zinc-800 text-zinc-200 disabled:opacity-50'
                            : 'border-zinc-200 hover:bg-zinc-100 text-zinc-700 disabled:opacity-50'
                        }`}
                      >
                        {isLoadingModels ? 'Fetching...' : 'Fetch'}
                      </button>
                    </div>
                    {fetchError && (
                      <div className="text-[10px] text-red-500 font-medium">
                        {fetchError}
                      </div>
                    )}
                    <div className="flex items-center space-x-2">
                      <span className="text-[10px] text-zinc-400">Or type name:</span>
                      <input
                        type="text"
                        value={aiModel}
                        onChange={(e) => setAiModel(e.target.value)}
                        placeholder="Enter model name..."
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200' : 'bg-white border-zinc-200 focus:border-blue-500'}`}
                      />
                    </div>
                  </div>
                ) : (
                  <select
                    data-testid="settings-ai-model-select"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200 focus:border-zinc-750' : 'bg-white border-zinc-200 text-zinc-850 focus:border-blue-500'}`}
                  >
                    {aiProvider === 'Ollama' && (
                      <>
                        <option value="llama3:latest">llama3</option>
                        <option value="codellama:7b">codellama</option>
                        <option value="deepseek-coder">deepseek</option>
                      </>
                    )}
                    {aiProvider === 'OpenAI' && (
                      <>
                        <option value="gpt-4o">gpt-4o</option>
                        <option value="gpt-4-turbo">gpt-4-turbo</option>
                        <option value="gpt-3.5-turbo">gpt-3.5-turbo</option>
                      </>
                    )}
                    {aiProvider === 'Anthropic' && (
                      <>
                        <option value="claude-3-5-sonnet-20240620">claude-3-5-sonnet</option>
                        <option value="claude-3-opus-20240229">claude-3-opus</option>
                        <option value="claude-3-haiku-20240307">claude-3-haiku</option>
                      </>
                    )}
                    {aiProvider === 'Google' && (
                      <>
                        <option value="gemini-1.5-pro">gemini-1.5-pro</option>
                        <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                      </>
                    )}
                  </select>
                )}
              </div>

              {aiProvider === 'Custom' && (
                <div>
                  <label className="block mb-1 text-zinc-500">Custom Base URL (Endpoint)</label>
                  <input
                    type="text"
                    data-testid="settings-ai-custom-endpoint-input"
                    value={aiCustomEndpoint}
                    onChange={(e) => setAiCustomEndpoint(e.target.value)}
                    placeholder="http://localhost:11434/v1"
                    className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200' : 'bg-white border-zinc-200 focus:border-blue-500'}`}
                  />
                </div>
              )}

              {aiProvider !== 'Ollama' && (
                <div>
                  <label className="block mb-1 text-zinc-500">
                    {aiProvider === 'OpenAI' ? 'OpenAI API Key' : 
                     aiProvider === 'Anthropic' ? 'Anthropic API Key' : 
                     aiProvider === 'Google' ? 'Gemini API Key' : 'Custom Endpoint API Key'}
                  </label>
                  <input
                    type="password"
                    data-testid={aiProvider === 'OpenAI' ? 'openai-key-input' : 
                                 aiProvider === 'Anthropic' ? 'anthropic-key-input' : 
                                 aiProvider === 'Google' ? 'gemini-key-input' : 'settings-ai-custom-key-input'}
                    value={aiProvider === 'OpenAI' ? openaiKey : 
                           aiProvider === 'Anthropic' ? anthropicKey : 
                           aiProvider === 'Google' ? geminiKey : aiCustomKey}
                    onChange={(e) => {
                      const val = e.target.value
                      if (aiProvider === 'OpenAI') setOpenaiKey(val)
                      else if (aiProvider === 'Anthropic') setAnthropicKey(val)
                      else if (aiProvider === 'Google') setGeminiKey(val)
                      else if (aiProvider === 'Custom') setAiCustomKey(val)
                    }}
                    placeholder="Key credentials..."
                    className={`w-full rounded-lg px-2.5 py-1.5 transition border focus:outline-none ${isDark ? 'bg-zinc-850 border-zinc-750 text-zinc-200' : 'bg-white border-zinc-200'}`}
                  />
                </div>
              )}
            </div>
          </div>

          <hr className={isDark ? 'border-zinc-800' : 'border-zinc-200'} />

          {/* Backup & Restore */}
          <div className="space-y-3">
            <div className="font-semibold text-sm flex items-center space-x-1.5">
              <HardDrive className="h-4 w-4 text-blue-500" />
              <span>Backup & Restore Config</span>
            </div>
            {settingsStatus && (
              <div className={`p-2.5 rounded border text-[11px] font-mono ${isDark ? 'bg-zinc-950/40 border-zinc-850 text-zinc-400' : 'bg-zinc-50 border-zinc-200 text-zinc-650'}`} data-testid="settings-status-alert">
                {settingsStatus}
              </div>
            )}
            <div className="flex space-x-3">
              <button 
                onClick={handleSettingsImport}
                data-testid="settings-import-btn"
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2 font-semibold text-center transition shadow"
              >
                Import Settings
              </button>
              <button 
                onClick={handleSettingsExport}
                data-testid="settings-export-btn"
                className={`flex-1 rounded-lg py-2 font-semibold text-center transition border ${
                  isDark ? 'bg-zinc-800 hover:bg-zinc-750 border-zinc-700 text-white' : 'bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700'
                }`}
              >
                Export Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
