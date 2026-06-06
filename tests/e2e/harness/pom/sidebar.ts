import { Page, Locator } from '@playwright/test';

export class SidebarPOM {
  readonly page: Page;
  readonly filterInput: Locator;
  readonly refreshBtn: Locator;
  readonly tableList: Locator;
  /** The "Favorites" section header that appears when at least one table is starred. */
  readonly favoritesSection: Locator;
  /** The collapsible connections tree panel. */
  readonly connectionsTree: Locator;

  constructor(page: Page) {
    this.page = page;
    this.filterInput = page.locator('[data-testid="sidebar-filter-input"]');
    this.refreshBtn = page.locator('[data-testid="sidebar-refresh-btn"]');
    this.tableList = page.locator('[data-testid="sidebar-table-list"]');
    // Favorites section: a div containing a Star icon + the text "Favorites"
    // (no dedicated testid in Sidebar.tsx — matched by visible text inside the schema list).
    this.favoritesSection = page.locator('[data-testid="sidebar-table-list"] >> text=Favorites').first();
    this.connectionsTree = page.locator('[data-testid="sidebar-connections-tree"]');
  }

  async filter(text: string) {
    await this.filterInput.fill(text);
  }

  async selectTable(name: string) {
    await this.page.locator(`[data-testid="sidebar-table-${name}"]`).click();
  }

  async refresh() {
    await this.refreshBtn.click();
  }

  getTableLocator(name: string): Locator {
    return this.page.locator(`[data-testid="sidebar-table-${name}"]`);
  }

  /** Opens the ⋮ action dropdown for a table row */
  async openTableMenu(name: string) {
    // Hover to reveal the ⋮ trigger (it is opacity-0 until group-hover)
    const row = this.getTableLocator(name);
    await row.hover();
    await this.page.locator(`[data-testid="sidebar-table-menu-trigger-${name}"]`).click();
  }

  /** Clicks "Import Data…" inside the table action menu */
  async clickImportData(name: string) {
    await this.openTableMenu(name);
    await this.page.locator(`[data-testid="sidebar-table-import-${name}"]`).click();
  }

  /**
   * Returns the star (favorite-toggle) button for a table row.
   * Maps to data-testid="sidebar-table-star-{tableName}" in Sidebar.tsx.
   * The button is opacity-0 by default and becomes visible on group-hover;
   * call page.hover() on the table row before asserting visibility.
   */
  getStarBtn(tableName: string): Locator {
    return this.page.locator(`[data-testid="sidebar-table-star-${tableName}"]`);
  }

  /**
   * Returns the folder-toggle div for a named connection group.
   * Sidebar renders group folders as plain divs with no testid — matched by
   * the visible group name text inside the connections tree.
   */
  getGroupFolder(groupName: string): Locator {
    return this.page.locator(`[data-testid="sidebar-folder-${groupName}"]`);
  }
}
