/**
 * The settings overview (`/settings`): one page that lists every setting the back-office has, what
 * each is set to now, and which need someone's attention. The pure parts live here, without React,
 * Next or a database, so they are unit-tested.
 *
 * Every setting stays owned by its module (D-001) and is changed on its own page, through its own
 * command, permission check, fresh passkey check and audit event. This page only reads them: it is
 * a map, not a second way to change anything.
 */
import type { EnvPresence, LaunchReadiness } from "@igs/config";
import type { StaffMember } from "@igs/module-identity";
import type { DeliverySettings } from "@igs/module-orders";
import type { LegalDocumentHistory, PharmacyDetails } from "@igs/module-pharmacy";
import type { PromoAdminView } from "@igs/module-promo";

import type { TileResult } from "./dashboard";

/**
 * How a card reads at a glance. `attention` and `error` count as needing someone; `off` is a
 * deliberate state (a promo switched off), not a problem.
 */
export type SettingsTone = "ok" | "attention" | "off" | "error";

export interface SettingsStatus {
  readonly tone: SettingsTone;
  /** Short words; the tone never speaks by colour alone. */
  readonly label: string;
}

export interface SettingsFact {
  readonly label: string;
  readonly value: string;
}

export type SettingsGroupId = "shop" | "people" | "server";

export const SETTINGS_GROUPS: readonly { readonly id: SettingsGroupId; readonly label: string }[] =
  [
    { id: "shop", label: "Shop" },
    { id: "people", label: "People and access" },
    { id: "server", label: "Server" },
  ];

export type SettingsCardId =
  | "pharmacy"
  | "legal"
  | "delivery"
  | "promo"
  | "launch"
  | "staff"
  | "account"
  | "audit"
  | "server";

export interface SettingsCard {
  readonly id: SettingsCardId;
  readonly group: SettingsGroupId;
  readonly title: string;
  readonly description: string;
  /** The page where it is changed; absent for what only the server's settings change. */
  readonly href?: string;
  readonly linkLabel?: string;
  /** Words people search with that the title and description don't contain. */
  readonly keywords: readonly string[];
  readonly status?: SettingsStatus;
  /** What it is set to now, in a few lines. */
  readonly facts: readonly SettingsFact[];
  readonly updatedAt?: Date | null;
  /** The audit action (or `prefix.`) whose events are this setting's history. */
  readonly historyAction?: string;
}

const LOAD_FAILED: SettingsStatus = { tone: "error", label: "Could not be loaded" };

const euro = (cents: number): string => `€ ${(cents / 100).toFixed(2)}`;

/** Pharmacy details (igs-pharma#259): the legally required identity the shop shows. */
export function pharmacyCard(result: TileResult<PharmacyDetails>): SettingsCard {
  const base = {
    id: "pharmacy",
    group: "shop",
    title: "Pharmacy details",
    description: "Who runs the shop, where it is and when it is open. Shown on every page.",
    href: "/settings/pharmacy",
    linkLabel: "Edit pharmacy details",
    keywords: [
      "address",
      "opening hours",
      "phone",
      "email",
      "vat",
      "titular",
      "pharmacist",
      "authorisation",
      "legal name",
      "company",
      "footer",
    ],
    historyAction: "pharmacy.details.",
  } as const;
  if (result.state === "error") return { ...base, status: LOAD_FAILED, facts: [] };
  const { identity, isDefault, updatedAt } = result.data;
  const status: SettingsStatus = isDefault
    ? { tone: "attention", label: "Not filled in" }
    : identity.isPlaceholder
      ? { tone: "attention", label: "Draft, not confirmed" }
      : { tone: "ok", label: "Confirmed" };
  return {
    ...base,
    status,
    updatedAt,
    facts: [
      { label: "Name", value: identity.name },
      { label: "Pharmacist-titular", value: identity.pharmacistTitular },
      { label: "City", value: identity.address.city },
      { label: "Opening hours", value: identity.openingWeek ? "Entered" : "Not entered yet" },
    ],
  };
}

/** Delivery (igs-pharma#202): the home-delivery price and the free-delivery threshold. */
export function deliveryCard(result: TileResult<DeliverySettings>): SettingsCard {
  const base = {
    id: "delivery",
    group: "shop",
    title: "Delivery",
    description: "What home delivery costs and from which order value it is free.",
    href: "/settings/delivery",
    linkLabel: "Edit delivery",
    keywords: ["shipping", "sendcloud", "price", "free delivery", "threshold", "postage", "parcel"],
    historyAction: "orders.delivery_settings.",
  } as const;
  if (result.state === "error") return { ...base, status: LOAD_FAILED, facts: [] };
  const settings = result.data;
  return {
    ...base,
    status: settings.isDefault
      ? { tone: "attention", label: "Default amounts" }
      : { tone: "ok", label: "Set" },
    updatedAt: settings.updatedAt,
    facts: [
      {
        label: "Home delivery",
        value: settings.priceCents === 0 ? "Free" : euro(settings.priceCents),
      },
      {
        label: "Free from",
        value: settings.freeFromCents === null ? "Never free" : euro(settings.freeFromCents),
      },
      { label: "Pickup at the pharmacy", value: "Always free" },
    ],
  };
}

