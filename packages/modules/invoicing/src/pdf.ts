import { vatPartCents } from "@igs/module-pricing";

import { printable, unitPriceExVat } from "./domain";
import { INTER_BOLD_TTF, INTER_REGULAR_TTF } from "./pdf-fonts";
import { PDF_TEXTS, fill } from "./pdf-texts";
import type { InvoiceDocument } from "./views";

/**
 * The PDF of an issued document (igs-pharma#309), drawn from its saved snapshot and nothing else, in the
 * order's language. Made on each download and never stored; the same document always gives the same
 * content. Call it OUTSIDE a command or query: it is work for the CPU, not for a transaction.
 */

const PAGE = { width: 595.28, height: 841.89, margin: 48 } as const;
const RIGHT = PAGE.width - PAGE.margin;
const WIDTH = RIGHT - PAGE.margin;
/** Nothing is drawn below this; the footer has the rest. */
const BOTTOM = PAGE.height - 72;
/** Print colours: a PDF has no design tokens. */
const INK = "#1a1a1a";
const MUTED = "#555555";
const RULE = "#c9c9c9";

/** The columns of the lines table: x of the left edge, width, alignment. */
const COLUMNS = [
  { x: PAGE.margin, width: 193, align: "left" },
  { x: 246, width: 44, align: "right" },
  { x: 294, width: 78, align: "right" },
  { x: 376, width: 40, align: "right" },
  { x: 420, width: 62, align: "right" },
  { x: 486, width: RIGHT - 486, align: "right" },
] as const;

/** Decoded once per process. */
let fonts: { regular: Buffer; bold: Buffer } | undefined;

