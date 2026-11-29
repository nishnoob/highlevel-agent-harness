import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/lib/db/schema";

export type Db = NodePgDatabase<typeof schema>;

const g = globalThis as unknown as { __dbPool?: Pool; __db?: Db };

export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!g.__dbPool) {
    g.__dbPool = new Pool({ connectionString: url });
  }
  if (!g.__db) {
    g.__db = drizzle(g.__dbPool, { schema });
  }
  return g.__db;
}
