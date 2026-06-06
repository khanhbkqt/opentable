/**
 * Export / Import E2E tests
 *
 * Covered IDs
 * -----------
 * EXP-1  Export toolbar button (SQL/XML) opens ExportDialog
 * EXP-2  ExportDialog shows all four format options: CSV / JSON / SQL / XML
 * EXP-3  Cancelling ExportDialog closes it without leaving any error state
 * IMP-1  Sidebar table ⋮ menu contains "Import Data…" item
 * IMP-2  Clicking "Import Data…" opens ImportDialog
 * IMP-3  Cancelling ImportDialog closes it without leaving any error state
 *
 * Data-testid map (as instrumented in the source components)
 * ----------------------------------------------------------
 * DataGrid toolbar
 *   grid-action-export-dialog   → SQL/XML button — opens ExportDialog
 *   grid-action-export-csv      → quick CSV export (no dialog)
 *   grid-action-export-json     → quick JSON export (no dialog)
 *   grid-action-import          → opens ImportDialog from toolbar
 *
 * ExportDialog
 *   export-dialog               → modal root
 *   export-format-csv|json|sql|xml → individual format selector buttons
 *   export-cancel-btn           → Cancel / Close button
 *   export-submit-btn           → Export button
 *
 * ImportDialog
 *   import-dialog               → modal root
 *   import-has-header-checkbox  → "CSV has header row" checkbox
 *   import-cancel-btn           → Cancel / Close button
 *   import-submit-btn           → "Choose File & Import" button
 *
 * Sidebar table action menu (per table, e.g. "products")
 *   sidebar-table-products           → the table row
 *   sidebar-table-menu-trigger-products → ⋮ button (visible on hover)
 *   sidebar-table-menu-products      → dropdown container
 *   sidebar-table-import-products    → "Import Data…" item
 */

import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { DataGridPOM } from '../harness/pom/data-grid';

