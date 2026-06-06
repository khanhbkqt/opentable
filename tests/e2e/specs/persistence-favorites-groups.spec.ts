/**
 * persistence-favorites-groups.spec.ts
 *
 * Tests for:
 *   • FAV-1–4  Favorite Tables  (star button, active state, Favorites section, un-star)
 *   • GRP-1–2  Connection Groups (group folder creation, collapsible behaviour)
 *   • TAB-1–2  Tab Persistence  (in-memory query preservation, window.tabs API presence)
 *
 * All tests run in mock mode (TEST_MODE=true).  Tab persistence *across restarts* requires
 * double-launching Electron and is explicitly out of scope — we validate UI-level in-memory
 * state and the presence / callability of the window.tabs API instead.
 *
 * Data-testids used from Sidebar.tsx:
 *   sidebar-table-{name}           — table row
 *   sidebar-table-star-{name}      — star / favorite toggle button  (opacity-0 by default,
 *                                    visible on group-hover via CSS `group-hover:opacity-100`)
 *   sidebar-connections-tree       — connection tree container
 *   sidebar-connections-header     — collapse toggle for the Connections section
 *   sidebar-connection-{id}        — individual connection row
 *
 * Sidebar "Favorites" section has no dedicated testid — it is identified by its visible text.
 * Connection group folders have no testid — identified by group-name text within the tree.
 */

import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';

// ---------------------------------------------------------------------------
// Shared setup helpers
// ---------------------------------------------------------------------------

/** Connect to the pre-seeded "Local Postgres" mock connection and wait for tables. */
async function connectAndLoadTables(connForm: ConnectionFormPOM, sidebar: SidebarPOM) {
  await connForm.selectConnection('Local Postgres');
  await connForm.connect();
  // Wait for at least the "users" table to appear so the schema is loaded.
  await expect(sidebar.getTableLocator('users')).toBeVisible({ timeout: 5000 });
}

// ---------------------------------------------------------------------------
// FAV — Favorite Tables
// ---------------------------------------------------------------------------

test.describe('Favorite Tables', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
    await connectAndLoadTables(connForm, sidebar);
  });

  /**
   * FAV-1: Star button appears on table hover.
   *
   * The button carries `opacity-0 group-hover:opacity-100` via Tailwind.
   * Playwright evaluates CSS computed styles, so after `page.hover()` the
   * group-hover class activates and opacity becomes 1, making the button
   * visible for the assertion.
   */
  test('FAV-1: Star button appears on table hover', async ({ appWindow }) => {
    const tableRow = sidebar.getTableLocator('products');
    const starBtn  = sidebar.getStarBtn('products');

    // Before hover the button exists in the DOM but is opacity-0 / invisible.
    await expect(starBtn).toBeAttached();

    // Hover over the table row — triggers the CSS group-hover state.
    await tableRow.hover();

    // The star button should now be visible (opacity:1).
    await expect(starBtn).toBeVisible();
  });

  /**
   * FAV-2: Clicking the star button marks the table as a favorite.
   *
   * After clicking, isFav=true so the button switches to `opacity-100` (always
   * visible) and the Star icon gains `fill-yellow-400` — we verify the button
   * is persistently visible without needing a hover.
   */
  test('FAV-2: Clicking star marks table as favorite', async ({ appWindow }) => {
    const tableRow = sidebar.getTableLocator('products');
    const starBtn  = sidebar.getStarBtn('products');

    // Hover to reveal, then click.
    await tableRow.hover();
    await starBtn.click();

    // Once favorited the button is always-visible (opacity-100) — no hover needed.
    await expect(starBtn).toBeVisible();

    // The underlying Star svg should have the filled yellow classes.
    const starIcon = starBtn.locator('svg');
    await expect(starIcon).toHaveClass(/fill-yellow-400/);
  });

  /**
   * FAV-3: Favorite tables appear in the "Favorites" section header.
   *
   * After starring, the Sidebar renders a section label containing "Favorites"
   * above the starred table rows.  The section has no testid so we target its
   * text within sidebar-table-list.
   */
  test('FAV-3: Favorite tables appear in Favorites section', async ({ appWindow }) => {
    const tableRow = sidebar.getTableLocator('products');
    const starBtn  = sidebar.getStarBtn('products');

    // Initially the Favorites section should not exist.
    await expect(sidebar.favoritesSection).not.toBeVisible();

    // Star the "products" table.
    await tableRow.hover();
    await starBtn.click();

    // The Favorites section header should now appear.
    await expect(sidebar.favoritesSection).toBeVisible();

    // And "products" should be listed inside the sidebar list.
    const sidebarList = appWindow.locator('[data-testid="sidebar-table-list"]');
    await expect(sidebarList).toContainText('products');
  });

  /**
   * FAV-4: Clicking the filled star again removes the table from favorites.
   *
   * After un-starring, favoriteTables becomes empty so the Favorites section
   * header is removed from the DOM / hidden.
   */
  test('FAV-4: Clicking star again removes from favorites', async ({ appWindow }) => {
    const tableRow = sidebar.getTableLocator('products');
    const starBtn  = sidebar.getStarBtn('products');

    // Star it first.
    await tableRow.hover();
    await starBtn.click();
    await expect(sidebar.favoritesSection).toBeVisible();

    // Un-star: the button is now always-visible (isFav=true), no hover needed.
    await starBtn.click();

    // Favorites section should disappear.
    await expect(sidebar.favoritesSection).not.toBeVisible();

    // The star icon should revert to an unfilled appearance.
    const starIcon = starBtn.locator('svg');
    await expect(starIcon).not.toHaveClass(/fill-yellow-400/);
  });
});

