/** DD27-05: oprava měřítka – stejné i různé osy, kóty, oblouky, texty, šrafy, bloky, listy, zpětný krok. */
import { describe, expect, it } from "vitest";
import "../index";
import { runCommandLine } from "../commands";
import { newDraftModel } from "../doc";
import { sessionFor } from "../session";
import { dimMeasuredText } from "../annot/kinds-annot";
import type { DDimension } from "../annot/types";
import { entityBox } from "../kinds";
import type { DraftModel } from "../model";
import { factorsFor, guessFromDims, guessScale, refOfPoints, rescale, shopParse, typedNumber } from "./rescale";

const run = (m: DraftModel, ...lines: string[]) => {
  for (const l of lines) {
    const r = runCommandLine(m, sessionFor(m), l);
    if (!r.result.ok) throw new Error(`${l}: ${r.result.error}`);
    m = r.model;
  }
  return m;
};
/** deska 120 × 80 nakreslená v násobku k (kx, ky), díra Ø 30, kóty, šrafa, text */
const plate = (kx: number, ky = kx) => {
  const P = (x: number, y: number) => `${x * kx},${y * ky}`;
  return run(
    newDraftModel(),
    `čára ${P(0, 0)} ${P(120, 0)}`,
    `čára ${P(120, 0)} ${P(120, 80)}`,
    `čára ${P(120, 80)} ${P(0, 80)}`,
    `čára ${P(0, 80)} ${P(0, 0)}`,
    `kružnice ${P(60, 40)} ${15 * kx}`,
    `kóta-lineární ${P(0, 0)} ${P(120, 0)} ${P(60, -15)}`,
    `kóta-lineární ${P(120, 0)} ${P(120, 80)} ${P(135, 40)}`,
    `text ${P(5, 5)} ${3 * kx} 0 "DESKA"`,
  );
};
const dims = (m: DraftModel) => m.entities.filter((e): e is DDimension => e.type === "dimension");
const shown = (m: DraftModel) => dims(m).map((d) => dimMeasuredText(d, { model: m }));
const box = (m: DraftModel, id: string) => entityBox(m.entities.find((e) => e.id === id)!, { model: m })!;

