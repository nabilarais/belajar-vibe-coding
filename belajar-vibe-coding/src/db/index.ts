import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { createPool } from "mysql2/promise";
import { getDatabaseConfig } from "../config";

function createDatabase() {
  const pool = createPool(getDatabaseConfig());
  return {
    pool,
    client: drizzle({ client: pool }),
  };
}

let database: ReturnType<typeof createDatabase> | undefined;

export function getDatabase() {
  database ??= createDatabase();
  return database.client;
}

export async function pingDatabase(): Promise<void> {
  await getDatabase().execute(sql`select 1`);
}

export async function closeDatabase(): Promise<void> {
  const currentDatabase = database;
  if (!currentDatabase) {
    return;
  }

  database = undefined;
  await currentDatabase.pool.end();
}