// ---------------------------------------------------------------------------
// GRP — Connection Groups
// ---------------------------------------------------------------------------

test.describe('Connection Groups', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar  = new SidebarPOM(appWindow);
    await connForm.selectConnection('Local Postgres');
    await connForm.connect();
  });

  /**
   * GRP-1: Connections with the same group name are placed under a folder.
   *
   * The mock state already includes a connection in the "Production" group
   * (verified by F1-5 test: filter by "Production" shows "Local Postgres").
   * We assert the Sidebar tree renders a folder node with that group name.
   *
   * Strategy: Sidebar.buildTree() nests connections by their `group` field.
   * The folder is a plain div (no testid) rendered inside sidebar-connections-tree.
   */
  test('GRP-1: Connections with same group name are grouped under folder', async ({ appWindow }) => {
    const connectionsTree = sidebar.connectionsTree;

    // The connections section must be expanded (it is by default).
    await expect(connectionsTree).toBeVisible();

    // The "Production" group folder should appear as text inside the tree.
    const groupFolder = sidebar.getGroupFolder('Production');
    await expect(groupFolder).toBeVisible();
  });

  /**
   * GRP-2: Group folder is collapsible — clicking it hides its connections.
   *
   * The folder div calls toggleFolder(path) on click, which sets
   * expandedFolders[path] = false, causing child nodes to stop rendering.
   * We verify a child connection disappears after collapse, then reappears
   * after a second click (expand).
   */
  test('GRP-2: Group folder is collapsible', async ({ appWindow }) => {
    const connectionsTree = sidebar.connectionsTree;
    await expect(connectionsTree).toBeVisible();

    // The "Local Postgres" connection (in group "Production") should be visible initially.
    // NOTE: We scope to connectionsTree to avoid matching tab labels or other UI text.
    const localPostgresConn = connectionsTree.locator('[data-testid="sidebar-connection-1"]');
    await expect(localPostgresConn).toBeVisible();

    // Click the folder to collapse it.
    const groupFolder = sidebar.getGroupFolder('Production');
    await groupFolder.click();

    // After collapse the connection row should be hidden.
    await expect(localPostgresConn).not.toBeVisible();

    // Click again to expand — connection should reappear.
    await groupFolder.click();
    await expect(localPostgresConn).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// TAB — Tab Persistence (UI level)
// ---------------------------------------------------------------------------

test.describe('Tab Persistence (UI Level)', () => {
  let queryEditor: QueryEditorPOM;

  test.beforeEach(async ({ appWindow }) => {
    queryEditor = new QueryEditorPOM(appWindow);
    // Clear any persisted tabs so each TAB test starts with a clean single-tab state
    await appWindow.evaluate(async () => {
      const win = window as any;
      if (win.tabs?.clear) await win.tabs.clear();
      if (win.useTabStore) {
        win.useTabStore.setState({
          tabs: [
            {
              id: 'tab_1',
              name: 'Query 1',
              query: 'SELECT * FROM users;',
              isVimMode: false,
              history: [],
              results: null,
              selectedTable: null,
              gridPage: 0,
              gridPageSize: 5,
              gridFilter: '',
              undoStack: [],
              redoStack: [],
              sortColumn: '',
              sortDirection: '',
              selectedRowIdx: null,
              filterRules: [],
              filterConjunction: 'AND',
              filterIsRaw: false,
              filterRawSql: '',
              filterPresets: [],
              showFilterPanel: false,
              pendingChanges: { updatedCells: {}, insertedRows: {}, deletedRowIndices: [] },
              subTab: 'data',
              columnOrder: [],
              columnWidths: {},
              hiddenColumns: [],
              rowHeightPreset: 'medium',
              resultsList: [],
              activeResultIdx: 0,
              paramModalOpen: false,
              pendingParamNames: [],
              pendingQueryText: '',
              pendingQueryOptions: null,
              sqlReviewModalOpen: false,
              generatedSql: '',
              editingCell: null,
              showInsertModal: false,
              insertRowData: {},
              connectionId: undefined,
              database: undefined,
              safeModeModalOpen: false,
              safeModePromptType: 'confirm',
              safeModeConnectionId: undefined,
              pendingSafeModeQueryText: '',
              pendingSafeModeOptions: null,
              safeModeActionType: 'query',
            }
          ],
          activeTabId: 'tab_1'
        });
      }
    });
    // Brief pause to allow Layout's restore-on-mount debounce to settle
    await appWindow.waitForTimeout(200);
  });

  /**
   * TAB-1: Tab query content is preserved when switching between tabs.
   *
   * This validates that the Zustand tab store (useTabStore) correctly keeps
   * each tab's `query` field isolated when switching activeTabId.
   * This mirrors F3-3 from tier1-features.spec.ts but is re-stated here
   * explicitly in the context of persistence-related behaviour.
   */
  test('TAB-1: Tab name and query are preserved when switching between tabs', async ({ appWindow }) => {
    // Connect to SQLite DB first to close connection manager overlay
    const connForm = new ConnectionFormPOM(appWindow);
    const sidebar = new SidebarPOM(appWindow);
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible();

    // Set a query on the initial (default) tab.
    await queryEditor.setQuery('SELECT * FROM users;');

    // Open a second tab and type a different query.
    await queryEditor.clickNewTab();
    await queryEditor.setQuery('SELECT * FROM products;');

    // Resolve the IDs of both tabs from their data-testids.
    const tabElements = appWindow.locator('div[data-testid^="workspace-tab-"]');
    await expect(tabElements).toHaveCount(2);

    const firstTabTestId  = await tabElements.nth(0).getAttribute('data-testid');
    const secondTabTestId = await tabElements.nth(1).getAttribute('data-testid');
    const firstId  = firstTabTestId!.replace('workspace-tab-', '');
    const secondId = secondTabTestId!.replace('workspace-tab-', '');

    // Switch back to first tab — original query must be intact.
    await queryEditor.selectTab(firstId);
    await expect(queryEditor.textarea).toHaveValue('SELECT * FROM users;');

    // Switch to second tab — its query must be intact.
    await queryEditor.selectTab(secondId);
    await expect(queryEditor.textarea).toHaveValue('SELECT * FROM products;');
  });

  /**
   * TAB-2: window.tabs persistence API is exposed and callable.
   *
   * Layout.tsx mounts a debounced effect (2 s) that calls window.tabs.save().
   * We cannot easily wait 2 s for the effect to fire, but we CAN assert:
   *   (a) window.tabs is present on the renderer window object.
   *   (b) window.tabs.save is a callable function.
   *   (c) window.tabs.load is a callable function.
   *
   * This guards against regressions where the preload bridge is accidentally
   * removed or renamed.
   */
  test('TAB-2: window.tabs persistence API is exposed and callable', async ({ appWindow }) => {
    const apiCheck = await appWindow.evaluate(async () => {
      const win = window as any;
      return {
        tabsExists:    typeof win.tabs === 'object' && win.tabs !== null,
        saveIsFunction: typeof win.tabs?.save === 'function',
        loadIsFunction: typeof win.tabs?.load === 'function',
      };
    });

    expect(apiCheck.tabsExists,    'window.tabs must be an object').toBe(true);
    expect(apiCheck.saveIsFunction, 'window.tabs.save must be a function').toBe(true);
    expect(apiCheck.loadIsFunction, 'window.tabs.load must be a function').toBe(true);
  });

  /**
   * TAB-2b: Calling window.tabs.save() with a synthetic payload resolves without error.
   *
   * This exercises the IPC bridge end-to-end (in mock mode the main-process
   * handler still runs).  A rejected promise surfaces as a test failure.
   */
  test('TAB-2b: window.tabs.save() resolves without throwing', async ({ appWindow }) => {
    const error = await appWindow.evaluate(async () => {
      const win = window as any;
      try {
        await win.tabs.save([{
          id: 'test-tab',
          name: 'Test',
          query: 'SELECT 1;',
          selectedTable: null,
        }]);
        return null;  // Success — no error.
      } catch (e: any) {
        return e?.message ?? 'unknown error';
      }
    });

    // null means the promise resolved cleanly — no exception was thrown.
    expect(error, 'window.tabs.save() should not throw').toBeNull();
  });
});
