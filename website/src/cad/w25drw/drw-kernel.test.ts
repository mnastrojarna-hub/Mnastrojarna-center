/**
 * Vlna 25 kolo 11 (stopa drw): výkres a kóty k potvrzení – nálezy cizího agenta kola 10 (T02 Z1, T04 Z2) a odložený bod A18
 * integrace kola 10. Syntetická geometrie, neutrální názvy, bez sítě (hlášení nikam, sdílení žádné).
 *  (1) tabulka „Kóty k potvrzení zákazníkem“ (r23) nevytlačí celkovou kótu 60 z listu (w25drw/legend-fit.ts);
 *  (2) `výkres dokótovat` nesmaže „?“ u kóty doplní zákazník (w25drw/carry-q.ts) → předání K POTVRZENÍ, ne BLOKOVÁNO;
 *  (3) „?“ přežije upravit prvku + výkres přepočítat i nový proces (relace přes ws.save → loadWorkspace);
 *  (4) řez XZ středem kapsy: šířka kapsy 20 i celková 60 v horním pohledu (w25drw/cut-letter.ts, overall-corridor.ts).
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";

type E = Awaited<ReturnType<typeof engine>>;
const run = async (E: E, ws: ReturnType<E["newWorkspace"]>, h: ReturnType<E["host"]>, lines: string[]) => E.formatRun(await E.runReport(ws, lines.join("\n"), h), { protocol: "full" });
/** poslední řádek „  Id (výkres upravit …): a1 … · a2 …“ → id podle popisu */
function idOf(out: string, re: RegExp): string | undefined {
  const line = [...out.matchAll(/^ {2}Id \(výkres upravit[^:]*: (.*)$/gm)].pop()?.[1] ?? "";
  return line.split(" · ").find((x) => re.test(x.slice(x.indexOf(" ") + 1)))?.split(" ")[0];
}
const viewLine = (out: string, v: string) => [...out.matchAll(new RegExp(`^ {2}${v}: (.*)$`, "gm"))].map((m) => m[1]).pop() ?? "";
const placeLine = (out: string, v: string) => [...out.matchAll(new RegExp(`^ {2}${v} \\(x = .*na listu (.*)$`, "gm"))].map((m) => m[1]).pop() ?? "";

const PLATE = [
  'zadání "Deska 100 × 60 × 10; 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky; uprostřed horní plochy kapsa 30 × 20, hloubka kapsy na výkrese chybí; výkres A4"',
  "kvádr 100 60 10",
  "díra 8 skrz v 10 10",
  "pole 2 rozteč 80 směr X 2 rozteč 40 směr Y",
  "skica XY odsazení 10: obdélník 30 20 v 50 30",
  "vysunout 5 odebrat obráceně",
  "výkres A4 na šířku pohledy přední,horní,iso",
  "kótovat",
  "výkres dokótovat",
  "výkres nepředepsané ISO 2768-mK",
  "výkres stav vše",
];
const HUB = ["skica XZ: čára 15 0 100 0 100 10 35 40 35 60 15 60 uzavřít", "rotovat 360 osa Z", "díra 7 skrz v 90 0 12", "pole kruhové 12 osa Z", "výkres A3 pohledy přední,horní,iso", "kótovat", "výkres dokótovat", "výkres stav vše"];

describe("w25 drw – kóty k potvrzení a výkres", () => {
  it("(1)+(2) Z1: doplní zákazník u hloubky – 60 zůstane na listu, tabulka r23 bez vytlačení; dokótovat nechá „?“; předání K POTVRZENÍ", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host();
    await run(E, ws, h, ['zakázka začít model "Deska"']);
    const r0 = await run(E, ws, h, PLATE);
    expect(viewLine(r0, "horní")).toMatch(/↧5\b.* 60\b/);
    const depth = idOf(r0, /^↧5 \(horní\)$/);
    expect(depth, r0).toBeTruthy();
    const r1 = await run(E, ws, h, [`kóta ${depth} doplní zákazník`, "výkres stav vše"]);
    expect(r1).toMatch(/Tabulka „Kóty k potvrzení zákazníkem“ \(id r23\)/);
    expect(r1).not.toMatch(/drawing\.dims-incomplete/);
    expect(r1).not.toMatch(/nevešlo se/);
    expect(viewLine(r1, "horní")).toMatch(/↧5\?.* 60\b/);
    expect(r1).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(r1).toMatch(/Překryvy na listu: 0 /);
    // tabulka nepřeuspořádala pohledy (dřív se horní pohled posunul doleva a 60 vypadla)
    expect(placeLine(r1, "horní")).toBe(placeLine(r0, "horní"));
    // (2) dokótovat nesmaže „?“
    const r2 = await run(E, ws, h, ["výkres dokótovat", "výkres stav vše", "kóty zdroje"]);
    expect(viewLine(r2, "horní")).toMatch(/↧5\?/);
    expect(r2).not.toMatch(/dim\.unjustified|bez otazníku|NEZDŮVODNĚNÁ/);
    const r3 = await run(E, ws, h, ["předat pdf step"]);
    expect(r3).toMatch(/^= L\d+ value "[^"]+" state=k-potvrzeni .*unjustified=0 /m);
    expect(r3).not.toMatch(/dim\.unjustified|handover\.blocked/);
    expect(r3).toMatch(/^J .* missing=1 .*cmd=ok /m);
  }, 600_000);

  it("(3) Z2: „?“ přežije upravit prvku + výkres přepočítat (poloha i celá kóta) a nový proces", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host();
    await run(E, ws, h, ['nový díl "Naboj"']);
    const r0 = await run(E, ws, h, HUB);
    const holes = idOf(r0, /^12× Ø7 skrz/);
    expect(holes, r0).toBeTruthy();
    const r1 = await run(E, ws, h, [`kóta ${holes} doplní zákazník poloha`, "výkres stav vše"]);
    expect(r1).toMatch(/12× Ø7 skrz[^·]*\(poloha\?\)/);
    // změna polohy díry (přegenerování Chytrých kót) – značka zůstane
    const r2 = await run(E, ws, h, ['upravit "Díra 1" position=85;0;12', "výkres přepočítat", "výkres stav vše", "kóty zdroje"]);
    expect(r2, r2).toMatch(/12× Ø7 skrz[^·]*\(poloha\?\)/);
    expect(r2).not.toMatch(/dim\.unjustified|bez otazníku|NEZDŮVODNĚNÁ [1-9]/);
    // celá kóta „?“ a změna průměru (jiný text popisu) – „?“ se přenese na nový text
    const r3 = await run(E, ws, h, [`kóta ${holes} doplní zákazník`, 'upravit "Díra 1" position=90;0;12', 'upravit "Díra 1" diameter=6', "výkres přepočítat", "výkres stav vše", "kóty zdroje"]);
    expect(r3, r3).toMatch(/12× Ø6\? skrz/);
    expect(r3).not.toMatch(/dim\.unjustified|bez otazníku/);
    // nový proces: relace z bajtů, čerstvé moduly a jádro
    const bytes = ws.save();
    const E2 = await engine(true);
    const ws2 = E2.loadWorkspace(bytes);
    const r4 = await run(E2, ws2, E2.host(), ["výkres přepočítat", "výkres dokótovat", "výkres stav vše", "kóty zdroje"]);
    expect(r4, r4).toMatch(/12× Ø6\? skrz/);
    expect(r4).not.toMatch(/dim\.unjustified|bez otazníku/);
  }, 900_000);

  it("(4) A18: řez XZ středem kapsy – šířka kapsy 20 i celková 60 v horním pohledu, bez ⚠ nevešlo se", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host();
    await run(E, ws, h, ['nový díl "Deska"']);
    const r0 = await run(E, ws, h, ["kvádr 100 60 10", "díra 8 skrz v 10 10 10", "díra 8 skrz v 90 10 10", "díra 8 skrz v 10 50 10", "díra 8 skrz v 90 50 10", "kvádr 30 20 5 v 35 20 5 odebrat", "výkres A4 pohledy přední,horní,iso", "výkres dokótovat", "výkres stav vše"]);
    const floor = idOf(r0, /^↧5 \(horní\)$/);
    expect(floor, r0).toBeTruthy();
    const r1 = await run(E, ws, h, [`výkres smazat ${floor}`, "výkres řez XZ odsazení -30", "výkres kóta svisle pohled řez 40 5 40 10", "výkres stav vše"]);
    expect(viewLine(r1, "horní"), r1).toMatch(/^20 · .* 60$/);
    expect(r1).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(r1).not.toMatch(/nevešlo se|drawing\.dims-incomplete|kótujte ručně/);
    expect(r1).toMatch(/Překryvy na listu: 0 /);
  }, 600_000);
});
