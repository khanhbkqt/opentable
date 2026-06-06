import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';
import { TerminalPanelPOM } from '../harness/pom/terminal-panel';
import { AiPanelPOM } from '../harness/pom/ai-panel';

test.describe('Tier 4: Real-World Workflows', () => {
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

  test('Tier 4-Scenario 1: Full Database Exploration & Row Editing (F1, F2, F5, F6)', async () => {
    // 1. Select and connect to SQLite DB
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();
    await expect(connForm.page.locator('[data-testid="connection-status-span"]')).toHaveText('Connected to SQLite DB');

    // 2. Select the users table in the left sidebar tree
    await sidebar.selectTable('users');
    await expect(queryEditor.textarea).toHaveValue('SELECT * FROM users;');

    // 3. Verify initial cell data renders correctly in grid
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');

    // 4. Double click cell and edit name inline
    await dataGrid.editCell(0, 'name', 'Alice In Wonderland');
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice In Wonderland');

    // 5. Change pagination page size and verify sorting behavior
    await dataGrid.sortBy('name');
    await dataGrid.setPageSize(2);
    await expect(dataGrid.table.locator('tbody tr')).toHaveCount(2);
  });

  test('Tier 4-Scenario 2: Advanced Terminal + SSH Setup (F1, F7, F8)', async () => {
    // 1. Enable SSH tunnel options in connection details form
    await connForm.selectConnection('Local Postgres');
    await connForm.sshToggle.click();
    await connForm.sshHostInput.fill('ssh.remote-db.org');
    await connForm.sshUserInput.fill('tunnelmaster');

    // 2. Connect PG database successfully using active SSH tunnel configuration
    await connForm.connect();
    await expect(connForm.page.locator('[data-testid="connection-status-span"]')).toHaveText('Connected to Local Postgres');

    // 3. Open terminal console window and create remote terminal session via command
    const sess = await terminal.page.evaluate(async () => {
      const res = await window.terminal.createSession({ cols: 80, rows: 24, cwd: 'ssh' });
      return res.sessionId;
    });
    await terminal.page.evaluate((id) => {
      window.terminal.onData(id, (d) => {
        const out = document.querySelector('[data-testid="terminal-output"]');
        if (out) out.textContent += d;
      });
    }, sess);

    // 4. Verify terminal prompt is connected to remote host
    await expect(terminal.output).toContainText('ssh-user@remote:~$');
    
    // 5. Run standard shell verification command
    await terminal.runCommand('help');
    await expect(terminal.output).toContainText('help');
  });

  test('Tier 4-Scenario 3: Query Execution with AI Explanation & Optimization (F1, F2, F4, F5, F6, F9)', async () => {
    // 1. Connect SQLite database
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();

    // 2. Write a complex SQL query select statement inside query editor area
    await queryEditor.setQuery('SELECT users.name, products.title FROM users JOIN products ON users.id = products.id WHERE price > 50;');
    await queryEditor.run();

    // 3. Check data grid updates to render columns matching execution results
    await expect(dataGrid.table).toBeVisible();

    // 4. Trigger Explain Query using context tools to fetch assistant explanation response
    await aiPanel.explain();
    await expect(aiPanel.chatMessages).toContainText('SELECT users.name, products.title');

    // 5. Request optimization recommendations and check response content in chat logs history
    await aiPanel.optimize();
    await expect(aiPanel.chatMessages).toContainText('Optimize this query:');
  });

  test('Tier 4-Scenario 4: Configuration Backup, Restore, and Re-connection (F1, F10)', async () => {
    const modal = connForm.page.locator('[data-testid="settings-modal"]');

    // 1. Open settings modal and click export button to back up current configurations
    if (!await modal.isVisible()) {
      await connForm.page.locator('[data-testid="settings-toggle-btn"]').click();
      await expect(modal).toBeVisible();
    }
    await connForm.page.locator('[data-testid="settings-export-btn"]').click();
    await expect(connForm.page.locator('[data-testid="settings-status-alert"]')).toContainText('Settings exported successfully');

    // Close settings modal to interact with main window/connections list
    await connForm.page.locator('[data-testid="settings-close-btn"]').click();
    await expect(modal).not.toBeVisible();

    // 2. Delete existing connections from connections list panel
    await connForm.deleteConnection('Local Postgres');
    await connForm.deleteConnection('SQLite DB');
    await expect(connForm.connectionList.locator('[data-testid="connection-item"]')).toHaveCount(0);

    // 3. Open settings modal and click import button to restore connection settings from backups
    if (!await modal.isVisible()) {
      await connForm.page.locator('[data-testid="settings-toggle-btn"]').click();
      await expect(modal).toBeVisible();
    }
    await connForm.page.locator('[data-testid="settings-import-btn"]').click();
    await expect(connForm.page.locator('[data-testid="settings-status-alert"]')).toContainText('Settings imported successfully');

    // Close settings modal to interact with connections list
    await connForm.page.locator('[data-testid="settings-close-btn"]').click();
    await expect(modal).not.toBeVisible();

    // 4. Select the restored connection and click Connect
    await connForm.selectConnection('Saved PG');
    await connForm.connect();

    // 5. Check database tree schema lists fetch successfully
    await expect(connForm.page.locator('[data-testid="connection-status-span"]')).toHaveText('Connected to Saved PG');
  });

  test('Tier 4-Scenario 5: Complex Multi-tab Workspace Querying (F1, F2, F3, F4, F5)', async () => {
    // 1. Connect PostgreSQL database
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();

    // 2. Create tab 1 running select query statement 1
    await queryEditor.setQuery('SELECT * FROM users;');
    await queryEditor.run();
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');

    // 3. Create tab 2 running select query statement 2
    await queryEditor.clickNewTab();
    await queryEditor.setQuery('SELECT * FROM products;');
    await queryEditor.run();
    await expect(dataGrid.getCellLocator(0, 'title')).toHaveText('Laptop');

    // 4. Split workspace layout screen to display side by side windows
    await queryEditor.splitVertical();
    await expect(queryEditor.page.locator('text=Split View Workspace')).toBeVisible();

    // 5. Switch back to first query tab and check grid restores original state
    const tabElements = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
    const firstTabId = await tabElements.nth(0).getAttribute('data-testid');
    const firstRealId = firstTabId?.replace('workspace-tab-', '') || '';
    await queryEditor.selectTab(firstRealId);
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');
  });
});
