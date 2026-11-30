ALTER TABLE "skills" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "is_builtin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "skills" SET "name" = 'Knowledge base', "is_builtin" = true WHERE "id" = 'knowledge_base';--> statement-breakpoint
UPDATE "skills" SET "name" = 'Human handover', "is_builtin" = true WHERE "id" = 'human_handover';--> statement-breakpoint
UPDATE "skills" SET "name" = 'Appointment booking', "is_builtin" = true WHERE "id" = 'appointment_booking';--> statement-breakpoint
UPDATE "skills" SET "name" = 'Contact details', "is_builtin" = true WHERE "id" = 'update_contact_field';--> statement-breakpoint
UPDATE "skills" SET "name" = "id", "is_builtin" = false WHERE "name" IS NULL;--> statement-breakpoint
ALTER TABLE "skills" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
CREATE TABLE "tool_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
INSERT INTO "tool_settings" ("key", "settings", "updated_at")
SELECT 'calendar', COALESCE("settings", '{}'::jsonb), NOW()
FROM "skills" WHERE "id" = 'appointment_booking'
ON CONFLICT ("key") DO UPDATE SET
  "settings" = EXCLUDED."settings",
  "updated_at" = EXCLUDED."updated_at";--> statement-breakpoint
INSERT INTO "tool_settings" ("key", "settings", "updated_at")
SELECT 'handover_to_human', COALESCE("settings", '{}'::jsonb), NOW()
FROM "skills" WHERE "id" = 'human_handover'
ON CONFLICT ("key") DO UPDATE SET
  "settings" = EXCLUDED."settings",
  "updated_at" = EXCLUDED."updated_at";--> statement-breakpoint
INSERT INTO "tool_settings" ("key", "settings", "updated_at")
SELECT 'search_knowledge_base', COALESCE("settings", '{}'::jsonb), NOW()
FROM "skills" WHERE "id" = 'knowledge_base'
ON CONFLICT ("key") DO UPDATE SET
  "settings" = EXCLUDED."settings",
  "updated_at" = EXCLUDED."updated_at";--> statement-breakpoint
ALTER TABLE "skills" DROP COLUMN "summary";--> statement-breakpoint
ALTER TABLE "skills" DROP COLUMN "settings";