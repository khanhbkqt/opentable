import { Page, Locator } from '@playwright/test';

export class DataGridPOM {
  readonly page: Page;
  readonly table: Locator;
  readonly undoBtn: Locator;
  readonly redoBtn: Locator;
  readonly prevBtn: Locator;
  readonly nextBtn: Locator;
  readonly pageSizeSelect: Locator;
  readonly cellInput: Locator;
  readonly filterInput: Locator;
  /** Opens ExportDialog (SQL/XML full-table export) */
  readonly exportDialogBtn: Locator;
  /** Quick export of current view as CSV (no dialog) */
  readonly exportCsvBtn: Locator;
  /** Quick export of current view as JSON (no dialog) */
  readonly exportJsonBtn: Locator;
  /** Opens ImportDialog from the toolbar */
  readonly importBtn: Locator;
  /** The export dropdown toggle button */
  readonly exportDropdownToggle: Locator;

  constructor(page: Page) {
    this.page = page;
    this.table = page.locator('[data-testid="data-grid-table"]');
    this.undoBtn = page.locator('[data-testid="data-grid-undo"]');
    this.redoBtn = page.locator('[data-testid="data-grid-redo"]');
    this.prevBtn = page.locator('[data-testid="data-grid-prev"]');
    this.nextBtn = page.locator('[data-testid="data-grid-next"]');
    this.pageSizeSelect = page.locator('[data-testid="data-grid-page-size"]');
    this.cellInput = page.locator('[data-testid="data-grid-cell-input"]');
    this.filterInput = page.locator('[data-testid="grid-filter-input"]');
    this.exportDialogBtn = page.locator('[data-testid="grid-action-export-dialog"]');
    this.exportCsvBtn = page.locator('[data-testid="grid-action-export-csv"]');
    this.exportJsonBtn = page.locator('[data-testid="grid-action-export-json"]');
    this.importBtn = page.locator('[data-testid="grid-action-import"]');
    this.exportDropdownToggle = page.locator('[data-testid="grid-action-export-dropdown-toggle"]');
  }

  getCellLocator(rowIdx: number, colName: string): Locator {
    return this.page.locator(`[data-testid="data-grid-cell-${rowIdx}-${colName}"]`);
  }

  async editCell(rowIdx: number, colName: string, newValue: string) {
    const cell = this.getCellLocator(rowIdx, colName);
    await cell.dblclick();
    await this.cellInput.fill(newValue);
    await this.cellInput.press('Enter');
  }

  async sortBy(colName: string) {
    await this.page.locator(`[data-testid="data-grid-header-${colName}"]`).click();
  }

  async undo() {
    await this.undoBtn.click();
  }

  async redo() {
    await this.redoBtn.click();
  }

  async setPageSize(size: number) {
    await this.pageSizeSelect.selectOption(String(size));
  }

  async next() {
    await this.nextBtn.click();
  }

  async prev() {
    await this.prevBtn.click();
  }

  async openExportDropdown() {
    if (await this.exportDropdownToggle.isVisible()) {
      await this.exportDropdownToggle.click();
    }
  }

  /** Click the SQL/XML export button to open ExportDialog */
  async openExportDialog() {
    await this.openExportDropdown();
    await this.exportDialogBtn.click();
  }

  async exportCsv() {
    await this.openExportDropdown();
    await this.exportCsvBtn.click();
  }

  async exportJson() {
    await this.openExportDropdown();
    await this.exportJsonBtn.click();
  }
}
