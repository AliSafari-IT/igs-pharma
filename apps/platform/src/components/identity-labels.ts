/**
 * The English text staff see for identity error codes (D-006: the kernel carries no text; the
 * back-office is English-only, so the mapping lives here). Staff-management Server Actions map a
 * thrown `DomainError.code` through `identityErrorMessage`.
 */
const ERRORS: Record<string, string> = {
  "identity.last_holder_protected":
    "This is the last active holder of the role. Give the role to someone else first, then try again.",
  "identity.pharmacist_access_requires_titular":
    "A pharmacist's access is managed by the pharmacist-titular, with the pharmacist actions.",
  "identity.not_a_pharmacist": "That account is not a pharmacist.",
  "identity.pharmacist_role_requires_titular":
    "Only the pharmacist-titular can grant or revoke a pharmacist role.",
  "identity.cannot_change_own_status": "You cannot change your own account status.",
  "identity.cannot_revoke_own_role": "You cannot revoke your own role.",
  "identity.invalid_status_transition": "That change is not possible for the account's status.",
  "identity.user_not_found": "That account was not found.",
  "identity.cannot_reset_own_sign_in":
    "You cannot reset your own sign-in. Ask another owner, or use the server's recovery command.",
  "identity.fresh_mfa_required": "Confirm it's you with your passkey first, then try again.",
  // STAFF_AUTH_MODE=app-auth (#254): the change is made and recorded; its sign-in half did not finish
  "identity.reset_incomplete":
    "The reset is recorded, but their passkeys could not all be removed yet. Reset their sign-in again.",
  "identity.status_sync_incomplete":
    "The change is saved, but their sign-in could not be updated yet. Make the same change again.",
  // Add staff member (igs-pharma#256)
  "identity.email_taken":
    "That e-mail address already has an account (a customer or a staff member). Use another address.",
  "identity.invalid_role": "Choose one of the roles in the list.",
  "identity.staff_add_requires_user": "Only a signed-in staff member can add staff.",
  "identity.add_incomplete":
    "The account is created, but its passkey sign-in is not ready yet. The next deploy finishes it; then they can set up a passkey.",
  "identity.role_already_granted": "They already have that role.",
  "identity.role_not_granted": "They don't have that role.",
  "identity.role_kind_mismatch": "That role is not for a staff account.",
  // early access (igs-pharma#199)
  "identity.early_access.not_found": "That request was not found. Reload the page.",
  "identity.early_access.own_request": "You cannot decide your own request: another owner must.",
  "identity.early_access.state_changed":
    "That request changed in the meantime (decided or ended). Reload the page and look again.",
  // invitations (igs-pharma#211)
  "identity.early_access.own_address": "You cannot invite your own address.",
  "identity.early_access.rate_limited":
    "You sent many invitations in the last hour. Wait a while, then try again.",
  // field intake
  "identity.field_intake.staff_address":
    "That address belongs to a staff account. Customers need their own address.",
  "identity.field_intake.state_changed":
    "That invitation changed in the meantime (signed up, cancelled or entered twice). Refresh the list.",
  "identity.field_intake.not_found": "That invitation was not found. Refresh the list.",
  "identity.field_intake.sent_recently":
    "The mail went out less than 10 minutes ago. Give it a moment, and ask them to check their spam folder.",
  "identity.field_intake.rate_limited":
    "You sent many invitations in the last hour. Wait a while, then try again.",
  "identity.field_intake.storefront_missing":
    "The webshop address is not set up for the back-office (STOREFRONT_URL), so the mail would have no link. Nothing was sent: ask whoever runs the server to set it.",
  // the Customers pages (igs-pharma#279)
  "identity.customer_not_found": "That customer was not found. They may have been erased.",
  "identity.customer_not_active":
    "The account is suspended: reactivate it first, then send the sign-in mail.",
  "identity.customer_mail_sent_recently":
    "The sign-in mail went out less than 10 minutes ago. Give it a moment, and ask them to check their spam folder.",
  "identity.customer_storefront_missing":
    "The webshop address is not set up for the back-office (STOREFRONT_URL), so the mail would have no link. Nothing was sent: ask whoever runs the server to set it.",
  "kernel.forbidden": "You are not allowed to do that.",
  "kernel.invalid_input": "That request was not valid. Reload the page and try again.",
  "kernel.validation_failed": "Check what you entered (an e-mail address?) and try again.",
};

export const identityErrorMessage = (code: string | undefined) =>
  (code && Object.hasOwn(ERRORS, code) && ERRORS[code]) || "That didn't work. Try again.";
