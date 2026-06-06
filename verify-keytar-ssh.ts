import { keychain } from './src/main/services/keychain';
import { saveLocalSettings, loadLocalSettings, importSettings, exportSettings } from './src/main/services/config';
import { SshTunnel } from './src/main/services/ssh';
import { generateKeyPairSync } from 'crypto';
import { Server } from 'ssh2';
import net from 'net';
import fs from 'fs/promises';
import path from 'path';

// Helper to check keytar availability
const hasNativeKeytar = typeof require('keytar') !== 'undefined';

async function runTests() {
  console.log('--- STARTING VERIFICATION TESTS ---');
  console.log(`Native keytar available: ${hasNativeKeytar}`);

  try {
    await testCredentialsBasics();
    await testCredentialsIsolation();
    await testCredentialsImportExport();
    await testKeychainFallback();
    await testSshTunnelsPortZeroAndConcurrency();
    await testSshTunnelCloseLeaksAndHangs();
    console.log('--- ALL VERIFICATION TESTS FINISHED SUCCESSFULLY ---');
  } catch (err) {
    console.error('--- VERIFICATION TEST FAILED ---');
    console.error(err);
    process.exit(1);
  }
}

async function testCredentialsBasics() {
  console.log('\nRunning: testCredentialsBasics');

  const settings = {
    connections: [
      { id: 'test_conn_1', name: 'Conn 1', type: 'PostgreSQL', password: 'db_password_1', sshPassword: 'ssh_password_1', sshPassphrase: 'ssh_passphrase_1' }
    ]
  };

  // 1. Save settings
  await saveLocalSettings(settings);

  // Verify file on disk does not have passwords
  const fileContent = await fs.readFile(path.join(process.cwd(), 'settings.json'), 'utf-8');
  const diskSettings = JSON.parse(fileContent);
  const diskConn = diskSettings.connections.find((c: any) => c.id === 'test_conn_1');

  if (diskConn.password !== undefined || diskConn.sshPassword !== undefined || diskConn.sshPassphrase !== undefined) {
    throw new Error('Failure: Passwords were not stripped from the settings file on disk!');
  }
  console.log('Pass: Passwords were stripped from settings.json');

  // Verify they were saved to keychain
  const dbPass = await keychain.getPassword('OpenTable', 'connection:test_conn_1:dbPassword');
  const sshPass = await keychain.getPassword('OpenTable', 'connection:test_conn_1:sshPassword');
  const sshPassphrase = await keychain.getPassword('OpenTable', 'connection:test_conn_1:sshPassphrase');

  if (dbPass !== 'db_password_1' || sshPass !== 'ssh_password_1' || sshPassphrase !== 'ssh_passphrase_1') {
    throw new Error(`Failure: Passwords not found in keychain! Got: dbPass=${dbPass}, sshPass=${sshPass}, sshPassphrase=${sshPassphrase}`);
  }
  console.log('Pass: Passwords successfully saved to keychain');

  // 2. Load settings
  const loadedSettings = await loadLocalSettings();
  const loadedConn = loadedSettings.connections.find((c: any) => c.id === 'test_conn_1');

  if (loadedConn.password !== 'db_password_1' || loadedConn.sshPassword !== 'ssh_password_1' || loadedConn.sshPassphrase !== 'ssh_passphrase_1') {
    throw new Error('Failure: Passwords were not loaded back into the settings connections!');
  }
  console.log('Pass: Passwords correctly loaded back into settings connections');

  // 3. Delete connection and verify credential deletion
  await saveLocalSettings({ connections: [] });
  const dbPassDeleted = await keychain.getPassword('OpenTable', 'connection:test_conn_1:dbPassword');
  if (dbPassDeleted !== null) {
    throw new Error('Failure: Credentials were not deleted from keychain when connection was deleted!');
  }
  console.log('Pass: Credentials deleted from keychain on connection deletion');

  // Clean up
  await fs.unlink(path.join(process.cwd(), 'settings.json')).catch(() => {});
}

