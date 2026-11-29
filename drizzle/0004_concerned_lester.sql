ALTER TABLE "conversations" ADD COLUMN "handed_over_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "handover_reason" text;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "handover_summary" text;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_handover_reason_check" CHECK ("conversations"."handover_reason" IS NULL OR "conversations"."handover_reason" IN ('explicit_request', 'frustration', 'out_of_scope'));