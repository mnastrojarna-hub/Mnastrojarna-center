import { describe, expect, it } from "vitest";
import { computeRebates, isFinishedQuarter, parseQuarter, quarterKey, quarterOf, quarterRange, rebatesCsv, shiftQuarter, totalsOf, type RebateJobInput, type RebateSetting } from "./model";

const S = (p: Partial<RebateSetting> = {}): RebateSetting => ({ customerId: "c1", customerName: "Vorsch", percent: 3, validFrom: null, active: true, note: null, ...p });
const J = (p: Partial<RebateJobInput> = {}): RebateJobInput => ({
  customerId: "c1", jobId: "j1", jobNumber: "Z-2026-001", jobTitle: "Díl", invoiceNumber: "FV-1", paidOn: "2026-11-10", jobValue: 100000, ...p,
});

describe("Slevy zákazníkům", () => {
  it("kvartály", () => {
    expect(quarterOf("2026-12-11")).toEqual({ year: 2026, quarter: 4 });
    expect(quarterRange({ year: 2026, quarter: 1 })).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(shiftQuarter({ year: 2026, quarter: 1 }, -1)).toEqual({ year: 2025, quarter: 4 });
    expect(shiftQuarter({ year: 2026, quarter: 4 }, 1)).toEqual({ year: 2027, quarter: 1 });
    expect(quarterKey(parseQuarter("2026-Q2", "2026-12-11"))).toBe("2026-Q2");
    expect(quarterKey(parseQuarter("nesmysl", "2026-12-11"))).toBe("2026-Q4");
    expect(isFinishedQuarter({ year: 2026, quarter: 3 }, "2026-12-11")).toBe(true);
    expect(isFinishedQuarter({ year: 2026, quarter: 4 }, "2026-12-11")).toBe(false);
  });
  it("sleva z celé hodnoty zakázky bez DPH; počítá se z celkového základu", () => {
    const r = computeRebates([S()], [J(), J({ jobId: "j2", jobNumber: "Z-2026-002", jobValue: 33333.33, paidOn: "2026-10-01" })], { year: 2026, quarter: 4 });
    expect(r).toHaveLength(1);
    expect(r[0].jobsCount).toBe(2);
    expect(r[0].lines.map((l) => l.jobNumber)).toEqual(["Z-2026-002", "Z-2026-001"]);
    expect(r[0].baseAmount).toBe(133333.33);
    expect(r[0].rebateAmount).toBe(4000);
  });
  it("jen zakázky zaplacené v kvartálu, od „platí od“, jen aktivní slevy a jen svůj zákazník", () => {
    const jobs = [J({ paidOn: "2026-09-30" }), J({ jobId: "j2", paidOn: "2026-10-05" }), J({ jobId: "j3", paidOn: "2026-11-20" }), J({ jobId: "j4", customerId: "c2" })];
    const q = { year: 2026, quarter: 4 };
    expect(computeRebates([S({ validFrom: "2026-11-01" })], jobs, q)[0].lines.map((l) => l.jobId)).toEqual(["j3"]);
    expect(computeRebates([S({ active: false })], jobs, q)).toHaveLength(0);
    expect(computeRebates([S()], jobs, q)[0].jobsCount).toBe(2);
  });
  it("zakázka bez hodnoty = 0 a upozornění", () => {
    const r = computeRebates([S()], [J({ jobValue: null })], { year: 2026, quarter: 4 });
    expect(r[0].lines[0]).toMatchObject({ baseAmount: 0, rebate: 0, warning: "zakázka nemá hodnotu" });
  });
  it("součty a CSV", () => {
    const items = computeRebates([S(), S({ customerId: "c2", customerName: "Alfa" })], [J(), J({ jobId: "j9", jobNumber: "Z-2026-009", customerId: "c2", jobValue: 10000 })], { year: 2026, quarter: 4 });
    const t = totalsOf(items);
    expect(t).toMatchObject({ customers: 2, jobs: 2, baseAmount: 110000, rebateAmount: 3300, open: 3300 });
    const csv = rebatesCsv([{ quarter: { year: 2026, quarter: 4 }, items }]);
    expect(csv).toContain("2026-Q4;Alfa;3,00;Z-2026-009");
    expect(csv).toContain("CELKEM (zakázek: 1)");
  });
});
