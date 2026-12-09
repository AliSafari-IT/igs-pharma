# @igs/module-pharmacy

The pharmacy's public details (igs-pharma#259): name, legal name, address, phone, e-mail, the
pharmacist-titular, the authorisation and VAT numbers, and the opening hours in each of the shop's
languages. One row in `pharmacy.details`, kept by the owner on the back-office's **Pharmacy details**
page.

- `getPublicPharmacyIdentity` (`permission: "public"`): the details as the shop shows them, read by
  the storefront (cached a minute, failing closed), the app API and the launch checklist. With no row,
  the stand-ins in `@igs/config` (`PHARMACY_IDENTITY`) apply.
- `getPharmacyDetails` / `setPharmacyDetails`: the back-office form, `storefront.pharmacy_details.manage`
  (the owner). Saving needs a fresh passkey check, is versioned (two people never overwrite each
  other) and is audited with the names of the changed fields only.
- Validation lives in `@igs/config` (`validatePharmacyDetails`), shared by the form and the command:
  a Belgian postal code, a Belgian VAT number with its check digits, a phone number and an e-mail.
  Stand-ins ("[…]") are accepted in a draft; confirming the details refuses any.
