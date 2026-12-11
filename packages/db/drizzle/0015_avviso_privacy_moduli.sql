CREATE TYPE "public"."form_privacy_notice" AS ENUM('enrollment', 'membership', 'contact');--> statement-breakpoint
ALTER TABLE "forms" ADD COLUMN "privacy_notice" "form_privacy_notice" DEFAULT 'enrollment' NOT NULL;--> statement-breakpoint
UPDATE "forms" SET "privacy_notice" = 'contact' WHERE "legacy_id" IS NULL;--> statement-breakpoint
UPDATE "forms" SET "privacy_notice" = 'membership' WHERE "legacy_id" IS NOT NULL AND btrim("title") ILIKE 'Adesione%';
