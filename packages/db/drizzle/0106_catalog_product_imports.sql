CREATE TABLE "catalog"."product_imports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"file_name" text NOT NULL,
	"file_text" text NOT NULL,
	"headers" jsonb NOT NULL,
	"mapping" jsonb NOT NULL,
	"rows" jsonb NOT NULL,
	"counts" jsonb NOT NULL,
	"started_by_type" text NOT NULL,
	"started_by_id" text NOT NULL,
	"previewed_at" timestamp with time zone NOT NULL,
	"ended_by_type" text,
	"ended_by_id" text,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_imports_status_check" CHECK (status IN ('open', 'applied', 'discarded')),
	CONSTRAINT "product_imports_ended_check" CHECK (("catalog"."product_imports"."status" = 'open') = ("catalog"."product_imports"."ended_at" IS NULL) AND ("catalog"."product_imports"."ended_at" IS NULL) = ("catalog"."product_imports"."ended_by_id" IS NULL) AND ("catalog"."product_imports"."ended_at" IS NULL) = ("catalog"."product_imports"."ended_by_type" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "catalog"."product_content" DROP CONSTRAINT "product_content_source_check";--> statement-breakpoint
CREATE INDEX "product_imports_open_idx" ON "catalog"."product_imports" USING btree ("created_at") WHERE "catalog"."product_imports"."status" = 'open';--> statement-breakpoint
ALTER TABLE "catalog"."product_content" ADD CONSTRAINT "product_content_source_check" CHECK (source IN ('manual', 'medipim', 'sam', 'file'));