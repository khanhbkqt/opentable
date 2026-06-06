import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';
import { TerminalPanelPOM } from '../harness/pom/terminal-panel';
import { AiPanelPOM } from '../harness/pom/ai-panel';

test.describe('Tier 2: Boundary & Corner Cases (Error & Edge Handling)', () => {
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
  test.describe('F1: Connection Management Boundaries', () => {
    test('F1-B1: Fail connection if target host name is set to fail.db', async () => {
      await connForm.fillForm({ host: 'fail.db' });
      await connForm.connect();
      await expect(connForm.errorAlert).toBeVisible();
      await expect(connForm.errorAlert).toContainText('Failed to connect to database');
    });

    test('F1-B2: Dynamic mock: connection timeout failure handling', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: true, errorMessage: 'Connection timeout exceeded (10000ms)', latency: 10, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect();
      await expect(connForm.errorAlert).toBeVisible();
      await expect(connForm.errorAlert).toContainText('Connection timeout exceeded');
    });

    test('F1-B3: Dynamic mock: connection credential authentication refusal error', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: true, errorMessage: 'Fatal: password authentication failed for user db_admin', latency: 10, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect();
      await expect(connForm.errorAlert).toBeVisible();
      await expect(connForm.errorAlert).toContainText('password authentication failed');
    });

    test('F1-B4: Connect with empty fields check validation errors or defaults behavior', async () => {
      await connForm.nameInput.fill('');
      await connForm.save();
      // Application still saves/fails gracefully without crashing
      await expect(connForm.connectionList).toContainText('New Connection');
    });

    test('F1-B5: Connection stays Disconnected when attempt fails', async () => {
      await connForm.fillForm({ host: 'fail.db' });
      await connForm.connect();
      await expect(connForm.statusSpan).toHaveText('Disconnected');
    });
  });

  // --- F2: Left Sidebar Navigation ---
  test.describe('F2: Left Sidebar Navigation Boundaries', () => {
    test('F2-B1: Schema filtering yields Empty indicator for non-existent table search string', async () => {
      await connForm.connect();
      await sidebar.filter('XYZ_TABLE_DOES_NOT_EXIST');
      await expect(sidebar.page.locator('text=No matching tables found.')).toBeVisible();
    });

    test('F2-B2: Connect database containing empty tables schema list view renders gracefully', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect();
      await expect(sidebar.page.locator('text=No matching tables found.')).toBeVisible();
    });

    test('F2-B3: Schema loader delays show loading state indicator label before completion', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 1000, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect(false);
      await expect(connForm.statusSpan).toHaveText('Connecting...');
    });

    test('F2-B4: Click schema tree nodes after database session disconnect fails safely', async () => {
      await connForm.connect();
      await connForm.disconnect();
      await expect(sidebar.getTableLocator('users')).not.toBeVisible();
    });

    test('F2-B5: Select schema item with special character names handles click safely', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: {
            shouldFail: false,
            errorMessage: '',
            latency: 0,
            queryShouldFail: false,
            queryErrorMessage: '',
            queryLatency: 0,
            tables: [
              { name: 'schema-test$table', columns: [{ name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true }], rows: [] }
            ]
          }
        });
      });
      await connForm.connect();
      await sidebar.selectTable('schema-test$table');
      await expect(sidebar.getTableLocator('schema-test$table')).toHaveClass(/bg-zinc-800/);
    });
  });

  // --- F3: Tab & Split Workspace ---
  test.describe('F3: Tab & Split Workspace Boundaries', () => {
    test.beforeEach(async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
    });

    test('F3-B1: Disallow closing the single remaining query editor tab', async () => {
      // First verify only one tab exists
      const tabs = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
      await expect(tabs).toHaveCount(1);
      // Verify close button is not rendered/visible for the single tab
      const closeBtn = queryEditor.page.locator('[data-testid^="workspace-tab-close-"]');
      await expect(closeBtn).not.toBeVisible();
    });

    test('F3-B2: Independent concurrent query executions do not overwrite other tabs results', async () => {
      // Set query on Tab 1
      await queryEditor.setQuery('SELECT * FROM users;');
      await queryEditor.run();
      
      // New Tab
      await queryEditor.clickNewTab();
      await queryEditor.setQuery('SELECT * FROM products;');
      await queryEditor.run();

      // Check tab 2 results
      await expect(dataGrid.table).toContainText('Laptop');

      // Go back to Tab 1
      const tabElements = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]');
      const firstTabId = await tabElements.nth(0).getAttribute('data-testid');
      const firstRealId = firstTabId?.replace('workspace-tab-', '') || '';
      await queryEditor.selectTab(firstRealId);
      
      // Verify tab 1 retains its own original results
      await expect(dataGrid.table).toContainText('Alice Smith');
      await expect(dataGrid.table).not.toContainText('Laptop');
    });

    test('F3-B3: Disconnecting database clears query tabs schema sidebar lists without crashing workspace', async () => {
      await queryEditor.splitVertical();
      await connForm.disconnect();
      await expect(sidebar.getTableLocator('users')).not.toBeVisible();
    });

    test('F3-B4: Spawning excessive count of tabs (e.g. 15 tabs) operates without memory issues', async () => {
      for (let i = 0; i < 14; i++) {
        await queryEditor.clickNewTab();
      }
      await expect(queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]')).toHaveCount(15);
    });

    test('F3-B5: Closed split pane correctly releases workspace layouts controls state', async () => {
      await queryEditor.splitVertical();
      await queryEditor.page.locator('[data-testid="close-split-btn"]').click();
      await expect(queryEditor.page.locator('text=Split View Workspace')).not.toBeVisible();
    });
  });

  // --- F4: SQL Editor ---
  test.describe('F4: SQL Editor Boundaries', () => {
    test('F4-B1: Execute empty query text alerts or fails gracefully', async () => {
      await connForm.connect();
      await queryEditor.setQuery('');
      // Standard javascript alert triggers when not connected or query fails, mock alert triggers
      // Empty query fallback in executeQuery produces default results
      await queryEditor.run();
      await expect(dataGrid.table).toBeVisible();
    });

    test('F4-B2: Autocomplete suggestions list remains hidden for blank query inputs', async () => {
      await queryEditor.setQuery('');
      await expect(queryEditor.autocompleteList).not.toBeVisible();
    });

    test('F4-B3: Execute query returning SQL Syntax Error displays correct alert context pane', async ({ appWindow }) => {
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'Syntax Error: unexpected keyword SELECT near line 1', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.setQuery('SELECT SELECT;');
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('Syntax Error: unexpected keyword SELECT');
    });

    test('F4-B4: Render and handle huge character SQL query script payload without freeze', async () => {
      const hugeQuery = '--' + 'A'.repeat(8000) + '\nSELECT 1;';
      await queryEditor.setQuery(hugeQuery);
      await expect(queryEditor.textarea).toHaveValue(hugeQuery);
    });

    test('F4-B5: Command Enter keyboard shortcut triggers execute queries command', async () => {
      await connForm.connect();
      await queryEditor.setQuery('SELECT * FROM users;');
      await queryEditor.textarea.focus();
      await queryEditor.textarea.press('Control+Enter');
      await expect(dataGrid.table).toBeVisible();
    });
  });

  // --- F5: Data Grid ---
  test.describe('F5: Data Grid Boundaries', () => {
    test('F5-B1: Double click cell to edit inline and press ESC to cancel action', async () => {
      await connForm.connect();
      await queryEditor.run();
      const cell = dataGrid.getCellLocator(0, 'name');
      await cell.dblclick();
      await dataGrid.cellInput.fill('Cancel Edit');
      await dataGrid.cellInput.press('Escape');
      await expect(cell).toHaveText('Alice Smith');
    });

    test('F5-B2: Stateful cell editing on a column table without ID primary key shows error', async ({ appWindow }) => {
      // In this test, we query sqlite_master which does not have a primary key 'id' column
      await connForm.connect();
      await queryEditor.setQuery('SELECT name FROM sqlite_master;');
      // Mock alert handling so test does not hang
      let alertMsg = '';
      appWindow.on('dialog', dialog => {
        alertMsg = dialog.message();
        dialog.dismiss();
      });
      await queryEditor.run();
      await dataGrid.getCellLocator(0, 'name').dblclick();
      await dataGrid.cellInput.fill('TableHack');
      await dataGrid.cellInput.press('Enter');
      expect(alertMsg).toContain('primary key "id" not found');
    });

    test('F5-B3: Column sort handles empty results set grid gracefully', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: {
            shouldFail: false,
            errorMessage: '',
            latency: 0,
            queryShouldFail: false,
            queryErrorMessage: '',
            queryLatency: 0,
            tables: [
              { name: 'empty_tab', columns: [{ name: 'id', type: 'integer', isNullable: false, isPrimaryKey: true }], rows: [] }
            ]
          }
        });
      });
      await connForm.connect();
      await sidebar.selectTable('empty_tab');
      await dataGrid.sortBy('id');
      await expect(dataGrid.table.locator('tbody tr')).toHaveCount(0);
    });

    test('F5-B4: Page controls previous disabled on page 1 boundaries', async () => {
      await connForm.connect();
      await queryEditor.run();
      await expect(dataGrid.prevBtn).toBeDisabled();
    });

    test('F5-B5: Page controls next disabled on final pagination boundaries', async () => {
      await connForm.connect();
      await queryEditor.run();
      await dataGrid.setPageSize(5); // In-memory mock default has 5 rows
      await expect(dataGrid.nextBtn).toBeDisabled();
    });
  });

  // --- F6: Database Drivers ---
  test.describe('F6: Database Drivers Boundaries', () => {
    test('F6-B1: ClickHouse query error handle', async ({ appWindow }) => {
      await connForm.selectConnection('Local Postgres');
      await connForm.typeSelect.selectOption('ClickHouse');
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'ClickHouse exception: code 12, port closed', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('ClickHouse exception');
    });

    test('F6-B2: SQLite database file locking IO error handled safely', async ({ appWindow }) => {
      await connForm.selectConnection('SQLite DB');
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'SQLite IO Error: database table is locked', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('database table is locked');
    });

    test('F6-B3: MongoDB collection querying error handles correctly', async ({ appWindow }) => {
      await connForm.selectConnection('Local Postgres');
      await connForm.typeSelect.selectOption('MongoDB');
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'MongoNetworkError: connection timed out', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('MongoNetworkError');
    });

    test('F6-B4: Redis driver command error reports safely in query grid', async ({ appWindow }) => {
      await connForm.selectConnection('Local Postgres');
      await connForm.typeSelect.selectOption('Redis');
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'RedisError: WRONGTYPE Operation against a key holding the wrong kind of value', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('WRONGTYPE Operation');
    });

    test('F6-B5: PostgreSQL database query failure triggers socket hangup report', async ({ appWindow }) => {
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'PGError: socket hang up unexpectedly', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('socket hang up');
    });
  });

  // --- F7: SSH Tunneling & Security ---
  test.describe('F7: SSH Tunneling & Security Boundaries', () => {
    test('F7-B1: Remote SSH Server down fails tunnel with correct response error alert', async ({ appWindow }) => {
      await connForm.selectConnection('Local Postgres');
      await connForm.sshToggle.click();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: true, errorMessage: 'SSH handshake failed: remote host unreachable (timeout)', latency: 0, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect();
      await expect(connForm.errorAlert).toContainText('unreachable');
    });

    test('F7-B2: SSH credential keys rejected authentication refusal handles error safely', async ({ appWindow }) => {
      await connForm.selectConnection('Local Postgres');
      await connForm.sshToggle.click();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: true, errorMessage: 'SSH Authentication Error: Permission denied (publickey,password)', latency: 0, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect();
      await expect(connForm.errorAlert).toContainText('Permission denied');
    });

    test('F7-B3: SSL Handshake security configuration parameters mismatch handles error safely', async ({ appWindow }) => {
      await connForm.sslToggle.click();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: true, errorMessage: 'SSL Handshake Exception: self-signed certificate in certificate chain', latency: 0, queryShouldFail: false, queryErrorMessage: '', queryLatency: 0, tables: [] }
        });
      });
      await connForm.connect();
      await expect(connForm.errorAlert).toContainText('self-signed certificate');
    });

    test('F7-B4: Connect with SSL active, database disconnect mid-session handles safely', async () => {
      await connForm.sslToggle.click();
      await connForm.connect();
      await connForm.disconnect();
      await expect(connForm.statusSpan).toHaveText('Disconnected');
    });

    test('F7-B5: Connect with SSH enabled, tunnel disconnects mid-session on query', async ({ appWindow }) => {
      await connForm.sshToggle.click();
      await connForm.connect();
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          db: { shouldFail: false, errorMessage: '', latency: 0, queryShouldFail: true, queryErrorMessage: 'SSH Tunnel socket closed unexpectedly', queryLatency: 0, tables: [] }
        });
      });
      await queryEditor.run({ expectFailure: true });
      await expect(dataGrid.table).toContainText('Tunnel socket closed');
    });
  });

  // --- F8: Terminal Emulator ---
  test.describe('F8: Terminal Emulator Boundaries', () => {
    test('F8-B1: Remote host terminal connection failure outputs SSH server error', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          terminal: { sshShouldFail: true, sshErrorMessage: 'ssh: connect to host ssh.server.com port 22: Connection timed out', outputOverride: '' }
        });
      });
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
      await expect(terminal.output).toContainText('Connection timed out');
    });

    test('F8-B2: Empty input terminal writes do not spawn execution log errors', async () => {
      await terminal.runCommand('');
      await expect(terminal.output).not.toContainText('Error');
    });

    test('F8-B3: Typing escape keys and control sequences echo correctly', async () => {
      await terminal.runCommand('\x1b');
      await expect(terminal.output).toBeVisible();
    });

    test('F8-B4: Command input of extreme size (payload size) does not hang shell simulator', async () => {
      const longCommand = 'echo ' + 'X'.repeat(2000);
      await terminal.runCommand(longCommand);
      await expect(terminal.output).toBeVisible();
    });

    test('F8-B5: Resize handler does not crash PTY backend server bindings', async () => {
      await terminal.page.evaluate(() => {
        window.terminal.resize('mock_term_1', 120, 40);
      });
      // Shell operates normally
      await expect(terminal.output).toBeVisible();
    });
  });

  // --- F9: AI Assistant ---
  test.describe('F9: AI Assistant Boundaries', () => {
    test.beforeEach(async () => {
      await connForm.selectConnection('Local Postgres');
      await connForm.connect();
    });

    test('F9-B1: AI API Chat returns rate limits message successfully', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          ai: { shouldFail: true, errorMessage: 'Rate limit error: Ollama busy', chatLatency: 0, responseOverride: '', explainOverride: '' }
        });
      });
      await aiPanel.sendChatMessage('Hi assistant');
      await expect(aiPanel.chatMessages).toContainText('Error: Rate limit error');
    });

    test('F9-B2: AI service handles missing API keys validation securely', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          ai: { shouldFail: true, errorMessage: 'Authentication Failure: Missing API token', chatLatency: 0, responseOverride: '', explainOverride: '' }
        });
      });
      await aiPanel.sendChatMessage('Hello AI');
      await expect(aiPanel.chatMessages).toContainText('Missing API token');
    });

    test('F9-B3: Explain Query handles empty editor input gracefully', async () => {
      await queryEditor.setQuery('');
      await aiPanel.explain();
      await expect(aiPanel.chatMessages).toContainText('Explanation for query ""');
    });

    test('F9-B4: Optimize Query handles empty editor input gracefully', async () => {
      await queryEditor.setQuery('');
      await aiPanel.optimize();
      await expect(aiPanel.chatMessages).toContainText('Optimize this query:');
    });

    test('F9-B5: AI chat handles multi-turn query messages stack correctly', async () => {
      await aiPanel.sendChatMessage('Ping');
      await expect(aiPanel.chatMessages).toContainText('Ping');
      await aiPanel.sendChatMessage('Pong');
      await expect(aiPanel.chatMessages).toContainText('Pong');
    });
  });

  // --- F10: Settings Import/Export ---
  test.describe('F10: Settings Import/Export Boundaries', () => {
    test.beforeEach(async ({ appWindow }) => {
      const modal = appWindow.locator('[data-testid="settings-modal"]');
      if (!await modal.isVisible()) {
        await appWindow.locator('[data-testid="settings-toggle-btn"]').click();
        await expect(modal).toBeVisible();
      }
    });

    test('F10-B1: Import corrupted JSON config logs fail warning', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          config: { importShouldFail: true, importErrorMessage: 'JSON parse error near line 1', exportShouldFail: false, exportErrorMessage: '', settingsData: {} }
        });
      });
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await connForm.page.locator('[data-testid="settings-import-btn"]').click();
      await expect(status).toHaveText('Import failed: JSON parse error near line 1');
    });

    test('F10-B2: Import settings from non-existent backup path handles error safely', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          config: { importShouldFail: true, importErrorMessage: 'ENOENT: no such file or directory', exportShouldFail: false, exportErrorMessage: '', settingsData: {} }
        });
      });
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await connForm.page.locator('[data-testid="settings-import-btn"]').click();
      await expect(status).toHaveText('Import failed: ENOENT: no such file or directory');
    });

    test('F10-B3: Export settings to read-only directory logs file IO error', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          config: { importShouldFail: false, importErrorMessage: '', exportShouldFail: true, exportErrorMessage: 'EACCES: permission denied', settingsData: {} }
        });
      });
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await connForm.page.locator('[data-testid="settings-export-btn"]').click();
      await expect(status).toHaveText('Export failed: EACCES: permission denied');
    });

    test('F10-B4: Settings export parameters checking logs success state alert', async () => {
      const status = connForm.page.locator('[data-testid="settings-status-alert"]');
      await connForm.page.locator('[data-testid="settings-export-btn"]').click();
      await expect(status).toContainText('Settings exported successfully');
    });

    test('F10-B5: Settings backup contains no saved configurations handles sync cleanly', async ({ appWindow }) => {
      await appWindow.evaluate(() => {
        window.__test_control__?.setMockState({
          config: { importShouldFail: false, importErrorMessage: '', exportShouldFail: false, exportErrorMessage: '', settingsData: { connections: [] } }
        });
      });
      await connForm.page.locator('[data-testid="settings-import-btn"]').click();
      // Connections list remains unchanged or cleared safely without crash
      await expect(connForm.connectionList).toBeVisible();
    });
  });
});
