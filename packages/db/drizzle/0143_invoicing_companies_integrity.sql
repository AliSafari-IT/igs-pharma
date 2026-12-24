-- igs-pharma#311: invoices for companies go over Peppol. Their VAT is counted once per rate, what that
-- leaves of the amount paid is the rounding, and the message sent is kept exactly as it was.

-- 1. A credit note also gives back the rounding, to the same company.
CREATE OR REPLACE FUNCTION "invoicing"."document_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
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
       (NEW.order_id, NEW.total_cents, NEW.vat_cents, NEW.rounding_cents, NEW.line_count, NEW.seller_vat_number, NEW.buyer_name, NEW.buyer_vat_number)
       IS DISTINCT FROM
       (invoice.order_id, invoice.total_cents, invoice.vat_cents, invoice.rounding_cents, invoice.line_count, invoice.seller_vat_number, invoice.buyer_name, invoice.buyer_vat_number) THEN
      RAISE EXCEPTION 'credit note % does not match its invoice', NEW.reference
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
-- 2. The VAT of a rate is the sum of its lines for a private person, and for a company the rate on the
--    sum without VAT, rounded half up. Either way without VAT + VAT + rounding is what was paid.
CREATE OR REPLACE FUNCTION "invoicing"."document_adds_up"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  d invoicing.documents%ROWTYPE;
  n integer;
  total bigint;
  base bigint;
  vat bigint;
  rates_match boolean;
BEGIN
  -- NEW is a document, a line or a VAT total: each branch reads only the field its table has
  IF TG_TABLE_NAME = 'documents' THEN
    SELECT * INTO d FROM invoicing.documents WHERE id = NEW.id;
  ELSE
    SELECT * INTO d FROM invoicing.documents WHERE id = NEW.document_id;
  END IF;
  SELECT count(*), coalesce(sum(line_total_cents), 0)
    INTO n, total
    FROM invoicing.document_lines WHERE document_id = d.id;
  SELECT coalesce(sum(base_cents), 0), coalesce(sum(vat_cents), 0)
    INTO base, vat
    FROM invoicing.vat_totals WHERE document_id = d.id;
  WITH expected AS (
    SELECT vat_rate_bp, base_cents,
           CASE WHEN d.buyer_vat_number IS NULL THEN line_vat_cents
                ELSE (2 * base_cents * vat_rate_bp + 10000) / 20000 END AS vat_cents
      FROM (
        SELECT vat_rate_bp, sum(line_total_cents - vat_cents)::bigint AS base_cents,
               sum(vat_cents)::bigint AS line_vat_cents
          FROM invoicing.document_lines WHERE document_id = d.id GROUP BY vat_rate_bp
      ) per_rate
  ), saved AS (
    SELECT vat_rate_bp, base_cents::bigint AS base_cents, vat_cents::bigint AS vat_cents
      FROM invoicing.vat_totals WHERE document_id = d.id
  )
  SELECT NOT EXISTS (
    (SELECT * FROM expected EXCEPT SELECT * FROM saved)
    UNION ALL
    (SELECT * FROM saved EXCEPT SELECT * FROM expected)
  ) INTO rates_match;
  IF n <> d.line_count OR total <> d.total_cents OR vat <> d.vat_cents OR NOT rates_match
     OR base + vat + d.rounding_cents <> d.total_cents THEN
    RAISE EXCEPTION 'document % does not add up (lines % vs %, total % vs %, VAT % vs %, rounding %, rates %)',
      d.reference, n, d.line_count, total, d.total_cents, vat, d.vat_cents, d.rounding_cents, rates_match
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- 3. The message sent is final and kept as long as its document; only its progress changes.
CREATE FUNCTION "invoicing"."transmission_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.document_id, NEW.receiver, NEW.ubl) IS DISTINCT FROM (OLD.document_id, OLD.receiver, OLD.ubl)
     OR NEW.round < OLD.round OR NEW.round > OLD.round + 1 THEN
    RAISE EXCEPTION 'the Peppol message of document % is final', OLD.document_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.status = 'delivered' THEN
    RAISE EXCEPTION 'the Peppol message of document % was delivered', OLD.document_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."transmission_guard"() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER "transmissions_guard" BEFORE UPDATE ON "invoicing"."transmissions"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."transmission_guard"();
--> statement-breakpoint
CREATE TRIGGER "transmissions_final_rows" BEFORE DELETE ON "invoicing"."transmissions"
  FOR EACH ROW EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
CREATE TRIGGER "transmissions_final_truncate" BEFORE TRUNCATE ON "invoicing"."transmissions"
  FOR EACH STATEMENT EXECUTE FUNCTION "invoicing"."reject_mutation"();
--> statement-breakpoint
-- 4. At commit a company's document has its message, to that company's number, and nobody else's has one.
CREATE FUNCTION "invoicing"."document_transmitted"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  d_id uuid;
  company text;
  sent_to text;
BEGIN
  IF TG_TABLE_NAME = 'documents' THEN
    d_id := NEW.id;
  ELSE
    d_id := NEW.document_id;
  END IF;
  SELECT '0208:' || regexp_replace(buyer_vat_number, '[^0-9]', '', 'g') INTO company
    FROM invoicing.documents WHERE id = d_id;
  SELECT receiver INTO sent_to FROM invoicing.transmissions WHERE document_id = d_id;
  IF company IS DISTINCT FROM sent_to THEN
    RAISE EXCEPTION 'document % and its Peppol message do not match', d_id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "invoicing"."document_transmitted"() FROM PUBLIC;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "documents_transmitted" AFTER INSERT ON "invoicing"."documents"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoicing"."document_transmitted"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "transmissions_match" AFTER INSERT ON "invoicing"."transmissions"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoicing"."document_transmitted"();
