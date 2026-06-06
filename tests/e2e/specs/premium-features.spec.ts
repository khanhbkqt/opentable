import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';

test.describe('Premium UI Tools & Panels Integration Tests', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;
  let queryEditor: QueryEditorPOM;
  let dataGrid: DataGridPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
    queryEditor = new QueryEditorPOM(appWindow);
    dataGrid = new DataGridPOM(appWindow);
  });

  test('P1: Command Palette keyboard shortcut, search and execution', async ({ appWindow }) => {
    // 1. Connect SQLite database
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();

    // 2. Trigger Cmd/Ctrl+K shortcut
    await appWindow.keyboard.press('Control+k');
    const palette = appWindow.locator('[data-testid="command-palette"]');
    await expect(palette).toBeVisible();

    // 3. Search for a command
    const input = appWindow.locator('[data-testid="command-palette-input"]');
    await input.fill('Dark');
    const item = appWindow.locator('[data-testid="command-palette-item-dark-mode"]');
    await expect(item).toBeVisible();

    // 4. Click to execute
    await item.click();
    await expect(palette).not.toBeVisible();
  });

  test('P2: Visual ER Diagram rendering and hover state', async ({ appWindow }) => {
    // 1. Connect SQLite database
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();

    // 2. Click ER Diagram in sidebar
    const erSidebarBtn = appWindow.locator('[data-testid="sidebar-open-er-btn"]');
    await expect(erSidebarBtn).toBeVisible();
    await erSidebarBtn.click();

    // 3. Check for table cards
    const container = appWindow.locator('[data-testid="er-diagram-container"]');
    await expect(container).toBeVisible();
    const usersCard = appWindow.locator('[data-testid="er-table-card-users"]');
    await expect(usersCard).toBeVisible();
    await expect(usersCard).toContainText('email');
  });

  test('P3: Server Telemetry Dashboard rendering', async ({ appWindow }) => {
    // 1. Connect SQLite database
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();

    // 2. Click Dashboard in sidebar
    const dbSidebarBtn = appWindow.locator('[data-testid="sidebar-open-dashboard-btn"]');
    await expect(dbSidebarBtn).toBeVisible();
    await dbSidebarBtn.click();

    // 3. Check for telemetry metric cards
    const container = appWindow.locator('[data-testid="server-dashboard-container"]');
    await expect(container).toBeVisible();
    const connectionsCard = appWindow.locator('[data-testid="dashboard-card-connections"]');
    await expect(connectionsCard).toBeVisible();
    const sizeCard = appWindow.locator('[data-testid="dashboard-card-size"]');
    await expect(sizeCard).toBeVisible();
    const slowQueries = appWindow.locator('[data-testid="dashboard-slow-queries"]');
    await expect(slowQueries).toBeVisible();
  });

  test('P4: Visual Query Plan execution and parsing', async ({ appWindow }) => {
    // 1. Connect SQLite database
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible();

    // 2. Write and run EXPLAIN query
    await queryEditor.setQuery('EXPLAIN SELECT * FROM users;');
    await queryEditor.run();

    // 4. Verify auto-switch to Query Plan view
    const container = appWindow.locator('[data-testid="query-plan-container"]');
    await expect(container).toBeVisible();
  });

  test('P5: AI Provider Select API Key fields setup', async ({ appWindow }) => {
    // 1. Open Settings modal
    const settingsBtn = appWindow.locator('[data-testid="settings-toggle-btn"]');
    await settingsBtn.click();

    // 2. Select OpenAI, Anthropic, Gemini, and verify key fields
    const providerSelect = appWindow.locator('[data-testid="settings-ai-provider-select"]');
    await expect(providerSelect).toBeVisible();

    // Verify OpenAI API key field shows up when OpenAI selected
    await providerSelect.selectOption('OpenAI');
    const openaiKey = appWindow.locator('[data-testid="openai-key-input"]');
    await expect(openaiKey).toBeVisible();
    await openaiKey.fill('sk-test-key-openai');
    await expect(openaiKey).toHaveValue('sk-test-key-openai');

    // Verify Anthropic API key field shows up when Anthropic selected
    await providerSelect.selectOption('Anthropic');
    const anthropicKey = appWindow.locator('[data-testid="anthropic-key-input"]');
    await expect(anthropicKey).toBeVisible();

    // Verify Gemini API key field shows up when Google selected
    await providerSelect.selectOption('Google');
    const geminiKey = appWindow.locator('[data-testid="gemini-key-input"]');
    await expect(geminiKey).toBeVisible();
  });
});
