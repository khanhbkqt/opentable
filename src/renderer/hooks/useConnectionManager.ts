import { useState, useEffect } from 'react'
import { useConnectionStore } from '../stores/useConnectionStore'
import { useUIStore } from '../stores/useUIStore'
import { useTabStore } from '../stores/useTabStore'

export function useConnectionManager() {
  const {
    connections,
    setConnections,
    activeConnectionId,
    setActiveConnectionId,
    setConnectionStatus,
    setConnectionError,
    setSchemaTables,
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
    setFormState,
    setDatabases,
    connectedConnections,
    setConnectedConnection,
    removeConnectedConnection,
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
    setSchemaCache,
  } = useConnectionStore()

  const {
    setConnectionManagerOpen,
    setSettingsStatus,
    setImportedSettingsPath,
  } = useUIStore()

  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const tabs = useTabStore((s) => s.tabs)
  const activeTabId = useTabStore((s) => s.activeTabId)

  // Load settings on startup
  useEffect(() => {
    let active = true
    const initSettings = async () => {
      try {
        const loaded = await window.config.loadSettings()
        if (active && loaded) {
          if (Array.isArray(loaded.connections)) {
            setConnections(loaded.connections)
          }
          if (Array.isArray(loaded.tabs) && loaded.tabs.length > 0) {
            const cleanTabs = loaded.tabs.map((t: any) => ({
              ...t,
              results: null,
              undoStack: [],
              redoStack: []
            }))
            useTabStore.getState().setTabs(cleanTabs)
            if (loaded.activeTabId) {
              useTabStore.getState().setActiveTabId(loaded.activeTabId)
            }
          }
          const ui = useUIStore.getState()
          if (loaded.theme) ui.setTheme(loaded.theme)
          if (loaded.sidebarWidth) ui.setSidebarWidth(loaded.sidebarWidth)
          if (loaded.aiPanelWidth) ui.setAiPanelWidth(loaded.aiPanelWidth)
          if (loaded.aiProvider) ui.setAiProvider(loaded.aiProvider)
          if (loaded.aiModel) ui.setAiModel(loaded.aiModel)
          if (loaded.aiCustomEndpoint) ui.setAiCustomEndpoint(loaded.aiCustomEndpoint)
          if (loaded.aiCustomKey) ui.setAiCustomKey(loaded.aiCustomKey)
          if (loaded.openaiKey) ui.setOpenaiKey(loaded.openaiKey)
          if (loaded.anthropicKey) ui.setAnthropicKey(loaded.anthropicKey)
          if (loaded.geminiKey) ui.setGeminiKey(loaded.geminiKey)
        }
      } catch (err) {
        console.error('Failed to load settings', err)
      } finally {
        if (active) {
          setSettingsLoaded(true)
        }
      }
    }
    initSettings()
    return () => {
      active = false
    }
  }, [setConnections])

  // Save settings when connections list, tabs, activeTabId, or UI configurations change
  useEffect(() => {
    if (!settingsLoaded) return

    const save = async () => {
      try {
        const serializedTabs = tabs.map((t) => ({
          id: t.id,
          name: t.name,
          query: t.query,
          isVimMode: t.isVimMode,
          history: t.history || [],
          selectedTable: t.selectedTable,
          gridPage: t.gridPage,
          gridPageSize: t.gridPageSize,
          gridFilter: t.gridFilter,
          sortColumn: t.sortColumn,
          sortDirection: t.sortDirection,
          selectedRowIdx: t.selectedRowIdx,
          connectionId: t.connectionId,
          database: t.database,
        }))
        const ui = useUIStore.getState()
        await window.config.saveSettings({
          connections,
          tabs: serializedTabs,
          activeTabId,
          theme: ui.theme,
          sidebarWidth: ui.sidebarWidth,
          aiPanelWidth: ui.aiPanelWidth,
          aiProvider: ui.aiProvider,
          aiModel: ui.aiModel,
          aiCustomEndpoint: ui.aiCustomEndpoint,
          aiCustomKey: ui.aiCustomKey,
          openaiKey: ui.openaiKey,
          anthropicKey: ui.anthropicKey,
          geminiKey: ui.geminiKey,
        })
      } catch (err) {
        console.error('Failed to save settings', err)
      }
    }
    save()
  }, [
    settingsLoaded,
    connections,
    tabs,
    activeTabId,
    useUIStore((s) => s.theme),
    useUIStore((s) => s.sidebarWidth),
    useUIStore((s) => s.aiPanelWidth),
    useUIStore((s) => s.aiProvider),
    useUIStore((s) => s.aiModel),
    useUIStore((s) => s.aiCustomEndpoint),
    useUIStore((s) => s.aiCustomKey),
    useUIStore((s) => s.openaiKey),
    useUIStore((s) => s.anthropicKey),
    useUIStore((s) => s.geminiKey),
  ])

  // Fetch schema when activeConnectionId or active tab changes
  useEffect(() => {
    let active = true
    const activeTab = tabs.find((t) => t.id === activeTabId)
    const connId = activeTab?.connectionId || activeConnectionId
    // Only fetch schema for connections that are confirmed active in the main process.
    // activeConnectionId resets to '' on app restart, so stale tab.connectionId values
    // from persistence will never pass this guard, preventing repeated 'No active connection' errors.
    if (connId && connId === activeConnectionId) {
      window.db.getSchema(connId).then((schema) => {
        if (active) {
          setSchemaCache(connId, schema.tables, schema.databases || [])
          if (connId === activeConnectionId) {
            setSchemaTables(schema.tables)
            if (schema.databases) {
              setDatabases(schema.databases)
            } else {
              setDatabases([])
            }
          }
        }
      }).catch((err) => {
        console.error('Failed to load schema', err)
      })
    }
    return () => {
      active = false
    }
  }, [activeConnectionId, activeTabId, tabs, setSchemaTables, setDatabases, setSchemaCache])

  const handleConnect = async (isSwitchDb?: any) => {
    const shouldSwitch = isSwitchDb === true
    setConnectionError('')
    setConnectionStatus('Connecting...')
    try {
      const storeState = useConnectionStore.getState()
      const currentFormType = storeState.formType
      const currentFormHost = storeState.formHost
      const currentFormPort = storeState.formPort
      const currentFormDatabase = storeState.formDatabase
      const currentFormUser = storeState.formUser
      const currentFormPassword = storeState.formPassword
      const currentFormSsl = storeState.formSsl
      const currentFormSsh = storeState.formSsh
      const currentFormSshHost = storeState.formSshHost
      const currentFormSshUser = storeState.formSshUser
      const currentFormSshPassword = storeState.formSshPassword
      const currentFormSshPassphrase = storeState.formSshPassphrase
      const currentFormName = storeState.formName

      const result = await window.db.connect({
        type: currentFormType,
        host: currentFormHost,
        port: currentFormPort,
        database: currentFormDatabase,
        user: currentFormUser,
        password: currentFormPassword,
        ssl: currentFormSsl,
        sqlitePath: currentFormType === 'SQLite' ? currentFormDatabase : undefined,
        sshTunnelId: currentFormSsh ? 'tunnel_1' : undefined,
        ssh: currentFormSsh,
        sshHost: currentFormSshHost,
        sshUser: currentFormSshUser,
        sshPassword: currentFormSshPassword,
        sshPassphrase: currentFormSshPassphrase,
        sshPort: storeState.formSshPort,
        sshAuthMethod: storeState.formSshAuthMethod,
        sshPrivateKeyPath: storeState.formSshPrivateKeyPath,
        sshTotpSecret: storeState.formSshTotpSecret,
        sshForwardAgent: storeState.formSshForwardAgent,
        sshProxyJump: storeState.formSshProxyJump,
      })

      if (result.success) {
        // Disconnect old active connection if switching databases to prevent leaks
        const oldConnectionId = storeState.activeConnectionId
        if (shouldSwitch && oldConnectionId && oldConnectionId !== result.connectionId) {
          try {
            await window.db.disconnect(oldConnectionId)
          } catch (disconnectErr) {
            console.error('Failed to disconnect old connection during switch', disconnectErr)
          }
        }

        setActiveConnectionId(result.connectionId)
        setConnectionStatus(`Connected to ${currentFormName}`)
        
        if (formId) {
          setConnectedConnection(formId, result.connectionId)
        }

        // Bind connectionId and database to all tabs to prevent stale connection ID errors on tab switch
        const tabStore = useTabStore.getState()
        const updatedAllTabs = tabStore.tabs.map(t => ({
          ...t,
          connectionId: result.connectionId,
          database: currentFormDatabase
        }))
        tabStore.setTabs(updatedAllTabs)
        
        // Fetch new schema tables and databases list
        const schema = await window.db.getSchema(result.connectionId)
        setSchemaTables(schema.tables)
        if (schema.databases) {
          setDatabases(schema.databases)
        } else {
          setDatabases([])
        }
        
        if (shouldSwitch) {
          // Reset tabs context to stay consistent with the new database
          const tabStore = useTabStore.getState()
          const firstTable = schema.tables && schema.tables.length > 0 ? schema.tables[0].name : ''
          
          let defaultQuery = 'SELECT 1;'
          if (currentFormType === 'MongoDB') {
            defaultQuery = firstTable ? `find ${firstTable}` : '{}'
          } else if (currentFormType === 'Redis') {
            defaultQuery = 'KEYS *'
          } else {
            defaultQuery = firstTable ? `SELECT * FROM ${firstTable};` : 'SELECT 1;'
          }
          
          const updatedTabs = tabStore.tabs.map((t) => {
            if (t.id === tabStore.activeTabId) {
              return {
                ...t,
                query: defaultQuery,
                selectedTable: null,
                results: null,
                gridPage: 0,
                gridFilter: '',
                undoStack: [],
                redoStack: [],
                sortColumn: '',
                sortDirection: '' as any,
              }
            }
            return {
              ...t,
              query: '',
              selectedTable: null,
              results: null,
              gridPage: 0,
              gridFilter: '',
              undoStack: [],
              redoStack: [],
              sortColumn: '',
              sortDirection: '' as any,
            }
          })
          tabStore.setTabs(updatedTabs)
          
          // Ensure main view is switched to editor so the user sees the new query and grid
          useUIStore.getState().setActiveView('editor')
          
          // Run the default query on the active tab immediately to show consistent data
          if (defaultQuery) {
            try {
              const limit = tabStore.tabs.find(t => t.id === tabStore.activeTabId)?.gridPageSize || 5
              const queryResult = await window.db.executeQuery(result.connectionId, defaultQuery, { limit, offset: 0 })
              
              const latestTabs = useTabStore.getState().tabs.map((t) => 
                t.id === tabStore.activeTabId ? { ...t, results: queryResult } : t
              )
              useTabStore.getState().setTabs(latestTabs)
            } catch (queryErr) {
              console.error('Failed to run default query after database switch', queryErr)
            }
          }
        } else {
          // Initial connection from ConnectionModal: reset selectedTable to null so editor is visible,
          // and clear results and other pagination/grid properties to avoid stale state.
          const tabStore = useTabStore.getState()
          const updatedTabs = tabStore.tabs.map((t) => ({
            ...t,
            selectedTable: null,
            results: null,
            gridPage: 0,
            gridFilter: '',
            undoStack: [],
            redoStack: [],
            sortColumn: '',
            sortDirection: '' as any,
          }))
          tabStore.setTabs(updatedTabs)
        }
        
        setConnectionManagerOpen(false)
      } else {
        setConnectionStatus('Disconnected')
        setConnectionError(result.error || 'Connection Failed')
      }
    } catch (err: any) {
      setConnectionStatus('Disconnected')
      setConnectionError(err.message || 'Connection Failed')
    }
  }

  const handleDisconnect = async () => {
    if (activeConnectionId) {
      try {
        await window.db.disconnect(activeConnectionId)
      } catch (err) {
        console.error('Failed to disconnect', err)
      }
      const oldActiveId = activeConnectionId
      setActiveConnectionId('')
      setConnectionStatus('Disconnected')
      setSchemaTables([])
      setConnectionManagerOpen(true)
      // Clear connectionId from tabs that use it
      const tabStore = useTabStore.getState()
      const updatedTabs = tabStore.tabs.map(t => 
        t.connectionId === oldActiveId ? { ...t, connectionId: undefined } : t
      )
      tabStore.setTabs(updatedTabs)
    }
  }

  const handleDisconnectConnection = async (savedConnId: string) => {
    const activeId = connectedConnections[savedConnId]
    if (activeId) {
      try {
        await window.db.disconnect(activeId)
      } catch (err) {
        console.error('Failed to disconnect connection', err)
      }
      removeConnectedConnection(savedConnId)
      if (activeConnectionId === activeId) {
        setActiveConnectionId('')
        setConnectionStatus('Disconnected')
        setSchemaTables([])
      }
      // Clear connectionId from tabs that use it
      const tabStore = useTabStore.getState()
      const updatedTabs = tabStore.tabs.map(t => 
        t.connectionId === activeId ? { ...t, connectionId: undefined } : t
      )
      tabStore.setTabs(updatedTabs)
    }
  }

  const handleSaveConnection = () => {
    const finalName = formName.trim() || 'New Connection'
    if (formId) {
      setConnections(
        connections.map((c) =>
          c.id === formId
            ? {
                ...c,
                name: finalName,
                type: formType,
                host: formHost,
                port: formPort,
                database: formDatabase,
                user: formUser,
                group: formGroup,
                ssl: formSsl,
                ssh: formSsh,
                sshHost: formSshHost,
                sshUser: formSshUser,
                password: formPassword,
                savePassword: formSavePassword,
                sshPassword: formSshPassword,
                saveSshPassword: formSaveSshPassword,
                sshPassphrase: formSshPassphrase,
                saveSshPassphrase: formSaveSshPassphrase,
                color: formColor,
                tags: formTags,
                safeModeLevel: formSafeModeLevel,
                totpSecret: formTotpSecret,
                sshPort: formSshPort,
                sshAuthMethod: formSshAuthMethod,
                sshPrivateKeyPath: formSshPrivateKeyPath,
                sshTotpSecret: formSshTotpSecret,
                sshForwardAgent: formSshForwardAgent,
                sshProxyJump: formSshProxyJump,
              }
            : c
        )
      )
    } else {
      const newConn = {
        id: `conn_${Date.now()}`,
        name: finalName,
        type: formType,
        host: formHost,
        port: formPort,
        database: formDatabase,
        user: formUser,
        group: formGroup,
        ssl: formSsl,
        ssh: formSsh,
        sshHost: formSshHost,
        sshUser: formSshUser,
        password: formPassword,
        savePassword: formSavePassword,
        sshPassword: formSshPassword,
        saveSshPassword: formSaveSshPassword,
        sshPassphrase: formSshPassphrase,
        saveSshPassphrase: formSaveSshPassphrase,
        color: formColor,
        tags: formTags,
        safeModeLevel: formSafeModeLevel,
        totpSecret: formTotpSecret,
        sshPort: formSshPort,
        sshAuthMethod: formSshAuthMethod,
        sshPrivateKeyPath: formSshPrivateKeyPath,
        sshTotpSecret: formSshTotpSecret,
        sshForwardAgent: formSshForwardAgent,
        sshProxyJump: formSshProxyJump,
      }
      setConnections([...connections, newConn])
      setFormState({ formId: newConn.id })
    }
  }

  const handleDeleteConnection = (id: string) => {
    setConnections(connections.filter((c) => c.id !== id))
    if (formId === id) {
      setFormState({ formId: '' })
    }
  }

  const handleSettingsImport = async () => {
    setSettingsStatus('Importing settings...')
    try {
      const result = (await window.config.importSettings('')) as any
      if (result.success) {
        setSettingsStatus('Settings imported successfully')
        setImportedSettingsPath(result.filePath || '/dummy/path/settings.json')
        if (result.settings && Array.isArray(result.settings.connections)) {
          const importedConns = result.settings.connections.map(
            (c: any, index: number) => ({
              id: `conn_imported_${Date.now()}_${index}`,
              name: c.name || 'Imported Connection',
              type: c.type || 'PostgreSQL',
              host: c.host || 'localhost',
              port: c.port || 5432,
              database: c.database || 'test',
              user: c.user || 'admin',
              group: c.group || 'Development',
              ssl: c.ssl || false,
              ssh: c.ssh || false,
              sshHost: c.sshHost || '',
              sshUser: c.sshUser || '',
              password: c.password || '',
              savePassword: c.savePassword !== undefined ? c.savePassword : true,
              sshPassword: c.sshPassword || '',
              saveSshPassword: c.saveSshPassword !== undefined ? c.saveSshPassword : true,
              sshPassphrase: c.sshPassphrase || '',
              saveSshPassphrase: c.saveSshPassphrase !== undefined ? c.saveSshPassphrase : true,
              color: c.color || 'gray',
              tags: c.tags || [],
              safeModeLevel: c.safeModeLevel !== undefined ? c.safeModeLevel : 1,
              totpSecret: c.totpSecret || '',
              sshPort: c.sshPort || 22,
              sshAuthMethod: c.sshAuthMethod || 'password',
              sshPrivateKeyPath: c.sshPrivateKeyPath || '',
              sshTotpSecret: c.sshTotpSecret || '',
              sshForwardAgent: c.sshForwardAgent || false,
              sshProxyJump: c.sshProxyJump || '',
            })
          )
          setConnections([...connections, ...importedConns])
        }
        if (result.settings && Array.isArray(result.settings.tabs) && result.settings.tabs.length > 0) {
          const cleanTabs = result.settings.tabs.map((t: any) => ({
            ...t,
            results: null,
            undoStack: [],
            redoStack: []
          }))
          useTabStore.getState().setTabs(cleanTabs)
          if (result.settings.activeTabId) {
            useTabStore.getState().setActiveTabId(result.settings.activeTabId)
          }
        }
      } else {
        setSettingsStatus(`Import failed: ${result.error}`)
      }
    } catch (err: any) {
      setSettingsStatus(`Import failed: ${err.message}`)
    }
  }

  const handleSettingsExport = async () => {
    setSettingsStatus('Exporting settings...')
    try {
      const result = (await window.config.exportSettings('')) as any
      if (result.success) {
        const pathUsed = result.filePath || '/dummy/path/settings_export.json'
        setSettingsStatus(`Settings exported successfully to ${pathUsed}`)
      } else {
        setSettingsStatus(`Export failed: ${result.error}`)
      }
    } catch (err: any) {
      setSettingsStatus(`Export failed: ${err.message}`)
    }
  }

  return {
    handleConnect,
    handleDisconnect,
    handleDisconnectConnection,
    handleSaveConnection,
    handleDeleteConnection,
    handleSettingsImport,
    handleSettingsExport,
  }
}
