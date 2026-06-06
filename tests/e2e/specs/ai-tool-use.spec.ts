import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';

test.describe('AI Chat Database Tool-Use and Inline Approval E2E Tests', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);

    // 1. Connect to SQLite DB
    await connForm.selectConnection('SQLite DB');
    await connForm.connect();
    await expect(sidebar.getTableLocator('users')).toBeVisible({ timeout: 5000 });

    // 2. Open Settings modal to select OpenAI provider
    const settingsBtn = appWindow.locator('[data-testid="settings-toggle-btn"]');
    await settingsBtn.click();
    const settingsModal = appWindow.locator('[data-testid="settings-modal"]');
    await expect(settingsModal).toBeVisible();

    const providerSelect = appWindow.locator('[data-testid="settings-ai-provider-select"]');
    await providerSelect.selectOption('OpenAI');

    const apiKeyInput = appWindow.locator('[data-testid="openai-key-input"]');
    await apiKeyInput.fill('dummy-openai-key');

    // Close Settings modal
    const closeSettingsBtn = appWindow.locator('[data-testid="settings-close-btn"]');
    await closeSettingsBtn.click();
    await expect(settingsModal).not.toBeVisible();
  });

  test('AI Chat executes non-destructive database tools automatically', async ({ appWindow }) => {
    const aiInput = appWindow.locator('[data-testid="ai-chat-input"]');
    const aiSendBtn = appWindow.locator('[data-testid="ai-chat-send"]');
    const aiMessages = appWindow.locator('[data-testid="ai-chat-messages"]');

    // Send chat command to list tables (triggers list_tables tool use)
    await aiInput.fill('Please list tables');
    await aiSendBtn.click();

    // Verify tool execution outcome and final message in the chat logs
    await expect(aiMessages).toContainText('list_tables', { timeout: 10000 });
    await expect(aiMessages).toContainText('Here are the tables: users, products.', { timeout: 10000 });
  });

  test('AI Chat destructive tools display inline approval card and fail when denied', async ({ appWindow }) => {
    const aiInput = appWindow.locator('[data-testid="ai-chat-input"]');
    const aiSendBtn = appWindow.locator('[data-testid="ai-chat-send"]');
    const aiMessages = appWindow.locator('[data-testid="ai-chat-messages"]');

    // Send chat command to delete users (triggers update/delete tool use requiring approval)
    await aiInput.fill('please delete users');
    await aiSendBtn.click();

    // Verify inline approval card is shown
    const approvalCard = appWindow.locator('[data-testid="ai-chat-approval-card"]');
    await expect(approvalCard).toBeVisible({ timeout: 10000 });
    await expect(approvalCard).toContainText('delete_row');

    // Click Deny (Từ chối)
    const denyBtn = appWindow.locator('[data-testid="inline-deny-btn"]');
    await denyBtn.click();

    // Verify inline card status changes to denied
    await expect(approvalCard).toContainText('Lệnh đã bị từ chối thực thi.');
    // Global modal should not have popped up
    const globalModal = appWindow.locator('[data-testid="mcp-approval-modal"]');
    await expect(globalModal).not.toBeVisible();
  });

  test('AI Chat destructive tools display inline approval card and succeed when approved', async ({ appWindow }) => {
    const aiInput = appWindow.locator('[data-testid="ai-chat-input"]');
    const aiSendBtn = appWindow.locator('[data-testid="ai-chat-send"]');
    const aiMessages = appWindow.locator('[data-testid="ai-chat-messages"]');

    // Send chat command to delete users
    await aiInput.fill('please delete users');
    await aiSendBtn.click();

    // Verify inline card
    const approvalCard = appWindow.locator('[data-testid="ai-chat-approval-card"]');
    await expect(approvalCard).toBeVisible({ timeout: 10000 });

    // Click Approve (Đồng ý)
    const approveBtn = appWindow.locator('[data-testid="inline-approve-btn"]');
    await approveBtn.click();

    // Verify status updates and final AI text response is shown
    await expect(approvalCard).toContainText('Lệnh đã được phê duyệt và thực thi.');
    await expect(aiMessages).toContainText('Row deleted successfully.', { timeout: 10000 });
  });
});
