import { join } from 'path';
import fs from 'fs/promises';

const isElectron = typeof process !== 'undefined' && process.versions && !!process.versions.electron;

let keytar: any;
let app: any = null;
let safeStorage: any = null;

if (isElectron) {
  try {
    const electron = require('electron');
    app = electron.app;
    safeStorage = electron.safeStorage;
  } catch (e) {
    console.warn('Failed to load Electron modules in keychain.ts', e);
  }
}

// In development mode, keytar may throw unhandled Napi::Error (C++ exception) on
// unsigned macOS apps, crashing the Electron process. Skip it in dev mode.
const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

if (!isDev) {
  try {
    // Use dynamic require so that import errors don't crash the application start
    keytar = require('keytar');
  } catch (e) {
    console.warn('Failed to load keytar. Falling back to in-memory credential store.', e);
  }
}

const useSafeStorage = safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable();

function getCredentialsPath(): string {
  if (app) {
    try {
      return join(app.getPath('userData'), 'credentials.json');
    } catch (e) {
      // App is not ready or userData is not available
    }
  }
  return join(process.cwd(), 'credentials.json');
}

class InMemoryStore {
  private store = new Map<string, string>();

  private getKey(service: string, account: string): string {
    return `${service}::${account}`;
  }

  async getPassword(service: string, account: string): Promise<string | null> {
    return this.store.get(this.getKey(service, account)) ?? null;
  }

  async setPassword(service: string, account: string, password: string): Promise<void> {
    this.store.set(this.getKey(service, account), password);
  }

  async deletePassword(service: string, account: string): Promise<boolean> {
    return this.store.delete(this.getKey(service, account));
  }
}

class SafeStorageStore {
  private cache = new Map<string, string>();
  private loaded = false;

  private getKey(service: string, account: string): string {
    return `${service}::${account}`;
  }

  private async load() {
    if (this.loaded) return;
    try {
      const path = getCredentialsPath();
      const content = await fs.readFile(path, 'utf-8');
      const data = JSON.parse(content);
      for (const [key, value] of Object.entries(data)) {
        if (typeof value === 'string') {
          try {
            const decrypted = safeStorage.decryptString(Buffer.from(value, 'hex'));
            this.cache.set(key, decrypted);
          } catch (decErr) {
            console.warn('Failed to decrypt credential key:', key, decErr);
          }
        }
      }
    } catch (e) {
      // Ignore read errors
    }
    this.loaded = true;
  }

  private async save() {
    try {
      const data: Record<string, string> = {};
      for (const [key, value] of this.cache.entries()) {
        try {
          const encrypted = safeStorage.encryptString(value).toString('hex');
          data[key] = encrypted;
        } catch (encErr) {
          console.warn('Failed to encrypt credential key:', key, encErr);
        }
      }
      const path = getCredentialsPath();
      await fs.writeFile(path, JSON.stringify(data, null, 2), 'utf-8');
    } catch (e) {
      console.error('Failed to save encrypted credentials:', e);
    }
  }

  async getPassword(service: string, account: string): Promise<string | null> {
    await this.load();
    return this.cache.get(this.getKey(service, account)) ?? null;
  }

  async setPassword(service: string, account: string, password: string): Promise<void> {
    await this.load();
    this.cache.set(this.getKey(service, account), password);
    await this.save();
  }

  async deletePassword(service: string, account: string): Promise<boolean> {
    await this.load();
    const deleted = this.cache.delete(this.getKey(service, account));
    if (deleted) {
      await this.save();
    }
    return deleted;
  }
}

const memoryStore = new InMemoryStore();
const safeStorageStore = new SafeStorageStore();

export const keychain = {
  async getPassword(service: string, account: string): Promise<string | null> {
    if (useSafeStorage && process.env.TEST_MODE !== 'true') {
      return safeStorageStore.getPassword(service, account);
    }
    if (keytar && process.env.TEST_MODE !== 'true') {
      try {
        return await keytar.getPassword(service, account);
      } catch (e) {
        console.warn(`keytar.getPassword failed for ${service}:${account}. Disabling keytar.`, e);
        keytar = null; // prevent future calls that may cause Napi::Error crashes
      }
    }
    return memoryStore.getPassword(service, account);
  },

  async setPassword(service: string, account: string, password: string): Promise<void> {
    if (useSafeStorage && process.env.TEST_MODE !== 'true') {
      await safeStorageStore.setPassword(service, account, password);
      return;
    }
    if (keytar && process.env.TEST_MODE !== 'true') {
      try {
        await keytar.setPassword(service, account, password);
        return;
      } catch (e) {
        console.warn(`keytar.setPassword failed for ${service}:${account}. Disabling keytar.`, e);
        keytar = null; // prevent future calls that may cause Napi::Error crashes
      }
    }
    await memoryStore.setPassword(service, account, password);
  },

  async deletePassword(service: string, account: string): Promise<boolean> {
    if (useSafeStorage && process.env.TEST_MODE !== 'true') {
      return safeStorageStore.deletePassword(service, account);
    }
    if (keytar && process.env.TEST_MODE !== 'true') {
      try {
        return await keytar.deletePassword(service, account);
      } catch (e) {
        console.warn(`keytar.deletePassword failed for ${service}:${account}. Disabling keytar.`, e);
        keytar = null; // prevent future calls that may cause Napi::Error crashes
      }
    }
    return memoryStore.deletePassword(service, account);
  }
};

