import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    kind: text("kind").notNull(),
    entityId: text("entity_id").notNull(),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.entityId] }),
    check("oauth_tokens_kind_check", sql`${t.kind} IN ('Location', 'Company')`),
  ],
);

export const webhookEvents = pgTable("webhook_events", {
  dedupeKey: text("dedupe_key").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentConfig = pgTable(
  "agent_config",
  {
    id: integer("id").primaryKey(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    systemPrompt: text("system_prompt").notNull(),
    temperature: real("temperature").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("agent_config_singleton", sql`${t.id} = 1`)],
);

export const TURN_TRACE_STATUSES = ["pending", "completed", "failed", "aborted"] as const;
export type TurnTraceStatus = (typeof TURN_TRACE_STATUSES)[number];

export const turnTraces = pgTable(
  "turn_traces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: text("conversation_id").notNull(),
    locationId: text("location_id").notNull(),
    contactId: text("contact_id").notNull(),
    status: text("status").notNull(),
    windowSource: text("window_source"),
    provider: text("provider"),
    model: text("model"),
    windowMessages: jsonb("window_messages").notNull().$type<unknown>(),
    trigger: jsonb("trigger").notNull().$type<unknown>(),
    reply: jsonb("reply").$type<unknown>(),
    assembledPrompt: jsonb("assembled_prompt").$type<unknown>(),
    rag: jsonb("rag").$type<unknown>(),
    skills: jsonb("skills").$type<unknown>(),
    crmCalls: jsonb("crm_calls").$type<unknown>(),
    usage: jsonb("usage").$type<unknown>(),
    timings: jsonb("timings").$type<unknown>(),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("turn_traces_conversation_created_idx").on(t.conversationId, t.createdAt),
    check(
      "turn_traces_status_check",
      sql`${t.status} IN ('pending', 'completed', 'failed', 'aborted')`,
    ),
    check(
      "turn_traces_window_source_check",
      sql`${t.windowSource} IS NULL OR ${t.windowSource} IN ('trace', 'highlevel')`,
    ),
  ],
);
