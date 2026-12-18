/** @jest-environment node */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { getDBConnection, inTransaction } from '@/database/database';
import { changeOrderStatus, getOrderReport, listOrders, searchCustomers } from '@/server/orders/order-repository';
import { createProduct, listProducts } from '@/server/products/product-service';

const testDatabase = process.env.TEST_DATABASE_URL;
const postgresSuite = testDatabase ? describe : describe.skip;

postgresSuite('PostgreSQL application behavior', () => {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  const previousUrl = process.env.DATABASE_URL;
  let admin: Pool;
  let database: Pool | undefined;

  beforeAll(async () => {
    admin = new Pool({ connectionString: testDatabase, connectionTimeoutMillis: 5000 });
    await admin.query(`CREATE SCHEMA "${schema}"`);
    const url = new URL(testDatabase!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.toString();
    database = getDBConnection();
    await database.query(await readFile('init-db/init.sql', 'utf8'));
    await database.query(await readFile('init-db/migrate-order-integrity.sql', 'utf8'));
  });

  afterAll(async () => {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    try {
      await database?.end();
      await admin?.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await admin?.end();
    }
  });

  afterEach(() => jest.restoreAllMocks());

  it('joins complete rows and repairs the duplicate current state in the seed', async () => {
    const orders = await listOrders();
    expect(orders).toHaveLength(48);
    expect(orders[0]).toMatchObject({
      order_id: 1, user: 'John Doe', model: 'GLA', tags: ['Mercedes', 'Petrol', 'SUV'], status: 'Delivered',
      order_date: expect.stringMatching(/Z$/), current_status_date: expect.stringMatching(/Z$/),
    });
    expect(orders.find((order) => order.order_id === 48)?.status).toBe('Cancelled');
  });

  it('creates a vehicle with an unused ID and reuses an existing case-insensitive tag', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([{ title: 'valid title' }]));
    const product = await createProduct({ model: 'New Model', description: 'valid title', year: 2024, gears: 8, tags: ['suv', 'Electric'] });
    expect(product.product_id).toBeGreaterThan(27);
    expect(product.tags).toEqual(['Electric', 'SUV']);
    const catalog = await listProducts();
    expect(catalog).toHaveLength(13);
    expect(catalog[0]).toEqual(product);
    expect(catalog[1]).toMatchObject({ description: null, model: 'E-Class' });
    const result = await getDBConnection().query('SELECT count(*)::int AS count FROM products_tags WHERE product_id = $1', [product.product_id]);
    expect(result.rows[0].count).toBe(2);
    const matchingTags = await getDBConnection().query("SELECT name FROM tags WHERE lower(name) = 'suv'");
    expect(matchingTags.rows).toEqual([{ name: 'SUV' }]);
  });

  it('rolls back all writes when a transaction fails', async () => {
    await expect(inTransaction(async (client) => {
      await client.query("INSERT INTO tags (name) VALUES ('Rollback fixture')");
      throw new Error('forced failure');
    })).rejects.toThrow('forced failure');
    const result = await getDBConnection().query("SELECT 1 FROM tags WHERE name = 'Rollback fixture'");
    expect(result.rowCount).toBe(0);
  });

  it('applies only one simultaneous advance, preserves history, and enforces terminal states', async () => {
    const input = { orderId: 36, expectedStatus: 'Pending', action: 'advance' } as const;
    const concurrent = await Promise.allSettled([changeOrderStatus(input), changeOrderStatus(input)]);
    expect(concurrent).toContainEqual({ status: 'fulfilled', value: expect.objectContaining({ status: 'Shipped' }) });
    expect(concurrent).toContainEqual({ status: 'rejected', reason: expect.objectContaining({ code: 'STATUS_CHANGED' }) });
    await expect(changeOrderStatus({ ...input, expectedStatus: 'Shipped' })).resolves.toMatchObject({ status: 'Delivered' });
    await expect(changeOrderStatus({ ...input, expectedStatus: 'Delivered', action: 'cancel' })).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    await expect(changeOrderStatus({ ...input, orderId: 37, action: 'cancel' })).resolves.toMatchObject({ status: 'Cancelled' });
    await expect(changeOrderStatus({ ...input, orderId: 9999 })).rejects.toMatchObject({ status: 404 });
    const history = await getDBConnection().query('SELECT current_state FROM state_history WHERE order_id = 36 ORDER BY history_id');
    expect(history.rows.map(({ current_state }) => current_state)).toEqual([false, false, true]);
  });

  it('preserves the current state if the next status cannot be recorded', async () => {
    const pool = getDBConnection();
    await pool.query("UPDATE states SET state_name = 'Temporarily unavailable' WHERE state_name = 'Shipped'");
    try {
      await expect(changeOrderStatus({ orderId: 38, expectedStatus: 'Pending', action: 'advance' }))
        .rejects.toThrow('Exactly one destination status must be configured.');
      const history = await pool.query(`
        SELECT states.state_name AS status, state_history.current_state
        FROM state_history
        JOIN states USING (state_id)
        WHERE order_id = $1
      `, [38]);
      expect(history.rows).toEqual([{ status: 'Pending', current_state: true }]);
    } finally {
      await pool.query("UPDATE states SET state_name = 'Shipped' WHERE state_name = 'Temporarily unavailable'");
    }
  });

  it('combines filters on one order, matches any tag, and returns each customer once', async () => {
    await getDBConnection().query("UPDATE products SET description = 'Fleet 100% Petrol' WHERE product_id = 12");
    await getDBConnection().query("UPDATE orders SET order_date = '2024-01-02 12:00' WHERE order_id = 1");
    await getDBConnection().query("UPDATE orders SET order_date = '2024-01-03 00:00' WHERE order_id = 13");
    const filters = {
      model: 'GLA', description: '100% pEtRoL', tags: ['missing', 'SUV'], gears: 6,
      startDate: '2024-01-02', endDate: '2024-01-03',
    };
    await expect(searchCustomers(filters)).resolves.toEqual([{ user_id: 1, name: 'John Doe', order_ids: [1] }]);
    await expect(searchCustomers({ ...filters, model: 'GL' })).resolves.toEqual([]);
    await expect(searchCustomers({ ...filters, gears: 8 })).resolves.toEqual([]);
    await expect(searchCustomers({ ...filters, tags: ['not a tag'] })).resolves.toEqual([]);
    await expect(searchCustomers({ model: 'GLA' })).resolves.toEqual([
      { user_id: 1, name: 'John Doe', order_ids: [1, 13, 25, 37] },
    ]);
  });

  it('counts orders once by order month, product and current state across the calendar window', async () => {
    await getDBConnection().query(`
      UPDATE orders
      SET order_date = date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') +
        CASE order_id
          WHEN 1 THEN INTERVAL '-11 months'
          WHEN 2 THEN INTERVAL '-12 months'
          WHEN 3 THEN INTERVAL '1 month'
          ELSE INTERVAL '0'
        END
      WHERE order_id IN (1, 2, 3, 13)
    `);
    const report = await getOrderReport();
    expect(report.reduce((total, row) => total + row.order_count, 0)).toBe(46);
    expect(report).toEqual(expect.arrayContaining([
      expect.objectContaining({ product_id: 12, status: 'Delivered', order_count: 1 }),
      expect.objectContaining({ product_id: 12, status: 'Cancelled', order_count: 1 }),
    ]));
    expect(new Set(report.map(({ year, month }) => `${year}-${month}`)).size).toBe(2);
  });
});
