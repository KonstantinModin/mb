import { Pool, type PoolClient } from 'pg';

let pool: Pool | undefined;

export const getDBConnection = () => {
  if (pool) return pool;
  pool = new Pool({
    // Provide the deployed database URL and credentials through the hosting platform's secret configuration.
    connectionString: process.env.DATABASE_URL,
    host: process.env.PGHOST ?? '127.0.0.1',
    port: Number(process.env.PGPORT ?? 5555),
    user: process.env.PGUSER ?? 'admin',
    password: process.env.PGPASSWORD ?? 'password',
    database: process.env.PGDATABASE ?? 'database',
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  pool.on('error', (error) => console.error('Idle PostgreSQL connection failed', error));
  return pool;
};

export const inTransaction = async <Result>(operation: (client: PoolClient) => Promise<Result>) => {
  const client = await getDBConnection().connect();
  let discardClient = false;
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      discardClient = true;
      console.error('Failed to roll back database transaction', rollbackError);
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
};
