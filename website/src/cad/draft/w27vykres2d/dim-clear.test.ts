/** Text kóty (i dvouřádkové úchylky a meze) stojí celý nad kótovací čárou ve všech polohách – na obrazovce i po uložení a otevření (DD27-13). */
import { describe, expect, it } from "vitest";
import type { DimTol } from "../../w27znacky/tolerance";
import { applyDraftText } from "../agent";
import { dimSizes, dimTextSize } from "../annot/dimgeom";
import { dimGeom } from "../annot/kinds-annot";
import { parseMText, layoutMText, mtextBase } from "../annot/mtext";
import type { DDimension } from "../annot/types";
import { emptyDraftDoc } from "../doc";
import { draftExport, draftImport } from "../io";
import type { DraftEntity, DraftModel, Vec2 } from "../model";
import { fileMinus, MINUS } from "../annot/dimstyle";
import { readDimTol, writeDimTol } from "./dim-tol2d";

type Part = { type: string; a: Vec2; b: Vec2; c: Vec2; r: number; a0: number; a1: number; p: Vec2; rot: number; pts: Vec2[]; s: string };
/** nejmenší svislá mezera mezi textem a čarami kóty v rámu textu; záporná = čára vede textem */
function clear(m: DraftModel, e: DDimension) {
  const g = dimGeom(e, { model: m });
  const { st, txt, gap } = dimSizes(e, { model: m });
  const ps = g.parts as unknown as Part[];
  const t = ps.find((x) => x.type === "mtext")!;
  const base = mtextBase({ h: txt, style: st.dimtxsty }, { model: m });
  const lay = layoutMText(parseMText(t.s, base), { width: 0, attach: 5, baseH: txt, lineSpacing: 1 });
  // skutečná poloha znaků, ne jen velikost
  const y1 = lay.top + Math.max(...lay.glyphs.map((q) => q.y + q.st.h));
  const y0 = lay.top + Math.min(...lay.glyphs.map((q) => q.y));
  const size = dimTextSize(g.text, txt, st.dimtxsty, { model: m });
  expect(y1 - y0).toBeCloseTo(size.h, 9);
  const r = (t.rot * Math.PI) / 180;
  const loc = (p: Vec2): Vec2 => [(p[0] - t.p[0]) * Math.cos(r) + (p[1] - t.p[1]) * Math.sin(r), -(p[0] - t.p[0]) * Math.sin(r) + (p[1] - t.p[1]) * Math.cos(r)];
  let min = Infinity;
  for (const q of ps) {
    const n = 4000;
    const at = q.type === "line" ? (k: number): Vec2 => [q.a[0] + (q.b[0] - q.a[0]) * k, q.a[1] + (q.b[1] - q.a[1]) * k] : q.type === "arc" ? (k: number): Vec2 => { const a = ((q.a0 + (((q.a1 - q.a0) % 360) + 360) % 360 * k) * Math.PI) / 180; return [q.c[0] + q.r * Math.cos(a), q.c[1] + q.r * Math.sin(a)]; } : null;
    if (at) for (let i = 0; i <= n; i++) {
      const [x, y] = loc(at(i / n));
      if (Math.abs(x) < lay.w / 2) min = Math.min(min, y < y0 ? y0 - y : y > y1 ? y - y1 : -Math.min(y - y0, y1 - y));
    }
  }
  return { min, gap };
}
const POLOHY: [string, string][] = [
  ["vodorovná", "kóta-lineární 0,0 60,0 30,-12"],
  ["svislá", "kóta-lineární 0,0 0,60 -12,30"],
  ["šikmá 30°", "kóta-zarovnaná 0,0 52,30 20,25"],
  ["šikmá 120°", "kóta-zarovnaná 0,0 -30,52 -40,20"],
  ["úzká, text vedle", "kóta-lineární 0,0 6,0 3,-12"],
  ["Ø uvnitř", "kružnice 0,0 30; kóta-průměr e1@30,0 5,5"],
  ["Ø vně", "kružnice 0,0 10; kóta-průměr e1@10,0 25,20"],
  ["R uvnitř", "kružnice 0,0 40; kóta-poloměr e1@40,0 12,12"],
  ["R vně", "kružnice 0,0 10; kóta-poloměr e1@10,0 -25,18"],
  ["úhel nahoře", "úsečka 0,0 50,0; úsečka 0,0 10,50; kóta-úhlová e1@30,0 e2@6,30 30,26"],
  ["úhel dole", "úsečka 0,0 20,-50; úsečka 0,0 -20,-50; kóta-úhlová e1@12,-30 e2@-12,-30 0,-40"],
];
const TOL: DimTol[] = [{ kind: "dev", upper: 0.3, lower: -0.1 }, { kind: "dev", upper: -0.1, lower: -0.25 }, { kind: "limits", max: 0, min: 0 }, { kind: "sym", v: 0.1 }];

