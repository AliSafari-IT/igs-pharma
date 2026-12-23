-- igs-pharma#306: the version of the terms an order was placed under is proof, so it never changes
-- after the order is placed. The order_guard of 0091, with terms_version among the fixed columns.
CREATE OR REPLACE FUNCTION "orders"."order_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending_payment' OR NEW.version <> 1 THEN
      RAISE EXCEPTION 'order % starts in pending_payment at version 1', NEW.id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status IN ('collected', 'delivered', 'returned', 'cancelled', 'expired') THEN
    RAISE EXCEPTION 'order % is % and cannot change', OLD.id, OLD.status
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF (NEW.id, NEW.reference, NEW.customer_id, NEW.checkout_id, NEW.locale, NEW.needs_review,
      NEW.currency, NEW.total_cents, NEW.vat_cents, NEW.delivery_method, NEW.delivery_fee_cents,
      NEW.delivery_vat_cents, NEW.terms_version, NEW.created_by_type, NEW.created_by_id,
      NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.reference, OLD.customer_id, OLD.checkout_id, OLD.locale, OLD.needs_review,
      OLD.currency, OLD.total_cents, OLD.vat_cents, OLD.delivery_method, OLD.delivery_fee_cents,
      OLD.delivery_vat_cents, OLD.terms_version, OLD.created_by_type, OLD.created_by_id,
      OLD.created_at) THEN
    RAISE EXCEPTION 'order % keeps its reference, customer, checkout, locale, totals, delivery, terms version and creator', OLD.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'order % is at version %: an update writes version %', OLD.id, OLD.version, OLD.version + 1
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF NEW.status <> OLD.status THEN
    IF NOT (
         (OLD.status = 'pending_payment'
           AND NEW.status IN ('paid_stock_short', 'in_review', 'ready_to_prepare', 'cancelled', 'expired'))
      OR (OLD.status = 'paid_stock_short' AND NEW.status IN ('in_review', 'ready_to_prepare', 'cancelled'))
      OR (OLD.status = 'in_review' AND NEW.status IN ('ready_to_prepare', 'cancelled'))
      OR (OLD.status = 'ready_to_prepare' AND NEW.status IN ('preparing', 'cancelled'))
      OR (OLD.status = 'preparing' AND NEW.status IN ('ready_for_pickup', 'ready_to_ship', 'cancelled'))
      OR (OLD.status = 'ready_for_pickup' AND NEW.status IN ('collected', 'cancelled'))
      OR (OLD.status = 'ready_to_ship' AND NEW.status IN ('shipped', 'cancelled'))
      OR (OLD.status = 'shipped' AND NEW.status IN ('delivered', 'returned'))
    ) THEN
      RAISE EXCEPTION 'order % may not move from % to %', OLD.id, OLD.status, NEW.status
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF NEW.status = 'ready_to_prepare' AND NEW.needs_review AND OLD.status <> 'in_review' THEN
      RAISE EXCEPTION 'order % holds a medicine: a pharmacist approves it before it is prepared', OLD.id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF (NEW.delivery_method = 'pickup' AND NEW.status IN ('ready_to_ship', 'shipped', 'delivered', 'returned'))
       OR (NEW.delivery_method = 'delivery' AND NEW.status IN ('ready_for_pickup', 'collected')) THEN
      RAISE EXCEPTION 'order % (%) cannot take the state %', OLD.id, NEW.delivery_method, NEW.status
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF NEW.status = 'shipped' AND NOT EXISTS (
      SELECT 1 FROM "orders"."shipments" s WHERE s.order_id = NEW.id AND s.status = 'created'
    ) THEN
      RAISE EXCEPTION 'order % has no parcel with a label: it cannot be handed to the carrier', OLD.id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
