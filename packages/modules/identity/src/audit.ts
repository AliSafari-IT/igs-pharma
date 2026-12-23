import { z } from "zod";

import { MAIL_TEMPLATES, USER_LOCALES } from "./schema";

/** Audit actions recorded by the identity commands (`<domain>.<noun>.<verb>`). */
export const IDENTITY_AUDIT = {
  roleGranted: "identity.role.granted",
  roleRevoked: "identity.role.revoked",
  userSuspended: "identity.user.suspended",
  userReactivated: "identity.user.reactivated",
  userDeleted: "identity.user.deleted",
  mfaEnrolled: "identity.mfa.enrolled",
  mfaRemoved: "identity.mfa.removed",
  ownerBootstrapped: "identity.owner.bootstrapped",
  // igs-pharma#256: an owner added a staff member on the Staff page
  staffAdded: "identity.staff.added",
  enrolmentReissued: "identity.enrolment.reissued",
  factorsReset: "identity.factors.reset",
  backupCodesRegenerated: "identity.mfa.backup_codes_regenerated",
  mailRequested: "identity.mail.requested",
  profileUpdated: "identity.profile.updated",
  // a customer signed in with @asafarim/app-auth got (created) or confirmed their identity row
  customerLinked: "identity.customer.linked",
  // field intake: staff invited someone to create their webshop account
  fieldIntakeRegistered: "identity.field_intake.registered",
  fieldIntakeResent: "identity.field_intake.resent",
  fieldIntakeCancelled: "identity.field_intake.cancelled",
  fieldIntakeActivated: "identity.field_intake.activated",
  // igs-pharma#279: a staff member opened a customer's page (who looked at whom)
  customerViewed: "identity.customer.viewed",
  // a customer's saved addresses (ids and flags only, never the address)
  addressSaved: "identity.address.saved",
  addressPrimarySet: "identity.address.primary_set",
  addressRemoved: "identity.address.removed",
  // igs-pharma#305: a customer accepted the terms and conditions
  termsAccepted: "identity.terms.accepted",
} as const;

const roleChange = z.object({
  userId: z.uuid(),
  roleKey: z.string(),
  locationId: z.uuid().nullable(),
});
const userChange = z.object({ userId: z.uuid() });
const mfaChange = z.object({ userId: z.uuid(), method: z.enum(["passkey", "totp"]) });
const mailRequest = z.object({
  // absent for an invitation (igs-pharma#211): it goes to an address, not a user
  userId: z.uuid().optional(),
  template: z.enum(MAIL_TEMPLATES),
});
const profileUpdated = z.object({
  userId: z.uuid(),
  nameChanged: z.boolean(),
  localeChanged: z.boolean(),
  // added with the phone number and date of birth; absent on older events
  phoneChanged: z.boolean().optional(),
  birthDateChanged: z.boolean().optional(),
});
const addressSaved = z.object({
  userId: z.uuid(),
  addressId: z.uuid(),
  created: z.boolean(),
  locationChanged: z.boolean(),
});
const addressChanged = z.object({ userId: z.uuid(), addressId: z.uuid() });
const termsAccepted = z.object({
  userId: z.uuid(),
  termsVersion: z.number().int().nullable(),
  locale: z.enum(USER_LOCALES),
  // the customer had an acceptance already: nothing was added
  repeated: z.boolean(),
});
const bootstrapped = z.object({ userId: z.uuid(), roleKey: z.string() });
const customerLinked = z.object({ userId: z.uuid(), created: z.boolean() });
// field intake: identifiers and flags only, never the address or the note (D-028)
const fieldIntakeRegistered = z.object({
  intakeId: z.uuid(),
  outcome: z.enum(["invited", "renewed", "existing"]),
  hasNote: z.boolean(),
});
const fieldIntakeChanged = z.object({ intakeId: z.uuid() });
const fieldIntakeActivated = z.object({ intakeId: z.uuid(), userId: z.uuid() });

/** The signature of `registerAuditAction` from `@igs/module-audit`. */
export type RegisterAuditAction = (action: string, data: z.ZodObject<z.ZodRawShape>) => void;

/**
 * Registers the identity audit actions (identifiers only, D-028). Each composition root calls it
 * once, before `configureKernel`, passing `registerAuditAction` from `@igs/module-audit`:
 *
 *     registerAuditActions(registerAuditAction)
 *
 * The register function is injected so this module (which `@igs/auth` imports) never depends on
 * `@igs/module-audit`.
 */
export function registerAuditActions(register: RegisterAuditAction): void {
  register(IDENTITY_AUDIT.roleGranted, roleChange);
  register(IDENTITY_AUDIT.roleRevoked, roleChange);
  register(IDENTITY_AUDIT.userSuspended, userChange);
  register(IDENTITY_AUDIT.userReactivated, userChange);
  register(IDENTITY_AUDIT.userDeleted, userChange);
  register(IDENTITY_AUDIT.mfaEnrolled, mfaChange);
  register(IDENTITY_AUDIT.mfaRemoved, mfaChange);
  register(IDENTITY_AUDIT.ownerBootstrapped, bootstrapped);
  register(IDENTITY_AUDIT.staffAdded, bootstrapped);
  register(IDENTITY_AUDIT.enrolmentReissued, userChange);
  register(IDENTITY_AUDIT.factorsReset, userChange);
  register(IDENTITY_AUDIT.backupCodesRegenerated, userChange);
  register(IDENTITY_AUDIT.mailRequested, mailRequest);
  register(IDENTITY_AUDIT.profileUpdated, profileUpdated);
  register(IDENTITY_AUDIT.customerLinked, customerLinked);
  register(IDENTITY_AUDIT.fieldIntakeRegistered, fieldIntakeRegistered);
  register(IDENTITY_AUDIT.fieldIntakeResent, fieldIntakeChanged);
  register(IDENTITY_AUDIT.fieldIntakeCancelled, fieldIntakeChanged);
  register(IDENTITY_AUDIT.fieldIntakeActivated, fieldIntakeActivated);
  register(IDENTITY_AUDIT.customerViewed, userChange);
  register(IDENTITY_AUDIT.addressSaved, addressSaved);
  register(IDENTITY_AUDIT.addressPrimarySet, addressChanged);
  register(IDENTITY_AUDIT.addressRemoved, addressChanged);
  register(IDENTITY_AUDIT.termsAccepted, termsAccepted);
}
