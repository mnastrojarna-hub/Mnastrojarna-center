/**
 * Vlna 24, kolo 2 (stopa x1) – regresní testy výměny DXF / SVG v samostatném 2D editoru.
 * Neutrální geometrie, žádné podklady zákazníků.
 */
import { describe, expect, it } from "vitest";
import "../index";
import { newDraftModel } from "../doc";
import type { DraftEntity, DraftModel } from "../model";
import { draftExport, draftImport } from "./index";

let seq = 0;
const E = (o: Record<string, unknown>) => ({ id: `e${++seq}`, layer: "0", ...o }) as unknown as DraftEntity;
const model = (ents: DraftEntity[], extra: Partial<DraftModel> = {}): DraftModel => {
  const b = newDraftModel({ units: "mm" });
  return { ...b, ...extra, entities: ents, seq: 1000 };
};
/** dvojice (kód, hodnota) ze sekce DXF začínající značkou `marker` (do příští entity 0) */
const groups = (txt: string, marker: RegExp): [string, string][][] => {
  const tok = txt.split(/\r?\n/).map((v) => v.trim());
  const out: [string, string][][] = [];
  for (let k = 0; k + 1 < tok.length; k += 2) {
    if (tok[k] === "0" && marker.test(tok[k + 1])) {
      const g: [string, string][] = [];
      for (let j = k + 2; j + 1 < tok.length && tok[j] !== "0"; j += 2) g.push([tok[j], tok[j + 1]]);
      out.push(g);
    }
  }
  return out;
};

describe("B60 – DXF lineární kóty: úhel 50 v podtřídě AcDbAlignedDimension (pořadí AutoCAD)", () => {
  it("jedna podtřída AcDbAlignedDimension, 50 před AcDbRotatedDimension, úhel se vrátí", async () => {
    const m = model([E({ type: "dimension", kind: "linear", p1: [0, 0], p2: [30, 40], line: [-20, 20], rot: 90 })]);
    const f = await draftExport(m, "dxf");
    const [g] = groups(f.text!, /^DIMENSION$/);
    const marks = g.filter(([c]) => c === "100").map(([, v]) => v);
    expect(marks.filter((v) => v === "AcDbAlignedDimension")).toHaveLength(1);
    const iA = g.findIndex(([c, v]) => c === "100" && v === "AcDbAlignedDimension");
    const i50 = g.findIndex(([c]) => c === "50");
    const iR = g.findIndex(([c, v]) => c === "100" && v === "AcDbRotatedDimension");
    expect(iA).toBeLessThan(i50);
    expect(i50).toBeLessThan(iR);
    expect(+g[i50][1]).toBeCloseTo(90, 6);
    const back = (await draftImport("t.dxf", f.data)).model;
    const d = back.entities.find((e) => e.type === "dimension") as unknown as { kind: string; rot?: number };
    expect(d.kind).toBe("linear");
    expect(d.rot).toBeCloseTo(90, 6);
  });
});

describe("B61 – zalomená kóta poloměru po DXF", () => {
  it("náhradní střed a bod zalomení se vrátí", async () => {
    const jog = { center: [100, 60], jog: [106, 52] };
    const m = model([E({ type: "arc", c: [0, 0], r: 150, a0: 10, a1: 80 }), E({ type: "dimension", kind: "radius", center: [0, 0], chord: [106.066, 106.066], textPos: [110, 70], jog })]);
    const f = await draftExport(m, "dxf");
    const back = (await draftImport("t.dxf", f.data)).model;
    const d = back.entities.find((e) => e.type === "dimension") as unknown as { jog?: unknown };
    expect(d.jog).toEqual(jog);
  });
});

