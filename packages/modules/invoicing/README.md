# @igs/module-invoicing

Invoices and credit notes for webshop orders (igs-pharma#309, part of #304). Owns the `invoicing`
Postgres schema. An invoice is made **only when someone asks for one**, not for every sale; the credit
note of a refunded invoice is made by itself.

An invoice for a Belgian company must be a structured e-invoice, sent over Peppol (igs-pharma#311): see
"Companies" below. Companies in other countries can't get one here.

## Switches

`NEXT_PUBLIC_FEATURE_INVOICES` (`invoices`), **off by default**: it opens "Ask for an invoice" on the
order page and issuing from the back-office. Switch it on only once the accountant confirmed that the
shop may issue invoices and in which number series; the launch checklist's `invoices` item must say the
same (`LAUNCH_DECISIONS.invoicing`). Off, documents that exist stay readable and refunds still get their
credit note.

`NEXT_PUBLIC_FEATURE_COMPANY_INVOICES` (`companyInvoices`), **off by default**, adds companies. It needs
the switch above and a provider (`PEPPOL_ACCESS_POINT`), or the web, back-office and worker refuse to
start. **So far the only provider is `fake`, which sends nothing**: it is refused with
`DEPLOY_STAGE=production`, and the launch checklist's `company_invoices` item accepts it on staging only.

## Operations

| Operation | Who | What |
|---|---|---|
| `invoicing.invoice.request` | whoever can open the order (account, cart cookie, status link) | the invoice of a paid order |
| `invoicing.invoice.issue` | `invoicing.issue` | the same, for a customer who asks by phone |
| `invoicing.credit_note.issue` | the worker (`invoicing.credit_note.issue`) | the credit note of a completed refund |
| `invoicing.transmission.record` | the worker (`invoicing.transmission.manage`) | what Peppol said of a company's document |
| `invoicing.transmission.retry` | `invoicing.issue` | send a document that stopped again |
| reads | the same people; staff with `invoicing.read` | the documents of an order, one document, the list |

- **Refused:** an order that is not paid, is a test order of the shop preview, or has a refund under
  way or done (`invoicing.order_not_paid`, `_test_order`, `_refunded`), and any order while the
  pharmacy's own legal details are stand-ins or not confirmed (`invoicing.seller_not_ready`).
- **Once:** one invoice per order, one credit note per invoice. Asking again returns the one there is.
- **A refund and an invoice never cross:** both take the order's row lock.

## Numbers

`INV-YYYY-000001` and `CRN-YYYY-000001`: one series per type and Brussels year. The number is taken from
`invoicing.counters` in the transaction that writes the document, so a failure leaves no gap; dates never
go back within a series.

## A document is a copy

Seller, buyer, lines, VAT rates and amounts are copied when the document is issued and never looked up
again. Prices include VAT, so the VAT per rate is the sum of the lines' VAT, exactly as the order counted
it; the delivery fee is its own line. A credit note copies its invoice and shows positive amounts.

The database keeps it that way, whoever writes (migration `0139_invoicing_integrity`): documents, lines
and VAT totals can't be changed or deleted, a counter only goes up by one and only together with its
document, and at commit the lines and the totals per rate must add up to the document's totals.

Kept for 10 years, also when the customer asks for their data to be deleted: never add a purge here.

## Companies

The buyer has a Belgian company number (`normalizeBelgianVat` checks it), saved with the document. An
order keeps one invoice, so a private one never becomes a company's.

- **VAT once per rate.** Peppol counts the VAT on the sum of the lines without VAT, not line by line. What
  that leaves of the amount paid is the document's rounding (`rounding_cents`): two products of €1.00 with
  6 % included are 1.88 + 0.11 + 0.01 rounding = 2.00. Private documents have no rounding.
- **The e-invoice.** `renderUbl(document)` (`src/ubl.ts`) writes the Peppol BIS Billing 3.0 XML, a pure
  function of the saved document. The XML is saved in `invoicing.transmissions` in the transaction that
  issues the document, and is what gets sent; migration `0143` keeps it final. The PDF says it is a copy.
- **Sending.** Issuing only writes the event; the worker's `transmit` calls the provider outside any
  transaction and saves each answer. The provider's key is the document id, so a job that runs twice sends
  once; "Send again" starts a new round with a key of its own. A credit note waits for its invoice.

| Status | Meaning |
|---|---|
| `waiting` | to be sent; no answer from the provider keeps it here, tried again by itself |
| `sent` | with the provider |
| `delivered` | with the company |
| `failed` | refused; staff send it again once solved |
| `not_reachable` | the company is not on Peppol; staff send the PDF, or try again later |

`test/ubl.test.ts` checks the XML against the official rules. It downloads them (one fixed commit, checked
by checksum), so it needs the internet; `test/peppol-rules.ts` says why and how to move to a new release.

## The PDF

`renderDocumentPdf(document)` draws it from the saved document on every download, in the order's
language; it is not stored. It uses `pdfkit` (MIT), loaded when the first PDF is made. The font is the
shop's own Inter, embedded: `src/pdf-fonts.ts` is generated by `scripts/pdf-fonts.py` (the commands are
at the top of that file). A buyer's name or address with characters the font doesn't have is refused by
the form (`isPrintable`); in a product name they become `?`.

## Jobs (worker)

- `orders.refund.completed` (outbox event) → the credit note, if the order has an invoice.
- Every night at 05:23 (Europe/Brussels): makes the credit notes a lost job left out.
- `invoicing.transmission.requested` (outbox event) → sends a company's document over Peppol.
- Every 15 minutes: looks at the documents still on their way again. Without a provider they wait, with the
  alarm `invoicing.transmissions.not_configured`.

Logs and the audit trail hold ids, numbers and amounts, never names, addresses or company numbers.
