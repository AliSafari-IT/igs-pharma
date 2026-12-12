-- Customer details: a profile row (phone, optional date of birth, banner snooze) and saved
-- addresses (Belgium only, one primary, coordinates filled in later by a worker job).
CREATE TABLE "identity"."customer_addresses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"label" text,
	"street" text NOT NULL,
	"house_number" text NOT NULL,
	"box" text,
	"postal_code" text NOT NULL,
	"city" text NOT NULL,
	"country" text DEFAULT 'BE' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"geocode_status" text DEFAULT 'pending' NOT NULL,
	"geocoded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_addresses_label_check" CHECK (char_length(label) BETWEEN 1 AND 40),
	CONSTRAINT "customer_addresses_street_check" CHECK (char_length(street) BETWEEN 1 AND 100),
	CONSTRAINT "customer_addresses_number_check" CHECK (char_length(house_number) BETWEEN 1 AND 10),
	CONSTRAINT "customer_addresses_box_check" CHECK (char_length(box) BETWEEN 1 AND 10),
	CONSTRAINT "customer_addresses_postal_code_check" CHECK (postal_code ~ '^[1-9][0-9]{3}$'),
	CONSTRAINT "customer_addresses_city_check" CHECK (char_length(city) BETWEEN 1 AND 80),
	CONSTRAINT "customer_addresses_country_check" CHECK (country = 'BE'),
	CONSTRAINT "customer_addresses_geocode_status_check" CHECK (geocode_status IN ('pending', 'ok', 'not_found', 'failed')),
	CONSTRAINT "customer_addresses_coordinates_check" CHECK ((geocode_status = 'ok') = (latitude IS NOT NULL AND longitude IS NOT NULL)
        AND (latitude IS NULL) = (longitude IS NULL)
        AND (latitude IS NULL OR latitude BETWEEN -90 AND 90)
        AND (longitude IS NULL OR longitude BETWEEN -180 AND 180))
);
--> statement-breakpoint
CREATE TABLE "identity"."customer_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"phone" text,
	"birth_date" date,
	"banner_snoozed_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_profiles_phone_check" CHECK (phone ~ '^\+?[0-9]{6,15}$'),
	CONSTRAINT "customer_profiles_birth_date_check" CHECK (birth_date >= DATE '1900-01-01')
);
--> statement-breakpoint
ALTER TABLE "identity"."customer_addresses" ADD CONSTRAINT "customer_addresses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."customer_profiles" ADD CONSTRAINT "customer_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_addresses_user_id_idx" ON "identity"."customer_addresses" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_addresses_one_primary" ON "identity"."customer_addresses" USING btree ("user_id") WHERE is_primary;