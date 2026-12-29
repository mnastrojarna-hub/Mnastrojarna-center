/** Vlna 26 (N20-10): samostatný 2D list a revize jeho modelu – jen upozornění, list se nemění. */
import { describe, expect, it } from "vitest";
import { testKit } from "./testkit";

const L = ['nový díl "Příruba"', "kvádr 60 40 10 v 0 0 0", '2d nový "Příruba – list"', "2d obdélník 0,0 60,40", '2d zdroj "Příruba"'];
const codes = (x: { r: { entries: { code?: string; text: string }[] } }) => x.r.entries.filter((e) => e.code === "draft.outdated").map((e) => e.text);

describe("list je starší než model (N20-10)", () => {
  it("po změně dílu to hlásí stav i tisk s oběma revizemi; po potvrzení ne; kresba beze změny", async () => {
    const run = await testKit();
    const ok = await run([...L, "2d stav"]);
    expect(ok.errors).toEqual([]);
    expect(codes(ok)).toEqual([]);
    expect(ok.txt).toContain("list odpovídá nynějšímu modelu");
    const x = await run([...L, 'záložka "Příruba"', "díra 8 skrz v 30 20 10", 'záložka "Příruba – list"', "2d stav", "2d tisk"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    expect(codes(x).length).toBeGreaterThan(0);
    expect(codes(x)[0]).toMatch(/„Příruba“: nakreslen podle r·\S+ .*model je teď r·/);
    expect(x.doc.draft!.entities.length).toBe(ok.doc.draft!.entities.length);
    const y = await run([...L, 'záložka "Příruba"', "díra 8 skrz v 30 20 10", 'záložka "Příruba – list"', "2d zdroj potvrdit", "2d stav"]);
    expect(y.txt).toContain("potvrzeno: list odpovídá modelu „Příruba“");
    expect(codes(y)).toEqual([]);
  }, 120_000);
  it("změna materiálu a čísla = jen údaje; zavřený nebo neznámý model se netváří jako shoda", async () => {
    const run = await testKit();
    const x = await run([...L, 'záložka "Příruba"', "materiál 1.0570", 'záložka "Příruba – list"', "2d stav"]);
    expect(codes(x)[0]).toContain("změnil se název, číslo nebo materiál");
    const y = await run([...L, 'zavřít záložku "Příruba"', "2d zdroj"]);
    expect(y.txt).toContain("není otevřený, revizi nejde porovnat");
    const z = await run([...L.slice(0, 4), '2d zdroj "Víko"']);
    expect(z.errors[0].text).toContain("„Víko“ není otevřený v záložce – otevřené: „Příruba“");
  }, 120_000);
});
