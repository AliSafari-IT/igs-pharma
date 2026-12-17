CREATE SCHEMA "messaging";
--> statement-breakpoint
CREATE TABLE "messaging"."campaigns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"template_id" uuid NOT NULL,
	"audience" text NOT NULL,
	"status" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"shop_url" text,
	"recipients" integer DEFAULT 0 NOT NULL,
	"unknown_addresses" integer DEFAULT 0 NOT NULL,
	"created_by_type" text NOT NULL,
	"created_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "campaigns_status_check" CHECK (status IN ('scheduled', 'sending', 'sent', 'cancelled')),
	CONSTRAINT "campaigns_audience_check" CHECK (audience IN ('addresses', 'all_customers', 'test')),
	CONSTRAINT "campaigns_counts_check" CHECK ("messaging"."campaigns"."recipients" >= 0 AND "messaging"."campaigns"."unknown_addresses" >= 0)
);
--> statement-breakpoint
CREATE TABLE "messaging"."deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"campaign_id" uuid,
	"template_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"skip_reason" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "deliveries_status_check" CHECK (status IN ('pending', 'sent', 'skipped', 'failed')),
	CONSTRAINT "deliveries_skip_check" CHECK (("messaging"."deliveries"."status" = 'skipped') = ("messaging"."deliveries"."skip_reason" IS NOT NULL)),
	CONSTRAINT "deliveries_skip_reason_check" CHECK (skip_reason IS NULL OR skip_reason IN ('inactive', 'no_consent', 'template_off', 'cancelled', 'reserved_address'))
);
--> statement-breakpoint
CREATE TABLE "messaging"."template_texts" (
	"template_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"preheader" text DEFAULT '' NOT NULL,
	"heading" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"button_text" text DEFAULT '' NOT NULL,
	"button_url" text DEFAULT '' NOT NULL,
	CONSTRAINT "template_texts_template_id_locale_pk" PRIMARY KEY("template_id","locale"),
	CONSTRAINT "template_texts_locale_check" CHECK ("messaging"."template_texts"."locale" IN ('nl', 'fr', 'de', 'en')),
	CONSTRAINT "template_texts_lengths_check" CHECK (length("messaging"."template_texts"."subject") <= 150 AND length("messaging"."template_texts"."preheader") <= 150 AND length("messaging"."template_texts"."heading") <= 150 AND length("messaging"."template_texts"."body") <= 5000 AND length("messaging"."template_texts"."button_text") <= 40 AND length("messaging"."template_texts"."button_url") <= 500)
);
--> statement-breakpoint
CREATE TABLE "messaging"."templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"system_key" text,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"updated_by_type" text NOT NULL,
	"updated_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "templates_category_check" CHECK (category IN ('system', 'service', 'promotional', 'newsletter')),
	CONSTRAINT "templates_system_check" CHECK (("messaging"."templates"."system_key" IS NULL) = ("messaging"."templates"."category" <> 'system')),
	CONSTRAINT "templates_name_check" CHECK (length("messaging"."templates"."name") BETWEEN 1 AND 120),
	CONSTRAINT "templates_rev_check" CHECK ("messaging"."templates"."rev" >= 1)
);
--> statement-breakpoint
ALTER TABLE "messaging"."campaigns" ADD CONSTRAINT "campaigns_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "messaging"."templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messaging"."deliveries" ADD CONSTRAINT "deliveries_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "messaging"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messaging"."deliveries" ADD CONSTRAINT "deliveries_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "messaging"."templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messaging"."template_texts" ADD CONSTRAINT "template_texts_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "messaging"."templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaigns_due_idx" ON "messaging"."campaigns" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "campaigns_created_idx" ON "messaging"."campaigns" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_campaign_user_idx" ON "messaging"."deliveries" USING btree ("campaign_id","user_id") WHERE campaign_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_system_user_idx" ON "messaging"."deliveries" USING btree ("template_id","user_id") WHERE campaign_id IS NULL;--> statement-breakpoint
CREATE INDEX "deliveries_pending_idx" ON "messaging"."deliveries" USING btree ("campaign_id","status");--> statement-breakpoint
CREATE INDEX "deliveries_user_idx" ON "messaging"."deliveries" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "templates_system_key_idx" ON "messaging"."templates" USING btree ("system_key");