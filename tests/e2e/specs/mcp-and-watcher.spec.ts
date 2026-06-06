import { test, expect } from '../harness/app-launcher';
import fs from 'fs';
import path from 'path';

test.describe('Phase 2: Local File Watchers (F13) and MCP Server (F16)', () => {
  test('F13: Watcher starts, stops and detects file addition/removal', async ({ appWindow }) => {
    const tempDir = path.join(__dirname, '../../../temp-watch-folder');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir);
    }

    try {
      // Start watching the directory
      await appWindow.evaluate(async (dir) => {
        await window.watcher.startWatch(dir);
      }, tempDir);

      // Create a new SQL file
      const sqlFile = path.join(tempDir, 'get_users.sql');
      fs.writeFileSync(sqlFile, 'SELECT * FROM users;', 'utf-8');

      // Wait for watcher to pick it up
      await new Promise(resolve => setTimeout(resolve, 400));

      // Get watched files
      const files = await appWindow.evaluate(async (dir) => {
        return await window.watcher.getWatchedFiles(dir);
      }, tempDir);

      expect(files.some(f => f.endsWith('get_users.sql'))).toBe(true);

      // Delete the file
      fs.unlinkSync(sqlFile);

      // Wait for watcher
      await new Promise(resolve => setTimeout(resolve, 400));

      // Check again
      const filesAfterDelete = await appWindow.evaluate(async (dir) => {
        return await window.watcher.getWatchedFiles(dir);
      }, tempDir);

      expect(filesAfterDelete.some(f => f.endsWith('get_users.sql'))).toBe(false);

      // Stop watching
      await appWindow.evaluate(async (dir) => {
        await window.watcher.stopWatch(dir);
      }, tempDir);

    } finally {
      if (fs.existsSync(tempDir)) {
        try {
          fs.rmSync(tempDir, { recursive: true, force: true });
        } catch (e) {}
      }
    }
  });

  test('F16: MCP Server SSE lifecycle and tools calls', async ({ appWindow }) => {
    // 1. Get MCP connection details from electron main process
    const port = await appWindow.evaluate(() => window.mcp.getPort());
    const token = await appWindow.evaluate(() => window.mcp.getToken());

    expect(port).toBeGreaterThan(0);
    expect(token.length).toBe(32);

    // 2. Perform tests inside the browser context using fetch and EventSource
    const testResult = await appWindow.evaluate(async ({ port, token }) => {
      return new Promise<any>((resolve, reject) => {
        const url = `http://127.0.0.1:${port}/sse?token=${token}`;
        const es = new EventSource(url);

        let endpointUrl = '';
        const messagesReceived: any[] = [];

        es.addEventListener('endpoint', async (event: any) => {
          endpointUrl = `http://127.0.0.1:${port}${event.data}`;
          
          try {
            // Call tools/list
            const listRes = await fetch(endpointUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'list-1',
                method: 'tools/list',
                params: {}
              })
            });
            const listJson = await listRes.json();
            if (!listJson.success) reject(new Error('Failed to post list tools request'));
          } catch (e: any) {
            reject(e);
          }
        });

        es.addEventListener('message', (event: any) => {
          const data = JSON.parse(event.data);
          messagesReceived.push(data);
          
          if (data.id === 'list-1') {
            es.close();
            resolve({
              endpointUrl,
              response: data
            });
          }
        });

        es.onerror = (e) => {
          es.close();
          reject(new Error('SSE connection failed'));
        };

        // Timeout fallback
        setTimeout(() => {
          es.close();
          reject(new Error('Test timed out waiting for SSE message'));
        }, 3000);
      });
    }, { port, token });

    expect(testResult.endpointUrl).toContain('/message?connectionId=');
    expect(testResult.response.result.tools).toBeDefined();
    const toolNames = testResult.response.result.tools.map((t: any) => t.name);
    expect(toolNames).toContain('connect');
    expect(toolNames).toContain('execute_query');
  });

  test('F16: MCP Destructive Action triggers approval dialog and succeeds when approved', async ({ appWindow }) => {
    const port = await appWindow.evaluate(() => window.mcp.getPort());
    const token = await appWindow.evaluate(() => window.mcp.getToken());

    // Send a destructive delete_row request in background
    const callPromise = appWindow.evaluate(async ({ port, token }) => {
      return new Promise<any>((resolve, reject) => {
        const url = `http://127.0.0.1:${port}/sse?token=${token}`;
        const es = new EventSource(url);

        es.addEventListener('endpoint', async (event: any) => {
          const endpointUrl = `http://127.0.0.1:${port}${event.data}`;
          try {
            await fetch(endpointUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'delete-1',
                method: 'tools/call',
                params: {
                  name: 'delete_row',
                  arguments: {
                    connectionId: 'conn_123',
                    table: 'users',
                    where: { id: 1 }
                  }
                }
              })
            });
          } catch (e) {
            reject(e);
          }
        });

        es.addEventListener('message', (event: any) => {
          const data = JSON.parse(event.data);
          if (data.id === 'delete-1') {
            es.close();
            resolve(data);
          }
        });

        setTimeout(() => {
          es.close();
          reject(new Error('Timeout waiting for delete_row response'));
        }, 5000);
      });
    }, { port, token });

    // Wait for the modal popup to become visible
    const modal = appWindow.locator('[data-testid="mcp-approval-modal"]');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Yêu cầu duyệt lệnh');
    await expect(modal).toContainText('delete_row');

    // Click Approve
    const approveBtn = appWindow.locator('[data-testid="mcp-approve-btn"]');
    await approveBtn.click();

    // Verify modal closes
    await expect(modal).not.toBeVisible();

    // Wait for delete_row tool call response
    const response = await callPromise;
    expect(response.result).toBeDefined();
    expect(response.error).toBeUndefined();
  });

  test('F16: MCP Destructive Action fails when denied by user', async ({ appWindow }) => {
    const port = await appWindow.evaluate(() => window.mcp.getPort());
    const token = await appWindow.evaluate(() => window.mcp.getToken());

    // Send destructive request
    const callPromise = appWindow.evaluate(async ({ port, token }) => {
      return new Promise<any>((resolve, reject) => {
        const url = `http://127.0.0.1:${port}/sse?token=${token}`;
        const es = new EventSource(url);

        es.addEventListener('endpoint', async (event: any) => {
          const endpointUrl = `http://127.0.0.1:${port}${event.data}`;
          try {
            await fetch(endpointUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'delete-2',
                method: 'tools/call',
                params: {
                  name: 'delete_row',
                  arguments: {
                    connectionId: 'conn_123',
                    table: 'users',
                    where: { id: 1 }
                  }
                }
              })
            });
          } catch (e) {
            reject(e);
          }
        });

        es.addEventListener('message', (event: any) => {
          const data = JSON.parse(event.data);
          if (data.id === 'delete-2') {
            es.close();
            resolve(data);
          }
        });

        setTimeout(() => {
          es.close();
          reject(new Error('Timeout waiting for delete_row response'));
        }, 5000);
      });
    }, { port, token });

    const modal = appWindow.locator('[data-testid="mcp-approval-modal"]');
    await expect(modal).toBeVisible();

    // Click Deny
    const denyBtn = appWindow.locator('[data-testid="mcp-deny-btn"]');
    await denyBtn.click();

    await expect(modal).not.toBeVisible();

    const response = await callPromise;
    expect(response.error).toBeDefined();
    expect(response.error.message).toContain('User rejected action');
  });
});
