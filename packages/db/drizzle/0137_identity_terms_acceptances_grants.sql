-- igs-pharma#305: the runtime reads and adds acceptances of the terms, never changes or deletes one.

GRANT SELECT, INSERT ON "identity"."terms_acceptances" TO "igs_app";
