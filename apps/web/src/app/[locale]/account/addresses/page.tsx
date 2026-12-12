import { ADDRESS_MAX, type OwnAddress, getOwnDetails } from "@igs/module-identity";
import { Badge, Button, Link } from "@igs/ui";
import { getTranslations } from "next-intl/server";

import { AccountShell } from "../../../../components/account/account-shell";
import { AddressForm } from "../../../../components/account/address-form";
import { ResultAlert } from "../../../../components/account/result-alert";
import { resultOf } from "../../../../lib/account-area";
import { accountLocale, accountMetadata } from "../../../../server/account";
import { requireCustomer } from "../../../../server/customer";
import { makeAddressPrimary, removeAddress } from "../actions";

interface Props {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  return accountMetadata((await params).locale, "addressesTitle");
}

const formOf = (address: OwnAddress) => ({
  label: address.label ?? "",
  street: address.street,
  houseNumber: address.houseNumber,
  box: address.box ?? "",
  postalCode: address.postalCode,
  city: address.city,
});

/**
 * My addresses (account-details work): the saved addresses, primary first, each with Change, Make
 * primary and Remove, and the form to add one (`?edit=<id>` changes one instead). Checkout fills in
 * the primary address; an order keeps its own copy, so removing an address changes no order.
 */
export default async function AddressesPage({ params, searchParams }: Props) {
  const locale = accountLocale((await params).locale);
  const session = await requireCustomer(locale, "/account/addresses");
  const t = await getTranslations({ locale, namespace: "account" });
  const query = await searchParams;
  const { addresses } = await getOwnDetails({}, session.actor);
  const editing = addresses.find((address) => address.id === query["edit"]);
  const full = addresses.length >= ADDRESS_MAX;

  return (
    <AccountShell
      locale={locale}
      section="addresses"
      title={t("addressesTitle")}
      intro={t("addressesIntro")}
    >
      <ResultAlert locale={locale} result={resultOf(query)} />
      {addresses.length === 0 ? (
        <p data-testid="addresses-empty">{t("addressesEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="addresses">
          {addresses.map((address) => (
            <li
              key={address.id}
              className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
              data-testid="address"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{address.label ?? t("addressNoLabel")}</span>
                {address.isPrimary ? (
                  <Badge variant="primary" data-testid="address-primary">
                    {t("addressPrimary")}
                  </Badge>
                ) : null}
              </div>
              <address className="not-italic">
                {address.street} {address.houseNumber}
                {address.box ? ` ${t("addressBoxInline", { box: address.box })}` : ""}
                <br />
                {address.postalCode} {address.city}
              </address>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/${locale}/account/addresses?edit=${address.id}#address-form-heading`}
                  className="inline-flex min-h-[44px] items-center px-2"
                >
                  {t("addressChange")}
                </Link>
                {address.isPrimary ? null : (
                  <form action={makeAddressPrimary}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="addressId" value={address.id} />
                    <Button type="submit" variant="ghost">
                      {t("addressMakePrimaryButton")}
                    </Button>
                  </form>
                )}
                <form action={removeAddress}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="addressId" value={address.id} />
                  <Button type="submit" variant="ghost" data-testid="address-remove">
                    {t("addressRemove")}
                  </Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="address-form-heading" className="flex flex-col gap-4">
        <h2 id="address-form-heading" className="font-display text-xl font-medium">
          {editing ? t("addressEditTitle") : t("addressAddTitle")}
        </h2>
        {editing ? (
          <AddressForm
            key={editing.id}
            locale={locale}
            addressId={editing.id}
            initial={formOf(editing)}
            offerPrimary={!editing.isPrimary}
          />
        ) : full ? (
          <p>{t("addressLimit")}</p>
        ) : (
          <AddressForm key="new" locale={locale} offerPrimary={addresses.length > 0} />
        )}
        {editing ? (
          <Link
            href={`/${locale}/account/addresses`}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            {t("addressCancelEdit")}
          </Link>
        ) : null}
      </section>
    </AccountShell>
  );
}