describe("text kóty neleží na čáře", () => {
  for (const [co, prikaz] of POLOHY)
    it(co, async () => {
      const r = await applyDraftText(emptyDraftDoc("t"), prikaz, {});
      expect(r.log.join("\n")).not.toContain("✗");
      const m0 = r.doc.draft!;
      const d0 = m0.entities.filter((e) => e.type === "dimension").at(-1) as unknown as DDimension;
      const nom = readDimTol(m0, d0).nominal;
      const nahore = clear(m0, d0);
      expect(nahore.min, `${co} bez tolerance`).toBeGreaterThan(0);
      for (const t0 of TOL) {
        const t: DimTol = t0.kind === "limits" ? { kind: "limits", max: +(nom + 0.2).toFixed(3), min: +(nom - 0.1).toFixed(3) } : t0;
        const d = writeDimTol(m0, d0, t);
        const m = { ...m0, entities: m0.entities.map((e) => (e.id === d.id ? (d as unknown as DraftEntity) : e)) };
        const c = clear(m, d);
        expect(c.min, `${co} ${JSON.stringify(t)}`).toBeGreaterThan(0);
        // mezera stejná jako u základního čísla
        if (nahore.min < 2 * nahore.gap) expect(c.min, `${co} ${JSON.stringify(t)} mezera`).toBeGreaterThanOrEqual(Math.min(nahore.min, c.gap) - 1e-3);
        for (const [f, v] of [["dxf", "R12"], ["dxf", "R2018"], ["dwg", "R2000"], ["dwg", "R2018"]] as const) {
          const x = await draftExport(m, f, { name: "t", version: v });
          const b = (await draftImport(x.name, x.data)).model;
          const e = b.entities.filter((q) => q.type === "dimension").at(-1) as unknown as DDimension;
          expect(clear(b, e).min, `${co} ${f} ${v} ${JSON.stringify(t)}`).toBeGreaterThan(0);
          expect(readDimTol(b, e).tol, `${f} ${v}`).toEqual(t);
        }
        // zpět bez tolerance = původní místo
        const z = writeDimTol(m, d, null);
        if (d0.textPos) z.textPos!.forEach((q, i) => expect(q).toBeCloseTo(d0.textPos![i], 6));
      }
    }, 60000);
  it("ručně posunutý text na čáru ji přeruší, nepřeškrtne se", async () => {
    const r = await applyDraftText(emptyDraftDoc("t"), "kóta-lineární 0,0 60,0 30,-12; kružnice 0,0 30; kóta-průměr e2@30,0 5,5", {});
    const m = r.doc.draft!;
    const [a, b] = m.entities.filter((e) => e.type === "dimension") as unknown as DDimension[];
    expect(clear(m, { ...a, textPos: [30, -12] }).min).toBeGreaterThan(0);
    expect(clear(m, { ...b, textPos: [0, 0] }).min).toBeGreaterThan(0);
  });
  it("minus je na výkresu typografické, v souboru spojovník", async () => {
    const r = await applyDraftText(emptyDraftDoc("t"), 'kóta-lineární 0,0 60,0 30,-12; tolerance-kóty e1 "+0,3 -0,1"', {});
    const m = r.doc.draft!;
    expect(dimGeom(m.entities[0] as unknown as DDimension, { model: m }).text).toContain(`^${MINUS}0,1`);
    for (const v of ["R12", "R2000", "R2018"] as const) {
      const s = new TextDecoder("utf-8").decode((await draftExport(m, "dxf", { name: "t", version: v })).data);
      expect(s, v).toContain("-0,1");
      expect(s, v).not.toMatch(/\u2212|\\U\+2212/);
    }
    expect(fileMinus(`a ${MINUS} b ${MINUS}0,1`)).toBe(`a ${MINUS} b -0,1`);
  });
});
