/**
 * Vlna 25 kolo 10 (a21g, nález cizího agenta T04 6): slepá díra Ø6 ↧10 v čele s Hirthovými drážkami (čelo drážkami celé
 * odebrané, hřebeny pod rovinou čela) – `měřit díry` i `kontrola díry` hlásí hloubku od roviny vstupu prvku díry (10),
 * délku válcové části uvádí vedle; díra zadaná nad dílem se neprodlouží. Syntetický náboj, žádná síť.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";

async function run(lines: string[]) {
  const E = await engine(true);
  const w = E.newWorkspace();
  const r = await E.runReport(w, lines.join("\n"), E.host());
  return E.formatRun(r, { protocol: "full" });
}
const HUB = ['nový díl "Náboj"', "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z"];
const HIRTH = ["skica YZ odsazení 19: čára -3 70 3 70 0 67 uzavřít", "vysunout 22 odebrat", "pole kruhové 36 osa Z"];

describe("a21g: hloubka díry od roviny vstupu prvku (čelo s Hirthem)", () => {
  it("díra Ø6 hloubka 10 v čele s drážkami: měřit díry = 10 od roviny Z 70, válcová část vedle", async () => {
    const out = await run([...HUB, ...HIRTH, "díra 6 hloubka 10 v 30 0 70", "pole kruhové 2 osa Z", "měřit díry", "kontrola díry"]);
    // dřív: entry=30,0,69.733 depth=9.733mm (hloubka válcové části pod hřebeny drážek)
    expect(out).toMatch(/D1 d=6mm [^\n]*entry=-30,0,70 drill=0,0,-1 through=0 depth=10mm cyl=9\.733mm/);
    expect(out).toMatch(/D2 d=6mm [^\n]*entry=30,0,70 drill=0,0,-1 through=0 depth=10mm cyl=9\.733mm/);
    expect(out).toMatch(/D2 Ø 6 mm: vstup \[30; 0; 70\] · slepá, hloubka 10 mm · hloubka od roviny vstupu prvku „Díra 1“, válcová část 9,733 mm/);
    expect(out).not.toMatch(/depth=9\.733/);
    // tabulka děr kontroly (JSON data.holes[]) totéž
    expect(out.match(/^ {2}hole d=6 depth=10 /gm)?.length).toBe(2);
  }, 600_000);

  it("čelo bez drážek: hloubka beze změny, bez údaje válcové části", async () => {
    const out = await run([...HUB, "díra 6 hloubka 10 v 30 0 70", "měřit díry"]);
    expect(out).toMatch(/D1 d=6mm [^\n]*entry=30,0,70 [^\n]*depth=10mm bottom/);
    expect(out).not.toMatch(/cyl=|válcová část/);
  }, 600_000);

  it("díra zadaná nad dílem (bod vrtání Z 72, čelo Z 70) se neprodlouží: hloubka 8 = materiál", async () => {
    const out = await run([...HUB, "díra 6 hloubka 10 v 30 0 72", "měřit díry"]);
    expect(out).toMatch(/D1 d=6mm [^\n]*entry=30,0,70 [^\n]*depth=8mm bottom/);
    expect(out).not.toMatch(/cyl=/);
  }, 600_000);
});
