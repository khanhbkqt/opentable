import { SqliteDriver } from './src/main/drivers/sqlite.ts';
import { PostgresDriver } from './src/main/drivers/postgres.ts';
import { MysqlDriver } from './src/main/drivers/mysql.ts';
import { ClickhouseDriver } from './src/main/drivers/clickhouse.ts';
import { MongodbDriver } from './src/main/drivers/mongodb.ts';

async function testSqlDriver(name: string, driver: any, connectOpts: any) {
  console.log(`\n==================================================`);
  console.log(`TESTING DRIVER: ${name}`);
  console.log(`==================================================`);
  try {
    await driver.connect(connectOpts);
    console.log('Connected successfully.');

    // Let's create some tables/data first to make sure they exist for this run
    if (name === 'Postgres' || name === 'MySQL' || name === 'ClickHouse') {
      try {
        await driver.executeQuery('DROP TABLE IF EXISTS users;');
        await driver.executeQuery('DROP TABLE IF EXISTS products;');
      } catch (e) {}

      if (name === 'ClickHouse') {
        await driver.executeQuery('CREATE TABLE users (id UInt32, name String, email String, role String) ENGINE = MergeTree() ORDER BY id;');
        await driver.executeQuery('CREATE TABLE products (id UInt32, title String, price Float64) ENGINE = MergeTree() ORDER BY id;');
      } else {
        await driver.executeQuery('CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(50), email VARCHAR(50), role VARCHAR(50));');
        await driver.executeQuery('CREATE TABLE products (id INT PRIMARY KEY, title VARCHAR(50), price DECIMAL(10,2));');
      }

      await driver.executeQuery("INSERT INTO users (id, name, email, role) VALUES (1, 'Alice Smith', 'alice@example.com', 'admin');");
      await driver.executeQuery("INSERT INTO users (id, name, email, role) VALUES (2, 'Bob Jones', 'bob@example.com', 'user');");
      await driver.executeQuery("INSERT INTO users (id, name, email, role) VALUES (3, 'Charlie Brown', 'charlie@example.com', 'guest');");
      await driver.executeQuery("INSERT INTO users (id, name, email, role) VALUES (4, 'Diana Prince', 'diana@example.com', 'admin');");
      await driver.executeQuery("INSERT INTO users (id, name, email, role) VALUES (5, 'Evan Wright', 'evan@example.com', 'user');");

      await driver.executeQuery("INSERT INTO products (id, title, price) VALUES (1, 'Laptop', 999.99);");
      await driver.executeQuery("INSERT INTO products (id, title, price) VALUES (2, 'Mouse', 29.99);");
    }

    const testQueries = [
      {
        desc: 'Standard SELECT with pagination options',
        sql: 'SELECT * FROM users',
        opts: { limit: 2, offset: 1 }
      },
      {
        desc: 'CTE / WITH query with pagination options',
        sql: 'WITH admin_users AS (SELECT * FROM users WHERE role = \'admin\') SELECT * FROM admin_users',
        opts: { limit: 2, offset: 0 }
      },
      {
        desc: 'UNION query with pagination options',
        sql: 'SELECT name, email FROM users UNION SELECT title AS name, \'product\' AS email FROM products',
        opts: { limit: 3, offset: 1 }
      },
      {
        desc: 'Subquery with pagination options',
        sql: 'SELECT * FROM users WHERE id IN (SELECT id FROM users WHERE role = \'admin\')',
        opts: { limit: 2, offset: 0 }
      },
      {
        desc: 'Trailing comment (with semicolon) and pagination options',
        sql: 'SELECT * FROM users; -- fetch all users',
        opts: { limit: 2, offset: 0 }
      },
      {
        desc: 'Trailing comment (without semicolon) and pagination options',
        sql: 'SELECT * FROM users -- fetch all users',
        opts: { limit: 2, offset: 0 }
      },
      {
        desc: 'Multiple semicolons at the end and pagination options',
        sql: 'SELECT * FROM users;;;',
        opts: { limit: 2, offset: 0 }
      },
      {
        desc: 'Multiple statements (which is discouraged but let\'s test)',
        sql: 'SELECT * FROM users; SELECT * FROM products;',
        opts: { limit: 2, offset: 0 }
      }
    ];

    for (const test of testQueries) {
      console.log(`\n-> Case: ${test.desc}`);
      console.log(`   SQL: "${test.sql}"`);
      console.log(`   Opts: ${JSON.stringify(test.opts)}`);
      try {
        const res = await driver.executeQuery(test.sql, test.opts);
        console.log(`   Result: rowsCount=${res.rows.length}, totalCount=${res.totalCount}, columns=${res.columns.map((c: any) => c.name).join(',')}`);
        if (res.rows.length > 0) {
          console.log(`   First row sample: ${JSON.stringify(res.rows[0])}`);
        }
      } catch (err: any) {
        console.log(`   ERROR: [${err.name || 'Error'}] ${err.message}`);
      }
    }
  } catch (err: any) {
    console.error(`Failed to test driver ${name}: ${err.message}`);
  } finally {
    try {
      await driver.disconnect();
    } catch (e) {}
  }
}