async function testCredentialsIsolation() {
  console.log('\nRunning: testCredentialsIsolation');

  const settings = {
    connections: [
      { id: 'conn_a', name: 'Conn A', type: 'PostgreSQL', password: 'pass_a', sshPassword: 'ssh_a' },
      { id: 'conn_b', name: 'Conn B', type: 'PostgreSQL', password: 'pass_b', sshPassword: 'ssh_b' }
    ]
  };

  await saveLocalSettings(settings);

  const passA = await keychain.getPassword('OpenTable', 'connection:conn_a:dbPassword');
  const passB = await keychain.getPassword('OpenTable', 'connection:conn_b:dbPassword');

  if (passA !== 'pass_a' || passB !== 'pass_b') {
    throw new Error(`Failure: Passwords mismatched! conn_a=${passA}, conn_b=${passB}`);
  }
  console.log('Pass: Multiple connections do not interfere with each other\'s credentials');

  // Clean up
  await saveLocalSettings({ connections: [] });
  await fs.unlink(path.join(process.cwd(), 'settings.json')).catch(() => {});
}

async function testCredentialsImportExport() {
  console.log('\nRunning: testCredentialsImportExport');

  const settingsToExport = {
    connections: [
      { id: 'conn_exp', name: 'Export Conn', type: 'PostgreSQL', password: 'pass_exp', sshPassword: 'ssh_exp' }
    ]
  };

  // Save it first so keychain has it
  await saveLocalSettings(settingsToExport);

  // Export
  const exportPath = path.join(process.cwd(), 'exported_settings.json');
  await exportSettings(exportPath);

  // Verify export contains passwords
  const exportedContent = await fs.readFile(exportPath, 'utf-8');
  const exportedJson = JSON.parse(exportedContent);
  const expConn = exportedJson.connections.find((c: any) => c.id === 'conn_exp');

  if (expConn.password !== 'pass_exp' || expConn.sshPassword !== 'ssh_exp') {
    throw new Error('Failure: Exported settings did not include passwords');
  }
  console.log('Pass: Exported file correctly contains passwords');

  // Clean keychain/local settings
  await saveLocalSettings({ connections: [] });
  
  // Import
  const importResult = await importSettings(exportPath);
  if (!importResult.success) {
    throw new Error(`Failure: importSettings returned success: false: ${importResult.error}`);
  }

  // Verify passwords are now in keychain and NOT in settings.json
  const localSettingsContent = await fs.readFile(path.join(process.cwd(), 'settings.json'), 'utf-8');
  const localSettingsJson = JSON.parse(localSettingsContent);
  const importedLocalConn = localSettingsJson.connections.find((c: any) => c.id === 'conn_exp');

  if (importedLocalConn.password !== undefined || importedLocalConn.sshPassword !== undefined) {
    throw new Error('Failure: Settings file on disk after import contains passwords!');
  }

  const importedDbPass = await keychain.getPassword('OpenTable', 'connection:conn_exp:dbPassword');
  if (importedDbPass !== 'pass_exp') {
    throw new Error(`Failure: Imported password not saved to keychain! Got: ${importedDbPass}`);
  }
  console.log('Pass: Import settings successfully restored credentials to keychain and stripped settings.json');

  // Clean up
  await saveLocalSettings({ connections: [] });
  await fs.unlink(exportPath).catch(() => {});
  await fs.unlink(path.join(process.cwd(), 'settings.json')).catch(() => {});
}

