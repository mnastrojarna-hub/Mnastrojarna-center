import { describe, expect, it } from "vitest";
import { ANSWER_RULES, businessGlossary, formatSchema } from "./knowledge";

describe("znalosti asistenta", () => {
  it("pravidla: přesná odpověď, úplná data, žádné nabídky navíc", () => {
    expect(ANSWER_RULES).toContain("PŘESNĚ");
    expect(ANSWER_RULES).toContain("Nikdy neodpovídej z neúplných dat");
    expect(ANSWER_RULES).toContain("Chcete, abych");
  });
  it("slovník zná firemní pojmy a pohledy", () => {
    const g = businessGlossary();
    for (const w of ["asistent.zakazky", "asistent.nabidky", "asistent.faktury_vydane", "asistent.faktury_prijate",
      "po_splatnosti", "vyrabi_se_bez_objednavky", "chybi_podepsany_dodaci_list", "nedodano", "not archivovana", "not stornovana"]) expect(g).toContain(w);
  });
  it("popis dat: pohledy asistenta první, typy zkrácené, odkazy na tabulky", () => {
    const s = formatSchema([
      { schema: "public", name: "orders", view: false, comment: null, columns: [{ name: "id", type: "uuid", ref: null }, { name: "customer_id", type: "uuid", ref: "customers" }, { name: "created_at", type: "timestamp with time zone", ref: null }] },
      { schema: "asistent", name: "zakazky", view: true, comment: null, columns: [{ name: "cislo", type: "text", ref: null }] },
    ]);
    expect(s.indexOf("asistent.zakazky [pohled]: cislo text")).toBeGreaterThan(0);
    expect(s.indexOf("asistent.zakazky")).toBeLessThan(s.indexOf("orders: id uuid, customer_id uuid→customers, created_at timestamptz"));
    expect(formatSchema(null)).toContain("Popis dat");
  });
});
