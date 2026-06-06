import { create } from 'zustand'

export interface SavedConnection {
  id: string
  name: string
  type: string
  host: string
  port: number
  database: string
  user: string
  group: string
  ssl?: boolean
  ssh?: boolean
  sshHost?: string
  sshUser?: string
  sshPassword?: string
  sshPassphrase?: string
  password?: string
  color?: string
  tags?: string[]
  safeModeLevel?: number
  totpSecret?: string
  sshPort?: number
  sshAuthMethod?: string
  sshPrivateKeyPath?: string
  sshTotpSecret?: string
  sshForwardAgent?: boolean
  sshProxyJump?: string
  savePassword?: boolean
  saveSshPassword?: boolean
  saveSshPassphrase?: boolean
}

export interface ConnectionFormState {
  formId: string
  formName: string
  formType: string
  formHost: string
  formPort: number
  formDatabase: string
  formUser: string
  formPassword: string
  formGroup: string
  formSsl: boolean
  formSsh: boolean
  formSshHost: string
  formSshUser: string
  formSshPassword?: string
  formSshPassphrase?: string
  formColor: string
  formTags: string[]
  formSafeModeLevel: number
  formTotpSecret: string
  formSshPort: number
  formSshAuthMethod: string
  formSshPrivateKeyPath: string
  formSshTotpSecret: string
  formSshForwardAgent: boolean
  formSshProxyJump: string
  formSavePassword: boolean
  formSaveSshPassword: boolean
  formSaveSshPassphrase: boolean
}

export interface ConnectionState extends ConnectionFormState {
  connections: SavedConnection[]
  selectedGroup: string
  activeConnectionId: string
  connectionStatus: string
  connectionError: string
  schemaTables: { name: string; columns: any[] }[]
  schemaFilter: string
  databases: string[]
  connectedConnections: Record<string, string> // maps savedConnectionId -> active connectionId
  schemaCache: Record<string, { tables: any[]; databases: string[] }>
}

export interface ConnectionActions {
  setConnections: (connections: SavedConnection[]) => void
  setSelectedGroup: (group: string) => void
  setActiveConnectionId: (id: string) => void
  setConnectionStatus: (status: string) => void
  setConnectionError: (error: string) => void
  setFormState: (updates: Partial<ConnectionFormState>) => void
  setSchemaTables: (tables: any[]) => void
  setSchemaFilter: (filter: string) => void
  selectConnection: (conn: SavedConnection) => void
  resetForm: () => void
  setDatabases: (databases: string[]) => void
  setConnectedConnection: (savedId: string, activeId: string) => void
  removeConnectedConnection: (savedId: string) => void
  setSchemaCache: (connectionId: string, tables: any[], databases: string[]) => void
  moveConnectionToGroup: (connectionId: string, newGroup: string) => void
}

const defaultFormState: ConnectionFormState = {
  formId: '',
  formName: 'New Connection',
  formType: 'PostgreSQL',
  formHost: 'localhost',
  formPort: 5432,
  formDatabase: 'test',
  formUser: 'admin',
  formPassword: 'password',
  formGroup: 'Development',
  formSsl: false,
  formSsh: false,
  formSshHost: 'ssh.server.com',
  formSshUser: 'sshuser',
  formSshPassword: '',
  formSshPassphrase: '',
  formColor: 'gray',
  formTags: [],
  formSafeModeLevel: 0,
  formTotpSecret: '',
  formSshPort: 22,
  formSshAuthMethod: 'password',
  formSshPrivateKeyPath: '',
  formSshTotpSecret: '',
  formSshForwardAgent: false,
  formSshProxyJump: '',
  formSavePassword: true,
  formSaveSshPassword: true,
  formSaveSshPassphrase: true,
}

export const useConnectionStore = create<ConnectionState & ConnectionActions>((set) => ({
  ...defaultFormState,
  connections: [
    { id: '1', name: 'Local Postgres', type: 'PostgreSQL', host: 'localhost', port: 5432, database: 'production', user: 'postgres', group: 'Production', color: 'red', tags: ['production', 'main'] },
    { id: '2', name: 'SQLite DB', type: 'SQLite', host: 'localhost', port: 0, database: 'app.db', user: '', group: 'Development', color: 'blue', tags: ['dev', 'local'] }
  ],
  selectedGroup: 'All',
  activeConnectionId: '',
  connectionStatus: 'Disconnected',
  connectionError: '',
  schemaTables: [],
  schemaFilter: '',
  databases: [],
  connectedConnections: {},
  schemaCache: {},

  setConnections: (connections) => set({ connections }),
  setSelectedGroup: (group) => set({ selectedGroup: group }),
  setActiveConnectionId: (id) => set({ activeConnectionId: id }),
  setConnectionStatus: (status) => set({ connectionStatus: status }),
  setConnectionError: (error) => set({ connectionError: error }),
  setFormState: (updates) => set((state) => ({ ...state, ...updates })),
  setSchemaTables: (tables) => set({ schemaTables: tables }),
  setSchemaFilter: (filter) => set({ schemaFilter: filter }),
  setDatabases: (databases) => set({ databases }),
  setConnectedConnection: (savedId, activeId) => set((state) => ({
    connectedConnections: { ...state.connectedConnections, [savedId]: activeId }
  })),
  removeConnectedConnection: (savedId) => set((state) => {
    const next = { ...state.connectedConnections }
    delete next[savedId]
    return { connectedConnections: next }
  }),
  setSchemaCache: (connectionId, tables, databases) => set((state) => ({
    schemaCache: {
      ...state.schemaCache,
      [connectionId]: { tables, databases }
    }
  })),
  moveConnectionToGroup: (connectionId, newGroup) => set((state) => ({
    connections: state.connections.map((c) =>
      c.id === connectionId ? { ...c, group: newGroup } : c
    )
  })),
  selectConnection: (conn) => set((state) => ({
    ...state,
    formId: conn.id,
    formName: conn.name,
    formType: conn.type,
    formHost: conn.host,
    formPort: conn.port,
    formDatabase: conn.database,
    formUser: conn.user,
    formGroup: conn.group,
    formPassword: conn.password || '',
    formSavePassword: conn.savePassword !== undefined ? conn.savePassword : true,
    formSsl: conn.ssl || false,
    formSsh: conn.ssh || false,
    formSshHost: conn.sshHost || '',
    formSshUser: conn.sshUser || '',
    formSshPassword: conn.sshPassword || '',
    formSaveSshPassword: conn.saveSshPassword !== undefined ? conn.saveSshPassword : true,
    formSshPassphrase: conn.sshPassphrase || '',
    formSaveSshPassphrase: conn.saveSshPassphrase !== undefined ? conn.saveSshPassphrase : true,
    formColor: conn.color || 'gray',
    formTags: conn.tags || [],
    formSafeModeLevel: conn.safeModeLevel !== undefined ? conn.safeModeLevel : 0,
    formTotpSecret: conn.totpSecret || '',
    formSshPort: conn.sshPort || 22,
    formSshAuthMethod: conn.sshAuthMethod || 'password',
    formSshPrivateKeyPath: conn.sshPrivateKeyPath || '',
    formSshTotpSecret: conn.sshTotpSecret || '',
    formSshForwardAgent: conn.sshForwardAgent || false,
    formSshProxyJump: conn.sshProxyJump || '',
    connectionError: ''
  })),
  resetForm: () => set((state) => ({ ...state, ...defaultFormState })),
}))
