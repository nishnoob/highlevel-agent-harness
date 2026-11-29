CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "agent_config" (
	"id" integer PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"system_prompt" text NOT NULL,
	"temperature" real NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_config_singleton" CHECK ("agent_config"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "oauth_tokens" (
	"kind" text NOT NULL,
	"entity_id" text NOT NULL,
	"access_token" text NOT NULL,
	"refresh_token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oauth_tokens_kind_entity_id_pk" PRIMARY KEY("kind","entity_id"),
	CONSTRAINT "oauth_tokens_kind_check" CHECK ("oauth_tokens"."kind" IN ('Location', 'Company'))
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"dedupe_key" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
