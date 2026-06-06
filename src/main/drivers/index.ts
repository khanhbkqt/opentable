import { ConnectionConfig, QueryOptions, QueryResult, DatabaseSchema } from '../../shared/types';
import { PostgresDriver } from './postgres';
import { MysqlDriver } from './mysql';
import { SqliteDriver } from './sqlite';
import { RedisDriver } from './redis';
import { MongodbDriver } from './mongodb';
import { ClickhouseDriver } from './clickhouse';
import { SshTunnel } from '../services/ssh';

interface IDriver {
  connect(config: ConnectionConfig): Promise<void>;
  disconnect(): Promise<void>;
  executeQuery(sql: string, options?: QueryOptions): Promise<QueryResult>;
  getSchema(): Promise<DatabaseSchema>;
  ping(): Promise<boolean>;
}

const activeConnections = new Map<string, { driver: IDriver; config: ConnectionConfig; closeTunnel?: () => Promise<void> }>();

export function dbGetConfig(connectionId: string): ConnectionConfig | undefined {
  return activeConnections.get(connectionId)?.config;
}

export function dbIsConnected(connectionId: string): boolean {
  return activeConnections.has(connectionId);
}

export function dbGetActiveConnections(): string[] {
  return Array.from(activeConnections.keys());
}

export async function dbConnect(config: ConnectionConfig): Promise<{ success: boolean; error?: string; connectionId: string }> {
  let driver: IDriver;

  switch (config.type) {
    case 'PostgreSQL':
      driver = new PostgresDriver();
      break;
    case 'MySQL':
      driver = new MysqlDriver();
      break;
    case 'SQLite':
      driver = new SqliteDriver();
      break;
    case 'Redis':
      driver = new RedisDriver();
      break;
    case 'MongoDB':
      driver = new MongodbDriver();
      break;
    case 'ClickHouse':
      driver = new ClickhouseDriver();
      break;
    default:
      return { success: false, error: `Unsupported database type: ${config.type}`, connectionId: '' };
  }

  const isSshEnabled = config.ssh === true || !!config.sshTunnelId;
  let closeTunnel: (() => Promise<void>) | undefined;
  const driverConfig = { ...config };

  if (isSshEnabled) {
    try {
      const sshTunnel = new SshTunnel();
      const sshHost = config.sshHost || '127.0.0.1';
      const dbHost = config.host || '127.0.0.1';

      let defaultPort = 5432;
      if (config.type === 'MySQL') defaultPort = 3306;
      else if (config.type === 'MongoDB') defaultPort = 27017;
      else if (config.type === 'Redis') defaultPort = 6379;
      else if (config.type === 'ClickHouse') defaultPort = 8123;
      const dbPort = config.port || defaultPort;

      const sshConfig = {
        host: sshHost,
        port: config.sshPort || 22,
        username: config.sshUser || 'root',
        password: config.sshPassword,
        privateKeyPath: config.sshPrivateKeyPath,
        passphrase: config.sshPassphrase
      };

      const tunnelResult = await sshTunnel.establishTunnel(sshConfig, dbHost, dbPort);
      closeTunnel = tunnelResult.close;

      driverConfig.host = '127.0.0.1';
      driverConfig.port = tunnelResult.localPort;
    } catch (sshErr: any) {
      return { success: false, error: `SSH Tunnel connection failed: ${sshErr.message || String(sshErr)}`, connectionId: '' };
    }
  }

  try {
    await driver.connect(driverConfig);
    const connectionId = `conn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    activeConnections.set(connectionId, { driver, config, closeTunnel });
    return { success: true, connectionId };
  } catch (err: any) {
    if (closeTunnel) {
      try {
        await closeTunnel();
      } catch (closeErr) {
        console.error('Failed to close SSH tunnel after DB connection failure:', closeErr);
      }
    }
    return { success: false, error: err.message || String(err), connectionId: '' };
  }
}

export async function dbDisconnect(connectionId: string): Promise<void> {
  const activeConn = activeConnections.get(connectionId);
  if (activeConn) {
    try {
      await activeConn.driver.disconnect();
    } catch (e) {
      console.error('Driver disconnect error:', e);
    }
    if (activeConn.closeTunnel) {
      try {
        await activeConn.closeTunnel();
      } catch (e) {
        console.error('SSH tunnel close error:', e);
      }
    }
    activeConnections.delete(connectionId);
  }
}

export async function dbExecuteQuery(connectionId: string, sql: string, options?: QueryOptions): Promise<QueryResult> {
  const activeConn = activeConnections.get(connectionId);
  if (!activeConn) throw new Error(`No active connection found for ID: ${connectionId}`);
  return activeConn.driver.executeQuery(sql, options);
}

export async function dbGetSchema(connectionId: string): Promise<DatabaseSchema> {
  const activeConn = activeConnections.get(connectionId);
  if (!activeConn) throw new Error(`No active connection found for ID: ${connectionId}`);
  return activeConn.driver.getSchema();
}

export async function dbPing(connectionId: string): Promise<boolean> {
  const activeConn = activeConnections.get(connectionId);
  if (!activeConn) return false;
  try {
    return await activeConn.driver.ping();
  } catch (e) {
    return false;
  }
}

export async function dbReconnect(connectionId: string): Promise<boolean> {
  const activeConn = activeConnections.get(connectionId);
  if (!activeConn) return false;

  const { driver, config, closeTunnel } = activeConn;

  // Clean up old DB connection & SSH tunnel
  try {
    await driver.disconnect();
  } catch (e) {
    console.error('Error disconnecting during reconnect:', e);
  }
  if (closeTunnel) {
    try {
      await closeTunnel();
    } catch (e) {
      console.error('Error closing tunnel during reconnect:', e);
    }
  }

  // Re-establish SSH tunnel if enabled
  const isSshEnabled = config.ssh === true || !!config.sshTunnelId;
  let newCloseTunnel: (() => Promise<void>) | undefined;
  const driverConfig = { ...config };

  if (isSshEnabled) {
    try {
      const sshTunnel = new SshTunnel();
      const sshHost = config.sshHost || '127.0.0.1';
      const dbHost = config.host || '127.0.0.1';

      let defaultPort = 5432;
      if (config.type === 'MySQL') defaultPort = 3306;
      else if (config.type === 'MongoDB') defaultPort = 27017;
      else if (config.type === 'Redis') defaultPort = 6379;
      else if (config.type === 'ClickHouse') defaultPort = 8123;
      const dbPort = config.port || defaultPort;

      const sshConfig = {
        host: sshHost,
        port: config.sshPort || 22,
        username: config.sshUser || 'root',
        password: config.sshPassword,
        privateKeyPath: config.sshPrivateKeyPath,
        passphrase: config.sshPassphrase
      };

      const tunnelResult = await sshTunnel.establishTunnel(sshConfig, dbHost, dbPort);
      newCloseTunnel = tunnelResult.close;

      driverConfig.host = '127.0.0.1';
      driverConfig.port = tunnelResult.localPort;
    } catch (sshErr: any) {
      console.error('SSH Re-tunnel failed:', sshErr);
      return false;
    }
  }

  try {
    await driver.connect(driverConfig);
    // Update activeConnections mapping with new config/tunnel
    activeConnections.set(connectionId, { driver, config, closeTunnel: newCloseTunnel });
    return true;
  } catch (err: any) {
    console.error('DB Reconnect failed:', err);
    if (newCloseTunnel) {
      try {
        await newCloseTunnel();
      } catch (closeErr) {}
    }
    return false;
  }
}
