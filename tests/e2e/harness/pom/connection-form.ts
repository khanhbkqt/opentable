import { Page, Locator } from '@playwright/test';

export class ConnectionFormPOM {
  readonly page: Page;
  readonly nameInput: Locator;
  readonly typeSelect: Locator;
  readonly groupInput: Locator;
  readonly hostInput: Locator;
  readonly portInput: Locator;
  readonly userInput: Locator;
  readonly passwordInput: Locator;
  readonly sqlitePathInput: Locator;
  readonly databaseInput: Locator;
  readonly sslToggle: Locator;
  readonly sshToggle: Locator;
  readonly sshHostInput: Locator;
  readonly sshUserInput: Locator;
  readonly saveBtn: Locator;
  readonly connectBtn: Locator;
  readonly disconnectBtn: Locator;
  readonly connectionList: Locator;
  readonly errorAlert: Locator;
  readonly statusSpan: Locator;

  constructor(page: Page) {
    this.page = page;
    this.nameInput = page.locator('[data-testid="conn-name"]');
    this.typeSelect = page.locator('[data-testid="conn-type"]');
    this.groupInput = page.locator('[data-testid="conn-group"]');
    this.hostInput = page.locator('[data-testid="conn-host"]');
    this.portInput = page.locator('[data-testid="conn-port"]');
    this.userInput = page.locator('[data-testid="conn-user"]');
    this.passwordInput = page.locator('[data-testid="conn-password"]');
    this.sqlitePathInput = page.locator('[data-testid="conn-sqlite-path"]');
    this.databaseInput = page.locator('[data-testid="conn-database"]');
    this.sslToggle = page.locator('[data-testid="conn-ssl"]');
    this.sshToggle = page.locator('[data-testid="conn-ssh"]');
    this.sshHostInput = page.locator('[data-testid="conn-ssh-host"]');
    this.sshUserInput = page.locator('[data-testid="conn-ssh-user"]');
    this.saveBtn = page.locator('[data-testid="conn-save-btn"]');
    this.connectBtn = page.locator('[data-testid="conn-connect-btn"]');
    this.disconnectBtn = page.locator('[data-testid="conn-disconnect-btn"]');
    this.connectionList = page.locator('[data-testid="connection-list"]');
    this.errorAlert = page.locator('[data-testid="connection-error-alert"]');
    this.statusSpan = page.locator('[data-testid="connection-status-span"]');
  }

  async fillForm(details: {
    name?: string;
    type?: string;
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    sqlitePath?: string;
    group?: string;
    database?: string;
  }) {
    if (details.name) await this.nameInput.fill(details.name);
    if (details.type) await this.typeSelect.selectOption(details.type);
    if (details.group) await this.groupInput.fill(details.group);
    
    if (details.type === 'SQLite') {
      if (details.sqlitePath) await this.sqlitePathInput.fill(details.sqlitePath);
    } else {
      if (details.host) await this.hostInput.fill(details.host);
      if (details.port) await this.portInput.fill(String(details.port));
      if (details.user !== undefined) await this.userInput.fill(details.user);
      if (details.password !== undefined) await this.passwordInput.fill(details.password);
      if (details.database && details.type !== 'Redis') {
        await this.databaseInput.fill(details.database);
      }
    }
  }

  async save() {
    await this.saveBtn.click();
  }

  async connect(waitForConnection = true) {
    await this.connectBtn.click();
    if (!waitForConnection) return;
    try {
      await Promise.race([
        this.page.waitForSelector('[data-testid="connection-status-span"]:has-text("Connected to")', { state: 'visible', timeout: 5000 }),
        this.page.waitForSelector('[data-testid="connection-error-alert"]', { state: 'visible', timeout: 5000 })
      ]);
    } catch (e) {
      // Fallback/timeout: ignore to let specific test assertions handle results
    }
  }

  async disconnect() {
    const isModalVisible = await this.disconnectBtn.isVisible();
    if (!isModalVisible) {
      await this.page.locator('header').getByText('OpenTable').first().click({ force: true });
      await this.disconnectBtn.waitFor({ state: 'visible', timeout: 5000 });
    }
    await this.disconnectBtn.click();
  }

  async selectConnection(name: string) {
    await this.connectionList.locator('[data-testid="connection-item"]', { hasText: name }).first().click();
  }

  async deleteConnection(name: string) {
    const item = this.connectionList.locator('[data-testid="connection-item"]', { hasText: name }).first();
    await item.locator('[data-testid="conn-delete-btn"]').click();
  }
}
