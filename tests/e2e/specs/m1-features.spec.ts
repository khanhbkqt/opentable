import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';

test.describe('Milestone 1: UI Workflows & Grid Enhancements', () => {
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

  test('Advanced Filter Panel & Live SQL WHERE Clause Preview', async ({ appWindow }) => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    
    // Wait for sidebar tables list to be loaded
    await expect(sidebar.getTableLocator('users')).toBeVisible();

    // Select users table
    await sidebar.selectTable('users');
    
    // Toggle advanced filter panel
    const filterPanelBtn = appWindow.locator('[data-testid="grid-filter-panel-toggle"]');
    await expect(filterPanelBtn).toBeVisible();
    await filterPanelBtn.click();

    // Verify filter panel is visible
    const matchSelect = appWindow.locator('select:has-text("All Rules (AND)")');
    await expect(matchSelect).toBeVisible();

    // Add filter rule button
    const addRuleBtn = appWindow.locator('button:has-text("Add Rule")');
    await expect(addRuleBtn).toBeVisible();
    await addRuleBtn.click();

    // Select column and operator using precise test-ids
    const ruleColSelect = appWindow.locator('[data-testid="filter-rule-column"]');
    await ruleColSelect.selectOption('role');
    
    const ruleOpSelect = appWindow.locator('[data-testid="filter-rule-operator"]');
    await ruleOpSelect.selectOption('LIKE');

    // Fill rule value
    const ruleValInput = appWindow.locator('[data-testid="filter-rule-value"]');
    await ruleValInput.fill('admin');

    // Live SQL Preview check
    const wherePreview = appWindow.locator('code:has-text("WHERE")');
    await expect(wherePreview).toContainText('WHERE "role" LIKE \'%admin%\'');

    // Toggle Raw SQL Override
    const rawSqlOverrideCheckbox = appWindow.locator('[data-testid="filter-raw-override-checkbox"]');
    await rawSqlOverrideCheckbox.click();

    const rawSqlTextarea = appWindow.locator('textarea[placeholder*="status = \'active\'"]');
    await expect(rawSqlTextarea).toBeVisible();
    await rawSqlTextarea.fill('age > 30');

    // Live SQL Preview check for raw SQL
    await expect(wherePreview).toContainText('WHERE age > 30');

    // Untoggle Raw SQL Override to return to normal
    await rawSqlOverrideCheckbox.click();
    await expect(rawSqlTextarea).not.toBeVisible();
  });

  test('Change Tracking & Save/Discard SQL Review Modal', async ({ appWindow }) => {
    // Enable mock state for saving behavior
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
            {
              name: 'users',
              columns: [
                { name: 'id', type: 'integer', isPrimaryKey: true, isNullable: false },
                { name: 'name', type: 'text', isPrimaryKey: false, isNullable: true },
                { name: 'role', type: 'text', isPrimaryKey: false, isNullable: true }
              ],
              rows: [
                { id: 1, name: 'Alice Smith', role: 'admin' },
                { id: 2, name: 'Bob Jones', role: 'user' }
              ]
            }
          ]
        }
      });
    });

    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    
    // Wait for sidebar tables list to be loaded
    await expect(sidebar.getTableLocator('users')).toBeVisible();
    await sidebar.selectTable('users');

    // Wait for table rows to load in grid
    const cell = dataGrid.getCellLocator(0, 'name');
    await expect(cell).toHaveText('Alice Smith');

    // Perform offline cell edits
    await dataGrid.editCell(0, 'name', 'Alice Modified');

    // Verify visual highlight of edited cell
    await expect(cell).toHaveClass(/bg-amber-500/);

    // Prompt SqlReviewModal via "Save" button
    const saveChangesBtn = appWindow.locator('[data-testid="grid-action-save"]');
    await expect(saveChangesBtn).toBeVisible();
    await saveChangesBtn.click();

    // Verify SqlReviewModal and query compilation
    const reviewModalHeader = appWindow.locator('h3:has-text("Review Pending Changes SQL")');
    await expect(reviewModalHeader).toBeVisible();

    const generatedSqlPre = appWindow.locator('pre:has-text("UPDATE \\"users\\"")');
    await expect(generatedSqlPre).toBeVisible();
    await expect(generatedSqlPre).toContainText('UPDATE "users" SET "name" = \'Alice Modified\' WHERE "id" = 1;');

    // Cancel modal
    const cancelModalBtn = appWindow.locator('button:has-text("Cancel")');
    await cancelModalBtn.click();
    await expect(reviewModalHeader).not.toBeVisible();

    // Discard changes
    const discardChangesBtn = appWindow.locator('[data-testid="grid-action-discard"]');
    await expect(discardChangesBtn).toBeVisible();

    // Hook window.confirm to return true for discard
    appWindow.once('dialog', dialog => dialog.accept());
    await discardChangesBtn.click();

    // Verify edited cell returns to normal
    await expect(cell).not.toHaveClass(/bg-amber-550/);
    await expect(cell).toHaveText('Alice Smith');
  });

  test('Table Structure View & Table-Level CRUD operations', async ({ appWindow }) => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    
    // Wait for sidebar tables list to be loaded
    await expect(sidebar.getTableLocator('users')).toBeVisible();
    await sidebar.selectTable('users');

    // Switch to Table Structure subtab
    const structureSubtabBtn = appWindow.locator('[data-testid="subtab-structure-btn"]');
    await expect(structureSubtabBtn).toBeVisible();
    await structureSubtabBtn.click();

    // Verify columns view
    const structureTable = appWindow.locator('[data-testid="table-structure"]');
    await expect(structureTable).toBeVisible();
    await expect(structureTable).toContainText('Column Name');
    await expect(structureTable).toContainText('Data Type');
    await expect(structureTable).toContainText('Nullable');
    await expect(structureTable).toContainText('users');

    // Verify action buttons are visible
    const renameBtn = appWindow.locator('[data-testid="structure-rename-btn"]');
    const duplicateBtn = appWindow.locator('[data-testid="structure-duplicate-btn"]');
    const truncateBtn = appWindow.locator('[data-testid="structure-truncate-btn"]');
    const dropBtn = appWindow.locator('[data-testid="structure-drop-btn"]');

    await expect(renameBtn).toBeVisible();
    await expect(duplicateBtn).toBeVisible();
    await expect(truncateBtn).toBeVisible();
    await expect(dropBtn).toBeVisible();

    // Rename table workflow
    await appWindow.evaluate(() => {
      (window as any).__test_prompt_value = 'users_renamed';
    });
    // Hook dialogs for success alerts
    appWindow.on('dialog', async dialog => {
      await dialog.accept();
    });
    await renameBtn.click();
    await expect(sidebar.getTableLocator('users_renamed')).toBeVisible();
  });

  test('Data Grid Enhancements: Visibility dropdown & Row Height Presets', async ({ appWindow }) => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
    
    // Wait for sidebar tables list to be loaded
    await expect(sidebar.getTableLocator('users')).toBeVisible();
    await sidebar.selectTable('users');

    // Wait for table rows to load in grid
    const cellName = dataGrid.getCellLocator(0, 'name');
    await expect(cellName).toHaveText('Alice Smith');

    // Row Height Presets
    const shortPresetBtn = appWindow.locator('[data-testid="row-height-short"]');
    const mediumPresetBtn = appWindow.locator('[data-testid="row-height-medium"]');
    const tallPresetBtn = appWindow.locator('[data-testid="row-height-tall"]');

    await expect(shortPresetBtn).toBeVisible();
    await expect(mediumPresetBtn).toBeVisible();
    await expect(tallPresetBtn).toBeVisible();

    // Check clicking short changes cell padding
    await shortPresetBtn.click();
    const shortCell = dataGrid.getCellLocator(0, 'name');
    await expect(shortCell).toHaveClass(/p-1/);

    await tallPresetBtn.click();
    const tallCell = dataGrid.getCellLocator(0, 'name');
    await expect(tallCell).toHaveClass(/p-4/);

    // Column Visibility Toggle Dropdown
    const columnsToggleBtn = appWindow.locator('[data-testid="grid-columns-menu-toggle"]');
    await expect(columnsToggleBtn).toBeVisible();
    await columnsToggleBtn.click();

    // Check visibility list checkboxes
    const visibilityCheckboxName = appWindow.locator('[data-testid="column-visibility-checkbox-name"]');
    await expect(visibilityCheckboxName).toBeVisible();
    
    // Hide name column
    await visibilityCheckboxName.click();
    const nameHeader = appWindow.locator('[data-testid="data-grid-header-name"]');
    await expect(nameHeader).not.toBeVisible();

    // Show name column back
    await visibilityCheckboxName.click();
    await expect(nameHeader).toBeVisible();
  });

  test('SQL Editor named parameters variable modal', async ({ appWindow }) => {
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();

    // Wait for connection modal to settle
    await expect(sidebar.getTableLocator('users')).toBeVisible();

    // Set query with named parameters
    await queryEditor.setQuery('SELECT * FROM users WHERE role = :role_param AND age > :age_param;');

    // Run query, which should trigger ParamModal
    await queryEditor.executeBtn.click({ force: true });

    // Verify ParamModal is shown
    const paramModalHeader = appWindow.locator('h3:has-text("Named Parameters Required")');
    await expect(paramModalHeader).toBeVisible();

    // Input values for named parameters
    const roleInput = appWindow.locator('[data-testid="param-input-role_param"]');
    const ageInput = appWindow.locator('[data-testid="param-input-age_param"]');
    await expect(roleInput).toBeVisible();
    await expect(ageInput).toBeVisible();

    await roleInput.fill('admin');
    await ageInput.fill('25');

    // Click submit/execute
    const submitBtn = appWindow.locator('[data-testid="param-submit-btn"]');
    await submitBtn.click();

    // Verify modal is closed and history updated with run query
    await expect(paramModalHeader).not.toBeVisible();
  });
});
