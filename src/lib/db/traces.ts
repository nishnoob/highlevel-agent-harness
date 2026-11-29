import { and, desc, eq, ilike, sql } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { turnTraces, type TurnTraceStatus } from "@/lib/db/schema";
import type {
  AssembledPromptTrace,
  CrmCallTrace,
  NormalizedTokenUsage,
  RagTrace,
  SkillInvocationTrace,
  TraceTimings,
  TurnReply,
  TurnTrigger,
  WindowMessage,
} from "@/lib/trace-types";

export type TraceListItem = {
  id: string;
  conversationId: string;
  locationId: string;
  contactId: string;
  status: TurnTraceStatus;
  windowSource: string | null;
  provider: string | null;
  model: string | null;
  ragTriggered: boolean;
  skillNames: string[];
  usage: NormalizedTokenUsage | null;
  timings: TraceTimings | null;
  triggerPreview: string;
  replyPreview: string | null;
  createdAt: string;
};

export type TraceDetail = TraceListItem & {
  windowMessages: WindowMessage[];
  trigger: TurnTrigger;
  reply: TurnReply | null;
  assembledPrompt: AssembledPromptTrace | null;
  rag: RagTrace | null;
  skills: SkillInvocationTrace[] | null;
  crmCalls: CrmCallTrace[] | null;
  errorCode: string | null;
  updatedAt: string;
};

function parseRagTriggered(rag: unknown): boolean {
  if (!rag || typeof rag !== "object") return false;
  return Boolean((rag as RagTrace).triggered);
}

function parseSkillNames(skills: unknown): string[] {
  if (!Array.isArray(skills)) return [];
  return skills
    .map((s) => (s && typeof s === "object" && "name" in s ? String((s as { name: string }).name) : ""))
    .filter(Boolean);
}

