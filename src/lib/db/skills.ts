import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { skills, toolSettings } from "@/lib/db/schema";

export type SkillRow = {
  id: string;
  name: string;
  enabled: boolean;
  isBuiltin: boolean;
  instructions: string;
  tools: string[];
  updatedAt: Date;
};

export type SkillRecord = {
  id: string;
  name: string;
  enabled: boolean;
  isBuiltin: boolean;
  instructions: string;
  tools: string[];
};

function rowToRecord(row: typeof skills.$inferSelect): SkillRecord {
  return {
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    isBuiltin: row.isBuiltin,
    instructions: row.instructions ?? "",
    tools: (row.tools ?? []) as string[],
  };
}

export async function listSkillsFromDb(): Promise<SkillRecord[]> {
  const rows = await getDb().select().from(skills);
  return rows.map(rowToRecord);
}

export async function getSkillByIdFromDb(id: string): Promise<SkillRecord | null> {
  const [row] = await getDb().select().from(skills).where(eq(skills.id, id)).limit(1);
  return row ? rowToRecord(row) : null;
}

export async function createSkill(input: {
  id: string;
  name: string;
  enabled?: boolean;
  instructions: string;
  tools: string[];
}): Promise<SkillRow> {
  const [row] = await getDb()
    .insert(skills)
    .values({
      id: input.id,
      name: input.name,
      enabled: input.enabled ?? true,
      isBuiltin: false,
      instructions: input.instructions,
      tools: input.tools,
      updatedAt: new Date(),
    })
    .returning();

  return {
    id: row!.id,
    name: row!.name,
    enabled: row!.enabled,
    isBuiltin: row!.isBuiltin,
    instructions: row!.instructions ?? "",
    tools: (row!.tools ?? []) as string[],
    updatedAt: row!.updatedAt,
  };
}

export async function deleteSkill(id: string): Promise<{ ok: true } | { ok: false; reason: "not_found" | "builtin" }> {
  const existing = await getSkillByIdFromDb(id);
  if (!existing) return { ok: false, reason: "not_found" };
  if (existing.isBuiltin) return { ok: false, reason: "builtin" };
  await getDb().delete(skills).where(eq(skills.id, id));
  return { ok: true };
}

export async function upsertSkillState(
  id: string,
  patch: {
    name?: string;
    enabled?: boolean;
    instructions?: string;
    tools?: string[];
  },
): Promise<SkillRow> {
  const db = getDb();
  const [existing] = await db.select().from(skills).where(eq(skills.id, id)).limit(1);

  if (!existing) {
    throw new Error(`skill not found: ${id}`);
  }

  const name = patch.name ?? existing.name;
  const enabled = patch.enabled ?? existing.enabled;
  const instructions = patch.instructions ?? existing.instructions ?? "";
  const tools = patch.tools ?? (existing.tools as string[] | undefined) ?? [];

  if (existing.isBuiltin && patch.name !== undefined && patch.name !== existing.name) {
    throw new Error("cannot rename built-in skill");
  }

  if (existing.isBuiltin && patch.tools !== undefined) {
    const next = patch.tools;
    const current = (existing.tools as string[] | undefined) ?? [];
    if (next.length !== current.length || !next.every((t) => current.includes(t))) {
      throw new Error("cannot change built-in skill tools");
    }
  }

  const [row] = await db
    .update(skills)
    .set({
      name,
      enabled,
      instructions,
      tools,
      updatedAt: new Date(),
    })
    .where(eq(skills.id, id))
    .returning();

  return {
    id: row!.id,
    name: row!.name,
    enabled: row!.enabled,
    isBuiltin: row!.isBuiltin,
    instructions: row!.instructions ?? "",
    tools: (row!.tools ?? []) as string[],
    updatedAt: row!.updatedAt,
  };
}

export type ToolSettingsRecord = {
  key: string;
  settings: Record<string, unknown>;
};

export async function getAllToolSettings(): Promise<Record<string, Record<string, unknown>>> {
  const rows = await getDb().select().from(toolSettings);
  const out: Record<string, Record<string, unknown>> = {};
  for (const row of rows) {
    out[row.key] = (row.settings ?? {}) as Record<string, unknown>;
  }
  return out;
}

export async function upsertToolSettings(
  key: string,
  settings: Record<string, unknown>,
): Promise<ToolSettingsRecord> {
  const [row] = await getDb()
    .insert(toolSettings)
    .values({
      key,
      settings,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: toolSettings.key,
      set: {
        settings,
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    key: row!.key,
    settings: (row!.settings ?? {}) as Record<string, unknown>,
  };
}