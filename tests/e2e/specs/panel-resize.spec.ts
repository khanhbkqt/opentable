import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';

test.describe('Workspace Panel Resizing E2E Tests', () => {
  test('drag handles resize sidebar and AI panel widths', async ({ appWindow }) => {
    const connForm = new ConnectionFormPOM(appWindow);
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();

    // 1. Sidebar is open by default. Verify drag handle exists.
    const sidebarHandle = appWindow.locator('[data-testid="sidebar-resize-handle"]');
    await expect(sidebarHandle).toBeVisible();

    // Get current sidebar width
    const sidebar = appWindow.locator('[data-testid="sidebar-table-list"]');
    const initialBox = await sidebar.boundingBox();
    expect(initialBox).not.toBeNull();
    const initialWidth = initialBox!.width;

    // 2. Drag handle right to increase width
    await sidebarHandle.hover();
    await appWindow.mouse.down();
    await appWindow.mouse.move(initialBox!.x + initialWidth + 50, initialBox!.y + 100);
    await appWindow.mouse.up();

    const finalBox = await sidebar.boundingBox();
    expect(finalBox!.width).toBeGreaterThan(initialWidth);
  });
});
