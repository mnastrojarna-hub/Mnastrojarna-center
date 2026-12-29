import { describe, expect, it } from "vitest";
import { cleanDocEdit, describeDocEdit, type DocEditPatch } from "./doc-edit";

const item = { description: "Hřídel", quantity: 2, unit: "ks", unitPrice: 100, vatRate: 21 };
const base = { issueDate: "2026-12-01", taxableDate: "2026-12-01", dueDate: "2026-12-15", customerOrderNumber: "", note: "", items: [item] };

describe("cleanDocEdit", () => {
  it("faktura: projde a očistí", () => {
    const r = cleanDocEdit("faktura", { ...base, customerOrderNumber: "  PO  123 ", items: [{ ...item, description: " Hřídel  A ", quantity: "2.5" }] });
    expect(r.ok && r.patch.customerOrderNumber).toBe("PO 123");
    expect(r.ok && r.patch.items[0]).toMatchObject({ description: "Hřídel A", quantity: 2.5, unitPrice: 100 });
  });
  it("faktura: chyby vstupu", () => {
    expect(cleanDocEdit("faktura", { ...base, issueDate: "1. 12." })).toMatchObject({ ok: false });
    expect(cleanDocEdit("faktura", { ...base, dueDate: "2026-11-30" })).toMatchObject({ ok: false, error: "Splatnost nemůže být před datem vystavení." });
    expect(cleanDocEdit("faktura", { ...base, items: [] })).toMatchObject({ ok: false });
    expect(cleanDocEdit("faktura", { ...base, items: [{ ...item, description: " " }] })).toMatchObject({ ok: false, error: "Položka 1 nemá název." });
    expect(cleanDocEdit("faktura", { ...base, items: [{ ...item, quantity: 0 }] })).toMatchObject({ ok: false });
    expect(cleanDocEdit("faktura", { ...base, items: [{ ...item, unitPrice: -1 }] })).toMatchObject({ ok: false });
  });
  it("dodací list: bez cen a bez splatnosti", () => {
    const r = cleanDocEdit("dodaci_list", { issueDate: "2026-12-01", items: [{ description: "Díl", quantity: 3, unit: "" }] });
    expect(r).toMatchObject({ ok: true, patch: { dueDate: null, taxableDate: null, items: [{ description: "Díl", quantity: 3, unit: "ks", unitPrice: 0 }] } });
  });
});

describe("describeDocEdit", () => {
  it("vyjmenuje změny", () => {
    const after: DocEditPatch = { ...base, issueDate: "2026-12-03", customerOrderNumber: "PO-9", items: [{ ...item, description: "Hřídel B" }, item] };
    expect(describeDocEdit(base, after, "faktura")).toEqual(["datum vystavení 1. 12. 2026 → 3. 12. 2026", "číslo objednávky — → PO-9", "2 položky"]);
    expect(describeDocEdit(base, { ...base }, "faktura")).toEqual([]);
  });
});
