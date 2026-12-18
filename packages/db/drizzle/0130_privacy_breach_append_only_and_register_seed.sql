-- GDPR art. 33(5) and art. 30: a breach's timeline is append-only like the request timelines (0020):
-- the same trigger function refuses UPDATE, DELETE and TRUNCATE (its purge flag is never set for it).
CREATE TRIGGER "breach_events_append_only_rows" BEFORE UPDATE OR DELETE ON "privacy"."breach_events"
  FOR EACH ROW EXECUTE FUNCTION "privacy"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "breach_events_append_only_truncate" BEFORE TRUNCATE ON "privacy"."breach_events"
  FOR EACH STATEMENT EXECUTE FUNCTION "privacy"."reject_mutation"();
--> statement-breakpoint
-- The starting register of processing activities: the purposes of the published privacy notice
-- (packages/modules/pharmacy/src/legal-defaults) and asafarim-docs gdpr-and-privacy §3. A proposal for
-- the owner and the privacy adviser to review in the back-office; only inserted into an empty register.
INSERT INTO privacy.processing_activities
  (id, name, purpose, lawful_basis, art9_condition, data_subjects, data_categories, recipients, transfers, retention, security, position, updated_by)
SELECT gen_random_uuid(), v.name, v.purpose, v.lawful_basis, v.art9_condition, v.data_subjects, v.data_categories, v.recipients, NULL, v.retention, v.security, v.position, 'migration'
FROM (VALUES
  (1, 'Customer accounts', 'Create and run a webshop account: sign-in, profile, addresses, order history.', 'contract', NULL,
    'Webshop customers', ARRAY['identity', 'contact', 'account']::text[],
    'Hosting provider (EU), e-mail provider (EU)',
    'As long as the account exists; deleted or anonymised after 3 years of inactivity, after notice.',
    'TLS, passkeys or passwords with rate limits, staff access by role with 2-step sign-in, access logged.'),
  (2, 'Orders, payment and delivery', 'Prepare, take payment for and deliver or hand over orders; invoices.', 'contract', 'health_care',
    'Webshop customers, guest buyers', ARRAY['identity', 'contact', 'orders', 'health', 'payment']::text[],
    'Payment provider (Mollie), shipping partner (Sendcloud) and carrier, hosting provider (EU), accountant',
    'Orders and invoices: 10 years (Belgian accounting law); to be confirmed by the accountant.',
    'Medicine lines visible to staff who need them only; neutral parcel labels and mail subjects; encrypted backups.'),
  (3, 'Pharmaceutical review', 'A pharmacist checks orders with medicines before they are released.', 'legal_obligation', 'health_care',
    'Webshop customers', ARRAY['identity', 'orders', 'health']::text[],
    'Pharmacists of the pharmacy only (professional secrecy)',
    'As the rules for pharmacies require; to be set by the titular pharmacist and counsel.',
    'Pharmacist-only permissions, every decision logged in the audit trail.'),
  (4, 'Customer service and complaints', 'Answer questions and handle complaints.', 'contract', NULL,
    'Customers and people who contact the pharmacy', ARRAY['identity', 'contact', 'communications']::text[],
    'E-mail provider (EU)',
    'Up to 2 years after the question or complaint is closed.',
    'Access by role, logged.'),
  (5, 'Product recalls', 'Warn customers who bought a recalled product and inform the authorities.', 'legal_obligation', 'public_health',
    'Customers who bought the product', ARRAY['identity', 'contact', 'orders', 'health']::text[],
    'FAMHP (FAGG/AFMPS) when the law requires it',
    'As long as the order records are kept.',
    'Recall lists built from order lines by pharmacists only.'),
  (6, 'Security and fraud prevention', 'Protect the shop and its users: sign-in events, rate limits, audit trail.', 'legitimate_interest', NULL,
    'Visitors, customers, staff', ARRAY['technical', 'account', 'staff']::text[],
    'Hosting provider (EU)',
    'Security logs up to 12 months; audit trail per purpose (to be set by the privacy adviser).',
    'IP addresses hashed in the audit trail, no personal data in application logs.'),
  (7, 'News and offers by e-mail', 'Send newsletters and offers to customers who agreed.', 'consent', NULL,
    'Customers who gave consent', ARRAY['identity', 'contact']::text[],
    'E-mail provider (EU)',
    'Until consent is withdrawn; proof of consent 5 years after withdrawal.',
    'No health-based selection or profiling; consent ledger is append-only.'),
  (8, 'Data-subject requests', 'Handle requests about personal data (access, erasure, correction, restriction, objection) within one month.', 'legal_obligation', NULL,
    'Anyone who makes a request', ARRAY['identity', 'contact', 'communications']::text[],
    'None',
    'Kept as evidence that deadlines were met (retention to be set by the privacy adviser).',
    'Owner-only register, every step audited.'),
  (9, 'Staff accounts', 'Give staff access to the back-office and record who did what.', 'contract', NULL,
    'Pharmacy staff', ARRAY['identity', 'contact', 'staff', 'technical']::text[],
    'Hosting provider (EU)',
    'As long as the person works for the pharmacy, then per the audit retention.',
    '2-step sign-in, roles, audit trail.')
) AS v(position, name, purpose, lawful_basis, art9_condition, data_subjects, data_categories, recipients, retention, security)
WHERE NOT EXISTS (SELECT 1 FROM privacy.processing_activities);
