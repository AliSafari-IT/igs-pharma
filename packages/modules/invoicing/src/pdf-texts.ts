import type { InvoiceLocale } from "./domain";

/** Every word printed on a document, per language (igs-pharma#309). `{x}` is filled in. */
export interface PdfTexts {
  readonly intl: string;
  readonly invoice: string;
  readonly creditNote: string;
  readonly number: string;
  readonly issuedOn: string;
  readonly order: string;
  readonly paidOn: string;
  /** On a credit note: the invoice it corrects. */
  readonly corrects: string;
  readonly seller: string;
  readonly buyer: string;
  readonly vatNumber: string;
  readonly description: string;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly vat: string;
  readonly exVat: string;
  readonly incVat: string;
  readonly delivery: string;
  readonly vatRate: string;
  readonly vatBase: string;
  readonly vatAmount: string;
  readonly totalExVat: string;
  readonly totalVat: string;
  /** A company's document only: what its VAT per rate leaves of the amount paid. */
  readonly rounding: string;
  readonly total: string;
  readonly totalCredited: string;
  readonly paidNote: string;
  readonly creditNoteNote: string;
  /** Required on a credit note (Royal Decree no. 4, art. 4). */
  readonly creditVatNote: string;
  /** On a company's PDF: the document that counts is the one sent over Peppol. */
  readonly peppolCopy: string;
  readonly page: string;
  readonly countries: Readonly<Record<string, string>>;
}

