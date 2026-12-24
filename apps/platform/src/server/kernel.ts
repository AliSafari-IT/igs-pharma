import { configureAuth } from "@igs/auth";
import { auditEnv, parseEnvFor } from "@igs/config/env";
import {
  configureKernel,
  isDomainError,
  registerEvents,
  registerKernelAuditActions,
} from "@igs/kernel";
import { createAuditPort, registerAuditAction } from "@igs/module-audit";
import { registerAuditActions as registerCatalogAuditActions } from "@igs/module-catalog";
import {
  MailRequested,
  applySecurityEvent,
  ensureRbacCatalogue,
  recordSecurityEvent,
  registerAuditActions as registerIdentityAuditActions,
  requestSignInCode,
} from "@igs/module-identity";
import {
  configureRecallEndGuard,
  registerAuditActions as registerInventoryAuditActions,
} from "@igs/module-inventory";
import {
  TransmissionRequested,
  registerAuditActions as registerInvoicingAuditActions,
} from "@igs/module-invoicing";
import {
  CampaignQueued,
  registerAuditActions as registerMessagingAuditActions,
} from "@igs/module-messaging";
import {
  OrderMailRequested,
  RefundRequested,
  recallEndGuard,
  registerAuditActions as registerOrdersAuditActions,
} from "@igs/module-orders";
import { registerAuditActions as registerPharmacyAuditActions } from "@igs/module-pharmacy";
import { registerAuditActions as registerPricingAuditActions } from "@igs/module-pricing";
import { registerAuditActions as registerPrivacyAuditActions } from "@igs/module-privacy";
import { registerAuditActions as registerPromoAuditActions } from "@igs/module-promo";
import { logger } from "@igs/observability/logger";

/** The actor Better Auth's factor changes are audited as (36b); `system_auth` can do nothing else. */
const AUTH_HOOK_ACTOR = { type: "system", id: "better-auth", roles: ["system_auth"] } as const;

let configured = false;

/**
 * Composition root of the kernel for this app (T-006b). Call it at the top of every Server Action /
 * route handler that runs a `command()` or `query()` (`await ensureKernelConfigured()`); it is
 * memoised and cheap after the first call.
 *
 * - `AUDIT_HMAC_KEY` (`auditEnv`) is required HERE, not at boot: a missing key makes the first
 *   command fail closed (a readable error) and does not affect `/api/health`.
 * - Audit action registrations: every module that audits exports `registerAuditActions()`; call
 *   them here BEFORE `configureKernel` (an unregistered action is rejected, fail closed).
 * - The RBAC catalogue (T-016) is loaded from the database on first use and checked against the
 *   code; until it is, `hasPermission` throws (fail closed). A drifted database fails the call
 *   with `rbac.catalogue_drift` and is retried on the next one; `/api/health` is unaffected.
 * - 36b: `configureAuth` routes Better Auth's factor changes to `applySecurityEvent`: a removal
 *   and its audit entry commit together, an enrolment without its entry is undone (#90). `getAuth()` refuses to start without it, so anything that resolves
 *   the actor (`resolveActor`) or serves `/api/auth/*` calls `ensureAuthConfigured()` first.
 * - The edge adapter passes the caller's `origin` ({ ip, userAgent }) as a command call option;
 *   the audit port hashes it with the key. Handlers never see it.
 */
export async function ensureKernelConfigured(): Promise<void> {
  ensureAuthConfigured();
  await ensureRbacCatalogue();
}

/**
 * The synchronous part (no database work): audit registrations, `configureKernel`, `configureAuth`.
 * Enough for `resolveActor` and `/api/auth/*`, so a signed-out page needs no database round trip.
 */
export function ensureAuthConfigured(): void {
  if (configured) return;
  const env = parseEnvFor(auditEnv);
  // igs-pharma#210: a person refused by any command or query leaves a `kernel.access.denied` entry
  registerKernelAuditActions(registerAuditAction);
  registerIdentityAuditActions(registerAuditAction);
  registerCatalogAuditActions(registerAuditAction);
  registerInventoryAuditActions(registerAuditAction);
  registerOrdersAuditActions(registerAuditAction);
  registerInvoicingAuditActions(registerAuditAction);
  registerPharmacyAuditActions(registerAuditAction);
  registerPromoAuditActions(registerAuditAction);
  registerPricingAuditActions(registerAuditAction);
  registerPrivacyAuditActions(registerAuditAction);
  registerMessagingAuditActions(registerAuditAction);
  configureKernel({ audit: createAuditPort({ hmacKey: env.AUDIT_HMAC_KEY }) });
  // a refund request (igs-pharma#156) leaves through the outbox; the worker asks Mollie (D-019)
  registerEvents(RefundRequested);
  // a company's invoice (igs-pharma#311) leaves through the outbox; the worker sends it over Peppol
  registerEvents(TransmissionRequested);
  // customer mails about an order (igs-pharma#157): the worker sends them
  registerEvents(OrderMailRequested);
  // a field-intake invitation is a mail: it is queued through the outbox, and fails with
  // `kernel.event_not_registered` if this app does not know the event
  registerEvents(MailRequested);
  // the e-mail centre (igs-pharma#298): a send made now is started by the worker
  registerEvents(CampaignQueued);
  // a recall ends only once its affected orders are closed and told (igs-pharma#189)
  configureRecallEndGuard(recallEndGuard);
  configureAuth({
    onSecurityEvent: async (event) => {
      try {
        await ensureRbacCatalogue();
        // a removal happens HERE, with its audit entry; a failed enrolment audit makes @igs/auth
        // delete the new factor again (#90 C5)
        await applySecurityEvent(event, AUTH_HOOK_ACTOR);
      } catch (error) {
        // a refusal (e.g. the last passkey) is an answer, not a failure
        if (isDomainError(error)) throw error;
        logger.error(
          {
            event: "auth.security_event_audit_failed",
            type: event.type,
            userId: event.userId,
            err: error,
          },
          "auth.security_event_audit_failed",
        );
        throw error;
      }
    },
    // STAFF_AUTH_MODE=app-auth (#254): the enrolment code for staff without a passkey leaves through
    // the outbox like every other mail (D-019); app-auth counts it as sent once it is queued
    requestStaffEnrolmentCode: async (mail) => {
      await ensureRbacCatalogue();
      await requestSignInCode(
        { toEmail: mail.to, locale: "en", kind: "staff_enrol", code: mail.code },
        AUTH_HOOK_ACTOR,
      );
    },
    // STAFF_AUTH_MODE=app-auth: every passkey added or removed is audited, awaited; app-auth removes
    // an added passkey again, or does not remove one, when this throws (#90 C5)
    onStaffPasskeyEvent: async (event) => {
      try {
        await ensureRbacCatalogue();
        await recordSecurityEvent(event, AUTH_HOOK_ACTOR);
      } catch (error) {
        logger.error(
          {
            event: "auth.security_event_audit_failed",
            type: event.type,
            userId: event.userId,
            err: error,
          },
          "auth.security_event_audit_failed",
        );
        throw error;
      }
    },
  });
  configured = true;
}
