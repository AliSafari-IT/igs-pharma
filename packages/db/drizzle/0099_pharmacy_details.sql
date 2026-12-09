CREATE SCHEMA "pharmacy";
--> statement-breakpoint
CREATE TABLE "pharmacy"."details" (
	"key" text PRIMARY KEY DEFAULT 'pharmacy' NOT NULL,
	"name" text NOT NULL,
	"legal_name" text NOT NULL,
	"street" text NOT NULL,
	"postal_code" text NOT NULL,
	"city" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"pharmacist_titular" text NOT NULL,
	"authorisation_number" text NOT NULL,
	"vat_number" text NOT NULL,
	"opening_hours_nl" text NOT NULL,
	"opening_hours_fr" text NOT NULL,
	"opening_hours_de" text NOT NULL,
	"opening_hours_en" text NOT NULL,
	"confirmed" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by_type" text NOT NULL,
	"updated_by_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "details_key_check" CHECK ("pharmacy"."details"."key" = 'pharmacy'),
	CONSTRAINT "details_version_check" CHECK ("pharmacy"."details"."version" >= 1),
	CONSTRAINT "details_lengths_check" CHECK (length("pharmacy"."details"."name") BETWEEN 1 AND 100 AND length("pharmacy"."details"."legal_name") BETWEEN 1 AND 200 AND length("pharmacy"."details"."street") BETWEEN 1 AND 200 AND length("pharmacy"."details"."postal_code") BETWEEN 1 AND 100 AND length("pharmacy"."details"."city") BETWEEN 1 AND 100 AND length("pharmacy"."details"."phone") BETWEEN 1 AND 100 AND length("pharmacy"."details"."email") BETWEEN 1 AND 254 AND length("pharmacy"."details"."pharmacist_titular") BETWEEN 1 AND 200 AND length("pharmacy"."details"."authorisation_number") BETWEEN 1 AND 100 AND length("pharmacy"."details"."vat_number") BETWEEN 1 AND 100 AND length("pharmacy"."details"."opening_hours_nl") BETWEEN 1 AND 300 AND length("pharmacy"."details"."opening_hours_fr") BETWEEN 1 AND 300 AND length("pharmacy"."details"."opening_hours_de") BETWEEN 1 AND 300 AND length("pharmacy"."details"."opening_hours_en") BETWEEN 1 AND 300)
);
