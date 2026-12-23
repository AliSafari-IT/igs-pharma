export * from "./types";
export {
  CUSTOMER_AUTH_SCHEMA,
  GRANTS_MIGRATION,
  renderCustomerAuthGrantsScript,
  renderCustomerAuthGrantsSql,
  renderGrantsSql,
  renderPgbossGrantsScript,
  renderPgbossGrantsSql,
  renderStaffAuthGrantsScript,
  renderStaffAuthGrantsSql,
  STAFF_AUTH_SCHEMA,
} from "./sql";

import { audit } from "./audit";
import { catalog } from "./catalog";
import { identity } from "./identity";
import { inventory } from "./inventory";
import { invoicing } from "./invoicing";
import { messaging } from "./messaging";
import { orders } from "./orders";
import { pgboss } from "./pgboss";
import { pharmacy } from "./pharmacy";
import { pricing } from "./pricing";
import { privacy } from "./privacy";
import { promo } from "./promo";
import { system } from "./system";
import type { SchemaGrants } from "./types";

export { pgboss };

/** Every schema owned by the repo's migrations (not `pgboss`, which the migrate entry installs). */
export const APP_SCHEMAS: readonly SchemaGrants[] = [
  audit,
  catalog,
  identity,
  inventory,
  invoicing,
  messaging,
  orders,
  pharmacy,
  pricing,
  privacy,
  promo,
  system,
];
