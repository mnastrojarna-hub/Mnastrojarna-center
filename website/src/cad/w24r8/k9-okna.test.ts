/**
 * Vlna 24, kolo 8, stopa k9 – RES-Z8-OKNA: okno (průchozí výřez) a kapsa odebrané KVÁDREM nebo VÁLCEM (`… odebrat`) kontroluje
 * R8 modelem rovin / válců z tělesa – bez pojmenovaných položek velikosti jako u kapsy ze skici (z8). Ověřuje, že tím nevzniká
 * falešná zelená: list jen s polohou okna (jedna stěna) nebo bez šířky je ✗ a jmenuje chybějící stěnu / Ø; souřadnicové
 * kótování všech stěn (šířka plyne z rozdílu poloh – ISO 129-1) nebo poloha + šířka je ✓. Neutrální deska 120 × 80 × 20.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
const OVER = ["výkres kóta vodorovně pohled horní 0 0 120 0", "výkres kóta svisle pohled horní 0 0 0 80", "výkres kóta svisle pohled přední 0 0 0 20"];
const part = (tool: string, extra: string[]) => ['nový díl "Deska okno"', "kvádr 120 80 20", tool, "výkres A3 na šířku pohledy přední,horní", "kótovat nic", ...OVER, ...extra];
const BOX = "kvádr 50 30 20 v 20 20 0 odebrat"; // okno X 20…70, Y 20…50, skrz
const POCKET = "kvádr 50 30 8 v 20 20 12 odebrat"; // kapsa shora hloubky 8 (dno Z 12)
const CYL = "válec 20 20 v 60 40 0 osa Z odebrat"; // kruhové okno Ø20 se středem X 60, Y 40

const missing = (dc: { items: { status: string; label: string }[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => q.label);

describe("RES-Z8-OKNA – okno kvádrem / válcem `odebrat`: bez šířky ani s jednou stěnou není ✓", () => {
  it("okno kvádrem: jen polohy X 20 a Y 20 (bez šířky 50 / 30) → ✗ jmenuje stěny X 70 a Y 50", async () => {
    const r = await runLines(part(BOX, ["výkres kóta vodorovně pohled horní 0 20 20 20", "výkres kóta svisle pohled horní 20 0 20 20"]));
    const s = (await r.sheet())!;
    const m = missing(s.dc);
    expect(m.some((l) => /X 70/.test(l)), m.join(" | ")).toBe(true);
    expect(m.some((l) => /Y 50/.test(l)), m.join(" | ")).toBe(true);
    expect(s.dc.pos.ok).toBeLessThan(s.dc.pos.total);
  }, T);

  it("okno kvádrem: jen jedna stěna (X 20) → ✗", async () => {
    const r = await runLines(part(BOX, ["výkres kóta vodorovně pohled horní 0 20 20 20"]));
    const s = (await r.sheet())!;
    expect(missing(s.dc).length).toBeGreaterThanOrEqual(3);
  }, T);

  it("okno kvádrem: polohy + šířky (20, 50; 20, 30) → ✓; souřadnicově všechny stěny od kraje → ✓", async () => {
    const a = await runLines(part(BOX, ["výkres kóta vodorovně pohled horní 0 20 20 20", "výkres kóta vodorovně pohled horní 20 20 70 20", "výkres kóta svisle pohled horní 20 0 20 20", "výkres kóta svisle pohled horní 20 20 20 50"]));
    expect(missing((await a.sheet())!.dc)).toEqual([]);
    const b = await runLines(part(BOX, ["výkres kóta vodorovně pohled horní 0 20 20 20", "výkres kóta vodorovně pohled horní 0 25 70 25", "výkres kóta svisle pohled horní 20 0 20 20", "výkres kóta svisle pohled horní 25 0 25 50"]));
    expect(missing((await b.sheet())!.dc)).toEqual([]);
  }, T);

  it("kapsa kvádrem bez kóty hloubky → ✗ jmenuje dno (Z 12); s hloubkou → ✓", async () => {
    const dims = ["výkres kóta vodorovně pohled horní 0 20 20 20", "výkres kóta vodorovně pohled horní 20 20 70 20", "výkres kóta svisle pohled horní 20 0 20 20", "výkres kóta svisle pohled horní 20 20 20 50"];
    const a = await runLines(part(POCKET, dims));
    const m = missing((await a.sheet())!.dc);
    expect(m.some((l) => /Z 12/.test(l)), m.join(" | ")).toBe(true);
    const b = await runLines(part(POCKET, [...dims, "výkres kóta svisle pohled přední 20 12 20 20"]));
    expect(missing((await b.sheet())!.dc)).toEqual([]);
  }, T);

  it("kruhové okno válcem: jen polohy středu bez Ø → ✗ jmenuje Ø20; s Ø → ✓", async () => {
    const pos = ["výkres kóta vodorovně pohled horní 0 40 60 40", "výkres kóta svisle pohled horní 60 0 60 40"];
    const a = await runLines(part(CYL, pos));
    const m = missing((await a.sheet())!.dc);
    expect(m.some((l) => /Ø20/.test(l)), m.join(" | ")).toBe(true);
    const b = await runLines(part(CYL, [...pos, "výkres kóta průměr pohled horní střed 60 40"]));
    expect(missing((await b.sheet())!.dc)).toEqual([]);
  }, T);
});
