import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';
import path from 'path';

test.describe('Challenger Edge Cases Verification (Real DB)', () => {
  let connForm: ConnectionFormPOM;
  let queryEditor: QueryEditorPOM;
  let dataGrid: DataGridPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    queryEditor = new QueryEditorPOM(appWindow);
    dataGrid = new DataGridPOM(appWindow);
  });

  test('1. CTE Pagination and Suffix Check', async () => {
    const sqlitePath = path.join(__dirname, 'test_challenger_real.db');
    await connForm.fillForm({
      name: 'SQLite Challenger',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });
    await connForm.connect();

    await queryEditor.setQuery('DROP TABLE IF EXISTS test_chal;');
    await queryEditor.run();
    await queryEditor.setQuery('CREATE TABLE test_chal (id INTEGER PRIMARY KEY, name TEXT, role TEXT);');
    await queryEditor.run();

    // Insert 3 admins
    await queryEditor.setQuery(`INSERT INTO test_chal (id, name, role) VALUES 
      (1, 'Alice', 'admin'),
      (2, 'Bob', 'user'),
      (3, 'Charlie', 'guest'),
      (4, 'Diana', 'admin'),
      (5, 'Edward', 'user'),
      (6, 'Fiona', 'admin');`);
    await queryEditor.run();

    // Set page size to 2
    await dataGrid.setPageSize(2);

    // Run CTE query WITHOUT semicolon
    await queryEditor.setQuery("WITH admins AS (SELECT * FROM test_chal WHERE role = 'admin') SELECT * FROM admins");
    await queryEditor.run();
    
    // Verify result contains Alice and Diana
    await expect(dataGrid.table).toContainText('Alice');
    await expect(dataGrid.table).toContainText('Diana');
    await expect(dataGrid.table).not.toContainText('Fiona');

    // Check if the "Next" page button is enabled/disabled or check the footer
    // Since there are 3 admins, nextBtn should be enabled if totalCount is correctly computed (3).
    // But since CTE query is not wrapped in COUNT query (isSelect is false), totalCount will be undefined,
    // totalLength defaults to 2, and nextBtn will be disabled.
    const isNextDisabled = await dataGrid.nextBtn.isDisabled();
    console.log('--- CHALLENGER OBSERVED ---: CTE pagination nextBtn disabled status =', isNextDisabled);

    await connForm.disconnect();
  });

  test('2. UNION and Subqueries', async () => {
    const sqlitePath = path.join(__dirname, 'test_challenger_real.db');
    await connForm.fillForm({
      name: 'SQLite Challenger',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });
    await connForm.connect();

    // UNION query
    await queryEditor.setQuery("SELECT * FROM test_chal WHERE role = 'admin' UNION SELECT * FROM test_chal WHERE role = 'guest';");
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('Alice');
    await expect(dataGrid.table).toContainText('Charlie');

    // Subquery
    await queryEditor.setQuery("SELECT * FROM test_chal WHERE id IN (SELECT id FROM test_chal WHERE role = 'user');");
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('Bob');
    await expect(dataGrid.table).toContainText('Edward');

    await connForm.disconnect();
  });

  test('3. Semicolon and Trailing Comments (Now Expected to Pass)', async () => {

    const sqlitePath = path.join(__dirname, 'test_challenger_real.db');
    await connForm.fillForm({
      name: 'SQLite Challenger',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });
    await connForm.connect();

    // Trailing semicolon and comment
    await queryEditor.setQuery('SELECT * FROM test_chal; -- trailing comment');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('Alice');

    await connForm.disconnect();
  });

  test('4. Multiple Semicolons', async () => {
    const sqlitePath = path.join(__dirname, 'test_challenger_real.db');
    await connForm.fillForm({
      name: 'SQLite Challenger',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });
    await connForm.connect();

    // Multiple semi-colons
    await queryEditor.setQuery('SELECT * FROM test_chal;;;');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('Alice');

    await connForm.disconnect();
  });

  test('5. Cell Formatting with Special Characters (Single Quote)', async () => {
    const sqlitePath = path.join(__dirname, 'test_challenger_real.db');
    await connForm.fillForm({
      name: 'SQLite Challenger',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });
    await connForm.connect();

    // Update cell value with single quote
    await queryEditor.setQuery('SELECT * FROM test_chal WHERE id = 1;');
    await queryEditor.run();
    await dataGrid.getCellLocator(0, 'name').dblclick();
    await dataGrid.cellInput.fill("Alice's Quote");
    await dataGrid.cellInput.press('Enter');

    // Click Save and execute the SQL transaction
    await queryEditor.page.locator('[data-testid="grid-action-save"]').click();
    await queryEditor.page.locator('[data-testid="sql-review-confirm-btn"]').click();

    // Check if the update succeeded
    await queryEditor.setQuery('SELECT * FROM test_chal WHERE id = 1;');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText("Alice's Quote");

    await connForm.disconnect();
  });

  test('6. Inline Edit on Table Without Primary Key', async () => {
    const sqlitePath = path.join(__dirname, 'test_challenger_real.db');
    await connForm.fillForm({
      name: 'SQLite Challenger',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });
    await connForm.connect();

    await queryEditor.setQuery('CREATE TABLE no_pk_table (name TEXT, val INTEGER);');
    await queryEditor.run();
    await queryEditor.setQuery("INSERT INTO no_pk_table (name, val) VALUES ('NoPK', 42);");
    await queryEditor.run();

    await queryEditor.setQuery('SELECT * FROM no_pk_table;');
    await queryEditor.run();

    let alertMsg = '';
    connForm.page.on('dialog', dialog => {
      alertMsg = dialog.message();
      dialog.dismiss();
    });

    await dataGrid.getCellLocator(0, 'name').dblclick();
    await dataGrid.cellInput.fill('ChangedNoPK');
    await dataGrid.cellInput.press('Enter');

    expect(alertMsg).toContain('primary key "id" not found');

    // Clean up
    await queryEditor.setQuery('DROP TABLE IF EXISTS test_chal;');
    await queryEditor.run();
    await queryEditor.setQuery('DROP TABLE IF EXISTS no_pk_table;');
    await queryEditor.run();

    await connForm.disconnect();
  });
});
