/**
 * Vlna 24 (stopa h) – regresní testy výměny DXF/DWG v samostatném 2D editoru:
 * B92 (DIMLWD/DIMLWE ByBlock/ByLayer/Default po DXF), B89 (natočení výřezu ve skupině 51).
 */
import { describe, expect, it } from "vitest";
import "../index";
import type { DraftModel } from "../model";
import { fullModel } from "./__fixtures__/full-model";
import { draftExport, draftImport } from "./index";
import { runScript } from "../commands";
import { newDraftModel } from "../doc";
import { sessionFor } from "../session";

function withLw(m: DraftModel, d: unknown, e: unknown): DraftModel {
  const ds = { ...m.dimStyles![0], dimlwd: d, dimlwe: e } as NonNullable<DraftModel["dimStyles"]>[number];
  return { ...m, dimStyles: [ds] };
}

describe("B92 – tloušťka čar kótovacího stylu po DXF", () => {
  const cases: [unknown, unknown][] = [["ByBlock", "ByLayer"], ["ByLayer", "ByBlock"], [0.35, 0.18]];
  for (const binary of [false, true])
    for (const [d, e] of cases)
      it(`${binary ? "binární" : "ASCII"} DXF: dimlwd=${d}, dimlwe=${e}`, async () => {
        const m = withLw(fullModel(), d, e);
        const f = await draftExport(m, "dxf", { binary });
        const back = (await draftImport("t.dxf", f.data)).model;
        const ds = back.dimStyles!.find((s) => s.name === m.dimStyles![0].name)!;
        // ByLayer se v DraftLw nevede (undefined = dle hladiny)
        expect(ds.dimlwd ?? "ByLayer").toBe(d);
        expect(ds.dimlwe ?? "ByLayer").toBe(e);
      });
});

describe("B89 – natočení výřezu v DXF", () => {
  it("twist 30° jde do skupiny 51, ne 50, a vrátí se", async () => {
    const m = fullModel();
    const vp = m.layouts![0].entities.find((x) => x.type === "viewport") as unknown as { twist?: number };
    vp.twist = 30;
    const f = await draftExport(m, "dxf");
    const txt = f.text!;
    const secs = txt.split(/AcDbViewport\r?\n/).slice(1).map((x) => x.slice(0, x.indexOf("\n281\n")).split(/\r?\n/).map((v) => v.trim()));
    const val = (sec: string[], code: string) => {
      for (let k = 0; k + 1 < sec.length; k += 2) if (sec[k] === code) return +sec[k + 1];
      return NaN;
    };
    expect(secs.some((sec) => Math.abs(val(sec, "51") - 30) < 1e-6 && val(sec, "50") === 0)).toBe(true);
    expect(secs.some((sec) => Math.abs(val(sec, "50") - 30) < 1e-6)).toBe(false);
    const back = (await draftImport("t.dxf", f.data)).model;
    const bvp = back.layouts!.find((l) => l.name === m.layouts![0].name)!.entities.find((x) => x.type === "viewport") as unknown as { twist?: number };
    expect(bvp.twist).toBeCloseTo(30, 6);
  });
});

describe("E4 – SOLID trojúhelník s opakovaným vrcholem", () => {
  const solid = (pts: [number, number][]) =>
    ["0", "SOLID", "8", "0", ...pts.flatMap(([x, y], i) => [`1${i}`, `${x}`, `2${i}`, `${y}`, `3${i}`, "0"])].join("\n");
  it("hrot, levý, pravý, hrot → trojúhelník s plochou (ne smyčka [hrot, levý, hrot, pravý])", async () => {
    const tip: [number, number] = [10, 0];
    const dxf = ["0", "SECTION", "2", "ENTITIES", solid([tip, [0, -1], [0, 1], tip]), solid([tip, [0, -1], [0, 1], [0, 1]]), "0", "ENDSEC", "0", "EOF", ""].join("\n");
    const back = (await draftImport("t.dxf", new TextEncoder().encode(dxf))).model;
    const hs = back.entities.filter((e) => e.type === "hatch") as unknown as { loops: { pts: [number, number][] }[] }[];
    expect(hs).toHaveLength(2);
    for (const h of hs) {
      const p = h.loops[0].pts;
      expect(p).toHaveLength(3);
      let a = 0;
      for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
      expect(Math.abs(a / 2)).toBeCloseTo(10, 9);
    }
  });
});

describe("B73 – asociativní šrafa v DXF", () => {
  it("HATCH má 71 = 1 a odkaz 330 na zdrojovou kružnici; po importu vazba zůstane", async () => {
    const m0 = newDraftModel({ units: "mm" });
    const m = runScript(m0, sessionFor(m0), 'kružnice 0,0 10; šrafa 0,0 ""').model;
    const f = await draftExport(m, "dxf");
    const txt = f.text!;
    const h = txt.slice(txt.search(/AcDbHatch\r?\n/));
    const tok = h.split(/\r?\n/).map((v) => v.trim());
    const val = (code: string) => {
      for (let k = 1; k + 1 < tok.length; k += 2) if (tok[k] === code) return tok[k + 1];
      return undefined;
    };
    expect(val("71")).toBe("1");
    expect(val("97")).toBe("1");
    expect(val("330")).toBeTruthy();
    const back = (await draftImport("t.dxf", f.data)).model;
    const bh = back.entities.find((e) => e.type === "hatch") as unknown as { boundary?: string[] };
    const circ = back.entities.find((e) => e.type === "circle")!;
    expect(bh.boundary).toEqual([circ.id]);
  });
});