async function testMongoDriver() {
  console.log(`\n==================================================`);
  console.log(`TESTING DRIVER: MongoDB`);
  console.log(`==================================================`);
  const driver = new MongodbDriver();
  try {
    await driver.connect({
      type: 'MongoDB',
      host: '127.0.0.1',
      port: 27017,
      database: 'opentable_test',
      user: '',
      password: ''
    });
    console.log('Connected successfully.');

    // Seed test collections
    const client: any = (driver as any).client;
    const db = client.db('opentable_test');
    try {
      await db.collection('users').drop();
    } catch(e){}
    await db.collection('users').insertMany([
      { name: 'Alice Smith', email: 'alice@example.com', role: 'admin' },
      { name: 'Bob Jones', email: 'bob@example.com', role: 'user' },
      { name: 'Charlie Brown', email: 'charlie@example.com', role: 'guest' }
    ]);

    const testQueries = [
      {
        desc: 'MongoDB find query with options',
        sql: 'find users {}',
        opts: { limit: 2, offset: 1 }
      },
      {
        desc: 'MongoDB JSON command query with options',
        sql: '{"find": "users"}',
        opts: { limit: 2, offset: 1 }
      }
    ];

    for (const test of testQueries) {
      console.log(`\n-> Case: ${test.desc}`);
      console.log(`   SQL/Cmd: "${test.sql}"`);
      try {
        const res = await driver.executeQuery(test.sql, test.opts);
        console.log(`   Result: rowsCount=${res.rows.length}, totalCount=${res.totalCount}`);
        if (res.rows.length > 0) {
          console.log(`   First row sample: ${JSON.stringify(res.rows[0])}`);
        }
      } catch (err: any) {
        console.log(`   ERROR: ${err.message}`);
      }
    }

  } catch (err: any) {
    console.error(`Failed to test MongoDB driver: ${err.message}`);
  } finally {
    try {
      await driver.disconnect();
    } catch (e) {}
  }
}

async function run() {
  await testSqlDriver('SQLite', new SqliteDriver(), { type: 'SQLite', sqlitePath: './test_verify.db' });
  await testSqlDriver('Postgres', new PostgresDriver(), {
    type: 'PostgreSQL',
    host: '127.0.0.1',
    port: 5432,
    database: 'opentable_test',
    user: 'postgres',
    password: 'password'
  });
  await testSqlDriver('MySQL', new MysqlDriver(), {
    type: 'MySQL',
    host: '127.0.0.1',
    port: 3306,
    database: 'opentable_test',
    user: 'root',
    password: 'password'
  });
  await testSqlDriver('ClickHouse', new ClickhouseDriver(), {
    type: 'ClickHouse',
    host: '127.0.0.1',
    port: 8123,
    database: 'default',
    user: 'default',
    password: 'password'
  });
  await testMongoDriver();
}

run();
