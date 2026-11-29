CREATE TABLE "turn_traces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" text NOT NULL,
	"location_id" text NOT NULL,
	"contact_id" text NOT NULL,
	"status" text NOT NULL,
	"window_source" text,
	"provider" text,
	"model" text,
	"window_messages" jsonb NOT NULL,
	"trigger" jsonb NOT NULL,
	"reply" jsonb,
	"assembled_prompt" jsonb,
	"rag" jsonb,
	"skills" jsonb,
	"crm_calls" jsonb,
	"usage" jsonb,
	"timings" jsonb,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turn_traces_status_check" CHECK ("turn_traces"."status" IN ('pending', 'completed', 'failed', 'aborted')),
	CONSTRAINT "turn_traces_window_source_check" CHECK ("turn_traces"."window_source" IS NULL OR "turn_traces"."window_source" IN ('trace', 'highlevel'))
);
--> statement-breakpoint
CREATE INDEX "turn_traces_conversation_created_idx" ON "turn_traces" USING btree ("conversation_id","created_at");