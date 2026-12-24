-- igs-pharma#311: the runtime adds companies' Peppol messages and updates their progress; a trigger keeps the
-- message itself final.

GRANT SELECT, INSERT, UPDATE ON "invoicing"."transmissions" TO "igs_app";
