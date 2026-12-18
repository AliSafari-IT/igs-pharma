-- igs-pharma: two new automatic mails (e-mail centre follow-up to #298): `password_changed` (a customer's
-- password was changed or reset) and the order mail `payment_failed` (the payment failed or was
-- cancelled at the provider, so the order was cancelled; nothing was charged).
ALTER TABLE "identity"."mail_tokens" DROP CONSTRAINT "mail_tokens_template_check";--> statement-breakpoint
ALTER TABLE "orders"."order_mails" DROP CONSTRAINT "order_mails_kind_check";--> statement-breakpoint
ALTER TABLE "identity"."mail_tokens" ADD CONSTRAINT "mail_tokens_template_check" CHECK (template IN ('verify_email', 'reset_password', 'password_changed', 'account_exists', 'sign_in_code', 'register_code', 'staff_enrol_code', 'customer_invited', 'customer_sign_in'));--> statement-breakpoint
ALTER TABLE "orders"."order_mails" ADD CONSTRAINT "order_mails_kind_check" CHECK (kind IN ('order_received', 'payment_failed', 'stock_short', 'ready_for_pickup', 'shipped', 'refund_initiated', 'refund_completed', 'recall_notice'));--> statement-breakpoint
-- the order mail guard of 0091, plus `payment_failed`: only for an order that was never paid and is
-- cancelled
CREATE OR REPLACE FUNCTION "orders"."order_mail_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  order_status text;
  paid boolean;
  refund_status text;
  allowed boolean;
BEGIN
  IF NEW.status <> 'pending' OR NEW.sent_at IS NOT NULL THEN
    RAISE EXCEPTION 'order mail % starts pending', NEW.id
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  SELECT o.status INTO order_status FROM "orders"."orders" o WHERE o.id = NEW.order_id;
  SELECT EXISTS (
    SELECT 1 FROM "orders"."payments" p WHERE p.order_id = NEW.order_id AND p.status = 'paid'
  ) INTO paid;
  SELECT r.status INTO refund_status FROM "orders"."refunds" r
    WHERE r.id = NEW.refund_id AND r.order_id = NEW.order_id;
  allowed := CASE NEW.kind
    WHEN 'order_received' THEN paid AND order_status IN ('in_review', 'ready_to_prepare')
    WHEN 'payment_failed' THEN NOT paid AND order_status = 'cancelled'
    WHEN 'stock_short' THEN paid AND order_status = 'paid_stock_short'
    WHEN 'ready_for_pickup' THEN order_status = 'ready_for_pickup'
    WHEN 'shipped' THEN order_status = 'shipped'
    WHEN 'refund_initiated' THEN refund_status IS NOT NULL
    WHEN 'refund_completed' THEN refund_status = 'refunded'
    WHEN 'recall_notice' THEN paid
    ELSE false
  END;
  IF allowed IS NOT TRUE THEN
    RAISE EXCEPTION 'order mail %: order % is not in the state a % mail reports', NEW.id, NEW.order_id, NEW.kind
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "orders"."order_mail_guard"() FROM PUBLIC;
