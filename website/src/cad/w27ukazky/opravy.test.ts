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
  it("prázdný první řádek neposune čísla řádků (kontrola díry nečte slova sousedního řádku)", async () => {
    const t = await run(`\n\nnový díl "D"\nkvádr 100 100 40\ndíra 13 skrz v 10 10 40\ndíra závit M14x1.5 hloubka 14 v 30 30 40`);
    expect(t).toMatch(/✓ L6 Díra 2/);
    expect(t).not.toMatch(/hole\.tap-diameter/);
  });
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

  it("DIN 580: límec dosedne na desku se závitem M12 – v kontrole kolizí jen závit", async () => {
    const t = await run(`nový díl "Deska"\nkvádr 60 60 10 v -30 -30 0\ndíra závit M12 skrz v 0 0 10\nnormálie šroub s okem M12\nnová sestava "S"\nvložit "Deska" v 0 0 0 ukotvit\nvložit "Šroub s okem M12" v 0 0 -4.35\nkolize`);
    expect(t).toContain("clash.thread");
    expect(t).not.toMatch(/clash\.(real|underhead|undetermined)/);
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

  it("slepé závitové díry proti sobě na jedné ose: na výkrese jsou popsané obě", async () => {
    const t = await run(`nový díl "Hranol"\nkvádr 40 40 80\ndíra závit M8 hloubka 20 v 20 20 80\ndíra závit M10 hloubka 20 v 20 20 0 směr 0 0 1\nvýkres A3 na šířku pohledy přední,horní,spodní\nvýkres kontrola kót`);
    expect(t).not.toMatch(/v geometrii nenalezena/);
    const same = await run(`nový díl "Hranol"\nkvádr 40 40 80\ndíra závit M8 hloubka 20 v 20 20 80\ndíra závit M8 hloubka 20 v 20 20 0 směr 0 0 1\nvýkres A3 na šířku pohledy přední,horní,spodní\nvýkres kontrola kót`);
    expect(same).not.toMatch(/v geometrii nenalezena/);
  }, 60_000);

  it("svar přes víc hran oběhne roh bez mezery, na konci drží na hraně (UK27-09)", async () => {
    const t = await run(`nový díl "Patka"\nkvádr 100 100 10\nkvádr 12 50 40 v 44 0 10 nové těleso "Žebro"\nsvar koutový a4 hrana u 44 25 10; 50 50 10; 56 25 10\nstav`);
    // 16 mm² × 112 mm + dva rohy (čtvrtkužel π·z³/12, z = 4·√2)
    expect(t).toMatch(/délka 112 mm .* objem 1,887 cm³/);
    expect(t).not.toMatch(/^[✗⚠]/m);
    // svar kolem stojiny: všechny čtyři rohy, smyčka hran nejde popořadě
    const k = await run(`nový díl "Patka"\nkvádr 100 100 10\nkvádr 12 50 40 v 44 25 10 nové těleso "Stojina"\nsvar koutový a4 hrana u 56 50 10 kolem\nstav`);
    expect(k).toMatch(/délka 124 mm .* objem 2,174 cm³/);
  }, 60_000);

  it("stejné slepé závity z obou čel mají popis v každém pohledu (UK27-09)", async () => {
    const t = await run(`nový díl "Hranol"\nkvádr 60 60 80\ndíra závit M8 hloubka 18 v 15 15 80 v 45 45 80\ndíra závit M8 hloubka 18 v 15 15 0 v 45 45 0 směr 0 0 1\nvýkres A2 na šířku pohledy přední,horní,spodní\nkótovat chytře díry souřadnicově\nvýkres stav`);
    expect(t).toMatch(/horní: .*2× M8-6H ↧18/);
    expect(t).toMatch(/spodní: .*2× M8-6H ↧18/);
  }, 60_000);

  it("vazba na díl uvnitř podsestavy: plocha pravidlem a název dílu s mezerami", async () => {
    const t = await run(`nový díl "Sloupek dlouhý"\nválec 20 60\nnový díl "Základová deska"\nkvádr 100 100 10\ndíra 20 skrz v 50 50 10\nnová sestava "Spodek"\nvložit "Základová deska" v 0 0 0 ukotvit\nvložit "Sloupek dlouhý" v 50 50 0 ukotvit\nnový díl "Vrchní deska"\nkvádr 100 100 10\ndíra 20 skrz v 50 50 10\nnová sestava "Nástroj"\nvložit "Spodek" ukotvit\nvložit "Vrchní deska" v 3 4 90\nsestava vazba souosost "Vrchní deska" Ø20 "Spodek" Ø20@"Sloupek dlouhý"\nsestava vazba vzdálenost "Vrchní deska" -Z "Spodek" +Z@"Základová deska" 40`);
    expect(t.split("\n").filter((l) => /^✗/.test(l))).toEqual([]);
    expect(t.match(/✓ .*vazba/g)?.length).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it("vložit převezme barvu dílu, stejně jako vložení z aplikace", async () => {
    const ws = new MemoryWorkspace();
    await runReport(ws, `nový díl "Víčko"\nválec 20 5\nbarva #e08030\nnová sestava "S"\nvložit "Víčko" ukotvit`, host());
    expect(ws.present().components![0].color?.toLowerCase()).toBe("#e08030");
  });

  it("kryté ložisko jde uložit do STEP a po načtení má stejný objem", async () => {
    const t = await run(`normálie ložisko 6204\nexport step\nnová sestava "S"\nvložit "Ložisko 6204-2RS" v 10 20 30 otočení 90 0 0\nexport step\nnormálie ložisko 6205\nnormálie ložisko 6207\nnormálie ložisko 608\nexport step`);
    expect(t.match(/věrná kopie modelu/g)?.length).toBeGreaterThanOrEqual(3);
    expect(t).not.toMatch(/out\.(check-failed|reload-invalid)/);
  }, 150_000);
});
