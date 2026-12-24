/**
 * The audit trail page (igs-pharma#220), kept free of React and Next so it is unit-tested: the URL's
 * filters, Brussels days to instants, and how an actor reads.
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const offsetFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  timeZoneName: "longOffset",
});

/** Brussels' offset from UTC at `instant`, in ms ("GMT+02:00" → 7 200 000). */
function brusselsOffsetMs(instant: number): number {
  const name = offsetFormat.formatToParts(instant).find((p) => p.type === "timeZoneName")?.value;
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name ?? "");
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3])) * 60_000;
}

/**
 * The instant Brussels' day `YYYY-MM-DD` starts, or `null` for anything that is not a real day.
 * Daylight saving changes at 02:00 or 03:00, so midnight always exists exactly once.
 */
export function brusselsDayStart(day: string): Date | null {
  const match = DAY.exec(day);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utc = Date.UTC(y, m - 1, d);
  const check = new Date(utc);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return new Date(utc - brusselsOffsetMs(utc - brusselsOffsetMs(utc)));
}

/** `YYYY-MM-DD` of `instant` in Brussels. */
export function brusselsDay(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(instant);
}

/** The day `days` after `day` (`YYYY-MM-DD`, calendar arithmetic). */
export function addDays(day: string, days: number): string {
  const start = Date.UTC(
    Number(day.slice(0, 4)),
    Number(day.slice(5, 7)) - 1,
    Number(day.slice(8, 10)),
  );
  return new Date(start + days * 86_400_000).toISOString().slice(0, 10);
}

/** How many days the page shows when no dates are given. */
export const DEFAULT_WINDOW_DAYS = 30;

export interface AuditFilters {
  readonly fromDay: string;
  /** Inclusive: the page searches up to the END of this day. */
  readonly toDay: string;
  readonly action?: string;
  readonly actorId?: string;
  readonly entityId?: string;
  readonly refused: boolean;
  readonly page: number;
}

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

