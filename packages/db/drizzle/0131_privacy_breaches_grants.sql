-- The runtime grants of the breach register and the register of processing activities (0129).

GRANT SELECT, INSERT, UPDATE ON "privacy"."breaches" TO "igs_app";
--> statement-breakpoint
GRANT SELECT, INSERT ON "privacy"."breach_events" TO "igs_app";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "privacy"."processing_activities" TO "igs_app";
