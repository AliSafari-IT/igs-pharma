CREATE SCHEMA "promo";
--> statement-breakpoint
CREATE TABLE "promo"."media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_by_type" text NOT NULL,
	"created_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_type_check" CHECK ("promo"."media"."content_type" IN ('video/mp4', 'video/webm', 'video/quicktime')),
	CONSTRAINT "media_size_check" CHECK ("promo"."media"."byte_size" BETWEEN 1 AND 52428800)
);
--> statement-breakpoint
CREATE TABLE "promo"."texts" (
	"promo_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"button_text" text DEFAULT '' NOT NULL,
	"media_id" uuid,
	CONSTRAINT "texts_promo_id_locale_pk" PRIMARY KEY("promo_id","locale"),
	CONSTRAINT "texts_locale_check" CHECK ("promo"."texts"."locale" IN ('nl', 'fr', 'de', 'en')),
	CONSTRAINT "texts_lengths_check" CHECK (length("promo"."texts"."title") <= 120 AND length("promo"."texts"."body") <= 400 AND length("promo"."texts"."button_text") <= 40)
);
--> statement-breakpoint
CREATE TABLE "promo"."promos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"audience" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"content_version" integer DEFAULT 1 NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"default_media_id" uuid,
	"link_url" text DEFAULT '' NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"updated_by_type" text NOT NULL,
	"updated_by_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promos_audience_check" CHECK ("promo"."promos"."audience" IN ('storefront')),
	CONSTRAINT "promos_versions_check" CHECK ("promo"."promos"."content_version" >= 1 AND "promo"."promos"."rev" >= 1),
	CONSTRAINT "promos_window_check" CHECK ("promo"."promos"."starts_at" IS NULL OR "promo"."promos"."ends_at" IS NULL OR "promo"."promos"."ends_at" > "promo"."promos"."starts_at"),
	CONSTRAINT "promos_link_length_check" CHECK (length("promo"."promos"."link_url") <= 500)
);
--> statement-breakpoint
ALTER TABLE "promo"."texts" ADD CONSTRAINT "texts_promo_id_promos_id_fk" FOREIGN KEY ("promo_id") REFERENCES "promo"."promos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo"."texts" ADD CONSTRAINT "texts_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "promo"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo"."promos" ADD CONSTRAINT "promos_default_media_id_media_id_fk" FOREIGN KEY ("default_media_id") REFERENCES "promo"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "promos_audience_idx" ON "promo"."promos" USING btree ("audience");