describe("B62 – šipky a proměnné kótovacího stylu v DXF", () => {
  const st = { name: "S_ARROWS", dimblk: "_CLOSEDBLANK", dimtdec: 3, dimarcsym: 1, dimtxt: 3.5 };
  it("DIMSTYLE odkazuje na blok _CLOSEDBLANK (342), návrat šipky, DIMTDEC 3 a DIMARCSYM 1", async () => {
    const m = model([E({ type: "dimension", kind: "aligned", p1: [0, 0], p2: [40, 0], line: [20, 10], style: "S_ARROWS" })], { dimStyles: [st as never] });
    const f = await draftExport(m, "dxf");
    const txt = f.text!;
    expect(groups(txt, /^BLOCK$/).some((g) => g.some(([c, v]) => c === "2" && v === "_CLOSEDBLANK"))).toBe(true);
    const ds = groups(txt, /^DIMSTYLE$/).find((g) => g.some(([c, v]) => c === "2" && v === "S_ARROWS"))!;
    const h342 = ds.find(([c]) => c === "342")?.[1];
    expect(h342 && h342 !== "0").toBeTruthy();
    expect(ds.find(([c]) => c === "272")?.[1]).toBe("3");
    const back = (await draftImport("t.dxf", f.data)).model;
    const bs = back.dimStyles!.find((s) => s.name === "S_ARROWS")!;
    expect(bs.dimblk).toBe("_CLOSEDBLANK");
    expect(bs.dimtdec).toBe(3);
    expect(bs.dimarcsym).toBe(1);
    // blok šipky není blok uživatele
    expect((back.blocks ?? []).some((b) => b.name === "_CLOSEDBLANK")).toBe(false);
  });
  it("_NONE i _OPEN se zapíšou jako bloky šipek", async () => {
    for (const a of ["_NONE", "_OPEN"]) {
      const m = model([E({ type: "dimension", kind: "aligned", p1: [0, 0], p2: [40, 0], line: [20, 10], style: "S" })], { dimStyles: [{ name: "S", dimblk: a } as never] });
      const f = await draftExport(m, "dxf");
      const back = (await draftImport("t.dxf", f.data)).model;
      expect(back.dimStyles!.find((s) => s.name === "S")!.dimblk).toBe(a);
    }
  });
});

const hatch = (o: Record<string, unknown>) => E({ type: "hatch", pattern: "ANSI31", scale: 1, angle: 0, loops: [{ pts: [[0, 0], [100, 0], [100, 100], [0, 100]], outer: true }], ...o });
/** řádky vzoru první šrafy v DXF: [úhel, x, y, dx, dy, ...čárky] */
const patRows = (txt: string): number[][] => {
  const [g] = groups(txt, /^HATCH$/);
  const rows: number[][] = [];
  let cur: number[] | null = null;
  for (const [c, v] of g) {
    if (c === "53") rows.push((cur = [+v]));
    else if (cur && ["43", "44", "45", "46", "49"].includes(c)) cur.push(+v);
  }
  return rows;
};

describe("B67 – HONEY (a další vzory knihovny jádra) v DXF", () => {
  it("HONEY má tři řádky 0°/120°/60° s čárkami, ne ANSI31; bez varování", async () => {
    const f = await draftExport(model([hatch({ pattern: "HONEY" })]), "dxf");
    const rows = patRows(f.text!);
    expect(rows.map((r) => Math.round(r[0]))).toEqual([0, 120, 60]);
    expect(rows.every((r) => r.length > 5)).toBe(true);
    expect((f.warnings ?? []).some((w) => /HONEY/.test(w))).toBe(false);
  });
});

describe("B71 – vlastní počátek šrafy v definici DXF", () => {
  it("počátek řádku = zvolený bod (ISO03W100, měřítko 2)", async () => {
    const o: [number, number] = [36.0271116043, 148.7665355645];
    const f = await draftExport(model([hatch({ pattern: "ISO03W100", scale: 2, origin: o })]), "dxf");
    const [r] = patRows(f.text!);
    expect(r[0]).toBeCloseTo(0, 9);
    expect(r[1]).toBeCloseTo(o[0], 6);
    expect(r[2]).toBeCloseTo(o[1], 6);
    const back = (await draftImport("t.dxf", f.data)).model;
    expect((back.entities.find((e) => e.type === "hatch") as unknown as { origin?: number[] }).origin).toEqual(o);
  });
});
