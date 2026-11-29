import { sql } from "drizzle-orm";
import { check, integer, pgTable, primaryKey, real, text, timestamp } from "drizzle-orm/pg-core";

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
