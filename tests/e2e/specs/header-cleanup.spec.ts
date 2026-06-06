import { test, expect } from '../harness/app-launcher';

test.describe('Header Cleanup E2E Tests', () => {
  test('header no longer shows redundant status and settings synced badges', async ({ appWindow }) => {
    // We should not find the settings status badge/alert text in header
    const settingsBadge = appWindow.locator('header [data-testid="settings-status-alert"]');
    await expect(settingsBadge).not.toBeVisible();

    // Verify there is no 'Connected' badge in the header
    const connectedBadge = appWindow.locator('header').getByText('Connected');
    await expect(connectedBadge).not.toBeVisible();
  });
});
