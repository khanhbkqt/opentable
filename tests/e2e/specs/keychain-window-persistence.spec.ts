import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';

test.describe('Keychain & Window State Persistence E2E Tests', () => {
  let connForm: ConnectionFormPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
  });

  test('Save Password Toggle in Connection Settings', async ({ appWindow }) => {
    // 1. Select a connection and check toggle availability
    await connForm.selectConnection('Local Postgres');
    const savePasswordToggle = appWindow.locator('[data-testid="conn-save-password"]');
    await expect(savePasswordToggle).toBeVisible();

    // 2. Toggle off password saving and save connection
    // The toggle is checked (ToggleRight) by default. Click it to turn off.
    await savePasswordToggle.click();
    await connForm.save();

    // 3. Select a different connection, then select Local Postgres again
    await connForm.selectConnection('SQLite DB');
    await connForm.selectConnection('Local Postgres');

    // Verify savePassword state persisted as false (ToggleLeft icon class)
    const toggleIcon = savePasswordToggle.locator('svg');
    // ToggleLeft is grey / dark zinc when toggled off
    await expect(toggleIcon).not.toHaveClass(/text-blue-500/);
  });

  test('Title Bar aesthetics check', async ({ appWindow }) => {
    // Logo and title bar container height/padding checks
    const header = appWindow.locator('header');
    await expect(header).toBeVisible();
    await expect(header).toHaveClass(/py-1.5/); // Slim title bar padding class

    const logoText = header.locator('span:has-text("OpenTable")');
    await expect(logoText).toHaveClass(/text-sm/); // Smaller/balanced text sizing class
  });
});
