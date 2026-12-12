-- The legal texts (pharmacy.legal_document_versions): the platform writes them, the storefront reads
-- the published version. DELETE only ever removes a draft; the command refuses the rest.

GRANT SELECT, INSERT, UPDATE, DELETE ON "pharmacy"."legal_document_versions" TO "igs_app";
