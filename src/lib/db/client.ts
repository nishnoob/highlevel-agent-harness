import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

import * as schema from "@/lib/db/schema";

export type Db = NodePgDatabase<typeof schema>;

const g = globalThis as unknown as { __dbPool?: Pool; __db?: Db };

function isSupabaseUrl(url: string): boolean {
  return /supabase\.(co|com)/i.test(url) || /\.pooler\.supabase/i.test(url);
}

/** Remove ssl* query params so pg-connection-string cannot override Pool `ssl`. */
function stripSslQueryParams(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith("ssl") || key.toLowerCase() === "uselibpqcompat") {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

function poolConfigFor(url: string): PoolConfig {
  // Supabase URLs usually include `sslmode=require`. In pg 8.23 / pg-connection-string 2.14
  // that mode is treated as verify-full and *overrides* an explicit
  // `ssl: { rejectUnauthorized: false }`, which yields SELF_SIGNED_CERT_IN_CHAIN on Vercel.
  // Strip ssl query params, then set ssl ourselves. Local Docker Postgres stays plain TCP.
  if (isSupabaseUrl(url)) {
    return {
      connectionString: stripSslQueryParams(url),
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
