-- igs-pharma#262: the pharmacy's opening hours become a weekly schedule (per day: closed, or up to two
-- spans), shown in every language by the shop; the four free-text lines become an optional note.
-- Whatever was typed in the old lines was a draft of the hours, not a note: it is cleared, and a row
-- without a week can no longer count as confirmed (the owner re-enters the week and confirms again).
ALTER TABLE "pharmacy"."details" DROP CONSTRAINT "details_lengths_check";--> statement-breakpoint
ALTER TABLE "pharmacy"."details" RENAME COLUMN "opening_hours_nl" TO "opening_note_nl";--> statement-breakpoint
ALTER TABLE "pharmacy"."details" RENAME COLUMN "opening_hours_fr" TO "opening_note_fr";--> statement-breakpoint
ALTER TABLE "pharmacy"."details" RENAME COLUMN "opening_hours_de" TO "opening_note_de";--> statement-breakpoint
ALTER TABLE "pharmacy"."details" RENAME COLUMN "opening_hours_en" TO "opening_note_en";--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ALTER COLUMN "opening_note_nl" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ALTER COLUMN "opening_note_fr" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ALTER COLUMN "opening_note_de" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ALTER COLUMN "opening_note_en" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ADD COLUMN "opening_week" jsonb;--> statement-breakpoint
UPDATE "pharmacy"."details" SET "opening_note_nl" = '', "opening_note_fr" = '', "opening_note_de" = '', "opening_note_en" = '', "confirmed" = false, "version" = "version" + 1;--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ADD CONSTRAINT "details_lengths_check" CHECK (length("pharmacy"."details"."name") BETWEEN 1 AND 100 AND length("pharmacy"."details"."legal_name") BETWEEN 1 AND 200 AND length("pharmacy"."details"."street") BETWEEN 1 AND 200 AND length("pharmacy"."details"."postal_code") BETWEEN 1 AND 100 AND length("pharmacy"."details"."city") BETWEEN 1 AND 100 AND length("pharmacy"."details"."phone") BETWEEN 1 AND 100 AND length("pharmacy"."details"."email") BETWEEN 1 AND 254 AND length("pharmacy"."details"."pharmacist_titular") BETWEEN 1 AND 200 AND length("pharmacy"."details"."authorisation_number") BETWEEN 1 AND 100 AND length("pharmacy"."details"."vat_number") BETWEEN 1 AND 100 AND length("pharmacy"."details"."opening_note_nl") <= 200 AND length("pharmacy"."details"."opening_note_fr") <= 200 AND length("pharmacy"."details"."opening_note_de") <= 200 AND length("pharmacy"."details"."opening_note_en") <= 200);--> statement-breakpoint
ALTER TABLE "pharmacy"."details" ADD CONSTRAINT "details_opening_week_check" CHECK ("pharmacy"."details"."opening_week" IS NULL OR jsonb_typeof("pharmacy"."details"."opening_week") = 'object');