export const PDF_TEXTS: Readonly<Record<InvoiceLocale, PdfTexts>> = {
  nl: {
    intl: "nl-BE",
    invoice: "Factuur",
    creditNote: "Creditnota",
    number: "Nummer",
    issuedOn: "Datum",
    order: "Bestelling",
    paidOn: "Betaald op",
    corrects: "Verbetert factuur {reference} van {date}",
    seller: "Verkoper",
    buyer: "Klant",
    vatNumber: "Btw-nummer",
    description: "Omschrijving",
    quantity: "Aantal",
    unitPrice: "Prijs excl. btw",
    vat: "Btw",
    exVat: "Excl. btw",
    incVat: "Incl. btw",
    delivery: "Levering aan huis",
    vatRate: "Btw-tarief",
    vatBase: "Maatstaf van heffing",
    vatAmount: "Btw-bedrag",
    totalExVat: "Totaal excl. btw",
    totalVat: "Totaal btw",
    rounding: "Afronding",
    total: "Totaal incl. btw",
    totalCredited: "Totaal terugbetaald incl. btw",
    paidNote: "Betaald op {date}. Je hoeft niets meer te betalen.",
    creditNoteNote: "Het volledige bedrag is terugbetaald via je oorspronkelijke betaalmethode.",
    creditVatNote:
      "Btw terug te storten aan de Staat in de mate waarin ze oorspronkelijk in aftrek werd gebracht.",
    peppolCopy: "Dit is een kopie. Het originele document is de e-factuur via Peppol.",
    page: "Pagina {page} van {pages}",
    countries: { BE: "België", NL: "Nederland", LU: "Luxemburg", FR: "Frankrijk", DE: "Duitsland" },
  },
  fr: {
    intl: "fr-BE",
    invoice: "Facture",
    creditNote: "Note de crédit",
    number: "Numéro",
    issuedOn: "Date",
    order: "Commande",
    paidOn: "Payée le",
    corrects: "Corrige la facture {reference} du {date}",
    seller: "Vendeur",
    buyer: "Client",
    vatNumber: "Numéro de TVA",
    description: "Description",
    quantity: "Quantité",
    unitPrice: "Prix hors TVA",
    vat: "TVA",
    exVat: "Hors TVA",
    incVat: "TVA comprise",
    delivery: "Livraison à domicile",
    vatRate: "Taux de TVA",
    vatBase: "Base d'imposition",
    vatAmount: "Montant de la TVA",
    totalExVat: "Total hors TVA",
    totalVat: "Total TVA",
    rounding: "Arrondi",
    total: "Total TVA comprise",
    totalCredited: "Total remboursé TVA comprise",
    paidNote: "Payée le {date}. Vous n'avez plus rien à payer.",
    creditNoteNote: "Le montant total a été remboursé par votre moyen de paiement d'origine.",
    creditVatNote:
      "TVA à reverser à l'État dans la mesure où elle a été initialement portée en déduction.",
    peppolCopy: "Ceci est une copie. L'original est la facture électronique envoyée via Peppol.",
    page: "Page {page} sur {pages}",
    countries: { BE: "Belgique", NL: "Pays-Bas", LU: "Luxembourg", FR: "France", DE: "Allemagne" },
  },
  de: {
    intl: "de-BE",
    invoice: "Rechnung",
    creditNote: "Gutschrift",
    number: "Nummer",
    issuedOn: "Datum",
    order: "Bestellung",
    paidOn: "Bezahlt am",
    corrects: "Berichtigt Rechnung {reference} vom {date}",
    seller: "Verkäufer",
    buyer: "Kunde",
    vatNumber: "MwSt.-Nummer",
    description: "Beschreibung",
    quantity: "Menge",
    unitPrice: "Preis ohne MwSt.",
    vat: "MwSt.",
    exVat: "Ohne MwSt.",
    incVat: "Inkl. MwSt.",
    delivery: "Lieferung nach Hause",
    vatRate: "MwSt.-Satz",
    vatBase: "Besteuerungsgrundlage",
    vatAmount: "MwSt.-Betrag",
    totalExVat: "Gesamt ohne MwSt.",
    totalVat: "Gesamt MwSt.",
    rounding: "Rundung",
    total: "Gesamt inkl. MwSt.",
    totalCredited: "Gesamt erstattet inkl. MwSt.",
    paidNote: "Bezahlt am {date}. Sie müssen nichts mehr zahlen.",
    creditNoteNote: "Der volle Betrag wurde über Ihre ursprüngliche Zahlungsart erstattet.",
    creditVatNote:
      "MwSt. an den Staat zurückzuzahlen, soweit sie ursprünglich in Abzug gebracht wurde.",
    peppolCopy: "Dies ist eine Kopie. Das Original ist die E-Rechnung über Peppol.",
    page: "Seite {page} von {pages}",
    countries: {
      BE: "Belgien",
      NL: "Niederlande",
      LU: "Luxemburg",
      FR: "Frankreich",
      DE: "Deutschland",
    },
  },
  en: {
    intl: "en-BE",
    invoice: "Invoice",
    creditNote: "Credit note",
    number: "Number",
    issuedOn: "Date",
    order: "Order",
    paidOn: "Paid on",
    corrects: "Corrects invoice {reference} of {date}",
    seller: "Seller",
    buyer: "Customer",
    vatNumber: "VAT number",
    description: "Description",
    quantity: "Quantity",
    unitPrice: "Price excl. VAT",
    vat: "VAT",
    exVat: "Excl. VAT",
    incVat: "Incl. VAT",
    delivery: "Home delivery",
    vatRate: "VAT rate",
    vatBase: "Taxable amount",
    vatAmount: "VAT amount",
    totalExVat: "Total excl. VAT",
    totalVat: "Total VAT",
    rounding: "Rounding",
    total: "Total incl. VAT",
    totalCredited: "Total refunded incl. VAT",
    paidNote: "Paid on {date}. You have nothing left to pay.",
    creditNoteNote: "The full amount was refunded to your original payment method.",
    creditVatNote: "VAT to be repaid to the State in so far as it was originally deducted.",
    peppolCopy: "This is a copy. The original is the e-invoice sent through Peppol.",
    page: "Page {page} of {pages}",
    countries: {
      BE: "Belgium",
      NL: "Netherlands",
      LU: "Luxembourg",
      FR: "France",
      DE: "Germany",
    },
  },
};

export const fill = (text: string, values: Readonly<Record<string, string>>): string =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
