-- igs-pharma#309: an issued invoice or credit note is final, its amounts add up and its number leaves no
-- gap. The database enforces it, whoever writes.

-- 1. Nothing is ever changed or deleted (kept 10 years): a mistake is corrected by a credit note.
CREATE FUNCTION "invoicing"."reject_mutation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% on %.% is not allowed: issued documents are final', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."reject_mutation"() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER "documents_final_rows" BEFORE UPDATE OR DELETE ON "invoicing"."documents"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "documents_final_truncate" BEFORE TRUNCATE ON "invoicing"."documents"
  FOR EACH STATEMENT EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "document_lines_final_rows" BEFORE UPDATE OR DELETE ON "invoicing"."document_lines"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "document_lines_final_truncate" BEFORE TRUNCATE ON "invoicing"."document_lines"
  FOR EACH STATEMENT EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "vat_totals_final_rows" BEFORE UPDATE OR DELETE ON "invoicing"."vat_totals"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "vat_totals_final_truncate" BEFORE TRUNCATE ON "invoicing"."vat_totals"
  FOR EACH STATEMENT EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "counters_final_rows" BEFORE DELETE ON "invoicing"."counters"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "counters_final_truncate" BEFORE TRUNCATE ON "invoicing"."counters"
  FOR EACH STATEMENT EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
-- 2. A series starts at 1 and goes up by one.
CREATE FUNCTION "invoicing"."counter_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.last_number <> 1 THEN
      RAISE EXCEPTION 'the % series of % starts at 1', NEW.type, NEW.year
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  ELSIF NEW.type <> OLD.type OR NEW.year <> OLD.year OR NEW.last_number <> OLD.last_number + 1 THEN
    RAISE EXCEPTION 'the % series of % goes up by one', OLD.type, OLD.year
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."counter_guard"() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER "counters_guard" BEFORE INSERT OR UPDATE ON "invoicing"."counters"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."counter_guard"();
--> statement-breakpoint
-- 3. A number taken is a number used: at commit its document exists, so there is never a gap.
CREATE FUNCTION "invoicing"."counter_used"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM invoicing.documents
    WHERE type = NEW.type AND year = NEW.year AND number = NEW.last_number
  ) THEN
    RAISE EXCEPTION 'number % of the % series of % has no document', NEW.last_number, NEW.type, NEW.year
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."counter_used"() FROM PUBLIC;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "counters_used" AFTER INSERT OR UPDATE ON "invoicing"."counters"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoicing"."counter_used"();
--> statement-breakpoint
-- 4. A document takes the number just handed out, is dated in its year, and a credit note gives back
--    exactly its invoice: same order, same buyer, same amounts.
CREATE FUNCTION "invoicing"."document_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice invoicing.documents%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM invoicing.counters
    WHERE type = NEW.type AND year = NEW.year AND last_number = NEW.number
  ) THEN
    RAISE EXCEPTION 'number % is not the next of the % series of %', NEW.number, NEW.type, NEW.year
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF extract(year FROM NEW.issued_on) <> NEW.year THEN
    RAISE EXCEPTION 'document % is dated outside its series', NEW.reference
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.type = 'credit_note' THEN
    SELECT * INTO invoice FROM invoicing.documents WHERE id = NEW.invoice_id;
    IF NOT FOUND OR invoice.type <> 'invoice' OR
       (NEW.order_id, NEW.total_cents, NEW.vat_cents, NEW.line_count, NEW.seller_vat_number, NEW.buyer_name)
       IS DISTINCT FROM
       (invoice.order_id, invoice.total_cents, invoice.vat_cents, invoice.line_count, invoice.seller_vat_number, invoice.buyer_name) THEN
      RAISE EXCEPTION 'credit note % does not match its invoice', NEW.reference
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."document_guard"() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER "documents_guard" BEFORE INSERT ON "invoicing"."documents"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."document_guard"();
--> statement-breakpoint
-- 5. At commit the lines and the VAT per rate add up to the document. The line count also stops a line
--    of 0 euro from being added to a document later.
CREATE FUNCTION "invoicing"."document_adds_up"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  d invoicing.documents%ROWTYPE;
  n integer;
  total bigint;
  vat bigint;
  rates_match boolean;
BEGIN
  -- NEW is a document, a line or a VAT total: each branch reads only the field its table has
  IF TG_TABLE_NAME = 'documents' THEN
    SELECT * INTO d FROM invoicing.documents WHERE id = NEW.id;
  ELSE
    SELECT * INTO d FROM invoicing.documents WHERE id = NEW.document_id;
  END IF;
  SELECT count(*), coalesce(sum(line_total_cents), 0), coalesce(sum(vat_cents), 0)
    INTO n, total, vat
    FROM invoicing.document_lines WHERE document_id = d.id;
  SELECT NOT EXISTS (
    (SELECT vat_rate_bp, sum(line_total_cents - vat_cents)::bigint, sum(vat_cents)::bigint
       FROM invoicing.document_lines WHERE document_id = d.id GROUP BY vat_rate_bp
     EXCEPT
     SELECT vat_rate_bp, base_cents::bigint, vat_cents::bigint
       FROM invoicing.vat_totals WHERE document_id = d.id)
    UNION ALL
    (SELECT vat_rate_bp, base_cents::bigint, vat_cents::bigint
       FROM invoicing.vat_totals WHERE document_id = d.id
     EXCEPT
     SELECT vat_rate_bp, sum(line_total_cents - vat_cents)::bigint, sum(vat_cents)::bigint
       FROM invoicing.document_lines WHERE document_id = d.id GROUP BY vat_rate_bp)
  ) INTO rates_match;
  IF n <> d.line_count OR total <> d.total_cents OR vat <> d.vat_cents OR NOT rates_match THEN
    RAISE EXCEPTION 'document % does not add up (lines % vs %, total % vs %, VAT % vs %, rates %)',
      d.reference, n, d.line_count, total, d.total_cents, vat, d.vat_cents, rates_match
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."document_adds_up"() FROM PUBLIC;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "documents_add_up" AFTER INSERT ON "invoicing"."documents"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoicing"."document_adds_up"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "document_lines_add_up" AFTER INSERT ON "invoicing"."document_lines"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoicing"."document_adds_up"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "vat_totals_add_up" AFTER INSERT ON "invoicing"."vat_totals"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoicing"."document_adds_up"();
