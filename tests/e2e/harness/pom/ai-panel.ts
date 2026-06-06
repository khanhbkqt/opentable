import { Page, Locator, expect } from '@playwright/test';

export class AiPanelPOM {
  readonly page: Page;
  readonly container: Locator;
  readonly chatInput: Locator;
  readonly chatSendBtn: Locator;
  readonly chatMessages: Locator;
  readonly providerSelect: Locator;
  readonly modelSelect: Locator;
  readonly explainBtn: Locator;
  readonly optimizeBtn: Locator;

  constructor(page: Page) {
    this.page = page;
    this.container = page.locator('[data-testid="ai-chat-panel"]');
    this.chatInput = page.locator('[data-testid="ai-chat-input"]');
    this.chatSendBtn = page.locator('[data-testid="ai-chat-send"]');
    this.chatMessages = page.locator('[data-testid="ai-chat-messages"]');
    this.providerSelect = page.locator('[data-testid="settings-ai-provider-select"]');
    this.modelSelect = page.locator('[data-testid="settings-ai-model-select"]');
    this.explainBtn = page.locator('[data-testid="ai-explain-btn"]');
    this.optimizeBtn = page.locator('[data-testid="ai-optimize-btn"]');
  }

  async sendChatMessage(msg: string) {
    await this.chatInput.fill(msg);
    await this.chatSendBtn.click({ force: true });
  }

  async explain() {
    await this.explainBtn.click({ force: true });
  }

  async optimize() {
    await this.optimizeBtn.click({ force: true });
  }

  async configure(provider: string, model: string) {
    const modal = this.page.locator('[data-testid="settings-modal"]');
    if (!await modal.isVisible()) {
      await this.page.locator('[data-testid="settings-toggle-btn"]').click();
      await expect(modal).toBeVisible();
    }
    await this.providerSelect.selectOption(provider);
    await this.modelSelect.selectOption(model);
  }

  async getMessagesText(): Promise<string> {
    return (await this.chatMessages.textContent()) || '';
  }
}
