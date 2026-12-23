-- igs-pharma#305: the acceptances of the terms are proof, so a row is never changed or deleted. A new
-- acceptance is a new row. The same protection as the privacy ledgers (0020), in this schema.
CREATE FUNCTION "identity"."reject_terms_mutation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% on %.% is not allowed: acceptances of the terms are append-only', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."reject_terms_mutation"() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER "terms_acceptances_append_only_rows" BEFORE UPDATE OR DELETE ON "identity"."terms_acceptances"
  FOR EACH ROW EXECUTE FUNCTION "identity"."reject_terms_mutation"();
--> statement-breakpoint
CREATE TRIGGER "terms_acceptances_append_only_truncate" BEFORE TRUNCATE ON "identity"."terms_acceptances"
  FOR EACH STATEMENT EXECUTE FUNCTION "identity"."reject_terms_mutation"();
