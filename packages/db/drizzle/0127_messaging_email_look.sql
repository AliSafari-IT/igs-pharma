CREATE TABLE "messaging"."images" (
	"id" uuid PRIMARY KEY NOT NULL,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"sha256" text NOT NULL,
	"data" "bytea" NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_by_type" text NOT NULL,
	"created_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "images_type_check" CHECK ("messaging"."images"."content_type" IN ('image/png', 'image/jpeg', 'image/gif')),
	CONSTRAINT "images_size_check" CHECK ("messaging"."images"."byte_size" BETWEEN 1 AND 524288),
	CONSTRAINT "images_dimensions_check" CHECK ("messaging"."images"."width" BETWEEN 16 AND 2000 AND "messaging"."images"."height" BETWEEN 16 AND 2000),
	CONSTRAINT "images_filename_check" CHECK (length("messaging"."images"."filename") BETWEEN 1 AND 120)
);
--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD COLUMN "tone" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD COLUMN "logo_mode" text DEFAULT 'default' NOT NULL;--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD COLUMN "logo_image_id" uuid;--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD COLUMN "logo_size" integer DEFAULT 48 NOT NULL;--> statement-breakpoint
CREATE INDEX "images_created_idx" ON "messaging"."images" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD CONSTRAINT "templates_logo_image_id_images_id_fk" FOREIGN KEY ("logo_image_id") REFERENCES "messaging"."images"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD CONSTRAINT "templates_tone_check" CHECK (tone IN ('none', 'info', 'success', 'tip', 'offer', 'warning', 'danger', 'failure'));--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD CONSTRAINT "templates_logo_mode_check" CHECK (logo_mode IN ('default', 'custom', 'none'));--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD CONSTRAINT "templates_logo_image_check" CHECK (("messaging"."templates"."logo_mode" = 'custom') = ("messaging"."templates"."logo_image_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "messaging"."templates" ADD CONSTRAINT "templates_logo_size_check" CHECK ("messaging"."templates"."logo_size" BETWEEN 24 AND 96);--> statement-breakpoint
-- The automatic mails start with the badge that fits them (SYSTEM_EMAILS[key].tone in
-- packages/config/src/email-system.ts); the owner may pick another. Only rows still at 'none'.
UPDATE "messaging"."templates" AS t SET "tone" = v.tone
FROM (VALUES
  ('welcome', 'success'),
  ('verify_email', 'info'),
  ('reset_password', 'info'),
  ('password_changed', 'info'),
  ('account_exists', 'info'),
  ('sign_in_code', 'info'),
  ('register_code', 'info'),
  ('customer_invited', 'info'),
  ('customer_sign_in', 'info'),
  ('staff_enrol_code', 'info'),
  ('order_received', 'success'),
  ('order_payment_failed', 'failure'),
  ('order_stock_short', 'warning'),
  ('order_ready_for_pickup', 'success'),
  ('order_shipped', 'success'),
  ('order_refund_initiated', 'info'),
  ('order_refund_completed', 'success'),
  ('order_recall_notice', 'danger')
) AS v(system_key, tone)
WHERE t."system_key" = v.system_key AND t."tone" = 'none';
