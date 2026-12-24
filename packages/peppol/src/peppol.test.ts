import { describe, expect, it } from "vitest";

import {
  FAKE_NOT_ON_PEPPOL,
  FAKE_REFUSED,
  PeppolError,
  type PeppolMessage,
  createFakeAccessPoint,
} from "./index";

const message = (receiver: string): PeppolMessage => ({
  key: "document-1",
  receiver,
  type: "invoice",
  ubl: "<Invoice/>",
});

describe("the fake Access Point (#311)", () => {
  const fake = createFakeAccessPoint();

  it("delivers to any company, with one id per key", async () => {
    const receiver = "0208:0123456749";
    expect(await fake.lookup(receiver)).toBe(true);
    const first = await fake.send(message(receiver));
    expect(await fake.send(message(receiver))).toEqual(first);
    expect(await fake.status(first.id)).toEqual({ status: "delivered" });
  });

  it("has a company that is not on Peppol and one whose invoices are refused", async () => {
    expect(await fake.lookup(FAKE_NOT_ON_PEPPOL)).toBe(false);
    expect(await fake.lookup(FAKE_REFUSED)).toBe(true);
    const error = await fake.send(message(FAKE_REFUSED)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PeppolError);
    expect(error).toMatchObject({ refusal: "fake_refusal" });
    expect(String(error)).not.toContain("0000000196");
  });
});
