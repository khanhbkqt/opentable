let keytar: any;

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

const memoryStore = new InMemoryStore();

export const keychain = {
  async getPassword(service: string, account: string): Promise<string | null> {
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
