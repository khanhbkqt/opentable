import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';

test.describe('Challenger Milestone 1-5 Additional Verification', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;
  let queryEditor: QueryEditorPOM;
  let dataGrid: DataGridPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
    queryEditor = new QueryEditorPOM(appWindow);
    dataGrid = new DataGridPOM(appWindow);
  });

  test('1. Tab switching does not leak cell editing, insert modal, or insert row data states', async ({ appWindow }) => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible();

    // Select 'users' table -> Tab 1
    await sidebar.selectTable('users');
    await expect(dataGrid.getCellLocator(0, 'name')).toHaveText('Alice Smith');

    // Trigger cell edit on Tab 1
    await dataGrid.getCellLocator(0, 'name').dblclick();
    await expect(dataGrid.cellInput).toBeVisible();
    await dataGrid.cellInput.fill('Alice Tab 1');

    // Open insert row modal on Tab 1
    const openInsertBtn = appWindow.locator('[data-testid="grid-action-add-row"]');
    await expect(openInsertBtn).toBeVisible();
    await openInsertBtn.click();
    const modalHeader = appWindow.locator('h3:has-text("Insert Row:")');
    await expect(modalHeader).toBeVisible();

    // Fill insert row data field on Tab 1
    const nameInput = appWindow.locator('[data-testid="insert-input-name"]');
    await expect(nameInput).toBeVisible();
    await nameInput.fill('New User Tab 1');

    // Create Tab 2
    await queryEditor.newTabBtn.dispatchEvent('click');
    await expect(queryEditor.textarea).toBeVisible();
    await queryEditor.setQuery('SELECT * FROM products;');
    await queryEditor.run();
    await expect(dataGrid.getCellLocator(0, 'title')).toHaveText('Laptop');

    // Verify Tab 2 does NOT have cell input, insert modal, or prefilled insert data active
    await expect(dataGrid.cellInput).not.toBeVisible();
    await expect(modalHeader).not.toBeVisible();

    // Go back to Tab 1 (users tab)
    const usersTab = queryEditor.page.locator('[data-testid^="workspace-tab-tab_"]', { hasText: 'users' }).first();
    const usersTabId = await usersTab.getAttribute('data-testid');
    const usersRealId = usersTabId?.replace('workspace-tab-', '') || '';
    await queryEditor.selectTab(usersRealId);

    // Verify Tab 1 still has cell input, insert modal open, and prefilled insert data active
    await expect(modalHeader).toBeVisible();
    await expect(nameInput).toHaveValue('New User Tab 1');

    // Close insert modal on Tab 1
    const cancelInsertBtn = appWindow.locator('button:has-text("Cancel")');
    await cancelInsertBtn.click();
    await expect(modalHeader).not.toBeVisible();
  });

  test('2. Inserted rows collision test (mixed insert + delete + insert)', async ({ appWindow }) => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible();
    await sidebar.selectTable('users');

    const openInsertBtn = appWindow.locator('[data-testid="grid-action-add-row"]');
    const modalHeader = appWindow.locator('h3:has-text("Insert Row:")');
    const nameInput = appWindow.locator('[data-testid="insert-input-name"]');
    const submitBtn = appWindow.locator('[data-testid="insert-submit-btn"]');

    // Insert Row 1: name = 'Inserted User A'
    await openInsertBtn.click();
    await nameInput.fill('Inserted User A');
    await submitBtn.click();
    await expect(modalHeader).not.toBeVisible();

    // Insert Row 2: name = 'Inserted User B'
    await openInsertBtn.click();
    await nameInput.fill('Inserted User B');
    await submitBtn.click();
    await expect(modalHeader).not.toBeVisible();

    // Verify both inserted rows are displayed at the top of the grid
    // In our code: displayRows = [...mappedInserted, ...mappedOriginals]
    const cellA = dataGrid.getCellLocator(0, 'name');
    const cellB = dataGrid.getCellLocator(1, 'name');
    await expect(cellA).toHaveText('Inserted User A');
    await expect(cellB).toHaveText('Inserted User B');

    // Delete Row 1 (Inserted User A at index 0)
    await dataGrid.table.locator('tbody tr').nth(0).click();
    const deleteBtn = appWindow.locator('[data-testid="grid-action-delete-row"]');
    await deleteBtn.click();

    // Verify Row 1 is gone and Row 2 is now the first row (index 0)
    await expect(cellA).toHaveText('Inserted User B');

    // Insert Row 3: name = 'Inserted User C'
    await openInsertBtn.click();
    await nameInput.fill('Inserted User C');
    await submitBtn.click();

    // Verify both remaining inserted rows (User B and User C) are present
    // If collision bug exists, User B (index 1 in insertedRows) was overwritten by User C.
    // Let's check if User B and User C are both visible in the grid.
    const row0 = dataGrid.getCellLocator(0, 'name');
    const row1 = dataGrid.getCellLocator(1, 'name');
    
    console.log('--- CHALLENGER INJECTION CHECK ---');
    const row0Text = await row0.innerText();
    const row1Text = await row1.innerText();
    console.log('Row 0 text:', row0Text);
    console.log('Row 1 text:', row1Text);

    // Let's verify that they are both present and not overwritten
    expect(row0Text).toBe('Inserted User B');
    expect(row1Text).toBe('Inserted User C');
  });
});
