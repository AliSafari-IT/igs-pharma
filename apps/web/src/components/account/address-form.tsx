"use client";

import type { AddressField, AddressInput } from "@igs/module-identity";
import { Alert, Button, TextField } from "@igs/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { saveAddressAction } from "../../app/[locale]/account/addresses/actions";
import { EMPTY_ADDRESS_FORM } from "../../lib/address-form";
import { ErrorSummary } from "./error-summary";

/** Field lengths; the server has the final word. */
const LIMITS = { label: 40, street: 100, houseNumber: 10, box: 10, city: 80 } as const;

const FIELD_IDS: Record<AddressField, string> = {
  label: "address-label",
  street: "address-street",
  houseNumber: "address-number",
  box: "address-box",
  postalCode: "address-postal-code",
  city: "address-city",
};

interface Props {
  readonly locale: string;
  /** Set when changing a saved address; absent for a new one. */
  readonly addressId?: string | undefined;
  readonly initial?: AddressInput | undefined;
  /** Whether "Make this my primary address" is offered (not for the primary itself). */
  readonly offerPrimary: boolean;
}

/**
 * Add or change a saved address (Belgium only, like home delivery). Works without JavaScript (a
 * plain form post); with it, the values stay and each problem shows under its field and in the
 * summary at the top.
 */
export function AddressForm({ locale, addressId, initial, offerPrimary }: Props) {
  const t = useTranslations("account");
  const [state, action, pending] = useActionState(
    saveAddressAction,
    initial ? { ...EMPTY_ADDRESS_FORM, values: initial } : EMPTY_ADDRESS_FORM,
  );
  const items = (Object.keys(FIELD_IDS) as AddressField[]).flatMap((field) => {
    const key = state.errors[field];
    return key ? [{ fieldId: FIELD_IDS[field], message: t(key) }] : [];
  });
  const field = (name: AddressField) => ({
    id: FIELD_IDS[name],
    name,
    defaultValue: state.values[name],
    error: state.errors[name] ? t(state.errors[name]) : undefined,
  });

  return (
    <form action={action} noValidate className="flex flex-col gap-4" data-testid="address-form">
      <input type="hidden" name="locale" value={locale} />
      {addressId ? <input type="hidden" name="addressId" value={addressId} /> : null}
      <ErrorSummary title={t("errorSummaryTitle")} items={items} />
      {state.failure ? (
        <Alert
          variant="error"
          role="alert"
          title={t(
            state.failure === "limit"
              ? "addressLimit"
              : state.failure === "notFound"
                ? "addressNotFound"
                : "resultFailed",
          )}
        />
      ) : null}
      <TextField
        {...field("label")}
        label={t("addressLabel")}
        hint={t("addressLabelHint")}
        maxLength={LIMITS.label}
      />
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem_6rem]">
        <TextField
          {...field("street")}
          label={t("addressStreet")}
          autoComplete="address-line1"
          required
          maxLength={LIMITS.street}
        />
        <TextField
          {...field("houseNumber")}
          label={t("addressNumber")}
          required
          maxLength={LIMITS.houseNumber}
        />
        <TextField {...field("box")} label={t("addressBox")} maxLength={LIMITS.box} />
      </div>
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <TextField
          {...field("postalCode")}
          label={t("addressPostalCode")}
          autoComplete="postal-code"
          inputMode="numeric"
          required
          maxLength={4}
        />
        <TextField
          {...field("city")}
          label={t("addressCity")}
          autoComplete="address-level2"
          required
          maxLength={LIMITS.city}
        />
      </div>
      <p className="text-sm text-[var(--color-text-subtle)]">{t("addressBelgiumOnly")}</p>
      {offerPrimary ? (
        <label className="flex min-h-[44px] items-center gap-3">
          <input type="checkbox" name="makePrimary" data-testid="address-make-primary" />
          <span>{t("addressMakePrimary")}</span>
        </label>
      ) : null}
      <Button type="submit" className="self-start" disabled={pending} data-testid="address-save">
        {t("addressSave")}
      </Button>
    </form>
  );
}
