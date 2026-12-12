-- Customer details: the identity.customer_profiles and identity.customer_addresses tables, for the
-- storefront (a customer's own details and addresses) and later the worker (geocoding).

GRANT SELECT, INSERT, UPDATE, DELETE ON "identity"."customer_profiles" TO "igs_app";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "identity"."customer_addresses" TO "igs_app";
