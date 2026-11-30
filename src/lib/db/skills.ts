import { eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { skills } from "@/lib/db/schema";

export type SkillStateRow = {
  id: string;
  enabled: boolean;
  settings: Record<string, unknown>;
  summary: string;
  instructions: string;
  tools: string[];
  updatedAt: Date;
};

export type SkillState = {
  enabled: boolean;
  settings: Record<string, unknown>;
  summary: string;
  instructions: string;
  tools: string[];
};

export async function getSkillStates(): Promise<Record<string, SkillState>> {
  const rows = await getDb().select().from(skills);
  const out: Record<string, SkillState> = {};
  for (const row of rows) {
    out[row.id] = {
      enabled: row.enabled,
      settings: (row.settings ?? {}) as Record<string, unknown>,
      summary: row.summary ?? "",
      instructions: row.instructions ?? "",
      tools: (row.tools ?? []) as string[],
    };
  }
  return out;
}

export async function upsertSkillState(
  id: string,
  patch: {
    enabled?: boolean;
    settings?: Record<string, unknown>;
    summary?: string;
    instructions?: string;
    tools?: string[];
  },
): Promise<SkillStateRow> {
  const db = getDb();
  const [existing] = await db.select().from(skills).where(eq(skills.id, id)).limit(1);

  const enabled = patch.enabled ?? existing?.enabled ?? true;
  const settings =
    patch.settings ?? ((existing?.settings ?? {}) as Record<string, unknown>);
  const summary = patch.summary ?? existing?.summary ?? "";
  const instructions = patch.instructions ?? existing?.instructions ?? "";
  const tools = patch.tools ?? (existing?.tools as string[] | undefined) ?? [];

  const [row] = await db
    .insert(skills)
    .values({
      id,
      enabled,
      settings,
      summary,
      instructions,
      tools,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: skills.id,
      set: {
        enabled,
        settings,
        summary,
        instructions,
        tools,
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    id: row!.id,
    enabled: row!.enabled,
    settings: (row!.settings ?? {}) as Record<string, unknown>,
    summary: row!.summary ?? "",
    instructions: row!.instructions ?? "",
    tools: (row!.tools ?? []) as string[],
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
      summary: "",
      instructions: "",
      tools: [],
    })
    .onConflictDoNothing();
}