/** Whether the promo shows right now, from its switch and its schedule. */
export function promoStatus(
  view: Pick<PromoAdminView, "enabled" | "startsAt" | "endsAt">,
  now: Date,
): SettingsStatus {
  if (!view.enabled) return { tone: "off", label: "Switched off" };
  if (view.endsAt && view.endsAt <= now) return { tone: "off", label: "Ended" };
  if (view.startsAt && view.startsAt > now) return { tone: "ok", label: "Scheduled" };
  return { tone: "ok", label: "Showing" };
}

/** The legal texts: terms, privacy and cookies, each versioned. */
export function legalCard(result: TileResult<readonly LegalDocumentHistory[]>): SettingsCard {
  const base = {
    id: "legal",
    group: "shop",
    title: "Legal texts",
    description: "The terms and conditions, privacy policy and cookie policy, versioned.",
    href: "/settings/legal",
    linkLabel: "Edit legal texts",
    keywords: [
      "terms",
      "conditions",
      "privacy",
      "gdpr",
      "cookies",
      "withdrawal",
      "returns",
      "legal",
    ],
    historyAction: "pharmacy.legal.",
  } as const;
  if (result.state === "error") return { ...base, status: LOAD_FAILED, facts: [] };
  const documents = result.data;
  const unpublished = documents.filter((d) => !d.published).length;
  const drafts = documents.filter((d) => d.draft).length;
  const status: SettingsStatus =
    unpublished > 0
      ? { tone: "attention", label: `${unpublished} not published yet` }
      : drafts > 0
        ? { tone: "ok", label: `Published; ${drafts} draft${drafts === 1 ? "" : "s"} open` }
        : { tone: "ok", label: "Published" };
  const latest = documents
    .flatMap((d) => d.versions.map((v) => v.updatedAt))
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const name = { terms: "Terms", privacy: "Privacy", cookies: "Cookies" } as const;
  return {
    ...base,
    status,
    updatedAt: latest ?? null,
    facts: documents.map((d) => ({
      label: name[d.document],
      value: d.published ? `Version ${d.published.version}` : "Built-in draft",
    })),
  };
}

/** The "What's new" video (igs-pharma#268). */
export function promoCard(result: TileResult<PromoAdminView>, now: Date): SettingsCard {
  const base = {
    id: "promo",
    group: "shop",
    title: "What's new video",
    description: "The short video webshop visitors see once per version, in their own language.",
    href: "/settings/promo",
    linkLabel: "Edit the video",
    keywords: ["promo", "announcement", "popup", "clip", "marketing", "banner", "version"],
    historyAction: "promo.",
  } as const;
  if (result.state === "error") return { ...base, status: LOAD_FAILED, facts: [] };
  const view = result.data;
  const texts = Object.values(view.texts);
  const translated = texts.filter((t) => t.title.trim() !== "").length;
  return {
    ...base,
    status: promoStatus(view, now),
    updatedAt: view.updatedAt,
    facts: [
      { label: "Version", value: String(view.contentVersion) },
      { label: "Languages with a title", value: `${translated} of ${texts.length}` },
      { label: "Video", value: view.defaultMediaId ? "Uploaded" : "None yet" },
    ],
  };
}

/** The launch checklist (igs-pharma#238). */
export function launchCard(readiness: LaunchReadiness): SettingsCard {
  const done = readiness.checks.filter((c) => c.status === "ok" || c.status === "not_needed");
  const missing = readiness.missing.length;
  return {
    id: "launch",
    group: "shop",
    title: "Launch checklist",
    description: "What still has to be answered or set up before the webshop opens.",
    href: "/settings/launch",
    linkLabel: "Open the checklist",
    keywords: ["opening", "go live", "coming soon", "readiness", "famhp", "mollie", "payments"],
    status: readiness.ready
      ? { tone: "ok", label: "Nothing blocks opening" }
      : {
          tone: "attention",
          label: `${missing} ${missing === 1 ? "item blocks" : "items block"} opening`,
        },
    facts: [
      { label: "In place", value: `${done.length} of ${readiness.checks.length}` },
      ...readiness.missing.slice(0, 3).map((c) => ({ label: "Missing", value: c.title })),
    ],
  };
}