async function testKeychainFallback() {
  console.log('\nRunning: testKeychainFallback');

  // Bypass keytar module by modifying keytar object in keychain module or by mocking.
  // Wait, let's import the file dynamically but since it's already imported, let's require it after mocking keytar.
  // Actually, we can check if we can mock require('keytar') to return null.
  const keytarPath = require.resolve('keytar');
  const originalCache = require.cache[keytarPath];

  // Force require('keytar') to return null
  require.cache[keytarPath] = {
    id: keytarPath,
    filename: keytarPath,
    loaded: true,
    exports: null
  } as any;

  // Clear keychain from require cache so it re-imports and sees keytar as null/falsy
  const keychainPath = require.resolve('./src/main/services/keychain');
  delete require.cache[keychainPath];

  // Re-import keychain
  const { keychain: fallbackKeychain } = require('./src/main/services/keychain');

  await fallbackKeychain.setPassword('OpenTableTest', 'account_test', 'fallback_secret');
  const retrieved = await fallbackKeychain.getPassword('OpenTableTest', 'account_test');

  if (retrieved !== 'fallback_secret') {
    throw new Error(`Failure: Fallback keychain did not store or retrieve password correctly. Got: ${retrieved}`);
  }
  console.log('Pass: Fallback in-memory keychain works correctly when keytar is not available');

  // Restore cache
  if (originalCache) {
    require.cache[keytarPath] = originalCache;
  } else {
    delete require.cache[keytarPath];
  }
  delete require.cache[keychainPath];
}

async function testSshTunnelsPortZeroAndConcurrency() {
  console.log('\nRunning: testSshTunnelsPortZeroAndConcurrency');

  // 1. Start target mock DB server
  const dbServer = net.createServer((socket) => {
    socket.on('data', (data) => {
      socket.write(`DB Response: ${data.toString()}`);
    });
  });
  await new Promise<void>((resolve) => dbServer.listen(0, '127.0.0.1', () => resolve()));
  const dbPort = (dbServer.address() as net.AddressInfo).port;
  console.log(`Mock DB Server listening on port ${dbPort}`);

  // 2. Start mock SSH server
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
  });

  const sshServer = new Server({ hostKeys: [privateKey] }, (client) => {
    client.on('authentication', (ctx) => ctx.accept());
    client.on('tcpip', (accept, reject, info) => {
      const channel = accept();
      const dbSocket = net.connect(info.destPort, info.destIP, () => {
        channel.pipe(dbSocket).pipe(channel);
      });
      dbSocket.on('error', () => channel.end());
      channel.on('error', () => dbSocket.end());
    });
  });
  await new Promise<void>((resolve) => sshServer.listen(0, '127.0.0.1', () => resolve()));
  const sshPort = (sshServer.address() as net.AddressInfo).port;
  console.log(`Mock SSH Server listening on port ${sshPort}`);

  // 3. Establish Tunnel 1 (Port 0)
  const tunnel1 = new SshTunnel();
  const res1 = await tunnel1.establishTunnel(
    { host: '127.0.0.1', port: sshPort, username: 'test', password: 'password' },
    '127.0.0.1',
    dbPort
  );
  console.log(`Tunnel 1 established on local port: ${res1.localPort}`);

  // 4. Establish Tunnel 2 (Port 0)
  const tunnel2 = new SshTunnel();
  const res2 = await tunnel2.establishTunnel(
    { host: '127.0.0.1', port: sshPort, username: 'test', password: 'password' },
    '127.0.0.1',
    dbPort
  );
  console.log(`Tunnel 2 established on local port: ${res2.localPort}`);

  if (res1.localPort === res2.localPort) {
    throw new Error(`Failure: Both tunnels got the same port: ${res1.localPort}`);
  }
  console.log('Pass: Concurrent tunnels map to different random free ports (port 0)');

  // 5. Test concurrent data transfer on both tunnels
  const verifyTunnelConnection = (port: number, message: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const client = net.connect(port, '127.0.0.1', () => {
        client.write(message);
      });
      client.on('data', (data) => {
        resolve(data.toString());
        client.end();
      });
      client.on('error', reject);
    });
  };

  const [resp1, resp2] = await Promise.all([
    verifyTunnelConnection(res1.localPort, 'Hello Tunnel 1'),
    verifyTunnelConnection(res2.localPort, 'Hello Tunnel 2')
  ]);

  if (resp1 !== 'DB Response: Hello Tunnel 1' || resp2 !== 'DB Response: Hello Tunnel 2') {
    throw new Error(`Failure in concurrent tunnel communication: resp1="${resp1}", resp2="${resp2}"`);
  }
  console.log('Pass: Multiple concurrent tunnels coexist and transfer data without conflict');

  // Close everything
  await res1.close();
  await res2.close();
  sshServer.close();
  dbServer.close();
}

