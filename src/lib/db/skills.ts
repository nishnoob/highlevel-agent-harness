import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { skills } from "@/lib/db/schema";

export type SkillStateRow = {
  id: string;
  enabled: boolean;
  settings: Record<string, unknown>;
  updatedAt: Date;
};

export async function getSkillStates(): Promise<
  Record<string, { enabled: boolean; settings: Record<string, unknown> }>
> {
  const rows = await getDb().select().from(skills);
  const out: Record<string, { enabled: boolean; settings: Record<string, unknown> }> = {};
  for (const row of rows) {
    out[row.id] = {
      enabled: row.enabled,
      settings: (row.settings ?? {}) as Record<string, unknown>,
    };
  }
  return out;
}

export async function upsertSkillState(
  id: string,
  patch: { enabled?: boolean; settings?: Record<string, unknown> },
): Promise<SkillStateRow> {
  const db = getDb();
  const [existing] = await db.select().from(skills).where(eq(skills.id, id)).limit(1);

  const enabled = patch.enabled ?? existing?.enabled ?? true;
  const settings =
    patch.settings ?? ((existing?.settings ?? {}) as Record<string, unknown>);

  const [row] = await db
    .insert(skills)
    .values({
      id,
      enabled,
      settings,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: skills.id,
      set: {
        enabled,
        settings,
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    id: row!.id,
    enabled: row!.enabled,
    settings: (row!.settings ?? {}) as Record<string, unknown>,
    updatedAt: row!.updatedAt,
  };
}

export async function seedSkillStateIfMissing(
  id: string,
  defaults: { enabled: boolean; settings: Record<string, unknown> },
): Promise<void> {
  await getDb()
    .insert(skills)
    .values({
      id,
      enabled: defaults.enabled,
      settings: defaults.settings,
    })
    .onConflictDoNothing();
}