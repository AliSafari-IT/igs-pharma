// Catalogue file import (igs-pharma#276), the pure part: decoding, CSV quirks, header mapping,
// row checks. No database.
import { describe, expect, it } from "vitest";

import {
  MAX_IMPORT_FILE_ROWS,
  decodeImportFile,
  detectMapping,
  isStockHeader,
  mapImportRows,
  mappingProblem,
  marksMedicine,
  parseImportFile,
  parseImportPrice,
  parseImportVat,
} from "./parse";

const parse = (text: string) => {
  const result = parseImportFile(text);
  if (!result.ok) throw new Error(result.error);
  return result.file;
};

describe("decodeImportFile", () => {
  it("reads UTF-8 and drops the BOM", () => {
    const bytes = new TextEncoder().encode("﻿cnk;naam\n1234567;Crème");
    expect(decodeImportFile(bytes)).toBe("cnk;naam\n1234567;Crème");
  });

  it("falls back to Windows-1252 when the bytes are not UTF-8 (Excel's CSV)", () => {
    // "Crème" in Windows-1252: è = 0xE8, invalid as UTF-8 on its own
    const bytes = Uint8Array.from([0x43, 0x72, 0xe8, 0x6d, 0x65, 0x20, 0x80]);
    expect(decodeImportFile(bytes)).toBe("Crème €");
  });
});

describe("parseImportFile", () => {
  it("detects the separator: semicolon, comma or tab", () => {
    expect(parse("cnk;naam\n1;a").headers).toEqual(["cnk", "naam"]);
    expect(parse("cnk,naam\n1,a").headers).toEqual(["cnk", "naam"]);
    expect(parse("cnk\tnaam\n1\ta").headers).toEqual(["cnk", "naam"]);
  });

  it("handles quotes, doubled quotes, separators and line breaks inside quotes, CRLF", () => {
    const file = parse('cnk;naam\r\n1234567;"Zalf; ""extra"" sterk"\r\n7654321;"twee\nregels"\r\n');
    expect(file.rows).toEqual([
      { line: 2, cells: ["1234567", 'Zalf; "extra" sterk'] },
      { line: 3, cells: ["7654321", "twee\nregels"] },
    ]);
  });

  it("skips blank lines and keeps the real line numbers", () => {
    const file = parse("\ncnk;naam\n\n1234567;a\n;\n7654321;b\n");
    expect(file.rows.map((r) => r.line)).toEqual([4, 6]);
  });

  it("refuses an empty file, a header without lines, an open quote, too many lines", () => {
    expect(parseImportFile("")).toEqual({ ok: false, error: "catalog.import_file_empty" });
    expect(parseImportFile("cnk;naam\n")).toEqual({
      ok: false,
      error: "catalog.import_file_empty",
    });
    expect(parseImportFile('cnk;naam\n1;"open')).toEqual({
      ok: false,
      error: "catalog.import_file_malformed",
    });
    const big = `cnk\n${"1\n".repeat(MAX_IMPORT_FILE_ROWS + 1)}`;
    expect(parseImportFile(big)).toEqual({ ok: false, error: "catalog.import_too_many_rows" });
  });
});

describe("detectMapping", () => {
  it("maps Dutch, French and English headers, accents and spacing ignored", () => {
    expect(
      detectMapping(["CNK-code", "EAN", "Benaming NL", "Dénomination FR", "Prix public", "TVA %"]),
    ).toEqual({ cnk: 0, gtin: 1, nameNl: 2, nameFr: 3, price: 4, vat: 5 });
  });

  it("leaves out what it does not recognise; a stock column is recognised as stock", () => {
    expect(detectMapping(["Code", "Voorraad"])).toEqual({});
    expect(isStockHeader("Voorraad")).toBe(true);
    expect(isStockHeader("Stock")).toBe(true);
    expect(isStockHeader("Prijs")).toBe(false);
  });

  it("reports a missing CNK or name column", () => {
    expect(mappingProblem({ nameNl: 1, nameFr: 2 })).toBe("catalog.import_cnk_column_missing");
    expect(mappingProblem({ cnk: 0, nameNl: 1 })).toBe("catalog.import_name_column_missing");
    expect(mappingProblem({ cnk: 0, nameNl: 1, nameFr: 2 })).toBeNull();
  });
});

describe("prices and VAT", () => {
  it("reads euros with a decimal comma or dot, thousands, a euro sign", () => {
    expect(parseImportPrice("12,49")).toBe(1249);
    expect(parseImportPrice("12.49")).toBe(1249);
    expect(parseImportPrice("€ 12,5")).toBe(1250);
    expect(parseImportPrice("1.249,00")).toBe(124_900);
    expect(parseImportPrice("1,249.00")).toBe(124_900);
    expect(parseImportPrice("12")).toBe(1200);
  });

  it("refuses what is not a positive amount with at most two decimals", () => {
    for (const v of ["", "abc", "0", "-3", "1,999", "12,345"])
      expect(parseImportPrice(v)).toBeNull();
  });

  it("reads the VAT rate in its usual spellings", () => {
    expect(parseImportVat("6")).toBe("BE_6");
    expect(parseImportVat("6 %")).toBe("BE_6");
    expect(parseImportVat("6,00")).toBe("BE_6");
    expect(parseImportVat("0.21")).toBe("BE_21");
    expect(parseImportVat("12")).toBeNull();
    expect(parseImportVat("")).toBeNull();
  });

  it("recognises a medicine in a product-type column", () => {
    expect(marksMedicine("Geneesmiddel")).toBe(true);
    expect(marksMedicine("Médicament OTC")).toBe(true);
    expect(marksMedicine("Cosmetica")).toBe(false);
  });
});

describe("mapImportRows", () => {
  const file = parse(
    [
      "cnk;ean;naam;nom;prijs;type",
      "1234567;5410000000019;Handcrème;Crème mains;6,49;Cosmetica",
      "234567;;Zalf;Pommade;;", // a spreadsheet dropped the leading zero
      "1234567;;Dubbel;Double;;",
      "12345678;;Te lang;Trop long;;",
      ";;Geen CNK;Pas de CNK;;",
      "7654321;;Siroop;Sirop;;Geneesmiddel",
      "7654322;;Alleen NL;;;",
      "7654323;123;Barcode;Code;;",
      "7654324;;Prijs;Prix;gratis;",
    ].join("\n"),
  );
  const rows = mapImportRows(file, detectMapping(file.headers));

  it("maps a good row: CNK, GTIN as 14 digits, names, price", () => {
    expect(rows[0]).toEqual({
      line: 2,
      cnk: "1234567",
      gtin: "05410000000019",
      names: { nl: "Handcrème", fr: "Crème mains" },
      priceCents: 649,
      vatHint: null,
    });
  });

  it("puts back a lost leading zero", () => {
    expect(rows[1]?.cnk).toBe("0234567");
    expect(rows[1]?.error).toBeUndefined();
  });

  it("refuses bad rows, each with its reason", () => {
    expect(rows.slice(2).map((r) => r.error)).toEqual([
      "cnk_duplicate",
      "cnk_invalid",
      "cnk_missing",
      "medicine",
      "name_fr_missing",
      "gtin_invalid",
      "price_invalid",
    ]);
  });
});
