import type { ModelMessage } from "ai";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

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

export const AGENT_RUN_STATUSES = ["pending", "completed", "failed", "aborted"] as const;
export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

export const MESSAGE_SENDERS = ["customer", "agent"] as const;
export type MessageSender = (typeof MESSAGE_SENDERS)[number];

export const HANDOVER_REASONS = ["explicit_request", "frustration", "out_of_scope"] as const;
export type HandoverReason = (typeof HANDOVER_REASONS)[number];

export const conversations = pgTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    locationId: text("location_id").notNull(),
    contactId: text("contact_id").notNull(),
    contactName: text("contact_name"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    backfilledAt: timestamp("backfilled_at", { withTimezone: true }),
    handedOverAt: timestamp("handed_over_at", { withTimezone: true }),
    sessionUrlSyncedAt: timestamp("session_url_synced_at", { withTimezone: true }),
    handoverReason: text("handover_reason"),
    handoverSummary: text("handover_summary"),
    handoverOwnerId: text("handover_owner_id"),
    handoverOwnerName: text("handover_owner_name"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("conversations_location_last_message_idx").on(t.locationId, t.lastMessageAt),
    check(
      "conversations_handover_reason_check",
      sql`${t.handoverReason} IS NULL OR ${t.handoverReason} IN ('explicit_request', 'frustration', 'out_of_scope')`,
    ),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id),
    sender: text("sender").notNull(),
    channel: text("channel").notNull(),
    body: text("body").notNull(),
    parts: jsonb("parts").$type<ModelMessage[] | null>(),
    dateAdded: timestamp("date_added", { withTimezone: true, precision: 3 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("messages_conversation_date_id_idx").on(t.conversationId, t.dateAdded, t.id),
    check("messages_sender_check", sql`${t.sender} IN ('customer', 'agent')`),
  ],
);

export const skills = pgTable("skills", {
  id: text("id").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id),
    locationId: text("location_id").notNull(),
    contactId: text("contact_id").notNull(),
    triggerMessageId: text("trigger_message_id")
      .notNull()
      .references(() => messages.id),
    replyMessageId: text("reply_message_id").references(() => messages.id),
    status: text("status").notNull(),
    windowSize: integer("window_size"),
    windowVersion: integer("window_version"),
    provider: text("provider"),
    model: text("model"),
    errorCode: text("error_code"),
    langfuseTraceId: text("langfuse_trace_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("agent_runs_conversation_created_idx").on(t.conversationId, t.createdAt),
    check(
      "agent_runs_status_check",
      sql`${t.status} IN ('pending', 'completed', 'failed', 'aborted')`,
    ),
  ],
);