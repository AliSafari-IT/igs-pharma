import type { ResolvedActor } from "@igs/auth";
import { deployStageEnv, envPresence, parseEnvFor } from "@igs/config";
import { listStaff } from "@igs/module-identity";
import { getDeliverySettings } from "@igs/module-orders";
import { getPharmacyDetails, listLegalDocuments } from "@igs/module-pharmacy";
import { getPromoAdmin } from "@igs/module-promo";
import { logger } from "@igs/observability/logger";
import { PERMISSIONS, type Permission, hasPermission } from "@igs/rbac";

import { settle } from "../lib/dashboard";
import {
  type SettingsCard,
  accountCard,
  auditCard,
  deliveryCard,
  launchCard,
  legalCard,
  pharmacyCard,
  promoCard,
  serverCard,
  staffCard,
} from "../lib/settings-hub";
import { loadLaunchChecklist } from "./launch";

/** Who may open the settings overview: anyone who may change at least one setting on it. */
export const SETTINGS_OVERVIEW_PERMISSIONS: readonly Permission[] = [
  PERMISSIONS.storefront.pharmacyDetailsManage,
  PERMISSIONS.storefront.promoManage,
  PERMISSIONS.orders.deliverySettingsManage,
  PERMISSIONS.staff.manage,
  PERMISSIONS.audit.eventsRead,
];

export interface SettingsOverview {
  readonly cards: readonly SettingsCard[];
  /** The owner sees every server setting's name and whether it is set (never a value). */
  readonly serverSettings?: ReturnType<typeof envPresence>;
  /** Whether this member may open the audit trail (the cards' "History" links). */
  readonly canReadAudit: boolean;
}

const failed = (source: string) => (error: unknown) =>
  logger.error(
    { event: "platform.settings_overview_failed", source, err: error },
    "settings overview source failed",
  );

/**
 * The settings overview: a card for every setting this member may change, read in parallel. A card
 * shows only when the member holds its permission; each read is checked again by its own query
 * (D-005). A failing source becomes that card's error state, never a broken page.
 */
export async function loadSettingsOverview(
  actor: ResolvedActor,
  now: Date = new Date(),
): Promise<SettingsOverview> {
  const can = (permission: Permission) => hasPermission(actor.roles, permission);
  const canReadAudit = can(PERMISSIONS.audit.eventsRead);

  const [pharmacy, legal, delivery, promo, launch, staff] = await Promise.all([
    can(PERMISSIONS.storefront.pharmacyDetailsManage)
      ? settle(() => getPharmacyDetails({}, actor), failed("pharmacy_details"))
      : undefined,
    can(PERMISSIONS.storefront.pharmacyDetailsManage)
      ? settle(() => listLegalDocuments({}, actor), failed("legal_texts"))
      : undefined,
    can(PERMISSIONS.orders.deliverySettingsManage)
      ? settle(() => getDeliverySettings({}, actor), failed("delivery_settings"))
      : undefined,
    can(PERMISSIONS.storefront.promoManage)
      ? settle(() => getPromoAdmin({}, actor), failed("promo"))
      : undefined,
    loadLaunchChecklist(actor),
    can(PERMISSIONS.staff.manage) ? settle(() => listStaff({}, actor), failed("staff")) : undefined,
  ]);

  const cards: SettingsCard[] = [];
  if (pharmacy) cards.push(pharmacyCard(pharmacy));
  if (legal) cards.push(legalCard(legal));
  if (delivery) cards.push(deliveryCard(delivery));
  if (promo) cards.push(promoCard(promo, now));
  if (launch) cards.push(launchCard(launch));
  if (staff) cards.push(staffCard(staff));
  if (canReadAudit) cards.push(auditCard);
  cards.push(accountCard);

  // the owner only: which server settings this process holds (names, never values)
  let serverSettings: SettingsOverview["serverSettings"];
  if (canReadAudit) {
    serverSettings = envPresence();
    let stage: "staging" | "production" | undefined;
    try {
      stage = parseEnvFor(deployStageEnv).DEPLOY_STAGE;
    } catch {
      stage = undefined;
    }
    cards.push(serverCard(serverSettings, stage));
  }

  return { cards, canReadAudit, ...(serverSettings ? { serverSettings } : {}) };
}
