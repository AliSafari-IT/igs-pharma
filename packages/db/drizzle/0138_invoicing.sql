CREATE SCHEMA "invoicing";
--> statement-breakpoint
CREATE TABLE "invoicing"."counters" (
	"type" text NOT NULL,
	"year" integer NOT NULL,
	"last_number" integer NOT NULL,
	CONSTRAINT "counters_type_year_pk" PRIMARY KEY("type","year"),
	CONSTRAINT "counters_type_check" CHECK (type IN ('invoice', 'credit_note')),
	CONSTRAINT "counters_year_check" CHECK ("invoicing"."counters"."year" BETWEEN 2026 AND 2199),
	CONSTRAINT "counters_last_number_check" CHECK ("invoicing"."counters"."last_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "invoicing"."document_lines" (
	"document_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"cnk" text,
	"quantity" integer NOT NULL,
	"vat_rate_bp" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"line_total_cents" integer NOT NULL,
	"vat_cents" integer NOT NULL,
	CONSTRAINT "document_lines_document_id_position_pk" PRIMARY KEY("document_id","position"),
	CONSTRAINT "document_lines_kind_check" CHECK (kind IN ('product', 'delivery')),
	CONSTRAINT "document_lines_name_check" CHECK (("invoicing"."document_lines"."kind" = 'product') = ("invoicing"."document_lines"."name" <> '') AND ("invoicing"."document_lines"."kind" = 'product') = ("invoicing"."document_lines"."cnk" IS NOT NULL)),
	CONSTRAINT "document_lines_rate_check" CHECK ("invoicing"."document_lines"."vat_rate_bp" BETWEEN 0 AND 10000),
	CONSTRAINT "document_lines_amounts_check" CHECK ("invoicing"."document_lines"."quantity" > 0 AND "invoicing"."document_lines"."unit_price_cents" >= 0
        AND "invoicing"."document_lines"."line_total_cents" = "invoicing"."document_lines"."quantity" * "invoicing"."document_lines"."unit_price_cents"
        AND "invoicing"."document_lines"."vat_cents" >= 0 AND "invoicing"."document_lines"."vat_cents" <= "invoicing"."document_lines"."line_total_cents")
);
--> statement-breakpoint
CREATE TABLE "invoicing"."documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"year" integer NOT NULL,
	"number" integer NOT NULL,
	"reference" text NOT NULL,
	"order_id" uuid NOT NULL,
	"order_reference" text NOT NULL,
	"invoice_id" uuid,
	"refund_id" uuid,
	"locale" text NOT NULL,
	"issued_on" date NOT NULL,
	"paid_on" date NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"total_cents" integer NOT NULL,
	"vat_cents" integer NOT NULL,
	"line_count" smallint NOT NULL,
	"seller_name" text NOT NULL,
	"seller_trade_name" text NOT NULL,
	"seller_street" text NOT NULL,
	"seller_postal_code" text NOT NULL,
	"seller_city" text NOT NULL,
	"seller_country" text NOT NULL,
	"seller_vat_number" text NOT NULL,
	"seller_email" text NOT NULL,
	"seller_phone" text NOT NULL,
	"buyer_name" text NOT NULL,
	"buyer_street" text NOT NULL,
	"buyer_postal_code" text NOT NULL,
	"buyer_city" text NOT NULL,
	"buyer_country" text NOT NULL,
	"issued_by_type" text NOT NULL,
	"issued_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_type_check" CHECK (type IN ('invoice', 'credit_note')),
	CONSTRAINT "documents_locale_check" CHECK (locale IN ('nl', 'fr', 'de', 'en')),
	CONSTRAINT "documents_currency_check" CHECK ("invoicing"."documents"."currency" = 'EUR'),
	CONSTRAINT "documents_number_check" CHECK ("invoicing"."documents"."number" > 0),
	CONSTRAINT "documents_reference_check" CHECK ("invoicing"."documents"."reference" = (CASE "invoicing"."documents"."type" WHEN 'invoice' THEN 'INV' ELSE 'CRN' END) || '-' || "invoicing"."documents"."year" || '-' || lpad("invoicing"."documents"."number"::text, greatest(6, length("invoicing"."documents"."number"::text)), '0')),
	CONSTRAINT "documents_amounts_check" CHECK ("invoicing"."documents"."total_cents" > 0 AND "invoicing"."documents"."vat_cents" >= 0 AND "invoicing"."documents"."vat_cents" <= "invoicing"."documents"."total_cents"),
	CONSTRAINT "documents_line_count_check" CHECK ("invoicing"."documents"."line_count" > 0),
	CONSTRAINT "documents_credit_check" CHECK (("invoicing"."documents"."type" = 'credit_note') = ("invoicing"."documents"."invoice_id" IS NOT NULL) AND ("invoicing"."documents"."type" = 'credit_note') = ("invoicing"."documents"."refund_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "invoicing"."vat_totals" (
	"document_id" uuid NOT NULL,
	"vat_rate_bp" integer NOT NULL,
	"base_cents" integer NOT NULL,
	"vat_cents" integer NOT NULL,
	CONSTRAINT "vat_totals_document_id_vat_rate_bp_pk" PRIMARY KEY("document_id","vat_rate_bp"),
	CONSTRAINT "vat_totals_amounts_check" CHECK ("invoicing"."vat_totals"."base_cents" >= 0 AND "invoicing"."vat_totals"."vat_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "invoicing"."document_lines" ADD CONSTRAINT "document_lines_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "invoicing"."documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoicing"."documents" ADD CONSTRAINT "documents_invoice_id_documents_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "invoicing"."documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoicing"."vat_totals" ADD CONSTRAINT "vat_totals_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "invoicing"."documents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "documents_series_idx" ON "invoicing"."documents" USING btree ("type","year","number");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_reference_idx" ON "invoicing"."documents" USING btree ("reference");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_one_invoice_per_order_idx" ON "invoicing"."documents" USING btree ("order_id") WHERE "invoicing"."documents"."type" = 'invoice';--> statement-breakpoint
CREATE UNIQUE INDEX "documents_one_credit_note_per_invoice_idx" ON "invoicing"."documents" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "documents_order_idx" ON "invoicing"."documents" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "documents_created_idx" ON "invoicing"."documents" USING btree ("created_at","id");