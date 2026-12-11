-- Early access is removed: before launch everyone may preview the webshop. Drops the requests and
-- invitations, the intake's early-access flag and the date of the early-access mails.
ALTER TABLE "identity"."early_access_requests" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "identity"."early_access_requests" CASCADE;--> statement-breakpoint
ALTER TABLE "identity"."mail_tokens" DROP CONSTRAINT "mail_tokens_template_check";--> statement-breakpoint
-- early-access mails still waiting for the worker are never sent: their templates are gone
DELETE FROM "identity"."mail_tokens" WHERE "template" LIKE 'early\_access\_%';--> statement-breakpoint
ALTER TABLE "identity"."field_intakes" DROP COLUMN "early_access";--> statement-breakpoint
ALTER TABLE "identity"."mail_tokens" DROP COLUMN "valid_until";--> statement-breakpoint
ALTER TABLE "identity"."mail_tokens" ADD CONSTRAINT "mail_tokens_template_check" CHECK (template IN ('verify_email', 'reset_password', 'account_exists', 'sign_in_code', 'register_code', 'staff_enrol_code', 'customer_invited', 'customer_sign_in'));