import { describe, expect, it } from "vitest";
import { jobVatOf, paymentNetFromGross, toGross, toNet } from "./vat";

describe("DPH zakázky pro úhrady", () => {
  it("poměr z faktury", () => {
    const v = jobVatOf({ subtotal: 10000, total: 12100 });
    expect(v.ratio).toBeCloseTo(1.21);
    expect(v.invoiceGross).toBe(12100);
    expect(v.ratePct).toBe(21);
  });
  it("faktura bez DPH (přenesená daňová povinnost) → poměr 1", () => {
    expect(jobVatOf({ subtotal: 5000, total: 5000 }).ratio).toBe(1);
  });
  it("bez faktury výchozí sazba 21 %", () => {
    const v = jobVatOf(null);
    expect(v.ratio).toBeCloseTo(1.21);
    expect(v.invoiceGross).toBeNull();
  });
  it("přepočty", () => {
    expect(toGross(48000, 1.21)).toBe(58080);
    expect(toNet(58080, 1.21)).toBe(48000);
    expect(toGross(null, 1.21)).toBeNull();
  });
  it("doplatek zbytku s DPH = přesně zbytek bez DPH (žádný haléřový dluh)", () => {
    // zbývá 3333,33 bez DPH = 4033,33 s DPH
    expect(paymentNetFromGross(4033.33, 1.21, 3333.33)).toBe(3333.33);
    expect(paymentNetFromGross(4033, 1.21, 3333.33)).toBe(3333.33);
    expect(paymentNetFromGross(1210, 1.21, 3333.33)).toBe(1000);
  });
});
