CREATE TABLE "pharmacy"."legal_document_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"document" text NOT NULL,
	"version" integer NOT NULL,
	"status" text NOT NULL,
	"body_nl" text DEFAULT '' NOT NULL,
	"body_fr" text DEFAULT '' NOT NULL,
	"body_de" text DEFAULT '' NOT NULL,
	"body_en" text DEFAULT '' NOT NULL,
	"change_note" text DEFAULT '' NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"created_by_type" text NOT NULL,
	"created_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_type" text NOT NULL,
	"updated_by_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_by_type" text,
	"published_by_id" text,
	"published_at" timestamp with time zone,
	CONSTRAINT "legal_document_versions_document_check" CHECK ("pharmacy"."legal_document_versions"."document" IN ('terms', 'privacy', 'cookies')),
	CONSTRAINT "legal_document_versions_status_check" CHECK ("pharmacy"."legal_document_versions"."status" IN ('draft', 'published', 'superseded')),
	CONSTRAINT "legal_document_versions_numbers_check" CHECK ("pharmacy"."legal_document_versions"."version" >= 1 AND "pharmacy"."legal_document_versions"."rev" >= 1),
	CONSTRAINT "legal_document_versions_published_check" CHECK (("pharmacy"."legal_document_versions"."status" = 'draft') = ("pharmacy"."legal_document_versions"."published_at" IS NULL)),
	CONSTRAINT "legal_document_versions_lengths_check" CHECK (length("pharmacy"."legal_document_versions"."body_nl") <= 100000 AND length("pharmacy"."legal_document_versions"."body_fr") <= 100000 AND length("pharmacy"."legal_document_versions"."body_de") <= 100000 AND length("pharmacy"."legal_document_versions"."body_en") <= 100000 AND length("pharmacy"."legal_document_versions"."change_note") <= 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_document_versions_version_idx" ON "pharmacy"."legal_document_versions" USING btree ("document","version");--> statement-breakpoint
CREATE UNIQUE INDEX "legal_document_versions_one_draft_idx" ON "pharmacy"."legal_document_versions" USING btree ("document") WHERE "pharmacy"."legal_document_versions"."status" = 'draft';--> statement-breakpoint
CREATE UNIQUE INDEX "legal_document_versions_one_published_idx" ON "pharmacy"."legal_document_versions" USING btree ("document") WHERE "pharmacy"."legal_document_versions"."status" = 'published';