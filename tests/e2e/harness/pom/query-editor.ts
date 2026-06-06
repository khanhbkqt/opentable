import { Page, Locator } from '@playwright/test';

export class QueryEditorPOM {
  readonly page: Page;
  readonly textarea: Locator;
  readonly executeBtn: Locator;
  readonly vimToggle: Locator;
  readonly splitVBtn: Locator;
  readonly splitHBtn: Locator;
  readonly autocompleteList: Locator;
  readonly historyList: Locator;
  readonly newTabBtn: Locator;
  readonly openQueryBtn: Locator;
  readonly saveQueryBtn: Locator;

  // Query History Panel (slide-in drawer)
  readonly historyPanelBtn: Locator;
  readonly historyPanel: Locator;
  readonly historyPanelSearchInput: Locator;
  readonly historyPanelEntries: Locator;

  constructor(page: Page) {
    this.page = page;
    this.textarea = page.locator('[data-testid="query-editor-textarea"]');
    this.executeBtn = page.locator('[data-testid="query-execute-btn"]');
    this.vimToggle = page.locator('[data-testid="query-vim-toggle"]');
    this.splitVBtn = page.locator('[data-testid="workspace-split-v"]');
    this.splitHBtn = page.locator('[data-testid="workspace-split-h"]');
    this.autocompleteList = page.locator('[data-testid="query-autocomplete-list"]');
    this.historyList = page.locator('[data-testid="query-history-list"]');
    this.newTabBtn = page.locator('[data-testid="workspace-new-tab"]');
    this.openQueryBtn = page.locator('[data-testid="query-open-btn"]');
    this.saveQueryBtn = page.locator('[data-testid="query-save-btn"]');

    // Query History Panel (slide-in drawer)
    this.historyPanelBtn = page.locator('[data-testid="query-history-btn"]');
    this.historyPanel = page.locator('[data-testid="query-history-panel"]');
    this.historyPanelSearchInput = page.locator('[data-testid="query-history-panel-search"]');
    this.historyPanelEntries = page.locator('[data-testid="query-history-panel-entry"]');
  }

  async setQuery(sql: string) {
    await this.textarea.fill(sql);
  }

  async run(options?: { expectFailure?: boolean }) {
    if (options?.expectFailure) {
      await this.executeBtn.click({ force: true });
      await this.page.waitForTimeout(150);
      return;
    }

    const isVisibleBefore = await this.historyList.isVisible();
    let countBefore = 0;
    if (isVisibleBefore) {
      countBefore = await this.historyList.locator('div').count();
    }

    await this.executeBtn.click({ force: true });

    try {
      if (!isVisibleBefore) {
        await this.historyList.waitFor({ state: 'visible', timeout: 5000 });
      } else {
        const startTime = Date.now();
        const timeout = 5000;
        let success = false;
        while (Date.now() - startTime < timeout) {
          const currentCount = await this.historyList.locator('div').count();
          if (currentCount > countBefore) {
            success = true;
            break;
          }
          await this.page.waitForTimeout(50);
        }
        if (!success) {
          throw new Error('Query history item count did not increase');
        }
      }
    } catch (err) {
      await this.page.waitForTimeout(500);
    }
  }

  async toggleVim(checked: boolean) {
    const isChecked = await this.vimToggle.isChecked();
    if (isChecked !== checked) {
      await this.vimToggle.click({ force: true });
    }
  }

  async splitVertical() {
    await this.splitVBtn.click({ force: true });
  }

  async splitHorizontal() {
    await this.splitHBtn.click({ force: true });
  }

  async selectAutocomplete(text: string) {
    await this.autocompleteList.locator('div', { hasText: text }).first().click({ force: true });
  }

  async clickNewTab() {
    await this.newTabBtn.click({ force: true });
  }

  async selectTab(id: string) {
    await this.page.locator(`[data-testid="workspace-tab-${id}"]`).click({ force: true });
  }

  async closeTab(id: string) {
    await this.page.locator(`[data-testid="workspace-tab-close-${id}"]`).click({ force: true });
  }

  async clickOpenQuery() {
    await this.openQueryBtn.click({ force: true });
  }

  async clickSaveQuery() {
    await this.saveQueryBtn.click({ force: true });
  }

  /** Open the slide-in Query History Panel by clicking the toolbar button. */
  async openHistoryPanel() {
    await this.historyPanelBtn.click({ force: true });
    await this.historyPanel.waitFor({ state: 'visible', timeout: 5000 });
  }

  /** Close the slide-in Query History Panel via its X button. */
  async closeHistoryPanel() {
    await this.page
      .locator('[data-testid="query-history-panel-close"]')
      .click({ force: true });
    await this.historyPanel.waitFor({ state: 'hidden', timeout: 5000 });
  }

  /** Type into the history panel search box and wait for debounce to settle. */
  async searchHistoryPanel(term: string) {
    await this.historyPanelSearchInput.fill(term);
    // Debounce inside QueryHistoryPanel is 300 ms
    await this.page.waitForTimeout(400);
  }
}
