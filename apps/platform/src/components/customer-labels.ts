import type { CustomerStatus } from "@igs/module-identity";

/**
 * The back-office Customers pages (igs-pharma#279): wording, the list's query string and the
 * webshop sign-in link. Plain functions, so they are unit-tested without a page.
 */

/** Mirrors `CUSTOMER_STATUSES` in `@igs/module-identity` (a client file can't import the module). */
export const CUSTOMER_STATUS_VALUES = [
  "active",
  "suspended",
] as const satisfies readonly CustomerStatus[];

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  active: "Active",
  suspended: "Suspended",
};

export const CUSTOMER_STATUS_BADGE: Record<CustomerStatus, "success" | "amber"> = {
  active: "success",
  suspended: "amber",
};

export const CUSTOMER_LOCALE_LABELS: Readonly<Record<string, string>> = {
  nl: "Dutch",
  fr: "French",
  de: "German",
  en: "English",
};

/** How many customers one page of the list shows. */
export const CUSTOMER_PAGE_SIZE = 25;

type Raw = string | string[] | undefined;
const first = (value: Raw) => (Array.isArray(value) ? value[0] : value);

export interface CustomerListParams {
  /** Trimmed, at most 100 characters; `""` = no search. */
  readonly q: string;
  /** `undefined` = every status (erased customers are never listed). */
  readonly status: CustomerStatus | undefined;
  readonly page: number;
}

/** The list's query string: `q`, `status` and `page`; anything unknown falls back to the default. */
export function customerListParams(params: Record<string, Raw>): CustomerListParams {
  const q = (first(params["q"]) ?? "").trim().slice(0, 100);
  const raw = first(params["status"]);
  const status = CUSTOMER_STATUS_VALUES.find((value) => value === raw);
  const page = Math.max(
    1,
    Math.min(10_000, Number.parseInt(first(params["page"]) ?? "1", 10) || 1),
  );
  return { q, status, page };
}

/** The list's URL for `page`, keeping the search and the status filter. */
export const customerListHref = ({ q, status }: Omit<CustomerListParams, "page">, page: number) =>
  `/customers?${new URLSearchParams({
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
    page: String(page),
  })}`;

/**
 * Whether the search looks like an order number (`IGS-2026-000123`, any case): then the page also
 * looks the order up and lists the customer who placed it.
 */
export const looksLikeOrderReference = (q: string): boolean => /^IGS-\d{4}-\d{6,}$/i.test(q.trim());

/** The webshop's sign-in page in the customer's language (the storefront's locale prefix). */
export const customerSignInPath = (locale: string): string =>
  `/${CUSTOMER_LOCALE_LABELS[locale] ? locale : "nl"}/account/sign-in`;

/** "Marie Dubois", or a placeholder for an account made by a code sign-in, which has no name yet. */
export const customerName = (name: string): string => name.trim() || "(no name given)";
