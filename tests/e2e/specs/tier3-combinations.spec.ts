import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';
import { TerminalPanelPOM } from '../harness/pom/terminal-panel';
import { AiPanelPOM } from '../harness/pom/ai-panel';

test.describe('Tier 3: Cross-Feature Combinations', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;
  let queryEditor: QueryEditorPOM;
  let dataGrid: DataGridPOM;
  let terminal: TerminalPanelPOM;
  let aiPanel: AiPanelPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
    queryEditor = new QueryEditorPOM(appWindow);
    dataGrid = new DataGridPOM(appWindow);
    terminal = new TerminalPanelPOM(appWindow);
    aiPanel = new AiPanelPOM(appWindow);
  });

  test('Tier 3-1: Connection (F1) + Left Sidebar (F2) - Verify database selection updates tree navigation', async () => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible();
    await connForm.disconnect();
    await expect(sidebar.getTableLocator('users')).not.toBeVisible();
  });

  test('Tier 3-2: Connection (F1) + SQL Editor (F4) - Verify executing query updates editor status state', async () => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await queryEditor.setQuery('SELECT * FROM users;');
    await queryEditor.run();
    await expect(dataGrid.table).toBeVisible();
  });

  test('Tier 3-3: Connection (F1) + Data Grid (F5) - Sort columns on actively connected postgres database', async () => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await queryEditor.setQuery('SELECT * FROM users;');
    await queryEditor.run();
    await dataGrid.sortBy('email');
    await expect(dataGrid.getCellLocator(0, 'email')).toBeVisible();
  });

  test('Tier 3-4: Left Sidebar (F2) + SQL Editor (F4) - Click sidebar item fills editor syntax automatically', async () => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await sidebar.selectTable('products');
    await expect(queryEditor.textarea).toHaveValue('SELECT * FROM products;');
    await expect(dataGrid.table).toContainText('Laptop');
  });

  test('Tier 3-5: SQL Editor (F4) + Data Grid (F5) - Double click edit updates stateful SQLite table cell', async () => {
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();
    await queryEditor.setQuery('SELECT * FROM users;');
    await queryEditor.run();
    await dataGrid.editCell(0, 'name', 'Bob The Builder');
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Bob The Builder');
  });

  test('Tier 3-6: SQL Editor (F4) + AI Assistant (F9) - Query editor statement is explained by chatbot assistant', async () => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await queryEditor.setQuery('SELECT id, price FROM products WHERE price > 100;');
    await aiPanel.explain();
    await expect(aiPanel.chatMessages).toContainText('SELECT id, price FROM products');
  });

  test('Tier 3-7: SQL Editor (F4) + Terminal (F8) - Editor query execute works independently of terminal prompt inputs', async () => {
    await connForm.connect();
    await queryEditor.setQuery('SELECT * FROM users;');
    await queryEditor.run();
    await terminal.runCommand('ls');
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');
    await expect(terminal.output).toContainText('ls');
  });

  test('Tier 3-8: Connection (F1) + Settings (F10) - Import settings connection, then select and connect', async () => {
    // Open settings modal
    const modal = connForm.page.locator('[data-testid="settings-modal"]');
    if (!await modal.isVisible()) {
      await connForm.page.locator('[data-testid="settings-toggle-btn"]').click();
      await expect(modal).toBeVisible();
    }
    // Import configuration
    await connForm.page.locator('[data-testid="settings-import-btn"]').click();
    await expect(connForm.connectionList).toContainText('Saved PG');
    
    // Close settings modal to allow interaction with connections list
    await connForm.page.locator('[data-testid="settings-close-btn"]').click();
    await expect(modal).not.toBeVisible();

    // Select imported connection and connect
    await connForm.selectConnection('Saved PG');
    await connForm.connect();
    await expect(connForm.page.locator('[data-testid="connection-status-span"]')).toHaveText('Connected to Saved PG');
  });

  test('Tier 3-9: Tab Workspace (F3) + Data Grid (F5) - Tab switches retain distinct pagination offsets states', async () => {
    await connForm.connect();
    await queryEditor.setQuery('SELECT * FROM users;');
    await queryEditor.run();
    await dataGrid.setPageSize(2);
    await dataGrid.next(); // Page 1: Charlie, Diana
    
    await queryEditor.clickNewTab();
    await queryEditor.setQuery('SELECT * FROM products;');
    await queryEditor.run();
    await dataGrid.setPageSize(2); // Page 0: Laptop, Mouse
    await expect(dataGrid.getCellLocator(0, 'title')).toHaveText('Laptop');

    // Toggle back to Tab 1
    const tabElements = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
    const firstTabId = await tabElements.nth(0).getAttribute('data-testid');
    const firstRealId = firstTabId?.replace('workspace-tab-', '') || '';
    await queryEditor.selectTab(firstRealId);
    
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Charlie Brown');
  });

  test('Tier 3-10: SQL Editor (F4) + Autocomplete (F4) + Run shortcut (F4) - Selecting autocomplete suggestions executes cleanly with shortcut', async () => {
    await connForm.connect();
    await queryEditor.setQuery('SELECT');
    await expect(queryEditor.autocompleteList).toBeVisible();
    await queryEditor.selectAutocomplete('SELECT * FROM products;');
    await queryEditor.textarea.focus();
    await queryEditor.textarea.press('Control+Enter');
    await expect(dataGrid.table).toContainText('Laptop');
  });

  test('Tier 3-11: Connection (F1) + Left Sidebar (F2) + SQL Editor (F4) + Data Grid (F5) - Switch database reloads the entire context consistently', async () => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible();

    // Select 'mysql_db' database from the sidebar select dropdown
    const dbSelect = connForm.page.locator('[data-testid="sidebar-database-select"]');
    await dbSelect.selectOption('mysql_db');

    // Verify sidebar updates to show the tables of mysql_db database
    await expect(sidebar.getTableLocator('orders')).toBeVisible();
    await expect(sidebar.getTableLocator('customers')).toBeVisible();
    await expect(sidebar.getTableLocator('users')).not.toBeVisible();

    // Verify the query editor automatically loads the default query for the first table
    await expect(queryEditor.textarea).toHaveValue('SELECT * FROM orders;');

    // Verify the data grid automatically runs and shows the results for the orders table
    await expect(dataGrid.table).toContainText('completed');

    // Run a query on another table in the new database (customers)
    await queryEditor.setQuery('SELECT * FROM customers;');
    await queryEditor.run();

    // Verify the data grid loads the correct customer data (Alice Smith, company Google)
    await expect(dataGrid.table).toContainText('Alice Smith');
    await expect(dataGrid.table).toContainText('Google');
    await expect(dataGrid.table).not.toContainText('completed'); // orders data should be replaced
  });
});