/** Whether a staff member can sign in with a second step (a passkey or an authenticator app). */
const hasSecondStep = (member: StaffMember): boolean => member.passkeys > 0 || member.totp;

/** Staff (igs-pharma#90): who works in the back-office, and who still lacks a second sign-in step. */
export function staffCard(result: TileResult<readonly StaffMember[]>): SettingsCard {
  const base = {
    id: "staff",
    group: "people",
    title: "Staff",
    description: "Who can sign in to the back-office, their roles, and their sign-in steps.",
    href: "/staff",
    linkLabel: "Manage staff",
    keywords: ["users", "roles", "invite", "suspend", "passkey", "2fa", "two-step", "team"],
  } as const;
  if (result.state === "error") return { ...base, status: LOAD_FAILED, facts: [] };
  const active = result.data.filter((m) => m.status === "active");
  const without = active.filter((m) => !hasSecondStep(m)).length;
  return {
    ...base,
    status:
      without === 0
        ? { tone: "ok", label: "Everyone has a second step" }
        : {
            tone: "attention",
            label: `${without} without a second step`,
          },
    facts: [
      { label: "Active", value: String(active.length) },
      { label: "Suspended", value: String(result.data.length - active.length) },
    ],
  };
}

export const accountCard: SettingsCard = {
  id: "account",
  group: "people",
  title: "Your account",
  description: "Your own sign-in: passkeys and the authenticator app.",
  href: "/account",
  linkLabel: "Open your account",
  keywords: ["passkey", "password", "2fa", "two-step", "totp", "authenticator", "profile", "me"],
  facts: [],
};

export const auditCard: SettingsCard = {
  id: "audit",
  group: "people",
  title: "Audit trail",
  description: "Who changed what and when, refused attempts included.",
  href: "/audit",
  linkLabel: "Open the audit trail",
  keywords: ["history", "log", "changes", "who", "activity", "security"],
  facts: [],
};

/** The server settings the summary names, with what "set" means to a reader. */
const SERVER_SUMMARY: readonly { readonly label: string; readonly names: readonly string[] }[] = [
  { label: "Outgoing mail", names: ["SMTP_URL", "MAIL_FROM"] },
  {
    label: "Sendcloud labels",
    names: ["SENDCLOUD_PUBLIC_KEY", "SENDCLOUD_SECRET_KEY", "SENDCLOUD_SHIPPING_METHOD_ID"],
  },
  { label: "Error reporting", names: ["SENTRY_DSN"] },
  { label: "Tracing", names: ["OTEL_EXPORTER_OTLP_ENDPOINT"] },
  { label: "Webshop address", names: ["STOREFRONT_URL"] },
];

/**
 * This back-office's own server settings (never values): what is set up, and what is not. The
 * storefront and the worker run with their own settings and check them themselves.
 */
export function serverCard(
  presence: readonly EnvPresence[],
  stage: "staging" | "production" | undefined,
): SettingsCard {
  const set = new Set(presence.filter((p) => p.set).map((p) => p.name as string));
  return {
    id: "server",
    group: "server",
    title: "This back-office's server",
    description:
      "Settings held on the server, not in the database. They change with a new release or on the server; this page never shows their values.",
    keywords: ["environment", "env", "config", "smtp", "mail", "sentry", "secrets", "keys"],
    facts: [
      {
        label: "Environment",
        value: stage === "staging" ? "Staging" : stage === "production" ? "Production" : "Not set",
      },
      ...SERVER_SUMMARY.map(({ label, names }) => {
        const count = names.filter((n) => set.has(n)).length;
        return {
          label,
          value: count === names.length ? "Set up" : count === 0 ? "Not set up" : "Incomplete",
        };
      }),
      {
        label: "Server settings set",
        value: `${set.size} of ${presence.length}`,
      },
    ],
  };
}

/** Lower case, accents dropped: "Pharmacïst" finds "pharmacist". */
const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Whether a card matches a search: every word of the query appears somewhere in its title,
 * description, keywords, status or what it is set to. An empty query matches everything.
 */
export function matchesSearch(card: SettingsCard, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(
    [
      card.title,
      card.description,
      ...card.keywords,
      card.status?.label ?? "",
      ...card.facts.flatMap((f) => [f.label, f.value]),
    ].join(" "),
  );
  return words.every((word) => haystack.includes(word));
}

/** The cards someone should act on, in page order. */
export const needingAttention = (cards: readonly SettingsCard[]): SettingsCard[] =>
  cards.filter((c) => c.status?.tone === "attention" || c.status?.tone === "error");
