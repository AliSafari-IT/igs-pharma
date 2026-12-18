CREATE TABLE "privacy"."breach_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"breach_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"risk" text,
	"note" text,
	"actor_type" text NOT NULL,
	"actor_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "breach_events_kind_check" CHECK (kind IN ('created', 'updated', 'assessed', 'authority_notified', 'subjects_notified', 'status'))
);
--> statement-breakpoint
CREATE TABLE "privacy"."breaches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"aware_at" timestamp with time zone NOT NULL,
	"occurred_at" timestamp with time zone,
	"natures" text[] NOT NULL,
	"data_categories" text[] NOT NULL,
	"description" text NOT NULL,
	"subjects_approx" integer,
	"records_approx" integer,
	"consequences" text,
	"measures" text,
	"risk" text DEFAULT 'unassessed' NOT NULL,
	"risk_reason" text,
	"status" text DEFAULT 'open' NOT NULL,
	"authority_notified_at" timestamp with time zone,
	"authority_reference" text,
	"authority_late_reason" text,
	"subjects_notified_at" timestamp with time zone,
	"subjects_exemption" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "breaches_natures_check" CHECK (natures <@ ARRAY['confidentiality', 'integrity', 'availability']::text[] AND cardinality(natures) > 0),
	CONSTRAINT "breaches_data_categories_check" CHECK (data_categories <@ ARRAY['identity', 'contact', 'account', 'orders', 'health', 'payment', 'technical', 'communications', 'staff']::text[] AND cardinality(data_categories) > 0),
	CONSTRAINT "breaches_risk_check" CHECK (risk IN ('unassessed', 'unlikely', 'risk', 'high_risk')),
	CONSTRAINT "breaches_status_check" CHECK (status IN ('open', 'contained', 'closed')),
	CONSTRAINT "breaches_subjects_exemption_check" CHECK ("privacy"."breaches"."subjects_exemption" IS NULL OR subjects_exemption IN ('unintelligible', 'risk_removed', 'public_communication')),
	CONSTRAINT "breaches_counts_check" CHECK (("privacy"."breaches"."subjects_approx" IS NULL OR "privacy"."breaches"."subjects_approx" >= 0) AND ("privacy"."breaches"."records_approx" IS NULL OR "privacy"."breaches"."records_approx" >= 0)),
	CONSTRAINT "breaches_closed_check" CHECK (("privacy"."breaches"."status" = 'closed') = ("privacy"."breaches"."closed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "privacy"."processing_activities" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"purpose" text NOT NULL,
	"lawful_basis" text NOT NULL,
	"art9_condition" text,
	"data_subjects" text NOT NULL,
	"data_categories" text[] NOT NULL,
	"recipients" text NOT NULL,
	"transfers" text,
	"retention" text NOT NULL,
	"security" text NOT NULL,
	"position" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"updated_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "processing_activities_lawful_basis_check" CHECK (lawful_basis IN ('consent', 'contract', 'legal_obligation', 'vital_interests', 'public_task', 'legitimate_interest')),
	CONSTRAINT "processing_activities_art9_check" CHECK ("privacy"."processing_activities"."art9_condition" IS NULL OR art9_condition IN ('explicit_consent', 'vital_interests', 'legal_claims', 'health_care', 'public_health')),
	CONSTRAINT "processing_activities_data_categories_check" CHECK (data_categories <@ ARRAY['identity', 'contact', 'account', 'orders', 'health', 'payment', 'technical', 'communications', 'staff']::text[] AND cardinality(data_categories) > 0)
);
--> statement-breakpoint
ALTER TABLE "privacy"."breach_events" ADD CONSTRAINT "breach_events_breach_id_breaches_id_fk" FOREIGN KEY ("breach_id") REFERENCES "privacy"."breaches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "breach_events_breach_at_idx" ON "privacy"."breach_events" USING btree ("breach_id","at");--> statement-breakpoint
CREATE INDEX "breaches_status_aware_idx" ON "privacy"."breaches" USING btree ("status","aware_at");--> statement-breakpoint
CREATE INDEX "processing_activities_position_idx" ON "privacy"."processing_activities" USING btree ("position");