import { describe, expect, it } from "vitest";
import { computeRebates, isFinishedQuarter, parseQuarter, quarterKey, quarterOf, quarterRange, rebatesCsv, shiftQuarter, totalsOf, type RebateJobInput, type RebateSetting } from "./model";

const S = (p: Partial<RebateSetting> = {}): RebateSetting => ({ supplierId: "s1", supplierName: "Kovo", percent: 3, base: "nakup", validFrom: null, active: true, note: null, ...p });
const J = (p: Partial<RebateJobInput> = {}): RebateJobInput => ({
  supplierId: "s1", jobId: "j1", jobNumber: "Z-2026-001", jobTitle: "Díl", customerName: "Bosch", invoiceNumber: "FV-1",
  paidOn: "2026-11-10", jobValue: 100000, invoiced: 0, ordered: 20000, ...p,
});

describe("Slevy dodavatelů", () => {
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
  it("základ z nákupu: faktury dodavatele mají přednost před objednávkou; sleva z celkového základu", () => {
    const r = computeRebates([S()], [J(), J({ jobId: "j2", jobNumber: "Z-2026-002", invoiced: 33333.33, ordered: 30000, paidOn: "2026-10-01" })], { year: 2026, quarter: 4 });
    expect(r).toHaveLength(1);
    expect(r[0].jobsCount).toBe(2);
    expect(r[0].lines.map((l) => l.source)).toEqual(["faktury", "objednavky"]);
    expect(r[0].baseAmount).toBe(53333.33);
    expect(r[0].rebateAmount).toBe(1600);
  });
  it("jen zakázky zaplacené v kvartálu, od „platí od“, jen aktivní slevy a jen svůj dodavatel", () => {
    const jobs = [J({ paidOn: "2026-09-30" }), J({ jobId: "j2", paidOn: "2026-10-05" }), J({ jobId: "j3", paidOn: "2026-11-20" }), J({ jobId: "j4", supplierId: "s2" })];
    const q = { year: 2026, quarter: 4 };
    expect(computeRebates([S({ validFrom: "2026-11-01" })], jobs, q)[0].lines.map((l) => l.jobId)).toEqual(["j3"]);
    expect(computeRebates([S({ active: false })], jobs, q)).toHaveLength(0);
    expect(computeRebates([S()], jobs, q)[0].jobsCount).toBe(2);
  });
  it("základ z hodnoty zakázky", () => {
    const r = computeRebates([S({ base: "zakazka", percent: 1.5 })], [J()], { year: 2026, quarter: 4 });
    expect(r[0].baseAmount).toBe(100000);
    expect(r[0].rebateAmount).toBe(1500);
  });
  it("součty a CSV", () => {
    const items = computeRebates([S(), S({ supplierId: "s2", supplierName: "Alfa" })], [J(), J({ supplierId: "s2", ordered: 10000 })], { year: 2026, quarter: 4 });
    const t = totalsOf(items);
    expect(t).toMatchObject({ suppliers: 2, jobs: 1, baseAmount: 30000, rebateAmount: 900, open: 900 });
    const csv = rebatesCsv([{ quarter: { year: 2026, quarter: 4 }, items }]);
    expect(csv).toContain("2026-Q4;Alfa;3,00;z nákupu u dodavatele;Z-2026-001");
    expect(csv).toContain("CELKEM (1 zakázek)");
  });
});
