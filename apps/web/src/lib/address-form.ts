/**
 * The saved-address form of My addresses (account-details work), free of React so it is unit-tested.
 * The answer of the Server Action to `useActionState`: the values typed, the problems by field
 * (message keys in the `account` namespace) and a failure for the form as a whole.
 */
import type { AddressField, AddressInput, AddressProblem } from "@igs/module-identity";

export type AddressFormFailure = "limit" | "notFound" | "failed" | null;

export interface AddressFormState {
  readonly values: AddressInput;
  readonly errors: Partial<Record<AddressField, AddressProblem>>;
  readonly failure: AddressFormFailure;
}

export const EMPTY_ADDRESS: AddressInput = {
  label: "",
  street: "",
  houseNumber: "",
  box: "",
  postalCode: "",
  city: "",
};

export const EMPTY_ADDRESS_FORM: AddressFormState = {
  values: EMPTY_ADDRESS,
  errors: {},
  failure: null,
};

/** The address fields of a form post, as typed (trimming is the command's). */
export function addressFromForm(form: FormData, prefix = ""): AddressInput {
  const text = (name: string) => {
    const value = form.get(`${prefix}${name}`);
    return typeof value === "string" ? value : "";
  };
  return {
    label: text("label"),
    street: text("street"),
    houseNumber: text("houseNumber"),
    box: text("box"),
    postalCode: text("postalCode"),
    city: text("city"),
  };
}

/** The form's failure for a command error code. */
export function addressFailureOf(code: string): Exclude<AddressFormFailure, null> {
  if (code === "identity.address_limit") return "limit";
  if (code === "identity.address_not_found") return "notFound";
  return "failed";
}
