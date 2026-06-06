/**
 * E2E tests — Query History Panel + SQL Autocomplete
 *
 * Covers:
 *   QH-1 … QH-5  →  Query History Panel (slide-in drawer)
 *   AC-1 … AC-3  →  SQL Autocomplete (legacy popup + Monaco)
 *
 * Run in mock mode (TEST_MODE=true). The mock schema exposes two tables:
 *   • users   (id, name, email, role)
 *   • products (id, title, price)
 */

import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { QueryEditorPOM } from '../harness/pom/query-editor';

// ---------------------------------------------------------------------------
// Shared setup helper
// ---------------------------------------------------------------------------

/** Connect to the mock "Local Postgres" connection and return POMs. */
async function connectAndGetPOMs(appWindow: any) {
  const connForm = new ConnectionFormPOM(appWindow);
  const queryEditor = new QueryEditorPOM(appWindow);

  await connForm.selectConnection('Local Postgres');
  await connForm.connect();

  return { connForm, queryEditor };
}

// ---------------------------------------------------------------------------
// Query History Panel
// ---------------------------------------------------------------------------

test.describe('Query History Panel', () => {
  let connForm: ConnectionFormPOM;
  let queryEditor: QueryEditorPOM;

  test.beforeEach(async ({ appWindow }) => {
    ({ connForm, queryEditor } = await connectAndGetPOMs(appWindow));
    // Clear query history to avoid cross-test pollution
    await appWindow.evaluate(() => (window as any).queryHistory?.clear());
  });

  // QH-1 ----------------------------------------------------------------
  test('QH-1: History button in toolbar opens history panel', async ({ appWindow }) => {
    // Panel must not be present before the button is clicked
    await expect(queryEditor.historyPanel).not.toBeVisible();

    // Click the Clock / History button in the SqlEditor toolbar
    await queryEditor.openHistoryPanel();

    // The slide-in drawer should now be visible
    await expect(queryEditor.historyPanel).toBeVisible();
  });

  // QH-2 ----------------------------------------------------------------
  test('QH-2: History panel shows previous queries', async ({ appWindow }) => {
    // Run a query so it gets persisted to the history store
    await queryEditor.setQuery('SELECT * FROM products;');
    await queryEditor.run();

    // Open the history panel
    await queryEditor.openHistoryPanel();

    // Wait for the async load (300 ms debounce + IPC round-trip)
    await appWindow.waitForTimeout(500);

    // At least one entry should be visible
    await expect(queryEditor.historyPanelEntries.first()).toBeVisible();

    // The executed query should appear somewhere in the entries list
    await expect(
      appWindow.locator('[data-testid="query-history-panel-entry"]', {
        hasText: 'SELECT * FROM products;',
      }).first()
    ).toBeVisible();
  });

  // QH-3 ----------------------------------------------------------------
  test('QH-3: History panel search filters results', async ({ appWindow }) => {
    // Seed two distinct queries so we have something to filter
    await queryEditor.setQuery('SELECT * FROM products;');
    await queryEditor.run();
    await queryEditor.setQuery('SELECT id, name FROM users;');
    await queryEditor.run();

    await queryEditor.openHistoryPanel();
    await appWindow.waitForTimeout(500); // let entries load

    // Search for a term that matches only one of the two queries
    await queryEditor.searchHistoryPanel('products');

    // The 'users' query should NOT appear in filtered results
    await expect(
      appWindow.locator('[data-testid="query-history-panel-entry"]', {
        hasText: 'FROM users',
      })
    ).not.toBeVisible();

    // The 'products' query SHOULD appear
    await expect(
      appWindow.locator('[data-testid="query-history-panel-entry"]', {
        hasText: 'products',
      }).first()
    ).toBeVisible();
  });

  // QH-4 ----------------------------------------------------------------
  test('QH-4: Click history entry restores query to editor', async ({ appWindow }) => {
    const TARGET_SQL = 'SELECT * FROM products;';

    // Execute the query so it lands in history
    await queryEditor.setQuery(TARGET_SQL);
    await queryEditor.run();

    // Change the editor content so we can confirm restoration
    await queryEditor.setQuery('SELECT 1;');

    // Open panel and click the entry
    await queryEditor.openHistoryPanel();
    await appWindow.waitForTimeout(500);

    await appWindow
      .locator('[data-testid="query-history-panel-entry"]', {
        hasText: TARGET_SQL,
      })
      .first()
      .click();

    // Panel closes automatically after selection (handleUseQuery calls onClose)
    await expect(queryEditor.historyPanel).not.toBeVisible();

    // The editor textarea should have been updated to the selected query
    await expect(queryEditor.textarea).toHaveValue(TARGET_SQL);
  });

  // QH-5 ----------------------------------------------------------------
  test('QH-5: History panel close button hides panel', async ({ appWindow }) => {
    await queryEditor.openHistoryPanel();
    await expect(queryEditor.historyPanel).toBeVisible();

    // Click the X button
    await queryEditor.closeHistoryPanel();

    // Panel should be gone (component returns null when isOpen=false)
    await expect(queryEditor.historyPanel).not.toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// SQL Autocomplete
// ---------------------------------------------------------------------------

test.describe('SQL Autocomplete (Monaco)', () => {
  let connForm: ConnectionFormPOM;
  let queryEditor: QueryEditorPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    queryEditor = new QueryEditorPOM(appWindow);
    // Connect so the schema cache is populated (tables: users, products)
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
  });

  // AC-1 ----------------------------------------------------------------
  test('AC-1: Autocomplete list appears when typing SQL keyword prefix', async ({ appWindow }) => {
    // The legacy autocomplete popup is driven by useQueryExecutor and is shown
    // whenever the textarea value matches a keyword prefix.
    await queryEditor.setQuery('SEL');

    // The legacy [data-testid="query-autocomplete-list"] should become visible
    await expect(queryEditor.autocompleteList).toBeVisible();
  });

  // AC-2 ----------------------------------------------------------------
  test('AC-2: Clicking autocomplete item inserts text into the editor', async ({ appWindow }) => {
    await queryEditor.setQuery('SELECT');

    // Wait for the autocomplete popup to appear
    await expect(queryEditor.autocompleteList).toBeVisible();

    // Click the pre-canned suggestion
    await queryEditor.selectAutocomplete('SELECT * FROM users;');

    // The hidden textarea (synced to Monaco) should reflect the selected value
    await expect(queryEditor.textarea).toHaveValue('SELECT * FROM users;');
  });

  // AC-3 ----------------------------------------------------------------
  test('AC-3: Autocomplete suggests table name when typing prefix', async ({ appWindow }) => {
    // The legacy autocomplete popup (data-testid="query-autocomplete-list") is driven by
    // useQueryExecutor and includes table names from the schema. Type a prefix matching
    // the 'products' table that exists in the mock schema.
    await queryEditor.setQuery('pro');

    // The legacy autocomplete list should appear and contain 'products'
    await expect(queryEditor.autocompleteList).toBeVisible();
    await expect(
      queryEditor.autocompleteList.locator('div', { hasText: 'products' }).first()
    ).toBeVisible();
  });
});
