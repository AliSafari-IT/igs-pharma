CREATE TABLE "identity"."field_intakes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" "citext",
	"locale" text NOT NULL,
	"note" text,
	"early_access" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'invited' NOT NULL,
	"user_id" uuid,
	"invited_by" uuid,
	"invited_at" timestamp with time zone NOT NULL,
	"send_count" integer DEFAULT 1 NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "field_intakes_status_check" CHECK (status IN ('invited', 'activated', 'existing', 'cancelled')),
	CONSTRAINT "field_intakes_locale_check" CHECK (locale IN ('nl', 'fr', 'de', 'en')),
	CONSTRAINT "field_intakes_note_length" CHECK (char_length(note) <= 200),
	CONSTRAINT "field_intakes_open_check" CHECK ((status = 'invited') = (email IS NOT NULL) AND (status = 'invited') = (ended_at IS NULL)),
	CONSTRAINT "field_intakes_user_check" CHECK ((status IN ('activated', 'existing')) = (user_id IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "identity"."mail_tokens" DROP CONSTRAINT "mail_tokens_template_check";--> statement-breakpoint
ALTER TABLE "identity"."field_intakes" ADD CONSTRAINT "field_intakes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."field_intakes" ADD CONSTRAINT "field_intakes_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "identity"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "field_intakes_one_open" ON "identity"."field_intakes" USING btree ("email") WHERE status = 'invited';--> statement-breakpoint
CREATE INDEX "field_intakes_invited_at_idx" ON "identity"."field_intakes" USING btree ("invited_at");--> statement-breakpoint
CREATE INDEX "field_intakes_user_id_idx" ON "identity"."field_intakes" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "identity"."mail_tokens" ADD CONSTRAINT "mail_tokens_template_check" CHECK (template IN ('verify_email', 'reset_password', 'account_exists', 'early_access_received', 'early_access_approved', 'early_access_rejected', 'early_access_revoked', 'early_access_staff_notice', 'early_access_invited', 'sign_in_code', 'register_code', 'staff_enrol_code', 'customer_invited'));