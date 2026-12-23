import { type FeatureFlags, getFeatureFlags } from "@igs/config/feature-flags";
import { PERMISSIONS, type Permission, hasPermission } from "@igs/rbac";

/**
 * The back-office navigation (igs-pharma#115): what the sidebar lists, grouped, and who sees what.
 * An item with a `permission` shows only to a staff member who holds it; one without (the account
 * page) shows to every signed-in staff member. A group with no visible item is left out. This only
 * decides what is shown: every page and every command still checks its own permission (D-005).
 */
export interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly permission?: Permission;
  /** Shown to a member who holds ANY of these (an overview of pages with different permissions). */
  readonly anyOf?: readonly Permission[];
  /** Shown only while this switch is on (the page itself stays reachable). */
  readonly feature?: keyof FeatureFlags;
  /** Active on its own page only, not on the pages below it (an overview above its sub-pages). */
  readonly exact?: boolean;
}

export interface NavGroup {
  readonly label: string;
  readonly items: readonly NavItem[];
}

export const NAV: readonly NavGroup[] = [
  // the OS look (igs-pharma#197): the daily work first
  {
    label: "Shop",
    items: [
      { label: "Orders", href: "/orders", permission: PERMISSIONS.orders.read },
      { label: "Stock", href: "/stock", permission: PERMISSIONS.inventory.stockRead },
      { label: "Recalls", href: "/recalls", permission: PERMISSIONS.inventory.stockRead },
      // customer invitations (field intake): invite someone at the counter or on the phone to create their account
      {
        label: "Customer invitations",
        href: "/customer-invitations",
        permission: PERMISSIONS.customers.invite,
      },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { label: "Products", href: "/products", permission: PERMISSIONS.catalog.productsRead },
      { label: "Categories", href: "/categories", permission: PERMISSIONS.catalog.productsRead },
    ],
  },
  {
    label: "Finance",
    items: [
      // igs-pharma#309: invoices on request and their credit notes
      {
        label: "Invoices",
        href: "/invoices",
        permission: PERMISSIONS.invoicing.read,
        feature: "invoices",
      },
    ],
  },
  {
    label: "Admin",
    items: [
      {
        label: "Data requests",
        href: "/privacy/requests",
        permission: PERMISSIONS.privacy.dsrRead,
      },
      { label: "Consents", href: "/privacy/consents", permission: PERMISSIONS.privacy.consentRead },
      // GDPR art. 33(5): every personal-data breach and its 72-hour notice to the GBA/APD
      {
        label: "Data breaches",
        href: "/privacy/breaches",
        permission: PERMISSIONS.privacy.breachRead,
      },
      // GDPR art. 30: the register of processing activities
      {
        label: "Processing register",
        href: "/privacy/register",
        permission: PERMISSIONS.privacy.registerRead,
      },
      { label: "Staff", href: "/staff", permission: PERMISSIONS.staff.manage },
      // igs-pharma#279: the webshop accounts (personal data: the owner and the pharmacists)
      { label: "Customers", href: "/customers", permission: PERMISSIONS.customers.read },
      // igs-pharma#298: the e-mail centre: templates, the welcome mail, sends to customers
      { label: "E-mails", href: "/emails", permission: PERMISSIONS.messaging.read },
      // igs-pharma#220: who did what, refused actions included (the owner only)
      { label: "Audit trail", href: "/audit", permission: PERMISSIONS.audit.eventsRead },
      // no permission: every signed-in staff member has an account page
      { label: "Your account", href: "/account" },
    ],
  },
  {
    label: "Settings",
    items: [
      // every setting on one page, with what needs attention (for whoever may change any of them)
      {
        label: "All settings",
        href: "/settings",
        exact: true,
        anyOf: [
          PERMISSIONS.storefront.pharmacyDetailsManage,
          PERMISSIONS.storefront.promoManage,
          PERMISSIONS.orders.deliverySettingsManage,
          PERMISSIONS.staff.manage,
          PERMISSIONS.audit.eventsRead,
        ],
      },
      // igs-pharma#259: the pharmacy's public details (the owner only)
      {
        label: "Pharmacy details",
        href: "/settings/pharmacy",
        permission: PERMISSIONS.storefront.pharmacyDetailsManage,
      },
      // the terms, privacy and cookie texts, versioned (the owner only)
      {
        label: "Legal texts",
        href: "/settings/legal",
        permission: PERMISSIONS.storefront.pharmacyDetailsManage,
      },
      // igs-pharma#268: the "What's new" promo video shown to webshop visitors
      {
        label: "What's new video",
        href: "/settings/promo",
        permission: PERMISSIONS.storefront.promoManage,
      },
      {
        label: "Delivery",
        href: "/settings/delivery",
        permission: PERMISSIONS.orders.deliverySettingsManage,
      },
      // igs-pharma#238: what the owner still has to answer before the shop may open
      {
        label: "Launch checklist",
        href: "/settings/launch",
        permission: PERMISSIONS.orders.deliverySettingsManage,
      },
    ],
  },
];

/** The groups and items these roles may see. */
export function visibleNav(
  roles: readonly string[],
  can: (roles: readonly string[], permission: Permission) => boolean = hasPermission,
  flags: FeatureFlags = getFeatureFlags(),
): NavGroup[] {
  return NAV.map((group) => ({
    label: group.label,
    items: group.items.filter(
      (item) =>
        (item.feature === undefined || flags[item.feature]) &&
        (item.permission === undefined || can(roles, item.permission)) &&
        (item.anyOf === undefined || item.anyOf.some((permission) => can(roles, permission))),
    ),
  })).filter((group) => group.items.length > 0);
}

/** Whether `pathname` is this item's page or below it (`/privacy/requests/123` is under Data requests). */
export const isActive = (pathname: string, href: string, exact = false): boolean =>
  pathname === href || (!exact && pathname.startsWith(`${href}/`));