describe("oprava měřítka podle známé míry", () => {
  it("palce → mm: kóta 4,72 je ve skutečnosti 120, všechno sedí a písmo zůstane stejně velké vůči dílu", () => {
    const m0 = plate(1 / 25.4);
    const m = run(m0, "opravit-měřítko e6 120");
    expect(shown(m)).toEqual(["120", "80"]);
    const c = m.entities.find((e) => e.type === "circle") as { r: number };
    expect(c.r).toBeCloseTo(15, 9);
    expect(m.dimStyles![0].dimscale).toBeCloseTo(25.4, 9);
    expect((m.entities.find((e) => e.type === "text") as { h: number }).h).toBeCloseTo(3, 9);
    expect(m.vars.units).toBe("mm");
    // vstupní výkres se nezměnil (Zpět = původní model)
    expect(shown(m0)).toEqual(["4,72", "3,15"]);
  });
  it("jen osa X: 60 místo 120, svislé míry zůstanou, kružnice → elipsa a hlásí to", () => {
    const m = plate(0.5, 1);
    const s = sessionFor(m);
    const r = runCommandLine(m, s, "opravit-měřítko e6 jen-x 120");
    expect(r.result.ok).toBe(true);
    expect(shown(r.model)).toEqual(["120", "80"]);
    const el = r.model.entities.find((e) => e.type === "ellipse") as { ratio: number };
    expect(el.ratio).toBeCloseTo(0.5, 9);
    expect((r.result.data!.scale as { notes: string[] }).notes.join(" ")).toContain("elipsy");
  });
  it("elipsa, která vznikla chybným měřítkem, je po opravě kružnice", () => {
    const m = run(newDraftModel(), "elipsa střed 0,0 7.5,0 15", "opravit-měřítko poměr 2 1");
    const c = m.entities[0] as { type: string; r: number };
    expect(c.type).toBe("circle");
    expect(c.r).toBeCloseTo(15, 9);
  });
  it("dva kroky po osách: špatně v obou osách různě → sedí", () => {
    const m = run(plate(0.5, 0.25), "opravit-měřítko e6 jen-x 120", "opravit-měřítko e7 jen-y 80");
    expect(shown(m)).toEqual(["120", "80"]);
  });
  it("oblouk, křivka s obloukem a šrafa s obloukem při různých osách: obrys zůstane přesný", () => {
    let m = run(newDraftModel(), "oblouk střed 0,0 10,0 0,10", "křivka 20,0 30,0 oblouk 40,10", "kružnice 100,0 10", "šrafa plná objekty e3");
    m = run(m, "opravit-měřítko poměr 2 1");
    expect(m.entities.some((e) => e.type === "polyline")).toBe(false);
    const el = m.entities.find((e) => e.type === "ellipse") as { major: number[]; ratio: number };
    expect(Math.hypot(el.major[0], el.major[1])).toBeCloseTo(20, 9);
    expect(el.ratio).toBeCloseTo(0.5, 9);
    const h = m.entities.find((e) => e.type === "hatch")!;
    const hb = entityBox(h, { model: m })!;
    expect(hb.x1 - hb.x0).toBeCloseTo(40, 1);
    expect(hb.y1 - hb.y0).toBeCloseTo(20, 1);
  });
  it("bloky: při stejném měřítku se přepočte definice, vložení zůstane 1 : 1", () => {
    let m = run(newDraftModel(), "kružnice 0,0 1", "blok DIRA 0,0 e1", "vložit DIRA 10,0", "vložit DIRA 20,5");
    const ins = m.entities.filter((e) => e.type === "insert");
    expect(ins.length).toBeGreaterThanOrEqual(2);
    const b0 = box(m, ins[ins.length - 1].id);
    m = run(m, "opravit-měřítko poměr 10");
    const last = m.entities.filter((e) => e.type === "insert").at(-1)! as unknown as { id: string; sx: number };
    expect(last.sx).toBeCloseTo(1, 12);
    expect(box(m, last.id).x1).toBeCloseTo(b0.x1 * 10, 9);
    const n = run(m, "opravit-měřítko poměr 1 2");
    expect(box(n, last.id).y1).toBeCloseTo(b0.y1 * 20, 9);
    expect(box(n, last.id).x1).toBeCloseTo(b0.x1 * 10, 9);
  });
  it("jen vybrané: ostatní objekty ani jejich kóty se nezmění", () => {
    const m0 = plate(1);
    const s = sessionFor(m0);
    s.sel = ["e1", "e6"];
    const r = runCommandLine(m0, s, "opravit-měřítko e6 jen-vybrané 240");
    expect(r.result.ok).toBe(true);
    expect(shown(r.model)).toEqual(["240", "80"]);
    expect(box(r.model, "e2")).toEqual(box(m0, "e2"));
  });
  it("jen čísla kót: čáry zůstanou, kóty ukazují skutečnost (i různě v osách)", () => {
    const m0 = plate(0.5, 1);
    const m = run(m0, "opravit-měřítko e6 jen-kóty jen-x 120");
    expect(shown(m)).toEqual(["120", "80"]);
    expect(box(m, "e1")).toEqual(box(m0, "e1"));
  });
  it("výkres 1:2 s kótami, které už ukazují správně (DIMLFAC 2): po opravě délky i kóty 120", () => {
    let m = plate(0.5);
    m = { ...m, dimStyles: m.dimStyles!.map((s) => ({ ...s, dimlfac: 2 })) };
    expect(shown(m)).toEqual(["120", "80"]);
    const n = run(m, "opravit-měřítko e6 120");
    expect(shown(n)).toEqual(["120", "80"]);
    expect(box(n, "e1").x1).toBeCloseTo(120, 9);
  });
  it("ručně psané kóty: samo pozná palce i různé osy, nesouhlas nahlásí, na přání opraví", () => {
    let m = plate(1 / 25.4);
    m = { ...m, entities: m.entities.map((e) => (e.id === "e6" ? { ...e, text: "120" } : e.id === "e7" ? { ...e, text: "80" } : e)) as DraftModel["entities"] };
    expect(guessFromDims(m)).toMatchObject({ kx: 25.4, ky: 25.4, dims: 2 });
    const r = rescale(m, { kx: 25.4, ky: 25.4 });
    expect(r.dims.every((d) => d.ok)).toBe(true);
    const bad = rescale(m, { kx: 10, ky: 10 });
    expect(bad.dims.filter((d) => !d.ok).map((d) => d.typed)).toEqual(["120", "80"]);
    const fixed = rescale(m, { kx: 10, ky: 10, fixTexts: true });
    expect(dims(fixed.model).every((d) => !d.text)).toBe(true);
    const n = plate(0.5, 0.25);
    const t = { ...n, entities: n.entities.map((e) => (e.id === "e6" ? { ...e, text: "120" } : e.id === "e7" ? { ...e, text: "80" } : e)) as DraftModel["entities"] };
    expect(guessFromDims(t)).toMatchObject({ kx: 2, ky: 4 });
    expect(shown(run(t, "opravit-měřítko samo"))).toEqual(["120", "80"]);
  });
  it("šikmá míra a jedna osa: přesně podle Pythagora; nemožné zadání řekne proč", () => {
    const f = factorsFor(refOfPoints([0, 0], [3, 4]), Math.hypot(6, 4), "x");
    expect(f.kx).toBeCloseTo(2, 12);
    expect(f.ky).toBe(1);
    expect(() => factorsFor(refOfPoints([0, 0], [0, 4]), 8, "x")).toThrow(/svislá/);
    expect(() => factorsFor(refOfPoints([0, 0], [3, 4]), 2, "x")).toThrow();
  });
  it("vysvětlení a čísla s čárkou, tečkou i vzorcem", () => {
    expect(guessScale(25.42)?.k).toBe(25.4);
    expect(guessScale(0.5)?.label).toContain("2:1");
    expect(guessScale(1.234)).toBeNull();
    expect(shopParse("25,4")).toBe(25.4);
    expect(shopParse("25.4")).toBe(25.4);
    expect(shopParse("2*(10,5+4)")).toBe(29);
    expect(shopParse("100/3 mm")).toBeCloseTo(100 / 3);
    expect(typedNumber("4× Ø9 H7")).toBe(9);
  });
});
