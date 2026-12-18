-- E-mail centre (follow-up to igs-pharma#298): every automatic mail the shop sends becomes a system
-- template the owner can edit, next to the welcome mail (0124). One row each, keyed as
-- SYSTEM_EMAIL_KEYS in packages/config/src/email-system.ts. No texts: until the owner saves words,
-- the worker sends the starter words of SYSTEM_EMAIL_TEXTS (same file). Only "Payment failed" may be
-- switched off; the others always go out (the command refuses to switch them off). Idempotent.
INSERT INTO messaging.templates (id, system_key, category, name, enabled, updated_by_type, updated_by_id)
SELECT gen_random_uuid(), v.system_key, 'system', v.name, true, 'system', 'migration'
FROM (VALUES
  ('verify_email', 'Confirm e-mail address'),
  ('reset_password', 'Choose a new password'),
  ('password_changed', 'Password changed'),
  ('account_exists', 'Account already exists'),
  ('sign_in_code', 'Sign-in code'),
  ('register_code', 'Sign-up code'),
  ('customer_invited', 'Invitation to the webshop'),
  ('customer_sign_in', 'Help signing in'),
  ('staff_enrol_code', 'Staff passkey code'),
  ('order_received', 'Order placed and paid'),
  ('order_payment_failed', 'Payment failed'),
  ('order_stock_short', 'Paid, but a product is unavailable'),
  ('order_ready_for_pickup', 'Ready for pickup'),
  ('order_shipped', 'Order shipped'),
  ('order_refund_initiated', 'Order cancelled, refund started'),
  ('order_refund_completed', 'Refund completed'),
  ('order_recall_notice', 'Recall notice')
) AS v(system_key, name)
ON CONFLICT (system_key) DO NOTHING;
