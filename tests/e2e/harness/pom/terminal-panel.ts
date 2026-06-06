import { Page, Locator } from '@playwright/test';

export class TerminalPanelPOM {
  readonly page: Page;
  readonly container: Locator;
  readonly output: Locator;
  readonly input: Locator;

  constructor(page: Page) {
    this.page = page;
    this.container = page.locator('[data-testid="terminal-container"]');
    this.output = page.locator('[data-testid="terminal-output"]');
    this.input = page.locator('[data-testid="terminal-input"]');
  }

  async runCommand(cmd: string) {
    await this.input.fill(cmd);
    await this.input.press('Enter');
  }

  async getOutputText(): Promise<string> {
    return (await this.output.textContent()) || '';
  }
}
