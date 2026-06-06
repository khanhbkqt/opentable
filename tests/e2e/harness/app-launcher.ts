import { test as base, expect, _electron as electron, ElectronApplication, Page } from '@playwright/test';
import path from 'path';

type ElectronFixtures = {
  electronApp: ElectronApplication;
  appWindow: Page;
};

export const test = base.extend<ElectronFixtures>({
  electronApp: async ({}, use, testInfo) => {
    // Path to the compiled Electron main process bundle
    const mainPath = path.join(__dirname, '../../../out/main/index.js');
    const isRealMode = testInfo.file.includes('real-drivers');
    
    const isHeaded = process.argv.includes('--headed') || 
                     process.argv.includes('--ui') || 
                     process.argv.includes('--debug') || 
                     !!process.env.PWDEBUG;
    const isHeadless = !isHeaded;
    
    const electronApp = await electron.launch({
      args: [mainPath, '--enable-logging'],
      env: {
        ...process.env,
        TEST_MODE: isRealMode ? 'false' : 'true',
        PLAYWRIGHT_HEADLESS: isHeadless ? 'true' : 'false',
      },
    });

    const appProcess = electronApp.process();
    if (appProcess.stdout) appProcess.stdout.pipe(process.stdout);
    if (appProcess.stderr) appProcess.stderr.pipe(process.stderr);

    await use(electronApp);

    try {
      // Attempt to close the application cleanly with a timeout
      await Promise.race([
        electronApp.close(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Close timeout')), 2000))
      ]);
    } catch (e) {
      console.error('Error or timeout closing Electron application:', e);
    }

    if (appProcess && appProcess.pid) {
      const pid = appProcess.pid;
      let isAlive = true;
      try {
        process.kill(pid, 0);
      } catch (e) {
        isAlive = false;
      }

      if (isAlive) {
        // Wait up to 1 second for a clean exit
        for (let i = 0; i < 10; i++) {
          await new Promise(resolve => setTimeout(resolve, 100));
          try {
            process.kill(pid, 0);
          } catch (e) {
            isAlive = false;
            break;
          }
        }

        if (isAlive) {
          try {
            appProcess.kill('SIGKILL');
          } catch (e) {
            console.error(`Failed to force kill Electron process (PID: ${pid}):`, e);
          }
        }
      }
    }
    // Brief sleep to ensure OS fully reclaims sockets and child processes
    await new Promise(resolve => setTimeout(resolve, 200));
  },
  appWindow: async ({ electronApp }, use, testInfo) => {
    // Wait for the first window to open
    const page = await electronApp.firstWindow();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
    
    await page.waitForLoadState('domcontentloaded');
    
    const isRealMode = testInfo.file.includes('real-drivers');
    if (!isRealMode) {
      // Reset mock state before each test to ensure test isolation
      await page.evaluate(async () => {
        const win = window as any;
        if (win.__test_control__) {
          await win.__test_control__.resetMockState();
        }
      });
    }

    await use(page);
  },
});

export { expect };
