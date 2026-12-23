"use client";

import type { ContentLocale } from "@igs/module-catalog";
import { Alert, Button, Label, Select, TextField } from "@igs/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { requestInvoiceAction } from "../../app/[locale]/orders/[id]/invoices/actions";
import { CITY_MAX, NAME_MAX, STREET_MAX } from "../../lib/checkout-area";
import {
  INVOICE_COUNTRIES,
  INVOICE_FIELDS,
  type InvoiceField,
  type InvoiceState,
} from "../../lib/invoice-area";
import { ErrorSummary } from "../account/error-summary";

interface Props {
  readonly locale: ContentLocale;
  readonly orderId: string;
  readonly statusToken: string | null;
  /** What the form opens with: the order's address, and the account's name for a signed-in customer. */
  readonly initial: InvoiceState;
}

const idOf = (field: InvoiceField) => `invoice-${field}`;

/**
 * "Ask for an invoice" (igs-pharma#309): folded away until the customer wants one, and working
 * without JavaScript (a `details` element around a plain form post). An invoice can't be changed
 * afterwards, which the text says before the button.
 */
export function InvoiceForm({ locale, orderId, statusToken, initial }: Props) {
  const t = useTranslations("invoice");
  const [state, action, pending] = useActionState(requestInvoiceAction, initial);
  const message = (field: InvoiceField) => {
    const key = state.errors[field];
    return key ? t(key) : undefined;
  };
  const items = INVOICE_FIELDS.flatMap((field) => {
    const text = message(field);
    return text ? [{ fieldId: idOf(field), message: text }] : [];
  });
  const refused = items.length > 0 || state.failure !== null;
  return (
    <details {...(refused ? { open: true } : {})} data-testid="invoice-request">
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-semibold underline underline-offset-2">
        {t("ask")}
      </summary>
      <form
        action={action}
        noValidate
        className="mt-3 flex max-w-xl flex-col gap-4"
        data-testid="invoice-form"
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="orderId" value={orderId} />
        {statusToken ? <input type="hidden" name="t" value={statusToken} /> : null}
        <p>{t("intro")}</p>
        <ErrorSummary title={t("errorSummary")} items={items} />
        {state.failure ? (
          <Alert
            variant="error"
            role="alert"
            title={t(state.failure)}
            data-testid="invoice-failure"
          />
        ) : null}
        <TextField
          id={idOf("name")}
          name="name"
          label={t("name")}
          autoComplete="name"
          required
          maxLength={NAME_MAX}
          defaultValue={state.values.name}
          error={message("name")}
        />
        <TextField
          id={idOf("street")}
          name="street"
          label={t("street")}
          hint={t("streetHint")}
          autoComplete="street-address"
          required
          maxLength={STREET_MAX}
          defaultValue={state.values.street}
          error={message("street")}
        />
        <TextField
          id={idOf("postalCode")}
          name="postalCode"
          label={t("postalCode")}
          autoComplete="postal-code"
          required
          maxLength={10}
          defaultValue={state.values.postalCode}
          error={message("postalCode")}
        />
        <TextField
          id={idOf("city")}
          name="city"
          label={t("city")}
          autoComplete="address-level2"
          required
          maxLength={CITY_MAX}
          defaultValue={state.values.city}
          error={message("city")}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={idOf("country")} required>
            {t("country")}
          </Label>
          <Select
            // React resets the form after an action: a new key opens it with the chosen country
            key={state.values.country}
            id={idOf("country")}
            name="country"
            autoComplete="country"
            required
            defaultValue={state.values.country}
            aria-invalid={state.errors.country ? true : undefined}
          >
            {INVOICE_COUNTRIES.map((code) => (
              <option key={code} value={code}>
                {t(`country${code}`)}
              </option>
            ))}
          </Select>
          {state.errors.country ? <p className="text-sm">{message("country")}</p> : null}
        </div>
        <p className="text-sm text-[var(--color-text-subtle)]">{t("final")}</p>
        <div>
          <Button type="submit" loading={pending}>
            {t("submit")}
          </Button>
        </div>
      </form>
    </details>
  );
}
