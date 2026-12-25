/** Vlna 26 N21-05: šrafa → zrcadlit → přesunout do jiného dokumentu → plocha i poloha stejná, tisk ji obsahuje. */
import { beforeEach, describe, expect, it } from "vitest";
import "../draft/index";
import { runScript } from "../draft/commands";
import { newDraftModel } from "../draft/doc";
import { draftExport, draftImport } from "../draft/io";
import { mergeDraftInto } from "../draft/io/merge";
import { entityBox, entityPrims } from "../draft/kinds";
import type { DraftEntity, DraftModel } from "../draft/model";
import { hatchArea } from "../draft/annot/patterns";
import type { DHatch } from "../draft/annot/types";
import { sessionFor, type DraftSession } from "../draft/session";
import { DraftTx } from "../draft/tx";
import { setLang } from "../i18n";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, x.input).toBeUndefined();
};
const hatches = (x = m) => x.entities.filter((e) => e.type === "hatch") as unknown as DHatch[];
const box = (h: DHatch, x = m) => {
  const b = entityBox(h as unknown as DraftEntity, { model: x })!;
  return [b.x0, b.y0, b.x1, b.y1].map((v) => Math.round(v * 1e6) / 1e6);
};
const area = (h: DHatch) => hatchArea(h);
const lines = (h: DHatch, x: DraftModel) => entityPrims(h as unknown as DraftEntity, { model: x }).length;

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});
/** horní polovina řezu: obrys s obloukem a dírou, šrafa; zrcadlení podle osy y = 0 */
const half = () => {
  ok("čára 0,10 60,10 60,30 0,30 uzavřít; zaoblit poloměr 8 e2@60,28 e3@58,30");
  ok("šrafa vzor ANSI31 měřítko 1 5,15");
};
const all = () => m.entities.map((e) => e.id).join(" ");

describe("N21-05 šrafa po zrcadlení a přesunu", () => {
  it("zrcadlit celek a přesunout celek: dolní polovina zůstane dole a má stejnou plochu", () => {
    half();
    const [h0] = hatches();
    const a0 = area(h0);
    ok(`zrcadlit ${all()} 0,0 100,0 ne`);
    expect(hatches()).toHaveLength(2);
    ok(`posunout ${all()} 0,0 200,5`);
    const [up, down] = hatches();
    expect(box(up)).toEqual([200, 15, 260, 35]);
    expect(box(down)).toEqual([200, -25, 260, -5]);
    expect(area(down)).toBeCloseTo(a0, 6);
  });
  it("kopie šrafy je svázaná se zkopírovanou hranicí, ne s originálem", () => {
    half();
    ok(`zrcadlit ${all()} 0,0 100,0 ne`);
    const [up, down] = hatches();
    expect(down.boundary?.length).toBe(up.boundary?.length);
    expect(down.boundary?.some((id) => up.boundary!.includes(id))).toBe(false);
  });
  it("zrcadlená jen šrafa (bez hranice): posun originálu ji nestrhne", () => {
    ok("kružnice 30,20 10");
    ok("šrafa vzor ANSI31 měřítko 1 30,20");
    const h = hatches()[0] as unknown as DraftEntity;
    ok(`zrcadlit ${h.id} 0,0 100,0 ne; posunout ${m.entities[0].id} 0,0 500,0`);
    const [up, down] = hatches();
    expect(box(up)).toEqual([520, 10, 540, 30]);
    expect(box(down)).toEqual([20, -30, 40, -10]);
    expect(area(down)).toBeCloseTo(Math.PI * 100, 1);
  });
  it("soubor uložený dřívější verzí (kopie odkazuje na originál): posun ji nechá na místě", () => {
    half();
    ok(`zrcadlit ${all()} 0,0 100,0 ne`);
    const [up] = hatches();
    m = { ...m, entities: m.entities.map((e) => (e.type === "hatch" ? ({ ...e, boundary: up.boundary } as DraftEntity) : e)) };
    ok(`posunout ${up.boundary!.join(" ")} 0,0 200,0`);
    expect(box(hatches()[1])).toEqual([0, -30, 60, -10]);
  });
  for (const fmt of ["dxf", "dwg"] as const)
    it(`přesun do jiného dokumentu přes ${fmt.toUpperCase()}: plocha, poloha a čáry šrafy stejné, tisk ji obsahuje`, async () => {
      half();
      const a0 = area(hatches()[0]);
      ok(`zrcadlit ${all()} 0,0 100,0 ne`);
      const n0 = hatches().map((h) => lines(h, m));
      const back = (await draftImport(`t.${fmt}`, (await draftExport(m, fmt)).data)).model;
      // cílový dokument už má vlastní objekty se stejnými id
      m = newDraftModel();
      s = sessionFor(m);
      ok("čára 900,900 950,900 950,950 900,950 uzavřít; kružnice 925,925 5; kružnice 940,940 2; kružnice 910,910 2");
      const tx = new DraftTx(m);
      mergeDraftInto(tx, back);
      m = tx.model;
      ok(`posunout ${all()} 0,0 10,0`);
      const hs = hatches();
      expect(hs.map((h) => box(h))).toEqual([[10, 10, 70, 30], [10, -30, 70, -10]]);
      for (const h of hs) expect(area(h)).toBeCloseTo(a0, 3);
      expect(hs.map((h) => lines(h, m) >= n0[0] - 2)).toEqual([true, true]);
    });
});