test.describe('Export / Import Features', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;
  let dataGrid: DataGridPOM;

  /**
   * Before every test:
   *  1. Initialise POM objects
   *  2. Select the pre-seeded "SQLite DB" mock connection
   *  3. Connect — waits until status reads "Connected to …"
   *  4. Click the "products" table so the DataGrid toolbar becomes active
   */
  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar   = new SidebarPOM(appWindow);
    dataGrid  = new DataGridPOM(appWindow);

    await connForm.selectConnection('SQLite DB');
    await connForm.connect();
    // Verify we are connected before proceeding
    await expect(
      appWindow.locator('[data-testid="connection-status-span"]')
    ).toContainText('Connected', { timeout: 7000 });

    // Select the "products" table to make the toolbar export/import buttons active
    await sidebar.selectTable('products');
    // Wait for the data grid to load so the toolbar is rendered
    await expect(dataGrid.table).toBeVisible({ timeout: 7000 });
  });

  // ─── Export tests ────────────────────────────────────────────────────────────

  test.describe('Export', () => {
    /**
     * EXP-1: Clicking the SQL/XML toolbar button opens ExportDialog.
     *
     * The button carries data-testid="grid-action-export-dialog" and is
     * disabled when no table is selected. Because beforeEach already selects
     * "products", the button must be enabled and a click should mount the
     * ExportDialog (data-testid="export-dialog").
     */
    test('EXP-1: Export toolbar button (SQL/XML) opens ExportDialog', async ({ appWindow }) => {
      // Button must be enabled now that a table is selected
      await expect(dataGrid.exportDialogBtn).toBeEnabled();

      await dataGrid.openExportDialog();

      await expect(
        appWindow.locator('[data-testid="export-dialog"]')
      ).toBeVisible();
    });

    /**
     * EXP-2: ExportDialog renders all four format-selector buttons.
     *
     * The dialog body contains a 4-column grid of format buttons.
     * Each carries data-testid="export-format-{csv|json|sql|xml}".
     * CSV must be pre-selected (bg-blue-600) while others are neutral.
     */
    test('EXP-2: ExportDialog shows format options CSV / JSON / SQL / XML', async ({ appWindow }) => {
      await dataGrid.openExportDialog();

      const dialog = appWindow.locator('[data-testid="export-dialog"]');
      await expect(dialog).toBeVisible();

      // All four format buttons must be present
      for (const fmt of ['csv', 'json', 'sql', 'xml'] as const) {
        await expect(
          dialog.locator(`[data-testid="export-format-${fmt}"]`)
        ).toBeVisible();
      }

      // CSV is selected by default — its button carries bg-blue-600
      await expect(
        dialog.locator('[data-testid="export-format-csv"]')
      ).toHaveClass(/bg-blue-600/);

      // Other formats must not yet be active
      for (const fmt of ['json', 'sql', 'xml'] as const) {
        await expect(
          dialog.locator(`[data-testid="export-format-${fmt}"]`)
        ).not.toHaveClass(/bg-blue-600/);
      }
    });

    /**
     * EXP-3: Clicking Cancel in ExportDialog closes the dialog cleanly.
     *
     * The Cancel button carries data-testid="export-cancel-btn".
     * After clicking it the dialog element must leave the DOM (state: hidden).
     * No error banner should appear in the page either.
     */
    test('EXP-3: ExportDialog Cancel closes dialog without errors', async ({ appWindow }) => {
      await dataGrid.openExportDialog();

      const dialog = appWindow.locator('[data-testid="export-dialog"]');
      await expect(dialog).toBeVisible();

      await dialog.locator('[data-testid="export-cancel-btn"]').click();

      // Dialog must disappear — ExportDialog returns null when !isOpen
      await expect(dialog).toBeHidden();

      // No connection-error-alert must have appeared
      await expect(
        appWindow.locator('[data-testid="connection-error-alert"]')
      ).toBeHidden();
    });
  });

  // ─── Import tests ─────────────────────────────────────────────────────────

  test.describe('Import', () => {
    /**
     * IMP-1: Opening the ⋮ menu for a table in the sidebar
     * shows the "Import Data…" option.
     *
     * Sidebar renders a ⋮ button per table row (opacity-0, visible on hover)
     * with data-testid="sidebar-table-menu-trigger-{name}".
     * Clicking it opens a dropdown (data-testid="sidebar-table-menu-{name}")
     * that contains an item with data-testid="sidebar-table-import-{name}".
     */
    test('IMP-1: Sidebar table menu contains "Import Data…" item', async ({ appWindow }) => {
      await sidebar.openTableMenu('products');

      const menu = appWindow.locator('[data-testid="sidebar-table-menu-products"]');
      await expect(menu).toBeVisible();

      const importItem = menu.locator('[data-testid="sidebar-table-import-products"]');
      await expect(importItem).toBeVisible();
      await expect(importItem).toContainText('Import Data');
    });

    /**
     * IMP-2: Clicking "Import Data…" in the sidebar table menu opens ImportDialog.
     *
     * SidebarPOM.clickImportData() hovers the row, clicks ⋮, then clicks the
     * import item. The ImportDialog (data-testid="import-dialog") must appear.
     */
    test('IMP-2: "Import Data…" from sidebar menu opens ImportDialog', async ({ appWindow }) => {
      await sidebar.clickImportData('products');

      await expect(
        appWindow.locator('[data-testid="import-dialog"]')
      ).toBeVisible();
    });

    /**
     * IMP-3: Clicking Cancel in ImportDialog closes the dialog cleanly.
     *
     * The Cancel button carries data-testid="import-cancel-btn".
     * After clicking it the dialog element must leave the DOM.
     * No connection-error-alert must appear.
     */
    test('IMP-3: ImportDialog Cancel closes dialog without errors', async ({ appWindow }) => {
      await sidebar.clickImportData('products');

      const dialog = appWindow.locator('[data-testid="import-dialog"]');
      await expect(dialog).toBeVisible();

      await dialog.locator('[data-testid="import-cancel-btn"]').click();

      // Dialog must disappear — ImportDialog returns null when !isOpen
      await expect(dialog).toBeHidden();

      // No connection-error-alert must have appeared
      await expect(
        appWindow.locator('[data-testid="connection-error-alert"]')
      ).toBeHidden();
    });
  });
});
