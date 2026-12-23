CREATE TABLE "identity"."terms_acceptances" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"terms_version" integer,
	"locale" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "terms_acceptances_version_check" CHECK ("identity"."terms_acceptances"."terms_version" >= 1),
	CONSTRAINT "terms_acceptances_locale_check" CHECK (locale IN ('nl', 'fr', 'de', 'en'))
);
--> statement-breakpoint
ALTER TABLE "identity"."terms_acceptances" ADD CONSTRAINT "terms_acceptances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "terms_acceptances_user_id_idx" ON "identity"."terms_acceptances" USING btree ("user_id");