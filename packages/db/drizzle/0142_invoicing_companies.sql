CREATE TABLE "invoicing"."transmissions" (
	"document_id" uuid PRIMARY KEY NOT NULL,
	"receiver" text NOT NULL,
	"ubl" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"round" smallint DEFAULT 1 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"provider_id" text,
	"error_code" text,
	"requested_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "transmissions_status_check" CHECK (status IN ('waiting', 'sent', 'delivered', 'failed', 'not_reachable')),
	CONSTRAINT "transmissions_receiver_check" CHECK ("invoicing"."transmissions"."receiver" ~ '^0208:[01][0-9]{9}$'),
	CONSTRAINT "transmissions_counts_check" CHECK ("invoicing"."transmissions"."round" > 0 AND "invoicing"."transmissions"."attempts" >= 0),
	CONSTRAINT "transmissions_provider_id_check" CHECK ("invoicing"."transmissions"."status" NOT IN ('sent', 'delivered') OR "invoicing"."transmissions"."provider_id" IS NOT NULL),
	CONSTRAINT "transmissions_error_code_check" CHECK ("invoicing"."transmissions"."error_code" ~ '^[a-z0-9_]{1,60}$')
);
--> statement-breakpoint
ALTER TABLE "invoicing"."documents" ADD COLUMN "rounding_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "invoicing"."documents" ADD COLUMN "buyer_vat_number" text;--> statement-breakpoint
ALTER TABLE "invoicing"."transmissions" ADD CONSTRAINT "transmissions_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "invoicing"."documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transmissions_status_idx" ON "invoicing"."transmissions" USING btree ("status","updated_at");--> statement-breakpoint
ALTER TABLE "invoicing"."documents" ADD CONSTRAINT "documents_company_check" CHECK (CASE WHEN "invoicing"."documents"."buyer_vat_number" IS NULL THEN "invoicing"."documents"."rounding_cents" = 0
        ELSE "invoicing"."documents"."buyer_country" = 'BE' AND "invoicing"."documents"."buyer_vat_number" ~ '^BE [01][0-9]{3}[.][0-9]{3}[.][0-9]{3}$' END);