function rowToListItem(row: typeof turnTraces.$inferSelect): TraceListItem {
  const trigger = row.trigger as TurnTrigger;
  const reply = row.reply as TurnReply | null;
  return {
    id: row.id,
    conversationId: row.conversationId,
    locationId: row.locationId,
    contactId: row.contactId,
    status: row.status as TurnTraceStatus,
    windowSource: row.windowSource,
    provider: row.provider,
    model: row.model,
    ragTriggered: parseRagTriggered(row.rag),
    skillNames: parseSkillNames(row.skills),
    usage: (row.usage as NormalizedTokenUsage | null) ?? null,
    timings: (row.timings as TraceTimings | null) ?? null,
    triggerPreview: trigger.body.slice(0, 120),
    replyPreview: reply?.body?.slice(0, 120) ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getLatestTraceForConversation(conversationId: string, excludeTriggerId?: string) {
  const filters = [eq(turnTraces.conversationId, conversationId)];
  if (excludeTriggerId) {
    filters.push(sql`(${turnTraces.trigger}->>'id') IS DISTINCT FROM ${excludeTriggerId}`);
  }

  const [row] = await getDb()
    .select()
    .from(turnTraces)
    .where(and(...filters))
    .orderBy(desc(turnTraces.createdAt))
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    windowMessages: row.windowMessages as WindowMessage[],
    trigger: row.trigger as TurnTrigger,
    reply: row.reply as TurnReply | null,
    status: row.status as TurnTraceStatus,
  };
}

export type InsertPendingTraceInput = {
  conversationId: string;
  locationId: string;
  contactId: string;
  windowSource: "trace" | "highlevel";
  provider: string;
  model: string;
  windowMessages: WindowMessage[];
  trigger: TurnTrigger;
  assembledPrompt: AssembledPromptTrace;
};

export type InsertEarlyPendingInput = {
  conversationId: string;
  locationId: string;
  contactId: string;
  provider: string;
  model: string;
  trigger: TurnTrigger;
};

export async function insertEarlyPendingTrace(input: InsertEarlyPendingInput): Promise<string> {
  const [row] = await getDb()
    .insert(turnTraces)
    .values({
      conversationId: input.conversationId,
      locationId: input.locationId,
      contactId: input.contactId,
      status: "pending",
      windowSource: null,
      provider: input.provider,
      model: input.model,
      windowMessages: [],
      trigger: input.trigger,
      reply: null,
      assembledPrompt: null,
      rag: { triggered: false },
      skills: [],
      crmCalls: [],
      usage: null,
      timings: null,
      updatedAt: new Date(),
    })
    .returning({ id: turnTraces.id });
  return row!.id;
}

export async function updatePendingTraceAssembly(
  id: string,
  input: Pick<InsertPendingTraceInput, "windowMessages" | "windowSource" | "assembledPrompt">,
): Promise<void> {
  await getDb()
    .update(turnTraces)
    .set({
      windowMessages: input.windowMessages,
      windowSource: input.windowSource,
      assembledPrompt: input.assembledPrompt,
      updatedAt: new Date(),
    })
    .where(eq(turnTraces.id, id));
}

export async function insertPendingTrace(input: InsertPendingTraceInput): Promise<string> {
  const [row] = await getDb()
    .insert(turnTraces)
    .values({
      conversationId: input.conversationId,
      locationId: input.locationId,
      contactId: input.contactId,
      status: "pending",
      windowSource: input.windowSource,
      provider: input.provider,
      model: input.model,
      windowMessages: input.windowMessages,
      trigger: input.trigger,
      reply: null,
      assembledPrompt: input.assembledPrompt,
      rag: { triggered: false },
      skills: [],
      crmCalls: [],
      usage: null,
      timings: null,
      updatedAt: new Date(),
    })
    .returning({ id: turnTraces.id });
  return row!.id;
}

export type FinalizeTraceInput = {
  id: string;
  status: TurnTraceStatus;
  reply: TurnReply | null;
  usage: NormalizedTokenUsage | null;
  timings: TraceTimings;
  rag?: RagTrace;
  skills?: SkillInvocationTrace[];
  crmCalls?: CrmCallTrace[];
  errorCode?: string | null;
};

export async function finalizeTrace(input: FinalizeTraceInput): Promise<void> {
  await getDb()
    .update(turnTraces)
    .set({
      status: input.status,
      reply: input.reply,
      usage: input.usage,
      timings: input.timings,
      rag: input.rag ?? { triggered: false },
      skills: input.skills ?? [],
      crmCalls: input.crmCalls ?? [],
      errorCode: input.errorCode ?? null,
      updatedAt: new Date(),
    })
    .where(eq(turnTraces.id, input.id));
}

export type ListTracesParams = {
  page: number;
  pageSize: number;
  status?: TurnTraceStatus;
  provider?: string;
  conversationId?: string;
  ragTriggered?: boolean;
  skillName?: string;
};

export async function listTraces(params: ListTracesParams): Promise<{ items: TraceListItem[]; total: number }> {
  const { page, pageSize, status, provider, conversationId, ragTriggered, skillName } = params;
  const offset = (page - 1) * pageSize;

  const filters = [];
  if (status) filters.push(eq(turnTraces.status, status));
  if (provider) filters.push(eq(turnTraces.provider, provider));
  if (conversationId) filters.push(ilike(turnTraces.conversationId, `%${conversationId}%`));
  if (ragTriggered === true) {
    filters.push(sql`(${turnTraces.rag}->>'triggered')::boolean = true`);
  } else if (ragTriggered === false) {
    filters.push(sql`coalesce((${turnTraces.rag}->>'triggered')::boolean, false) = false`);
  }
  if (skillName) {
    filters.push(
      sql`exists (
        select 1 from jsonb_array_elements(${turnTraces.skills}) elem
        where elem->>'name' = ${skillName}
      )`,
    );
  }

  const where = filters.length > 0 ? and(...filters) : undefined;

  const items = await getDb()
    .select()
    .from(turnTraces)
    .where(where)
    .orderBy(desc(turnTraces.createdAt))
    .limit(pageSize)
    .offset(offset);

  const [countRow] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(turnTraces)
    .where(where);

  return { items: items.map(rowToListItem), total: countRow?.count ?? 0 };
}

export async function getTraceById(id: string): Promise<TraceDetail | null> {
  const [row] = await getDb().select().from(turnTraces).where(eq(turnTraces.id, id)).limit(1);
  if (!row) return null;

  const list = rowToListItem(row);
  return {
    ...list,
    windowMessages: row.windowMessages as WindowMessage[],
    trigger: row.trigger as TurnTrigger,
    reply: (row.reply as TurnReply | null) ?? null,
    assembledPrompt: (row.assembledPrompt as AssembledPromptTrace | null) ?? null,
    rag: (row.rag as RagTrace | null) ?? null,
    skills: (row.skills as SkillInvocationTrace[] | null) ?? null,
    crmCalls: (row.crmCalls as CrmCallTrace[] | null) ?? null,
    errorCode: row.errorCode,
    updatedAt: row.updatedAt.toISOString(),
  };
}