async function testSshTunnelCloseLeaksAndHangs() {
  console.log('\nRunning: testSshTunnelCloseLeaksAndHangs');

  // Setup servers
  const dbServer = net.createServer((socket) => {
    socket.on('data', (data) => socket.write('ACK'));
  });
  await new Promise<void>((resolve) => dbServer.listen(0, '127.0.0.1', () => resolve()));
  const dbPort = (dbServer.address() as net.AddressInfo).port;

  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
  });

  const sshServer = new Server({ hostKeys: [privateKey] }, (client) => {
    client.on('authentication', (ctx) => ctx.accept());
    client.on('tcpip', (accept, reject, info) => {
      const channel = accept();
      const dbSocket = net.connect(info.destPort, info.destIP, () => {
        channel.pipe(dbSocket).pipe(channel);
      });
      dbSocket.on('error', () => channel.end());
      channel.on('error', () => dbSocket.end());
    });
  });
  await new Promise<void>((resolve) => sshServer.listen(0, '127.0.0.1', () => resolve()));
  const sshPort = (sshServer.address() as net.AddressInfo).port;

  // Establish tunnel
  const tunnel = new SshTunnel();
  const res = await tunnel.establishTunnel(
    { host: '127.0.0.1', port: sshPort, username: 'test', password: 'password' },
    '127.0.0.1',
    dbPort
  );

  // Keep a client socket active and connected to local server port
  const clientSocket = net.connect(res.localPort, '127.0.0.1');
  clientSocket.on('error', (err) => {
    console.log(`[${new Date().toISOString()}] clientSocket error event:`, err.message);
  });
  clientSocket.on('close', () => console.log(`[${new Date().toISOString()}] clientSocket close event fired`));
  clientSocket.on('end', () => console.log(`[${new Date().toISOString()}] clientSocket end event fired`));
  await new Promise<void>((resolve) => clientSocket.on('connect', resolve));
  console.log(`[${new Date().toISOString()}] Active client socket connected to tunnel local port`);

  // Send data to ensure channel is fully established and active
  await new Promise<void>((resolve) => {
    clientSocket.once('data', (data) => {
      console.log(`[${new Date().toISOString()}] clientSocket received: ${data.toString()}`);
      resolve();
    });
    clientSocket.write('hello');
  });

  // Attempt to close tunnel with a timeout to detect hangs
  let closeResolved = false;
  console.log(`[${new Date().toISOString()}] clientSocket state: destroyed=${clientSocket.destroyed}, readable=${clientSocket.readable}, writable=${clientSocket.writable}`);
  console.log(`[${new Date().toISOString()}] Calling res.close()...`);
  const closePromise = res.close().then(() => {
    closeResolved = true;
    console.log(`[${new Date().toISOString()}] res.close() resolved!`);
  });

  // Wait 1.5 seconds to see if it hangs
  await new Promise((resolve) => setTimeout(resolve, 1500));

  if (!closeResolved) {
    console.error('⚠️ HANG DETECTED: res.close() did not resolve because client socket is still active!');
    
    // Destroy client socket manually to allow it to recover/exit, and report the bug
    clientSocket.destroy();
    await closePromise;
    console.log('Pass with warning: Hang resolved after client socket was destroyed manually.');
    
    // Cleanup servers
    sshServer.close();
    dbServer.close();

    throw new Error('SSH Tunnel close hangs if there are active client sockets!');
  } else {
    console.log('Pass: Tunnel closed successfully even with active client socket.');
    clientSocket.destroy();
    sshServer.close();
    dbServer.close();
  }
}

runTests();