/** The filters in the URL; bad or missing dates fall back to the last 30 days ending today. */
export function filtersOf(
  params: Readonly<Record<string, string | string[] | undefined>>,
  now: Date,
): AuditFilters {
  const today = brusselsDay(now);
  const toDay = first(params["to"]);
  const fromDay = first(params["from"]);
  const to = toDay && brusselsDayStart(toDay) ? toDay : today;
  const from =
    fromDay && brusselsDayStart(fromDay) && fromDay <= to
      ? fromDay
      : addDays(to, -(DEFAULT_WINDOW_DAYS - 1));
  const page = Number.parseInt(first(params["page"]) ?? "1", 10);
  const action = first(params["action"]);
  const actorId = first(params["actor"]);
  const entityId = first(params["entity"]);
  return {
    fromDay: from,
    toDay: to,
    ...(action ? { action } : {}),
    ...(actorId ? { actorId } : {}),
    ...(entityId ? { entityId } : {}),
    refused: first(params["refused"]) === "1",
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

/** The URL of these filters on another page. */
export function auditHref(filters: AuditFilters, page: number): string {
  const params = new URLSearchParams({ from: filters.fromDay, to: filters.toDay });
  if (filters.refused) params.set("refused", "1");
  else if (filters.action) params.set("action", filters.action);
  if (filters.actorId) params.set("actor", filters.actorId);
  if (filters.entityId) params.set("entity", filters.entityId);
  if (page > 1) params.set("page", String(page));
  return `/audit?${params}`;
}

/** Who did it, as the table shows them: a staff member's name, else the kind and the id. */
export function actorLabel(
  actorType: string,
  actorId: string,
  staffNames: ReadonlyMap<string, string>,
): string {
  const name = staffNames.get(actorId);
  if (name) return name;
  switch (actorType) {
    case "user":
      // a customer, or a staff account that has since been deleted
      return `Account ${actorId.slice(0, 8)}…`;
    case "anonymous":
      return "Anonymous visitor";
    case "system":
      return `System (${actorId})`;
    case "webhook":
      return `Webhook (${actorId})`;
    default:
      return `${actorType} ${actorId}`;
  }
}

/** A data value as text (ids, codes, numbers, flags). */
export const dataValue = (value: string | number | boolean | null): string =>
  value === null ? "none" : String(value);

// ── reading an entry (the timeline) ───────────────────────────────────────────────────────────────

/** The part of the business an action belongs to: its first segment, named for people. */
export const AUDIT_DOMAINS = {
  orders: "Orders",
  inventory: "Stock",
  catalog: "Catalogue",
  pricing: "Prices",
  invoicing: "Invoices",
  identity: "Staff & access",
  privacy: "Privacy",
  pharmacy: "Pharmacy",
  promo: "Promo",
  kernel: "Access control",
} as const;

/** The quick views above the trail: one click instead of typing a prefix. */
export const AUDIT_LENSES: readonly { readonly label: string; readonly action?: string }[] = [
  { label: "Everything" },
  { label: "Orders", action: "orders." },
  { label: "Stock", action: "inventory." },
  { label: "Catalogue", action: "catalog." },
  { label: "Prices", action: "pricing." },
  { label: "Invoices", action: "invoicing." },
  { label: "Staff & access", action: "identity." },
  { label: "Privacy", action: "privacy." },
  { label: "Pharmacy", action: "pharmacy." },
];

/** A refused call (`DENIED_ACTION` of `@igs/module-audit`; spelled out so this file stays free of the DB). */
export const REFUSED_ACTION = "kernel.access.denied";

/** Wordings the generic rule ("noun verb") would get wrong or leave cryptic. */
const ACTION_LABELS: Readonly<Record<string, string>> = {
  [REFUSED_ACTION]: "Refused",
  "catalog.product.cnk_changed": "Product CNK changed",
  "catalog.product.categories_set": "Product categories set",
  "catalog.product.regulated_changed": "Regulated product fields changed",
  "catalog.sam_import.completed": "SAM import completed",
  "catalog.product_import.started": "Product file previewed",
  "catalog.product_import.applied": "Product file imported",
  "catalog.product_import.discarded": "Product file discarded",
  "identity.factors.reset": "Sign-in factors reset",
  "identity.mail.requested": "Sign-in mail sent",
  "identity.mfa.backup_codes_regenerated": "Backup codes regenerated",
  "identity.mfa.enrolled": "Two-step sign-in set up",
  "identity.mfa.removed": "Two-step sign-in removed",
  "identity.owner.bootstrapped": "First owner created",
  "identity.customer.linked": "Customer account linked",
  "identity.field_intake.registered": "Customer invited",
  "identity.field_intake.resent": "Customer invitation sent again",
  "identity.field_intake.cancelled": "Customer invitation cancelled",
  "identity.field_intake.activated": "Invited customer signed up",
  "identity.customer.viewed": "Customer record opened",
  "identity.address.saved": "Customer saved an address",
  "identity.address.primary_set": "Customer changed their primary address",
  "identity.address.removed": "Customer removed an address",
  "inventory.settings.expiry_buffer_set": "Expiry buffer set",
  "inventory.stock.import_prepared": "Stock import prepared",
  "invoicing.transmission.updated": "Peppol status changed",
  "invoicing.transmission.retried": "Document sent through Peppol again",
  "orders.delivery_settings.set": "Delivery settings changed",
  "orders.order.re_reserved": "Order stock re-reserved",
  "orders.recall.notices_requested": "Recall notices sent",
  "pharmacy.details.set": "Pharmacy details changed",
  "pharmacy.legal.draft_saved": "Legal text draft saved",
  "pharmacy.legal.published": "Legal text published",
  "pharmacy.legal.draft_deleted": "Legal text draft deleted",
  "privacy.dsr.created": "Data request opened",
  "privacy.dsr.extended": "Data request deadline extended",
  "privacy.dsr.extension_notice_recorded": "Data request extension notice recorded",
  "privacy.dsr.transitioned": "Data request status changed",
  "privacy.retention.purged": "Old data purged (retention)",
  "privacy.breach.created": "Data breach logged",
  "privacy.breach.updated": "Data breach facts updated",
  "privacy.breach.assessed": "Data breach risk assessed",
  "privacy.breach.authority_notified": "Data breach notified to the authority",
  "privacy.breach.subjects_notified": "Data breach: people concerned recorded",
  "privacy.breach.transitioned": "Data breach status changed",
  "privacy.register.activity_created": "Processing activity added",
  "privacy.register.activity_updated": "Processing activity changed",
  "privacy.register.activity_archived": "Processing activity archived",
};

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What happened, in words: a known wording, else "<noun> <verb>" from `<domain>.<noun>.<verb>`
 * (`orders.order.placed` → "Order placed"). Never empty; an odd code is shown as it is.
 */
export function actionLabel(action: string): string {
  const known = ACTION_LABELS[action];
  if (known) return known;
  const parts = action.split(".");
  if (parts.length !== 3) return action;
  return sentence(`${parts[1]} ${parts[2]}`.replaceAll("_", " "));
}

/** The part of the business, for the small label beside each entry. */
export function actionDomain(action: string): string {
  const domain = action.split(".")[0] ?? "";
  return (AUDIT_DOMAINS as Record<string, string>)[domain] ?? domain;
}

/**
 * How much an entry should stand out: a refusal, a change to who may do what or to what may be sold,
 * and anything that removes or stops, are worth a second look. Everything else is routine.
 */
export type AuditTone = "refused" | "sensitive" | "routine";

/**
 * Actions no code records any more, whose old entries stay in the trail (append-only) and keep their
 * wording and weight. Only these may appear in the hand-written lists without being registered.
 */
export const RETIRED_ACTIONS: readonly string[] = [
  // early access was removed in igs-pharma#281
  "identity.early_access.revoked",
];

const SENSITIVE = new Set([
  "identity.role.granted",
  "identity.role.revoked",
  "identity.staff.added",
  "identity.factors.reset",
  "identity.mfa.removed",
  "identity.user.deleted",
  "identity.user.suspended",
  "identity.user.reactivated",
  "identity.owner.bootstrapped",
  // retired (see RETIRED_ACTIONS): old revocations keep their weight in the trail
  "identity.early_access.revoked",
  "catalog.product.regulated_changed",
  "catalog.product.cnk_changed",
  "catalog.product.sale_stopped",
  "catalog.category.deleted",
  "inventory.lot.quarantined",
  "inventory.recall.started",
  "inventory.recall.disposed",
  "inventory.stock.adjusted",
  "inventory.reconciliation.applied",
  "orders.order.cancelled",
  "orders.refund.requested",
  "invoicing.invoice.issued",
  "invoicing.credit_note.issued",
  "invoicing.transmission.retried",
  "pricing.price.set",
  "privacy.retention.purged",
  "privacy.dsr.transitioned",
  "privacy.breach.created",
  "privacy.breach.authority_notified",
  "privacy.breach.transitioned",
]);

export function actionTone(action: string): AuditTone {
  if (action === REFUSED_ACTION) return "refused";
  return SENSITIVE.has(action) ? "sensitive" : "routine";
}

/** What a kind of entity is called. */
const ENTITY_LABELS: Readonly<Record<string, string>> = {
  dsr_request: "Data request",
  breach: "Data breach",
  processing_activity: "Processing activity",
  // early access was removed; its old entries stay in the trail
  early_access_request: "Early-access request",
  field_intake: "Customer invitations",
  stock_reconciliation: "Stock count",
  consent_event: "Consent",
  sam_import: "SAM import",
  product_import: "Product file import",
  promo_media: "Promo video",
  pharmacy_details: "Pharmacy details",
  delivery_settings: "Delivery settings",
  inventory_settings: "Stock settings",
  retention_purge: "Retention purge",
  user: "Account",
};

export function entityLabel(entityType: string): string {
  return ENTITY_LABELS[entityType] ?? sentence(entityType.replaceAll("_", " "));
}

/** The back-office page of an entity, where there is one: from the trail straight to the record. */
export function entityHref(entityType: string | null, entityId: string | null): string | null {
  if (!entityType || !entityId) return null;
  const id = encodeURIComponent(entityId);
  switch (entityType) {
    case "product":
      return `/products/${id}`;
    case "order":
      return `/orders/${id}`;
    case "category":
      return `/categories/${id}`;
    case "dsr_request":
      return `/privacy/requests/${id}`;
    case "breach":
      return `/privacy/breaches/${id}`;
    case "processing_activity":
      return `/privacy/register/${id}`;
    case "stock_reconciliation":
      return `/stock/counts/${id}`;
    case "product_import":
      return `/products/import/${id}`;
    case "field_intake":
      return "/customer-invitations";
    case "pharmacy_details":
      return "/settings/pharmacy";
    case "delivery_settings":
      return "/settings/delivery";
    case "promo":
    case "promo_media":
      return "/settings/promo";
    default:
      return null;
  }
}

/** A data key for people: `productId` → "Product id", `from_cnk` → "From cnk". */
export function dataKeyLabel(key: string): string {
  return sentence(
    key
      .replaceAll("_", " ")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .toLowerCase(),
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Whether a value is an id worth following ("everything about this"). */
export const isId = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

/** An id short enough for a summary line: its first 8 characters. */
export const shortId = (id: string): string => (id.length > 12 ? `${id.slice(0, 8)}…` : id);

/** `HH:mm:ss` in Brussels. */
export function brusselsTime(instant: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(instant);
}

/** A day's heading: "Today", "Yesterday", else "Thursday 10 December 2026". */
export function dayHeading(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  const start = brusselsDayStart(day);
  if (!start) return day;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(start);
}

/** Entries grouped by their Brussels day, keeping their order (newest first). */
export function groupByDay<T extends { readonly at: Date }>(
  items: readonly T[],
): { readonly day: string; readonly items: readonly T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = brusselsDay(item.at);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

/** The trail with some filters changed (and back to the first page): the page's every link. */
export function auditHrefWith(
  filters: AuditFilters,
  change: {
    readonly fromDay?: string;
    readonly toDay?: string;
    readonly action?: string | null;
    readonly actorId?: string | null;
    readonly entityId?: string | null;
    readonly refused?: boolean;
  },
): string {
  const pick = <K extends "action" | "actorId" | "entityId">(key: K) =>
    change[key] === undefined ? filters[key] : (change[key] ?? undefined);
  const action = pick("action");
  const actorId = pick("actorId");
  const entityId = pick("entityId");
  // choosing an action leaves "refused only", which would hide it
  const refused = change.refused ?? (change.action ? false : filters.refused);
  return auditHref(
    {
      fromDay: change.fromDay ?? filters.fromDay,
      toDay: change.toDay ?? filters.toDay,
      ...(action ? { action } : {}),
      ...(actorId ? { actorId } : {}),
      ...(entityId ? { entityId } : {}),
      refused,
      page: 1,
    },
    1,
  );
}

/** The date ranges one click away, ending today. */
export const AUDIT_RANGES: readonly { readonly label: string; readonly days: number }[] = [
  { label: "Today", days: 1 },
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "Year", days: 366 },
];

/** The actions with their own wording (a test checks each one is real). */
export const knownActionLabels = (): string[] => Object.keys(ACTION_LABELS);
/** The actions marked worth a second look (a test checks each one is real). */
export const sensitiveActions = (): string[] => [...SENSITIVE];
