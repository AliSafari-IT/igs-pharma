import type { LegalBodies, LegalDocument } from "@igs/config";
import * as de from "./legal-defaults/de";
import * as en from "./legal-defaults/en";
import * as fr from "./legal-defaults/fr";
import * as nl from "./legal-defaults/nl";

/**
 * The built-in draft legal texts: what the shop shows until the owner publishes a version in the
 * back-office, and what the first version starts from. A proposal written for a Belgian pharmacy's
 * OTC webshop (identity, medicines and safety, ordering, prices, delivery, the right of withdrawal
 * and its health exceptions, the legal guarantee, recalls, GDPR roles and rights, the cookies the
 * shop really sets). It is NOT counsel's text: the shop marks it as a draft until a version is
 * published, and the launch check (`LAUNCH_DECISIONS.legalTexts`) stays open until counsel approved it.
 */
export const LEGAL_DEFAULTS: Readonly<Record<LegalDocument, LegalBodies>> = {
  terms: { nl: nl.terms, fr: fr.terms, de: de.terms, en: en.terms },
  privacy: { nl: nl.privacy, fr: fr.privacy, de: de.privacy, en: en.privacy },
  cookies: { nl: nl.cookies, fr: fr.cookies, de: de.cookies, en: en.cookies },
};
