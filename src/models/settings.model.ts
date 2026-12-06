import type pg from 'pg';
import { query, queryOn } from '../db.js';
import type { StoreSettings } from '../utils/types.js';

// store_settings table: exactly one row (id = true) holding the settings as JSON.

// null until npm run init-db has created the row. Pass the client to read inside a transaction.
export const findStoreSettings = async (client?: pg.PoolClient): Promise<StoreSettings | null> => {
  const { rows } = await queryOn<{ data: StoreSettings }>(client, 'SELECT data FROM store_settings WHERE id');
  return rows[0]?.data ?? null;
};

// Replaces the settings (creates the row if it's missing).
export const saveStoreSettings = async (settings: StoreSettings): Promise<StoreSettings> => {
  const { rows } = await query<{ data: StoreSettings }>(
    `INSERT INTO store_settings (id, data) VALUES (true, $1)
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
     RETURNING data`,
    [JSON.stringify(settings)]
  );
  return rows[0].data;
};
