import { test, expect } from '../harness/app-launcher';

test.describe('Settings Modal AI Configuration E2E Tests', () => {
  test('configure custom OpenAI-compatible endpoint in Settings', async ({ appWindow }) => {
    // 1. Open Settings modal
    const settingsBtn = appWindow.locator('[data-testid="settings-toggle-btn"]');
    await settingsBtn.click();

    const settingsModal = appWindow.locator('[data-testid="settings-modal"]');
    await expect(settingsModal).toBeVisible();

    // 2. Select Custom provider
    const providerSelect = appWindow.locator('[data-testid="settings-ai-provider-select"]');
    await expect(providerSelect).toBeVisible();
    await providerSelect.selectOption('Custom');

    // 3. Fill Custom Endpoint details
    const customEndpointInput = appWindow.locator('[data-testid="settings-ai-custom-endpoint-input"]');
    await expect(customEndpointInput).toBeVisible();
    await customEndpointInput.fill('http://localhost:11434/v1');

    const customKeyInput = appWindow.locator('[data-testid="settings-ai-custom-key-input"]');
    await expect(customKeyInput).toBeVisible();
    await customKeyInput.fill('ollama-key');

    // 4. Verify Model selection elements
    const modelSelect = appWindow.locator('[data-testid="settings-ai-model-select"]');
    await expect(modelSelect).toBeVisible();
    
    // Check fetched options from the mock provider
    await expect(modelSelect.locator('option')).toHaveCount(3);
    await expect(modelSelect.locator('option').first()).toHaveText('custom-gpt-4o');
    
    // Type custom model name directly
    const customModelInput = appWindow.locator('input[placeholder="Enter model name..."]');
    await expect(customModelInput).toBeVisible();
    await customModelInput.fill('my-super-model');
    await expect(customModelInput).toHaveValue('my-super-model');
  });
});