export async function renderDocumentPdf(document: InvoiceDocument): Promise<Uint8Array> {
  const { default: PDFDocument } = await import("pdfkit");
  fonts ??= {
    regular: Buffer.from(INTER_REGULAR_TTF, "base64"),
    bold: Buffer.from(INTER_BOLD_TTF, "base64"),
  };
  const t = PDF_TEXTS[document.locale];
  const money = new Intl.NumberFormat(t.intl, { style: "currency", currency: "EUR" });
  const euros = (cents: number) => money.format(cents / 100);
  // a company's PDF is a copy of its e-invoice: the same prices without VAT, in up to four decimals
  const company = document.buyer.vatNumber !== null;
  const unitMoney = new Intl.NumberFormat(t.intl, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 4,
  });
  const percent = (bp: number) =>
    new Intl.NumberFormat(t.intl, { style: "percent", maximumFractionDigits: 2 }).format(
      bp / 10_000,
    );
  // a calendar day, already Brussels': formatted in UTC so it never shifts
  const day = (value: string) =>
    new Intl.DateTimeFormat(t.intl, { dateStyle: "long", timeZone: "UTC" }).format(
      new Date(`${value}T00:00:00Z`),
    );
  const credit = document.type === "credit_note";
  const title = credit ? t.creditNote : t.invoice;

  const pdf = new PDFDocument({
    size: "A4",
    margin: PAGE.margin,
    // the footer is drawn at the end, once the number of pages is known
    bufferPages: true,
    // no built-in font: its metrics are files the bundled apps don't carry
    font: "",
    lang: t.intl,
    displayTitle: true,
    info: {
      Title: `${title} ${document.reference}`,
      Author: printable(document.seller.name),
      CreationDate: new Date(`${document.issuedOn}T00:00:00Z`),
    },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    pdf.on("error", reject);
  });
  pdf.registerFont("regular", fonts.regular);
  pdf.registerFont("bold", fonts.bold);

  const write = (
    text: string,
    x: number,
    y: number,
    options: {
      readonly width: number;
      readonly bold?: boolean;
      readonly size?: number;
      readonly color?: string;
      readonly align?: "left" | "right";
    },
  ): number => {
    const value = printable(text);
    pdf
      .font(options.bold ? "bold" : "regular")
      .fontSize(options.size ?? 9.5)
      .fillColor(options.color ?? INK);
    const settings = { width: options.width, align: options.align ?? "left" } as const;
    const height = pdf.heightOfString(value, settings);
    pdf.text(value, x, y, settings);
    return y + height;
  };
  const rule = (y: number, color: string = RULE) =>
    pdf.moveTo(PAGE.margin, y).lineTo(RIGHT, y).lineWidth(0.75).strokeColor(color).stroke();

  // ── heading ──
  const { seller, buyer } = document;
  let y = write(seller.tradeName, PAGE.margin, PAGE.margin, { width: 260, bold: true, size: 13 });
  const headingBottom = y;
  y = write(title, 320, PAGE.margin - 4, {
    width: RIGHT - 320,
    bold: true,
    size: 20,
    align: "right",
  });
  y = Math.max(y, headingBottom) + 14;

  const facts: [string, string][] = [
    [t.number, document.reference],
    [t.issuedOn, day(document.issuedOn)],
    [t.order, document.orderReference],
    [t.paidOn, day(document.paidOn)],
  ];
  for (const [label, value] of facts) {
    write(label, PAGE.margin, y, { width: 110, color: MUTED });
    y = write(value, PAGE.margin + 110, y, { width: 300, bold: label === t.number }) + 3;
  }
  if (document.invoice) {
    y =
      write(
        fill(t.corrects, {
          reference: document.invoice.reference,
          date: day(document.invoice.issuedOn),
        }),
        PAGE.margin,
        y + 3,
        { width: WIDTH, bold: true },
      ) + 3;
  }

  // ── seller and buyer ──
  y += 14;
  const party = (x: number, heading: string, lines: readonly string[]): number => {
    let at = write(heading, x, y, { width: 236, color: MUTED }) + 3;
    lines.forEach((line, index) => {
      at = write(line, x, at, { width: 236, bold: index === 0 }) + 1.5;
    });
    return at;
  };
  const country = (code: string) => t.countries[code] ?? code;
  const sellerBottom = party(PAGE.margin, t.seller, [
    seller.name,
    seller.street,
    `${seller.postalCode} ${seller.city}`,
    country(seller.country),
    `${t.vatNumber}: ${seller.vatNumber}`,
    seller.email,
    seller.phone,
  ]);
  const buyerBottom = party(RIGHT - 236, t.buyer, [
    buyer.name,
    buyer.street,
    `${buyer.postalCode} ${buyer.city}`,
    country(buyer.country),
    ...(buyer.vatNumber ? [`${t.vatNumber}: ${buyer.vatNumber}`] : []),
  ]);
  y = Math.max(sellerBottom, buyerBottom) + 20;

  // ── lines ──
  const row = (cells: readonly string[], options: { bold?: boolean; color?: string } = {}) => {
    let bottom = y;
    cells.forEach((cell, index) => {
      const column = COLUMNS[index];
      if (!column) return;
      bottom = Math.max(
        bottom,
        write(cell, column.x, y, {
          width: column.width,
          align: column.align,
          size: 9,
          ...options,
        }),
      );
    });
    y = bottom + 5;
  };
  const tableHead = () => {
    row([t.description, t.quantity, t.unitPrice, t.vat, t.exVat, t.incVat], {
      bold: true,
      color: MUTED,
    });
    rule(y, INK);
    y += 6;
  };
  const room = (height: number): boolean => {
    if (y + height <= BOTTOM) return false;
    pdf.addPage();
    y = PAGE.margin;
    return true;
  };
  tableHead();
  for (const line of document.lines) {
    const name = line.kind === "delivery" ? t.delivery : `${line.name} (CNK ${line.cnk})`;
    pdf.font("regular").fontSize(9);
    const height = pdf.heightOfString(printable(name), { width: COLUMNS[0].width });
    if (room(height + 12)) tableHead();
    row([
      name,
      String(line.quantity),
      company
        ? unitMoney.format(Number(unitPriceExVat(line)))
        : euros(line.unitPriceCents - vatPartCents(line.unitPriceCents, line.vatRateBp)),
      percent(line.vatRateBp),
      euros(line.lineTotalCents - line.vatCents),
      euros(line.lineTotalCents),
    ]);
    rule(y);
    y += 6;
  }

  // ── VAT per rate, then the totals: kept together on one page ──
  room(60 + document.vatTotals.length * 18 + 130);
  y += 12;
  const amounts = (cells: readonly [string, string, string], bold = false) => {
    const xs = [
      { x: 236, width: 90 },
      { x: 330, width: 118 },
      { x: 452, width: RIGHT - 452 },
    ] as const;
    let bottom = y;
    cells.forEach((cell, index) => {
      const at = xs[index];
      if (!at) return;
      bottom = Math.max(
        bottom,
        write(cell, at.x, y, { ...at, align: "right", size: 9, bold, color: bold ? MUTED : INK }),
      );
    });
    y = bottom + 4;
  };
  amounts([t.vatRate, t.vatBase, t.vatAmount], true);
  for (const total of document.vatTotals) {
    amounts([percent(total.vatRateBp), euros(total.baseCents), euros(total.vatCents)]);
  }
  y += 10;
  const total = (label: string, cents: number, bold = false) => {
    const size = bold ? 12 : 9.5;
    write(label, 220, y, { width: 228, align: "right", bold, size });
    y = write(euros(cents), 452, y, { width: RIGHT - 452, align: "right", bold, size }) + 4;
  };
  total(t.totalExVat, document.totalCents - document.vatCents - document.roundingCents);
  total(t.totalVat, document.vatCents);
  if (document.roundingCents !== 0) total(t.rounding, document.roundingCents);
  y += 2;
  total(credit ? t.totalCredited : t.total, document.totalCents, true);

  y += 16;
  if (credit) {
    y = write(t.creditNoteNote, PAGE.margin, y, { width: WIDTH }) + 4;
    y = write(t.creditVatNote, PAGE.margin, y, { width: WIDTH, color: MUTED });
  } else {
    y = write(fill(t.paidNote, { date: day(document.paidOn) }), PAGE.margin, y, { width: WIDTH });
  }
  if (company) write(t.peppolCopy, PAGE.margin, y + 4, { width: WIDTH, color: MUTED });

  // ── footer ──
  const { count: pages } = pdf.bufferedPageRange();
  for (let page = 0; page < pages; page++) {
    pdf.switchToPage(page);
    // the footer sits in the bottom margin: without this pdfkit would start a new page for it
    pdf.page.margins.bottom = 0;
    const at = PAGE.height - 44;
    write(`${seller.name} · ${seller.vatNumber} · ${document.reference}`, PAGE.margin, at, {
      width: WIDTH - 100,
      size: 8,
      color: MUTED,
    });
    write(fill(t.page, { page: String(page + 1), pages: String(pages) }), RIGHT - 100, at, {
      width: 100,
      size: 8,
      color: MUTED,
      align: "right",
    });
  }
  pdf.end();
  return done;
}
