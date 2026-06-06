import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { DataGridPOM } from '../harness/pom/data-grid';

test.describe('Right-Click Context Menus E2E Tests', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;
  let dataGrid: DataGridPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
    dataGrid = new DataGridPOM(appWindow);

    // 1. Select mock sqlite connection and connect
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();

    // 2. Wait for connected status
    await expect(
      appWindow.locator('[data-testid="connection-status-span"]')
    ).toContainText('Connected', { timeout: 7000 });
  });

  test('sidebar table right-click context menu displays and has options', async ({ appWindow }) => {
    const tableItem = appWindow.locator('[data-testid="sidebar-table-products"]');
    await expect(tableItem).toBeVisible({ timeout: 5000 });

    // Right-click the table item
    await tableItem.click({ button: 'right' });

    // Verify context menu is visible
    const contextMenu = appWindow.locator('[data-testid="sidebar-table-context-menu"]');
    await expect(contextMenu).toBeVisible();

    // Verify it contains required options
    await expect(contextMenu.locator('[data-testid="sidebar-table-context-rename"]')).toBeVisible();
    await expect(contextMenu.locator('[data-testid="sidebar-table-context-duplicate"]')).toBeVisible();
    await expect(contextMenu.locator('[data-testid="sidebar-table-context-truncate"]')).toBeVisible();
    await expect(contextMenu.locator('[data-testid="sidebar-table-context-drop"]')).toBeVisible();
    await expect(contextMenu.locator('[data-testid="sidebar-table-context-favorite"]')).toBeVisible();

    // Clicking elsewhere should close the context menu
    await appWindow.locator('[data-testid="sidebar-filter-input"]').click();
    await expect(contextMenu).toBeHidden();
  });

  test('data grid cell right-click context menu displays and has options', async ({ appWindow }) => {
    // Select the users table to load DataGrid
    await sidebar.selectTable('users');
    await expect(dataGrid.table).toBeVisible({ timeout: 7000 });

    // Locate the first cell of the first row (e.g. name column)
    const firstCell = appWindow.locator('[data-testid="data-grid-cell-0-name"]');
    await expect(firstCell).toBeVisible();

    // Right-click the cell
    await firstCell.click({ button: 'right' });

    // Verify cell context menu is visible
    const cellMenu = appWindow.locator('[data-testid="data-grid-cell-context-menu"]');
    await expect(cellMenu).toBeVisible();

    // Verify it contains required options
    await expect(cellMenu.locator('[data-testid="cell-context-copy-cell"]')).toBeVisible();
    await expect(cellMenu.locator('[data-testid="cell-context-copy-row"]')).toBeVisible();
    await expect(cellMenu.locator('[data-testid="cell-context-insert-row"]')).toBeVisible();
    await expect(cellMenu.locator('[data-testid="cell-context-edit-cell"]')).toBeVisible();
    await expect(cellMenu.locator('[data-testid="cell-context-delete-row"]')).toBeVisible();

    // Clicking outside (e.g. filter input) should close the cell context menu
    await appWindow.locator('[data-testid="grid-filter-input"]').click();
    await expect(cellMenu).toBeHidden();
  });
});
