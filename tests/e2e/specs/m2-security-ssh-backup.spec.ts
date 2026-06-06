import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';

test.describe('Milestone 2: Security, SSH & Connection Manager', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
  });

  test('Connection String Parser URI Input Auto-Population', async ({ appWindow }) => {
    // Fill the URI input field
    const uriInput = appWindow.locator('[data-testid="conn-uri"]');
    await expect(uriInput).toBeVisible();
    await uriInput.fill('postgresql://dbuser:securepass@dbhost.com:9876/my_database?sslmode=require');
    await uriInput.press('Enter');

    // Verify parsed outputs auto-populated into standard fields
    await expect(appWindow.locator('[data-testid="conn-type"]')).toHaveValue('PostgreSQL');
    await expect(appWindow.locator('[data-testid="conn-host"]')).toHaveValue('dbhost.com');
    await expect(appWindow.locator('[data-testid="conn-port"]')).toHaveValue('9876');
    await expect(appWindow.locator('[data-testid="conn-user"]')).toHaveValue('dbuser');
    await expect(appWindow.locator('[data-testid="conn-password"]')).toHaveValue('securepass');
    await expect(appWindow.locator('[data-testid="conn-database"]')).toHaveValue('my_database');
    await expect(appWindow.locator('[data-testid="conn-ssl"] svg')).toHaveClass(/text-blue-500/);
  });

  test('Hierarchical Groups and Folders Sidebar Rendering', async ({ appWindow }) => {
    // Save a new connection with a nested folder path Group
    await connForm.fillForm({
      name: 'Nested DB Conn',
      type: 'PostgreSQL',
      host: 'localhost',
      port: 5432,
      user: 'postgres',
      password: 'password',
      database: 'production',
      group: 'Clients/ClientA/Postgres'
    });
    await connForm.save();

    // Verify folder and nested item structure are rendered in Sidebar
    const connSection = appWindow.locator('[data-testid="sidebar-connections-section"]');
    await expect(connSection).toBeVisible();

    const clientAFolder = appWindow.locator('span:has-text("ClientA")');
    await expect(clientAFolder).toBeVisible();

    const nestedConnItem = appWindow.locator('[data-testid="sidebar-connections-section"] span:has-text("Nested DB Conn")');
    await expect(nestedConnItem).toBeVisible();
  });

  test('Safe Mode Level 5: Read-Only Query Blocking', async ({ appWindow }) => {
    // Update Local Postgres mock connection to Level 5 Read-Only
    await connForm.selectConnection('Local Postgres');
    const safeModeSelect = appWindow.locator('[data-testid="conn-safe-mode"]');
    await safeModeSelect.selectOption('5'); // Level 5
    await connForm.save();
    await connForm.connect();

    // Set mock database tables and run a destructive/write query
    const sqlTextarea = appWindow.locator('.monaco-editor textarea');
    await expect(sqlTextarea).toBeVisible();
    await sqlTextarea.fill('DELETE FROM users;');

    // Listen to window.alert and click run
    let alertMsg = '';
    appWindow.on('dialog', async (dialog) => {
      alertMsg = dialog.message();
      await dialog.accept();
    });

    const runBtn = appWindow.locator('[data-testid="query-execute-btn"]');
    await expect(runBtn).toBeVisible();
    await runBtn.click();

    // Wait a brief moment and check alert message matches Level 5 restriction
    await appWindow.waitForTimeout(500);
    expect(alertMsg).toContain('Execution Blocked: Database connection is in Read-Only mode.');
  });

  test('Safe Mode Level 4: Write Query Confirmation Prompt', async ({ appWindow }) => {
    // Set connection to Level 4 Strict Prompt
    await connForm.selectConnection('Local Postgres');
    const safeModeSelect = appWindow.locator('[data-testid="conn-safe-mode"]');
    await safeModeSelect.selectOption('4'); // Level 4
    await connForm.save();
    await connForm.connect();

    // Trigger a write query (e.g. UPDATE)
    const sqlTextarea = appWindow.locator('.monaco-editor textarea');
    await sqlTextarea.fill("UPDATE users SET name = 'New Name' WHERE id = 1;");

    const runBtn = appWindow.locator('[data-testid="query-execute-btn"]');
    await runBtn.click();

    // Verify SafeModeModal confirmation pops up
    const safeModeModal = appWindow.locator('[data-testid="safe-mode-modal"]');
    await expect(safeModeModal).toBeVisible();

    // Click cancel first
    const cancelBtn = appWindow.locator('[data-testid="safe-mode-cancel-btn"]');
    await cancelBtn.click();
    await expect(safeModeModal).not.toBeVisible();

    // Run again and click confirm
    await runBtn.click();
    await expect(safeModeModal).toBeVisible();

    const confirmBtn = appWindow.locator('[data-testid="safe-mode-confirm-btn"]');
    await confirmBtn.click();
    await expect(safeModeModal).not.toBeVisible();
  });

  test('Safe Mode Level 3: Destructive Query TOTP Verification', async ({ appWindow }) => {
    // Set connection to Level 3 TOTP
    await connForm.selectConnection('Local Postgres');
    const safeModeSelect = appWindow.locator('[data-testid="conn-safe-mode"]');
    await safeModeSelect.selectOption('3'); // Level 3
    await connForm.save();
    await connForm.connect();

    // Trigger destructive query (DELETE without WHERE)
    const sqlTextarea = appWindow.locator('.monaco-editor textarea');
    await sqlTextarea.fill('DELETE FROM users;');

    const runBtn = appWindow.locator('[data-testid="query-execute-btn"]');
    await runBtn.click();

    // Verify TOTP challenge modal is shown
    const safeModeModal = appWindow.locator('[data-testid="safe-mode-modal"]');
    await expect(safeModeModal).toBeVisible();

    const totpInput = appWindow.locator('[data-testid="safe-mode-totp-input"]');
    await expect(totpInput).toBeVisible();

    // Enter wrong TOTP code first
    await totpInput.fill('000000');
    const confirmBtn = appWindow.locator('[data-testid="safe-mode-confirm-btn"]');
    await confirmBtn.click();

    // Verify error is shown
    const errorAlert = appWindow.locator('[data-testid="safe-mode-error-alert"]');
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText('Invalid TOTP verification code');

    // Enter correct TOTP code (mock returns true for 123456)
    await totpInput.fill('123456');
    await confirmBtn.click();
    await expect(safeModeModal).not.toBeVisible();
  });

  test('Safe Mode Level 2: Destructive Query Password Verification', async ({ appWindow }) => {
    // Set connection to Level 2 Password
    await connForm.selectConnection('Local Postgres');
    const safeModeSelect = appWindow.locator('[data-testid="conn-safe-mode"]');
    await safeModeSelect.selectOption('2'); // Level 2
    await connForm.save();
    await connForm.connect();

    // Trigger destructive query (DROP TABLE)
    const sqlTextarea = appWindow.locator('.monaco-editor textarea');
    await sqlTextarea.fill('DROP TABLE products;');

    const runBtn = appWindow.locator('[data-testid="query-execute-btn"]');
    await runBtn.click();

    // Verify Password challenge modal is shown
    const safeModeModal = appWindow.locator('[data-testid="safe-mode-modal"]');
    await expect(safeModeModal).toBeVisible();

    const passwordInput = appWindow.locator('[data-testid="safe-mode-password-input"]');
    await expect(passwordInput).toBeVisible();

    // Enter incorrect password first
    await passwordInput.fill('wrongpass');
    const confirmBtn = appWindow.locator('[data-testid="safe-mode-confirm-btn"]');
    await confirmBtn.click();

    // Verify error
    const errorAlert = appWindow.locator('[data-testid="safe-mode-error-alert"]');
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText('Invalid password');

    // Enter correct password (mock returns true for 'password')
    await passwordInput.fill('password');
    await confirmBtn.click();
    await expect(safeModeModal).not.toBeVisible();
  });

  test('Database Backup and Restore Progress Monitoring', async ({ appWindow }) => {
    // Select Postgres connection and connect
    await connForm.selectConnection('Local Postgres');
    const dbInput = appWindow.locator('[data-testid="conn-database"]');
    await dbInput.fill('');
    await connForm.save();
    await connForm.connect();

    // Wait for available databases section to be visible
    const dbItem = appWindow.locator('[data-testid="sidebar-db-item-production"]');
    await expect(dbItem).toBeVisible();

    // Hover over db item to reveal quick action buttons
    await dbItem.hover();

    const backupBtn = appWindow.locator('[data-testid="db-backup-production"]');
    await expect(backupBtn).toBeVisible();

    // Trigger backup
    await backupBtn.click();

    // Verify progress modal opens and shows Running state
    const progressModal = appWindow.locator('[data-testid="backup-progress-modal"]');
    await expect(progressModal).toBeVisible();

    const statusText = appWindow.locator('[data-testid="backup-status"]');
    await expect(statusText).toContainText('Running');

    // Cancel the backup operation
    const cancelBtn = appWindow.locator('[data-testid="backup-cancel-btn"]');
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();

    // Verify progress modal states Cancelled or Dismissed
    await expect(statusText).toContainText('Cancelled');

    const dismissBtn = appWindow.locator('[data-testid="backup-dismiss-btn"]');
    await expect(dismissBtn).toBeVisible();
    await dismissBtn.click();
    await expect(progressModal).not.toBeVisible();
  });
});
