import { test } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import path from 'path';

test('Take screenshots at multiple window sizes for UI/UX evaluation', async ({ appWindow }) => {
  const connForm = new ConnectionFormPOM(appWindow);
  
  // 1. Connect to Local Postgres to populate database workspace
  await connForm.selectConnection('Local Postgres');
  await connForm.connect();
  
  // Wait for workspace to fully load
  await appWindow.waitForTimeout(1000);
  
  const artifactDir = '/Users/khanhnguyen/.gemini/antigravity-cli/brain/0ea242f1-6913-4098-8492-15bbcac28f3e';
  
  // 2. Take screenshot at 1200x800
  await appWindow.setViewportSize({ width: 1200, height: 800 });
  await appWindow.waitForTimeout(500); // let layout settle
  await appWindow.screenshot({ path: path.join(artifactDir, 'screenshot_1200x800.png') });
  
  // 3. Take screenshot at 800x600
  await appWindow.setViewportSize({ width: 800, height: 600 });
  await appWindow.waitForTimeout(500);
  await appWindow.screenshot({ path: path.join(artifactDir, 'screenshot_800x600.png') });
  
  // 4. Take screenshot at 1600x1000
  await appWindow.setViewportSize({ width: 1600, height: 1000 });
  await appWindow.waitForTimeout(500);
  await appWindow.screenshot({ path: path.join(artifactDir, 'screenshot_1600x1000.png') });
});
