import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

import * as schema from "@/lib/db/schema";

export type Db = NodePgDatabase<typeof schema>;

const g = globalThis as unknown as { __dbPool?: Pool; __db?: Db };

function isSupabaseUrl(url: string): boolean {
  return /supabase\.(co|com)/i.test(url) || /\.pooler\.supabase/i.test(url);
}

function poolConfigFor(url: string): PoolConfig {
  // Supabase terminates TLS with a chain Node treats as incomplete when sslmode=require
  // is upgraded to verify-full (pg-connection-string). Skip CA verification for Supabase only;
  // local Docker Postgres stays plain TCP.
  if (isSupabaseUrl(url)) {
    return {
      connectionString: url,
      ssl: { rejectUnauthorized: false },
    };
  }
  return { connectionString: url };
}

export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!g.__dbPool) {
    g.__dbPool = new Pool(poolConfigFor(url));
  }
  if (!g.__db) {
    g.__db = drizzle(g.__dbPool, { schema });
  }
  return g.__db;
}
