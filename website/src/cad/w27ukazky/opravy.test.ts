/**
 * Vlna 27 (UK27): chyby CADu nalezené při stavbě ukázkových modelů – rotace kolem osy kolmé na skicu, příruby krabice ohýbané
 * nadvakrát a oko šroubu DIN 580. Jen syntetická geometrie.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { materialClass } from "../agent-strict";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
const run = async (text: string) => {
  const r = finalizeReport(await runReport(new MemoryWorkspace(), text, host()), { full: true });
  return `${r.full ?? ""}\n${r.protocol}`;
};

describe("UK27-05: litina a pryž mají svou hustotu", () => {
  it.each([["EN-GJL-250", "litina"], ["CW614N", "mosaz"], ["GGG40", "litina"], ["NBR", "pryz"], ["FKM75", "pryz"], ["1.0577", "ocel"], ["C45", "ocel"]])("%s → %s", (d, c) => expect(materialClass(d)).toBe(c));
});

describe("UK27: opravy z ukázkových modelů", () => {
  it("rotace kolem osy kolmé na rovinu skici = srozumitelná chyba, ne platné těleso s nulovým objemem", async () => {
    const bad = await run(`nový díl "Kroužek"\nskica XZ: obdélník 5 10 v 20 0\nrotace 360 osa Y\nstav`);
    expect(bad).toContain("Osa rotace je kolmá na rovinu skici");
    expect(bad).not.toMatch(/solids=1 valid=1/);
    const ok = await run(`nový díl "Kroužek"\nskica XZ: obdélník 5 10 v 20 0\nrotace 360 osa Z\nstav`);
    expect(ok).not.toContain("Osa rotace je kolmá");
    expect(ok).toMatch(/solids=1/);
  }, 60_000);

  it("krabice ohýbaná nadvakrát: dvě příruby přes celou délku, pak zbylé dvě strany", async () => {
    // druhé dvě hrany mají boční plochu sloučenou s čely prvních přírub (dřív „tloušťková hrana“)
    const t = await run(`nový díl "Krabice"\nskica XY: čára -60 -40 60 -40 60 40 -60 40 uzavřít\nprvek sheet.base sketchId=$last t=1,5 r=1,5
prvek sheet.flange edges=E4;E10 length=20 angle=90 position=bendOutside\nprvek sheet.flange edges=E14;E23 length=20 angle=90 position=bendOutside\nstav`);
    expect(t).not.toContain("✗ ");
    expect(t).toMatch(/feat=4\/0\/0.*solids=1 valid=1/);
  }, 60_000);

  it("DIN 580: závěsný šroub je jedno těleso správné velikosti s průchozím okem", async () => {
    const t = await run(`normálie šroub s okem M12\nstav`);
    expect(t).toMatch(/solids=1 valid=1/);
    const m = /Rozměry: ([\d,]+) × ([\d,]+) × ([\d,]+) mm/.exec(t)!.slice(1).map((x) => Number(x.replace(",", ".")));
    expect(m[0]).toBeLessThan(60); // dřív kotouč Ø117
    expect(m[1]).toBeLessThan(30);
  }, 60_000);
});

describe("UK27: plocha dílu v podsestavě pravidlem", () => {
  it('+Z@"Název dílu" vybere plochu jmenovaného dílu, neznámý díl = chyba se jménem', async () => {
    const t = await run(`nový díl "Spodní deska"\nkvádr 40 40 10\nnový díl "Horní deska"\nkvádr 40 40 5\nnová sestava "Podsestava A"\nvložit "Spodní deska" v 0 0 0 ukotvit\nvložit "Horní deska" v 0 0 10 ukotvit
nový díl "Kostka"\nkvádr 10 10 10\nnová sestava "Celek"\nvložit "Podsestava A" v 0 0 0 ukotvit\nvložit "Kostka" v 5 5 60
sestava vazba kontakt "Kostka" -Z "Podsestava A" +Z@"Spodní deska"\nsestava vazba kontakt "Kostka" -Z "Podsestava A" +Z@"Jiná deska"`);
    expect(t).toMatch(/„Kostka“ poloha \[5; 5; 10\]/);
    expect(t).toContain("nemá díl „Jiná deska“");
  }, 60_000);
});
