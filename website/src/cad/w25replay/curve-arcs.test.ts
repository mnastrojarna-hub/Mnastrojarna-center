/**
 * Vlna 25 kolo 6 (stopa replay, nález cizí T04/4): R16 na průsečnici ploch. Syntetický náboj – rotace profilu s kuželovou
 * plochou a 16 svislých děr Ø8 skrz kužel: průmět průsečnice díra × kužel v předním pohledu dřív dal „oblouk“ R10,664 se
 * středem mimo díl → ✗ drawing.arc-center a `výkres dokótovat` ho nevyřešil. Teď je to průsečnice (curve-arcs.ts): R16 ho
 * nekontroluje, `výkres stav` ho uvede jako nezkontrolovanou průsečnici a list projde.
 */
import { describe, expect, it } from "vitest";
import { engine } from "./fresh-session";

const HUB = ['nový díl "Náboj"', "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "díra 8 skrz polárně Ø216 11,25", "pole kruhové 16"];

describe("R16: průsečnice díra × kužel není oblouk dílu", () => {
  it("výkres A0 + dokótovat: žádné ✗ drawing.arc-center, průsečnice není oblouk dílu", async () => {
    const E = await engine(false);
    const ws = E.newWorkspace();
    const out = E.formatRun(await E.runReport(ws, [...HUB, "výkres A0 pohledy přední,horní,iso", "výkres řez XZ", "kótovat", "výkres dokótovat", "výkres stav"].join("\n"), E.host()), { protocol: "full" });
    expect(out).not.toMatch(/drawing\.arc-center/);
    expect(out).not.toMatch(/R10,664/);
    // rychlý průmět (MO28-11) falešný oblouk z průsečnice už nevytvoří – R16 nemá co hlásit; přesný průmět ho uvede jako nezkontrolovaný
    expect(out).not.toMatch(/Středy oblouků \(R16\): .*(chybí|bez určeného středu)/);
    expect(out).toMatch(/Kontrola kót: velikosti (\d+)\/\1/);
  }, 600_000);
  it("oblouky dílu (drážka pro pero, zaoblení osazení – válce a anuloidy) R16 dál kontroluje", async () => {
    const E = await engine(false);
    const ws = E.newWorkspace();
    const SHAFT = ['nový díl "Hřídel"', "skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít", "rotovat osa X", "skica XY odsazení 15: drážka 30 8 v 58 0", "vysunout 4 odebrat obráceně", "zaoblit 1 hrany kruhové poloměr 12,5", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat", "výkres stav"];
    const out = E.formatRun(await E.runReport(ws, SHAFT.join("\n"), E.host()), { protocol: "full" });
    expect(out).toMatch(/Středy oblouků \(R16\): [1-9]\d*\/[1-9]\d* určeno/);
    expect(out).not.toMatch(/průsečnice ploch/);
  }, 600_000);
});
