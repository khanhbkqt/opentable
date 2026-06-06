import fs from 'fs/promises';
import { app } from 'electron';
import { join } from 'path';
import { keychain } from './keychain';

const SETTINGS_FILE_NAME = 'settings.json';

function getSettingsPath(): string {
  try {
    return join(app.getPath('userData'), SETTINGS_FILE_NAME);
  } catch (e) {
    return join(process.cwd(), SETTINGS_FILE_NAME);
  }
}

const WINDOW_STATE_FILE_NAME = 'window-state.json';

function getWindowStatePath(): string {
  try {
    return join(app.getPath('userData'), WINDOW_STATE_FILE_NAME);
  } catch (e) {
    return join(process.cwd(), WINDOW_STATE_FILE_NAME);
  }
}

export async function loadWindowState(): Promise<{ width: number; height: number; x?: number; y?: number; isMaximized?: boolean } | null> {
  try {
    const path = getWindowStatePath();
    const data = await fs.readFile(path, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    return null;
  }
}

export async function saveWindowState(state: { width: number; height: number; x?: number; y?: number; isMaximized?: boolean }): Promise<void> {
  try {
    const path = getWindowStatePath();
    await fs.writeFile(path, JSON.stringify(state, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save window state:', e);
  }
}

const DEFAULT_SETTINGS = {
  connections: [
    { id: '1', name: 'Local Postgres', type: 'PostgreSQL', host: 'localhost', port: 5432, database: 'production', user: 'postgres', group: 'Production' },
    { id: '2', name: 'Stage MySQL', type: 'MySQL', host: '127.0.0.1', port: 3306, database: 'staging', user: 'root', group: 'Staging' }
  ]
};

export async function loadLocalSettings(): Promise<Record<string, any>> {
  const path = getSettingsPath();
  try {
    const data = await fs.readFile(path, 'utf-8');
    const settings = JSON.parse(data);

    if (Array.isArray(settings.connections)) {
      for (const conn of settings.connections) {
        const connId = conn.id;
        if (!connId) continue;

        const dbPassword = await keychain.getPassword('OpenTable', `connection:${connId}:dbPassword`);
        if (dbPassword !== null) {
          conn.password = dbPassword;
          if (conn.savePassword === undefined) {
            conn.savePassword = true;
          }
        } else if (conn.savePassword === undefined) {
          conn.savePassword = false;
        }

        const sshPassword = await keychain.getPassword('OpenTable', `connection:${connId}:sshPassword`);
        if (sshPassword !== null) {
          conn.sshPassword = sshPassword;
          if (conn.saveSshPassword === undefined) {
            conn.saveSshPassword = true;
          }
        } else if (conn.saveSshPassword === undefined) {
          conn.saveSshPassword = false;
        }

        const sshPassphrase = await keychain.getPassword('OpenTable', `connection:${connId}:sshPassphrase`);
        if (sshPassphrase !== null) {
          conn.sshPassphrase = sshPassphrase;
          if (conn.saveSshPassphrase === undefined) {
            conn.saveSshPassphrase = true;
          }
        } else if (conn.saveSshPassphrase === undefined) {
          conn.saveSshPassphrase = false;
        }

        const totpSecret = await keychain.getPassword('OpenTable', `connection:${connId}:totpSecret`);
        if (totpSecret !== null) {
          conn.totpSecret = totpSecret;
        }

        const sshTotpSecret = await keychain.getPassword('OpenTable', `connection:${connId}:sshTotpSecret`);
        if (sshTotpSecret !== null) {
          conn.sshTotpSecret = sshTotpSecret;
        }
      }
    }

    return settings;
  } catch (e) {
    await saveLocalSettings(DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }
}

export async function saveLocalSettings(settings: Record<string, any>): Promise<void> {
  const path = getSettingsPath();

  // Read old settings first
  let oldSettings: any = null;
  try {
    const oldData = await fs.readFile(path, 'utf-8');
    oldSettings = JSON.parse(oldData);
  } catch (e) {
    // Ignore read errors
  }

  // Delete credentials of deleted connections
  if (oldSettings && Array.isArray(oldSettings.connections)) {
    const newConnIds = new Set((settings.connections || []).map((c: any) => c.id).filter(Boolean));
    for (const oldConn of oldSettings.connections) {
      if (oldConn && oldConn.id && !newConnIds.has(oldConn.id)) {
        await keychain.deletePassword('OpenTable', `connection:${oldConn.id}:dbPassword`);
        await keychain.deletePassword('OpenTable', `connection:${oldConn.id}:sshPassword`);
        await keychain.deletePassword('OpenTable', `connection:${oldConn.id}:sshPassphrase`);
        await keychain.deletePassword('OpenTable', `connection:${oldConn.id}:totpSecret`);
        await keychain.deletePassword('OpenTable', `connection:${oldConn.id}:sshTotpSecret`);
      }
    }
  }

  // Clone settings
  const clonedSettings = JSON.parse(JSON.stringify(settings));

  // Save credentials to keychain and strip from the cloned settings
  if (Array.isArray(clonedSettings.connections)) {
    for (const conn of clonedSettings.connections) {
      const connId = conn.id;
      if (!connId) continue;

      if (conn.savePassword === false) {
        await keychain.deletePassword('OpenTable', `connection:${connId}:dbPassword`);
        delete conn.password;
      } else if (conn.password !== undefined && conn.password !== null) {
        await keychain.setPassword('OpenTable', `connection:${connId}:dbPassword`, conn.password);
        delete conn.password;
      }

      if (conn.saveSshPassword === false) {
        await keychain.deletePassword('OpenTable', `connection:${connId}:sshPassword`);
        delete conn.sshPassword;
      } else if (conn.sshPassword !== undefined && conn.sshPassword !== null) {
        await keychain.setPassword('OpenTable', `connection:${connId}:sshPassword`, conn.sshPassword);
        delete conn.sshPassword;
      }

      if (conn.saveSshPassphrase === false) {
        await keychain.deletePassword('OpenTable', `connection:${connId}:sshPassphrase`);
        delete conn.sshPassphrase;
      } else if (conn.sshPassphrase !== undefined && conn.sshPassphrase !== null) {
        await keychain.setPassword('OpenTable', `connection:${connId}:sshPassphrase`, conn.sshPassphrase);
        delete conn.sshPassphrase;
      }

      if (conn.totpSecret !== undefined && conn.totpSecret !== null) {
        await keychain.setPassword('OpenTable', `connection:${connId}:totpSecret`, conn.totpSecret);
        delete conn.totpSecret;
      }
      if (conn.sshTotpSecret !== undefined && conn.sshTotpSecret !== null) {
        await keychain.setPassword('OpenTable', `connection:${connId}:sshTotpSecret`, conn.sshTotpSecret);
        delete conn.sshTotpSecret;
      }
    }
  }

  await fs.writeFile(path, JSON.stringify(clonedSettings, null, 2), 'utf-8');
}


export async function importSettings(filePath: string): Promise<{ success: boolean; error?: string; settings?: Record<string, any> }> {
  try {
    const data = await fs.readFile(filePath, 'utf-8');
    const settings = JSON.parse(data);
    await saveLocalSettings(settings);
    const loadedSettings = await loadLocalSettings();
    return { success: true, settings: loadedSettings };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function exportSettings(filePath: string): Promise<{ success: boolean; error?: string }> {
  try {
    const settings = await loadLocalSettings();
    await fs.writeFile(filePath, JSON.stringify(settings, null, 2), 'utf-8');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || String(err) };
  }
}
