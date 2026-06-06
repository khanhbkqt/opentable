import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';
import { TerminalPanelPOM } from '../harness/pom/terminal-panel';
import { AiPanelPOM } from '../harness/pom/ai-panel';

test.describe('Tier 1: Feature Coverage (Happy Path)', () => {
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

  // --- F1: Connection Management ---
  test.describe('F1: Connection Management', () => {
    test('F1-1: Create and save a new connection definition', async () => {
      await connForm.fillForm({
        name: 'Saved PG Test',
        type: 'PostgreSQL',
        host: '127.0.0.1',
        port: 5432,
        user: 'db_admin',
        group: 'TestGroup'
      });
      await connForm.save();
      await expect(connForm.connectionList).toContainText('Saved PG Test');
    });

    test('F1-2: Edit and update an existing connection details', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.nameInput.fill('Local Postgres Modified');
      await connForm.save();
      await expect(connForm.connectionList).toContainText('Local Postgres Modified');
    });

    test('F1-3: Delete a connection definition from the list', async () => {
      await connForm.deleteConnection('SQLite DB');
      await expect(connForm.connectionList).not.toContainText('SQLite DB');
    });

    test('F1-4: Select and load connection parameters into form', async () => {
      await connForm.selectConnection('Local Postgres');
      await expect(connForm.nameInput).toHaveValue('Local Postgres');
      await expect(connForm.userInput).toHaveValue('postgres');
    });

    test('F1-5: Filter connections using the group dropdown selection', async () => {
      const filter = connForm.page.locator('[data-testid="conn-group-filter"]');
      await filter.selectOption('Production');
      await expect(connForm.connectionList).toContainText('Local Postgres');
      await expect(connForm.connectionList).not.toContainText('SQLite DB');
    });
  });

  // --- F2: Left Sidebar Navigation ---
  test.describe('F2: Left Sidebar Navigation', () => {
    test('F2-1: Connect and render the database tables list tree', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await expect(sidebar.getTableLocator('users')).toBeVisible();
      await expect(sidebar.getTableLocator('products')).toBeVisible();
    });

    test('F2-2: Search and filter database tables tree', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await sidebar.filter('prod');
      await expect(sidebar.getTableLocator('products')).toBeVisible();
      await expect(sidebar.getTableLocator('users')).not.toBeVisible();
    });

    test('F2-3: Selecting a table automatically queries and updates selected status', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await sidebar.selectTable('users');
      const tableNode = sidebar.getTableLocator('users');
      await expect(tableNode).toHaveClass(/bg-zinc-800/);
    });

    test('F2-4: Click schema refresh to fetch updated table definition', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await sidebar.refresh();
      await expect(sidebar.getTableLocator('users')).toBeVisible();
    });

    test('F2-5: View connection status label change to Connected on successful connection', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await expect(sidebar.page.locator('[data-testid="connection-status-span"]')).toHaveText('Connected to Local Postgres');
    });
  });

  // --- F3: Tab & Split Workspace ---
  test.describe('F3: Tab & Split Workspace', () => {
    test.beforeEach(async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
    });

    test('F3-1: Open a new query editor workspace tab', async () => {
      await queryEditor.clickNewTab();
      await expect(queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]')).toHaveCount(2);
    });

    test('F3-2: Close an open query editor workspace tab', async () => {
      await queryEditor.clickNewTab();
      const tabs = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
      const tabId = await tabs.nth(1).getAttribute('data-testid');
      const realId = tabId?.replace('workspace-tab-', '') || '';
      await queryEditor.closeTab(realId);
      await expect(tabs).toHaveCount(1);
    });

    test('F3-3: Editor query content remains when switching tabs', async () => {
      await queryEditor.setQuery('SELECT 1;');
      await queryEditor.clickNewTab();
      await queryEditor.setQuery('SELECT 2;');
      
      const tabElements = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
      const firstTabId = await tabElements.nth(0).getAttribute('data-testid');
      const firstRealId = firstTabId?.replace('workspace-tab-', '') || '';
      const secondTabId = await tabElements.nth(1).getAttribute('data-testid');
      const secondRealId = secondTabId?.replace('workspace-tab-', '') || '';

      await queryEditor.selectTab(firstRealId);
      await expect(queryEditor.textarea).toHaveValue('SELECT 1;');
      await queryEditor.selectTab(secondRealId);
      await expect(queryEditor.textarea).toHaveValue('SELECT 2;');
    });

    test('F3-4: Split workspace layout vertically', async () => {
      await queryEditor.splitVertical();
      await expect(queryEditor.page.locator('text=Split View Workspace')).toBeVisible();
    });

    test('F3-5: Split workspace layout horizontally', async () => {
      await queryEditor.splitHorizontal();
      await expect(queryEditor.page.locator('text=Split View Workspace')).toBeVisible();
    });

    test('F3-6: Clicking sidebar table redirection opens new tab or switches to existing tab', async () => {
      // Click 'users' table in sidebar
      await sidebar.selectTable('users');
      // A new tab should be created with name 'users'
      // The total tab count should now be 2
      const tabElements = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
      await expect(tabElements).toHaveCount(2);
      await expect(tabElements.nth(1)).toContainText('users');

      // Click 'products' table in sidebar
      await sidebar.selectTable('products');
      // Another new tab should be created with name 'products'
      // The total tab count should now be 3
      await expect(tabElements).toHaveCount(3);
      await expect(tabElements.nth(2)).toContainText('products');

      // Click 'users' table in sidebar again
      await sidebar.selectTable('users');
      // It should NOT create a new tab, but switch to the existing 'users' tab!
      // The total tab count should remain 3
      await expect(tabElements).toHaveCount(3);
      // The active tab should be 'users' (indicated by blue border / focus color)
      const activeTabElement = tabElements.nth(1);
      await expect(activeTabElement).toHaveClass(/border-blue-500/);
    });
  });

  // --- F4: SQL Editor ---
  test.describe('F4: SQL Editor', () => {
    test.beforeEach(async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
    });

    test('F4-1: Input text into SQL query editor area', async () => {
      await queryEditor.setQuery('SELECT name FROM users;');
      await expect(queryEditor.textarea).toHaveValue('SELECT name FROM users;');
    });

    test('F4-2: Run SQL query by clicking execute button', async () => {
      await queryEditor.setQuery('SELECT * FROM products;');
      await queryEditor.run();
      await expect(dataGrid.table).toBeVisible();
      await expect(dataGrid.table).toContainText('Laptop');
    });

    test('F4-3: Toggle Vim mode keybindings on and off', async () => {
      await queryEditor.toggleVim(true);
      await expect(queryEditor.vimToggle).toBeChecked();
      await queryEditor.toggleVim(false);
      await expect(queryEditor.vimToggle).not.toBeChecked();
    });

    test('F4-4: Render query suggestions autocomplete popup', async () => {
      await queryEditor.setQuery('SELECT');
      await expect(queryEditor.autocompleteList).toBeVisible();
      await queryEditor.selectAutocomplete('SELECT * FROM users;');
      await expect(queryEditor.textarea).toHaveValue('SELECT * FROM users;');
    });

    test('F4-5: Click query history item to restore past statement', async () => {
      await queryEditor.setQuery('SELECT * FROM products;');
      await queryEditor.run();
      await queryEditor.setQuery('SELECT 1;');
      await queryEditor.page.locator('[data-testid="query-history-list"] >> text=SELECT * FROM products;').click();
      await expect(queryEditor.textarea).toHaveValue('SELECT * FROM products;');
    });

    test('F4-6: Save query to a file', async () => {
      await queryEditor.setQuery('SELECT id, name FROM users;');
      await queryEditor.clickSaveQuery();
    });

    test('F4-7: Open query from a file', async () => {
      await queryEditor.clickOpenQuery();
      await expect(queryEditor.textarea).toHaveValue('SELECT * FROM mock_table;');
    });

    test('F4-8: Keyboard shortcut Ctrl+S triggers save query', async () => {
      await queryEditor.setQuery('SELECT 123;');
      await queryEditor.page.keyboard.press('Control+s');
    });
  });

  // --- F5: Data Grid ---
  test.describe('F5: Data Grid', () => {
    test('F5-1: Render columns and rows matching query results', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await queryEditor.run(); // SELECT * FROM users
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');
      await expect(dataGrid.getCellLocator(0, 'role')).toHaveText('admin');
    });

    test('F5-2: Click column header to sort rows', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await queryEditor.run(); // SELECT * FROM users;
      await dataGrid.sortBy('name'); // Sort ascending/descending
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith'); // Stateful ORDER BY evaluates
    });

    test('F5-3: Paginate query records list next and prev', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await queryEditor.run();
      await dataGrid.setPageSize(2);
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');
      await dataGrid.next();
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Charlie Brown');
      await dataGrid.prev();
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');
    });

    test('F5-4: Change page size to display dynamic rows count', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await queryEditor.run();
      await dataGrid.setPageSize(2);
      await expect(dataGrid.table.locator('tbody tr')).toHaveCount(2);
    });

    test('F5-5: Inline edit cell value dynamically using stateful update', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await queryEditor.run();
      await dataGrid.editCell(0, 'name', 'Alice Updated');
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Updated');
    });

    test('F5-6: Filter grid records using search input', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
      await queryEditor.run();
      await dataGrid.filterInput.fill('Bob');
      await expect(dataGrid.table.locator('tbody tr')).toHaveCount(1);
      await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Bob Jones');
      await dataGrid.filterInput.fill('');
      await expect(dataGrid.table.locator('tbody tr')).toHaveCount(5);
    });
  });

  // --- F6: Database Drivers ---
  test.describe('F6: Database Drivers', () => {
    const drivers = ['PostgreSQL', 'MySQL', 'SQLite', 'Redis', 'MongoDB', 'ClickHouse'];
    for (const driver of drivers) {
      test(`F6: Execute successfully using mock ${driver} connection`, async () => {
        await connForm.selectConnection('Local Postgres');
        await connForm.typeSelect.selectOption(driver);
        if (driver === 'SQLite') {
          await connForm.sqlitePathInput.fill('mock.db');
        } else {
          await connForm.hostInput.fill('127.0.0.1');
        }
        await connForm.connect();
        await expect(connForm.page.locator('[data-testid="connection-status-span"]')).toHaveText(/Connected to/);
      });
    }
  });

  // --- F7: SSH Tunneling & Security ---
  test.describe('F7: SSH Tunneling & Security', () => {
    test('F7-1: Toggle SSL / TLS Security switch', async () => {
      await expect(connForm.sslToggle.locator('svg')).not.toHaveClass(/text-blue-500/);
      await connForm.sslToggle.click();
      await expect(connForm.sslToggle.locator('svg')).toHaveClass(/text-blue-500/);
    });

    test('F7-2: Toggle SSH Tunneling options panel visibility', async () => {
      await expect(connForm.sshHostInput).not.toBeVisible();
      await connForm.sshToggle.click();
      await expect(connForm.sshHostInput).toBeVisible();
    });

    test('F7-3: Input SSH tunneling connection fields', async () => {
      await connForm.sshToggle.click();
      await connForm.sshHostInput.fill('ssh.example.com');
      await connForm.sshUserInput.fill('ssh_tunnel_admin');
      await expect(connForm.sshHostInput).toHaveValue('ssh.example.com');
      await expect(connForm.sshUserInput).toHaveValue('ssh_tunnel_admin');
    });

    test('F7-4: Connect database utilizing SSH option enabled', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.sshToggle.click();
      await connForm.connect();
      await expect(connForm.page.locator('[data-testid="connection-status-span"]')).toHaveText(/Connected to/);
    });

    test('F7-5: Save connection definition configuration with SSH options enabled', async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.sshToggle.click();
      await connForm.save();
      // Deselect and re-select to verify persistence in form state
      await connForm.selectConnection('SQLite DB');
      await connForm.selectConnection('Local Postgres');
      await expect(connForm.sshHostInput).toBeVisible();
    });
  });

  // --- F8: Terminal Emulator ---
  test.describe('F8: Terminal Emulator', () => {
    test('F8-1: Terminal screen renders initial greeting header', async () => {
      await expect(terminal.output).toContainText('Welcome to OpenTable Local Terminal!');
    });

    test('F8-2: Run terminal command help to fetch options', async () => {
      await terminal.runCommand('help');
      await expect(terminal.output).toContainText('help');
    });

    test('F8-3: Run terminal command ls to list database files', async () => {
      await terminal.runCommand('ls');
      await expect(terminal.output).toContainText('ls');
    });

    test('F8-4: Typing clear clears console logs history content', async () => {
      await terminal.runCommand('clear');
      await expect(terminal.output).toBeEmpty();
    });

    test('F8-5: Connect remote ssh server terminal emulator channel', async () => {
      // Create session simulating SSH by passing cwd="ssh" or setting SSH terminal session
      const sess = await terminal.page.evaluate(async () => {
        const res = await window.terminal.createSession({ cols: 80, rows: 24, cwd: 'ssh' });
        return res.sessionId;
      });
      // Append callback
      await terminal.page.evaluate((id) => {
        window.terminal.onData(id, (d) => {
          const out = document.querySelector('[data-testid="terminal-output"]');
          if (out) out.textContent += d;
        });
      }, sess);
      await expect(terminal.output).toContainText('SSH Connection Established!');
    });
  });

  // --- F9: AI Assistant ---
  test.describe('F9: AI Assistant', () => {
    test.beforeEach(async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
    });

    test('F9-1: Configure AI assistant settings provider and models selection options', async ({ appWindow }) => {
      await aiPanel.configure('Ollama', 'codellama:7b');
      await expect(aiPanel.providerSelect).toHaveValue('Ollama');
      await expect(aiPanel.modelSelect).toHaveValue('codellama:7b');
      
      // Close settings modal to not obstruct other tests
      await appWindow.locator('[data-testid="settings-close-btn"]').click();
      await expect(appWindow.locator('[data-testid="settings-modal"]')).not.toBeVisible();
    });

    test('F9-2: Chat message and receive stream mock text response content', async () => {
      await aiPanel.sendChatMessage('Hello there AI');
      await expect(aiPanel.chatMessages).toContainText('Mock response using Ollama');
    });

    test('F9-3: Request SQL query explain documentation assistance explanation response', async () => {
      await queryEditor.setQuery('SELECT name FROM users;');
      await aiPanel.explain();
      await expect(aiPanel.chatMessages).toContainText('Query Explanation:');
    });

    test('F9-4: Request SQL query optimization helper recommendation response', async () => {
      await queryEditor.setQuery('SELECT name FROM users;');
      await aiPanel.optimize();
      await expect(aiPanel.chatMessages).toContainText('Optimize this query:');
    });

    test('F9-5: Expose initial assistant chat welcome message on panel load', async () => {
      await expect(aiPanel.chatMessages).toContainText('Hello! I can explain queries');
    });
  });

  // --- F10: Settings Import/Export ---
  test.describe('F10: Settings Import/Export', () => {
    test.beforeEach(async ({ appWindow }) => {
      const modal = appWindow.locator('[data-testid="settings-modal"]');
      if (!await modal.isVisible()) {
        await appWindow.locator('[data-testid="settings-toggle-btn"]').click();
        await expect(modal).toBeVisible();
      }
    });

    test('F10-1: Settings configurations backup import updates alert state', async () => {
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await connForm.page.locator('[data-testid="settings-import-btn"]').click();
      await expect(status).toHaveText('Settings imported successfully');
    });

    test('F10-2: Settings configurations restore export updates alert state', async () => {
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await connForm.page.locator('[data-testid="settings-export-btn"]').click();
      await expect(status).toHaveText('Settings exported successfully to /dummy/path/settings_export.json');
    });

    test('F10-3: Imported connections are automatically merged into connections tree list panel options list', async () => {
      await connForm.page.locator('[data-testid="settings-import-btn"]').click();
      // Import mock injects "Saved PG"
      await expect(connForm.connectionList).toContainText('Saved PG');
    });

    test('F10-4: Settings status indicator reflects synched connection details state', async () => {
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await expect(status).toContainText('Settings: Synced');
    });

    test('F10-5: Verify settings export button click triggers config file write output', async () => {
      await connForm.page.locator('[data-testid="settings-export-btn"]').click();
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await expect(status).toHaveText(/exported successfully/);
    });
  });
});
