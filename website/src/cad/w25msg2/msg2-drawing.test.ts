/**
 * Vlna 25 kolo 10 (stopa msg2): výkresové body cizího agenta na syntetických dílech (neutrální názvy, vlastní geometrie).
 *  - T02: kapsa 30 × 20 shora – přední pohled psal „↧20“ (šířka kapsy se značkou hloubky); hloubka jen u pohledu, ke kterému
 *    se kapsa otevírá (drawing-dims.ts `opensToward`);
 *  - T04-3: tabulka „Kóty k potvrzení zákazníkem“ přetékala na A0 přes rám – teď samostatná tabulka r23 bez překryvu a s posunem;
 *  - T04 a10: kóta polohy díry od tečné hrany osazení (náboj s drážkami) – hodnota geometricky správná → „není chyba“.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";

async function run(lines: string[]) {
  const E = await engine(true);
  const r = await E.runReport(E.newWorkspace(), lines.join("\n"), E.host());
  return E.formatRun(r, { protocol: "full" });
}
/** poslední řádek pohledu z `výkres stav` („  přední: …“) */
const viewLine = (out: string, v: string) => [...out.matchAll(new RegExp(`^ {2}${v}: (.*)$`, "gm"))].map((m) => m[1]).pop() ?? "";

const HUB = ['nový díl "Naboj"', "skica XZ: čára 15 0 100 0 100 10 35 40 35 60 15 60 uzavřít", "rotovat 360 osa Z"];

describe("w25 msg2 – výkres (T02, T04)", () => {
  it("T02: kapsa shora 30 × 20 hl. 5 – hloubka ↧5 jen v horním pohledu, přední pohled bez „↧20“", async () => {
    const out = await run(['nový díl "Deska"', "kvádr 100 60 10", "kvádr 30 20 10 střed v 50 30 10 odebrat", "výkres A4 pohledy přední,horní", "kótovat", "výkres dokótovat", "výkres stav"]);
    expect(viewLine(out, "horní")).toMatch(/↧5\b/);
    expect(viewLine(out, "přední"), out).not.toMatch(/↧/);
    expect(out).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
  }, 600_000);

  it("T02 kontrola: drážka otevřená k přednímu pohledu má hloubku ↧20 v předním pohledu (správně)", async () => {
    const out = await run(['nový díl "Deska"', "kvádr 100 60 10", "kvádr 30 20 4 v 35 0 3 odebrat", "výkres A4 pohledy přední,horní", "kótovat", "výkres dokótovat", "výkres stav"]);
    expect(viewLine(out, "přední")).toMatch(/↧20\b/);
  }, 600_000);

  it("T04-3: tabulka r23 na A0 bez překryvu s rámem; posun r23 se uloží, posun mimo rám ohlásí ⚠", async () => {
    const out = await run([...HUB, "díra 7 skrz v 90 0 12", "pole kruhové 12 osa Z", "díra 5 hloubka 8 v 25 0 60", "pole kruhové 2 osa Z", "výkres A0 pohledy přední,horní,iso rozmístění nahoře", "výkres řez XZ odsazení 0", "kótovat", "výkres dokótovat", "kóta a8 doplní zákazník poloha", "kóta a7 doplní zákazník poloha", "výkres stav", 'výkres upravit r23 posun="-600 0"', "výkres stav", 'výkres upravit r23 posun="0 900"', "výkres stav"]);
    expect(out.slice(0, out.indexOf("L17 "))).not.toMatch(/drawing\.overlap/);
    const pos = [...out.matchAll(/Tabulka „Kóty k potvrzení zákazníkem“ \(id r23\): x (-?\d+)…\d+, y (-?\d+)…/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(pos).toHaveLength(3);
    // kolo 11 (drw): tabulka hledá místo s odstupem od pohledů (místo pro kóty) – na tomto listu vpravo nahoře, posun proto doleva; `rozmístění nahoře` drží rozvržení, pro které jsou posuny zadané (vlna 27: nový list jinak pohledy vyváží)
    expect(pos[1]).toEqual([pos[0][0] - 600, pos[0][1]]);
    expect(out).toMatch(/upravena tabulka r23 \(Kóty k potvrzení zákazníkem\): posun 0 900 \(celkem [−-]600 900\)/);
    expect(out).toMatch(/^⚠ L18 drawing\.warning .*\(r23\) přesahuje rám/m);
    expect(out).not.toMatch(/^⚠ L1[46] drawing\.warning .*\(r23\)/m);
  }, 900_000);

  it("T04 a10 (není chyba): poloha díry X 25 kótovaná od tečné hrany osazení Ø70 = 25 − (−35) = 60", async () => {
    const out = await run([...HUB, "skica YZ odsazení 14: čára -2,5 60 2,5 60 0 57,5 uzavřít", "vysunout 22 odebrat", "pole kruhové 30 osa Z", "díra 5 hloubka 8 v 25 0 60", "pole kruhové 2 osa Z", "výkres A2 pohledy přední,horní,iso", "výkres řez XZ odsazení 0", "kótovat", "výkres dokótovat", "výkres stav"]);
    expect(out).toMatch(/a\d+ 60 \(poloha Díra 1 – X 25\)/);
    expect(out).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
  }, 900_000);
});
