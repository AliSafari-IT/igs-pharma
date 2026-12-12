"use server";

import { isDomainError } from "@igs/kernel";
import { addressProblems, saveOwnAddress } from "@igs/module-identity";
import { redirect } from "next/navigation";

import {
  type AddressFormFailure,
  type AddressFormState,
  addressFailureOf,
  addressFromForm,
} from "../../../../lib/address-form";
import { accountLocale } from "../../../../server/account";
import { requestOrigin, requireCustomer } from "../../../../server/customer";

/**
 * Add or change a saved address (My addresses). Answers `useActionState` with the values and the
 * problems by field, or goes back to the list. Only the address id travels in the form: the owner
 * is the signed-in customer, and an id that is not theirs is "not found".
 */
export async function saveAddressAction(
  _previous: AddressFormState,
  form: FormData,
): Promise<AddressFormState> {
  const raw = form.get("locale");
  const locale = accountLocale(typeof raw === "string" ? raw : "");
  const session = await requireCustomer(locale, "/account/addresses");
  const values = addressFromForm(form);
  const errors = addressProblems(values);
  if (Object.keys(errors).length > 0) return { values, errors, failure: null };
  const id = form.get("addressId");
  let failure: AddressFormFailure = null;
  try {
    await saveOwnAddress(
      {
        ...values,
        ...(typeof id === "string" && id !== "" ? { addressId: id } : {}),
        makePrimary: form.get("makePrimary") === "on",
      },
      session.actor,
      { origin: await requestOrigin() },
    );
  } catch (error) {
    if (!isDomainError(error)) throw error;
    failure = addressFailureOf(error.code);
  }
  if (failure) return { values, errors: {}, failure };
  redirect(`/${locale}/account/addresses?result=addressSaved`);
}
