import { test, expect } from '../harness/app-launcher';
import { ConnectionFormPOM } from '../harness/pom/connection-form';
import { SidebarPOM } from '../harness/pom/sidebar';
import { QueryEditorPOM } from '../harness/pom/query-editor';
import { DataGridPOM } from '../harness/pom/data-grid';
import path from 'path';

test.describe('Real Database Drivers Integration Tests', () => {
  let connForm: ConnectionFormPOM;
  let sidebar: SidebarPOM;
  let queryEditor: QueryEditorPOM;
  let dataGrid: DataGridPOM;

  test.beforeEach(async ({ appWindow }) => {
    connForm = new ConnectionFormPOM(appWindow);
    sidebar = new SidebarPOM(appWindow);
    queryEditor = new QueryEditorPOM(appWindow);
    dataGrid = new DataGridPOM(appWindow);
  });

  test('Test PostgreSQL Real Driver', async () => {
    await connForm.fillForm({
      name: 'Real PG',
      type: 'PostgreSQL',
      host: '127.0.0.1',
      port: 5432,
      database: 'opentable_test',
      user: 'postgres',
      password: 'password'
    });

    await connForm.connect();
    await expect(connForm.statusSpan).toContainText('Connected to Real PG');

    // 1. Create a table
    await queryEditor.setQuery('DROP TABLE IF EXISTS test_pg;');
    await queryEditor.run();
    await queryEditor.setQuery('CREATE TABLE test_pg (id INT PRIMARY KEY, name VARCHAR(50));');
    await queryEditor.run();

    // 2. Insert data
    await queryEditor.setQuery("INSERT INTO test_pg (id, name) VALUES (1, 'Postgres Real DB');");
    await queryEditor.run();
    await queryEditor.page.waitForTimeout(500);

    // 3. Select and verify
    await queryEditor.setQuery('SELECT * FROM test_pg;');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('Postgres Real DB');

    // 4. Schema inspection
    await sidebar.refresh();
    await expect(sidebar.getTableLocator('test_pg')).toBeVisible();

    // Cleanup
    await queryEditor.setQuery('DROP TABLE test_pg;');
    await queryEditor.run();

    await connForm.disconnect();
  });

  test('Test MySQL Real Driver', async () => {
    await connForm.fillForm({
      name: 'Real MySQL',
      type: 'MySQL',
      host: '127.0.0.1',
      port: 3306,
      database: 'opentable_test',
      user: 'root',
      password: 'password'
    });

    await connForm.connect();
    await expect(connForm.statusSpan).toContainText('Connected to Real MySQL');

    // 1. Create a table
    await queryEditor.setQuery('DROP TABLE IF EXISTS test_my;');
    await queryEditor.run();
    await queryEditor.setQuery('CREATE TABLE test_my (id INT PRIMARY KEY, name VARCHAR(50));');
    await queryEditor.run();

    // 2. Insert data
    await queryEditor.setQuery("INSERT INTO test_my (id, name) VALUES (1, 'MySQL Real DB');");
    await queryEditor.run();
    await queryEditor.page.waitForTimeout(500);

    // 3. Select and verify
    await queryEditor.setQuery('SELECT * FROM test_my;');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('MySQL Real DB');

    // 4. Schema inspection
    await sidebar.refresh();
    await expect(sidebar.getTableLocator('test_my')).toBeVisible();

    // Cleanup
    await queryEditor.setQuery('DROP TABLE test_my;');
    await queryEditor.run();

    await connForm.disconnect();
  });

  test('Test SQLite Real Driver', async () => {
    const sqlitePath = path.join(__dirname, 'test_sqlite.db');
    await connForm.fillForm({
      name: 'Real SQLite',
      type: 'SQLite',
      sqlitePath: sqlitePath
    });

    await connForm.connect();
    await expect(connForm.statusSpan).toContainText('Connected to Real SQLite');

    // 1. Create a table
    await queryEditor.setQuery('DROP TABLE IF EXISTS test_lite;');
    await queryEditor.run();
    await queryEditor.setQuery('CREATE TABLE test_lite (id INTEGER PRIMARY KEY, name TEXT);');
    await queryEditor.run();

    // 2. Insert data
    await queryEditor.setQuery("INSERT INTO test_lite (id, name) VALUES (1, 'SQLite Real DB');");
    await queryEditor.run();
    await queryEditor.page.waitForTimeout(500);

    // 3. Select and verify
    await queryEditor.setQuery('SELECT * FROM test_lite;');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('SQLite Real DB');

    // 4. Schema inspection
    await sidebar.refresh();
    await expect(sidebar.getTableLocator('test_lite')).toBeVisible();

    // Cleanup
    await queryEditor.setQuery('DROP TABLE test_lite;');
    await queryEditor.run();

    await connForm.disconnect();
  });

  test('Test Redis Real Driver', async () => {
    await connForm.fillForm({
      name: 'Real Redis',
      type: 'Redis',
      host: '127.0.0.1',
      port: 6379,
      user: '',
      password: ''
    });

    await connForm.connect();
    await expect(connForm.statusSpan).toContainText('Connected to Real Redis');

    // 1. Set key
    await queryEditor.setQuery('DEL test_redis_key');
    await queryEditor.run();
    await queryEditor.setQuery('SET test_redis_key RedisRealData');
    await queryEditor.run();

    // 2. Get key and verify
    await queryEditor.setQuery('GET test_redis_key');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('RedisRealData');

    // Cleanup
    await queryEditor.setQuery('DEL test_redis_key');
    await queryEditor.run();

    await connForm.disconnect();
  });

  test('Test MongoDB Real Driver', async () => {
    await connForm.fillForm({
      name: 'Real Mongo',
      type: 'MongoDB',
      host: '127.0.0.1',
      port: 27017,
      database: 'opentable_test',
      user: '',
      password: ''
    });

    await connForm.connect();
    await expect(connForm.statusSpan).toContainText('Connected to Real Mongo');

    // 1. Insert doc using JSON command
    await queryEditor.setQuery(JSON.stringify({
      drop: 'test_mongo'
    }));
    await queryEditor.run();
    await queryEditor.setQuery(JSON.stringify({
      insert: 'test_mongo',
      documents: [{ _id: 1, name: 'Mongo Real DB' }]
    }));
    await queryEditor.run();
    await queryEditor.page.waitForTimeout(500);

    // 2. Find and verify
    await queryEditor.setQuery('find test_mongo');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('Mongo Real DB');

    // 3. Schema inspection
    await sidebar.refresh();
    await expect(sidebar.getTableLocator('test_mongo')).toBeVisible();

    // Cleanup
    await queryEditor.setQuery(JSON.stringify({
      drop: 'test_mongo'
    }));
    await queryEditor.run();

    await connForm.disconnect();
  });

  test('Test ClickHouse Real Driver', async () => {
    await connForm.fillForm({
      name: 'Real ClickHouse',
      type: 'ClickHouse',
      host: '127.0.0.1',
      port: 8123,
      database: 'default',
      user: 'default',
      password: 'password'
    });

    await connForm.connect();
    await expect(connForm.statusSpan).toContainText('Connected to Real ClickHouse');

    // 1. Create a table
    await queryEditor.setQuery('DROP TABLE IF EXISTS test_ch;');
    await queryEditor.run();
    await queryEditor.setQuery('CREATE TABLE test_ch (id UInt32, name String) ENGINE = MergeTree() ORDER BY id;');
    await queryEditor.run();

    // 2. Insert data
    await queryEditor.setQuery("INSERT INTO test_ch (id, name) VALUES (1, 'ClickHouse Real DB');");
    await queryEditor.run();
    await queryEditor.page.waitForTimeout(500);

    // 3. Select and verify
    await queryEditor.setQuery('SELECT * FROM test_ch;');
    await queryEditor.run();
    await expect(dataGrid.table).toContainText('ClickHouse Real DB');

    // 4. Schema inspection
    await sidebar.refresh();
    await expect(sidebar.getTableLocator('test_ch')).toBeVisible();

    // Cleanup
    await queryEditor.setQuery('DROP TABLE test_ch;');
    await queryEditor.run();

    await connForm.disconnect();
  });
});
