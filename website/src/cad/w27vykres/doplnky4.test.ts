/** Vlna 27 (VM27-11): délka oblouku, zalomený poloměr, zarovnání kót, šrafy pohledu, revizní obláček, složený rámeček tolerance. */
import { beforeAll, describe, expect, it } from "vitest";
import { computeDrawing } from "../drawing-dims-harness";
import { readDwgPage } from "../drawing-readback";
import type { DrawingAnnotation } from "../types";
import { testKit } from "../w26vykres/testkit";
import { gdtFrame, gdtHeight } from "../w27znacky/kresba";
import { alignDims, isRowDim } from "./align-dims";
import { arcLenValue, findArc, viewArcs } from "./arc-len";
import { cloudLine } from "./cloud";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);
type R = Awaited<ReturnType<typeof run>>;
const META = { name: "V", number: "", material: "", author: "", revision: "", mass: "", date: "", tolerance: "", company: "" } as never;
const sheet = (r: R) => r.ws.present().drawings![0];
const of = <T extends DrawingAnnotation["type"]>(r: R, t: T) => sheet(r).annotations.filter((a): a is Extract<DrawingAnnotation, { type: T }> => a.type === t);
const compute = (r: R) => computeDrawing(r.ws.present(), META, sheet(r).options as never) as unknown as Promise<{ polys: { layer: string; pts: [number, number][] }[] }>;
const SEGMENT = ['nový díl "Segment"', "skica XZ", "čára 160 40 160 0 0 0 0 40", "oblouk 0 40 80 60 160 40", "vysunout 40", "materiál 1.0570", "výkres A3 na šířku měřítko 1:1 řez YZ X=40"];
/** poloměr oblouku v těchto zkouškách záměrně chybí */
const errs = (r: R) => r.errors.map((e) => e.text).filter((t) => !/kóty neúplné/.test(t));
const LEN = 2 * 170 * Math.asin(80 / 170);

it("délka oblouku a zalomený poloměr třemi jazyky, čárka i tečka, výstup PDF, DXF a DWG", async () => {
  const r = await run([...SEGMENT, "výkres kóta oblouk pohled přední střed 80 -110 odsazení 10,5", "drawing dimension radius jogged view front center 80 -110 r 170 angle 75", "výkres stav", "výkres export pdf", "výkres export dxf", "výkres export dwg"]);
  expect(errs(r)).toEqual([]);
  const [a] = of(r, "arclen");
  expect(arcLenValue(a)).toBeCloseTo(LEN, 2);
  expect(a.offset).toBe(10.5);
  expect(of(r, "dim").find((d) => d.kind === "radius")).toMatchObject({ bend: true });
  const files = [...r.files.entries()].map(([n, x]) => [n, x.data] as const);
  expect(files.map(([n]) => n.split(".").pop()).sort()).toEqual(["dwg", "dxf", "pdf"]);
  expect(new TextDecoder().decode(files.find(([n]) => n.endsWith("dxf"))![1])).toMatch(/166,59/);
  const back = await readDwgPage(files.find(([n]) => n.endsWith("dwg"))![1], { w: 420, h: 297 });
  expect(back.texts.map((t) => t.s).join(" ")).toMatch(/166,59/);
  const de = await run([...SEGMENT, "zeichnung maß bogen ansicht vorne mitte 80 -110 r 170 abstand 10.5", "zeichnung bearbeiten a4 abstand=12,5"]);
  expect(errs(de)).toEqual([]);
  expect(of(de, "arclen")[0].offset).toBe(12.5);
  // nesprávný střed: hláška nabídne oblouky pohledu; zalomení jen u poloměru
  const x = await run([...SEGMENT, "výkres kóta oblouk pohled přední střed 0 0", "výkres kóta průměr zalomený pohled přední střed 80 -110 r 170"]);
  expect(errs(x)).toHaveLength(2);
  expect(errs(x).join("\n")).toMatch(/80 -110 R170/);
}, 300000);

it("oblouk se změnou modelu drží: přepočtená hodnota, ne starý text", async () => {
  const r = await run([...SEGMENT, "výkres kóta oblouk pohled přední střed 80 -110", "výkres upravit a4 místa=1 předpona=\"cca \"", "výkres stav"]);
  expect(errs(r)).toEqual([]);
  expect(of(r, "arclen")[0]).toMatchObject({ places: 1, prefix: "cca " });
  expect(r.txt).toMatch(/cca ⌒?\s?166,6|⌒ cca 166,6/);
}, 200000);

it("kóty do jedné řady a řady nad sebou; jiný směr a opačná strana se odmítnou", async () => {
  const D3 = ["výkres kóta vodorovná pohled přední 0 0 40 0 odsazení 14", "výkres kóta vodorovná pohled přední 40 0 120 0 odsazení 21", "výkres kóta vodorovná pohled přední 0 0 120 0 odsazení 27,5"];
  const r = await run([...SEGMENT, ...D3, "výkres kóty zarovnat a4 a5", "drawing dimensions space a4 a5 a6 by 8.5"]);
  expect(errs(r)).toEqual([]);
  const d = sheet(r).annotations.slice(3, 6) as Extract<DrawingAnnotation, { type: "dim" }>[];
  expect(d[0].offset).toBe(d[1].offset);
  expect(d[2].offset - d[0].offset).toBeCloseTo(8.5);
  const x = await run([...SEGMENT, ...D3, "výkres kóta svislá pohled přední 0 0 0 40 odsazení -20", "výkres kóty zarovnat a4 a7", "výkres kóty zarovnat a4 a6", "výkres kóty zarovnat a4"]);
  expect(errs(x).join("\n")).toMatch(/zarovnat a1 a2[\s\S]*jiný směr[\s\S]*překryly/);
}, 300000);

it("šrafy jednoho řezu: úhel a rozteč, zpět podle listu, mimo meze odmítnuto", async () => {
  const lines = async (...c: string[]) => {
    const r = await run([...SEGMENT, ...c]);
    expect(errs(r)).toEqual([]);
    return { r, h: (await compute(r)).polys.filter((p) => p.layer === "hatch") };
  };
  const a = await lines();
  const b = await lines("výkres pohled řez šrafy úhel 30 rozteč 4,5");
  expect((sheet(b.r).options as { viewOpts?: Record<string, { hatch?: unknown }> }).viewOpts?.section?.hatch).toEqual({ angle: 30, step: 4.5 });
  expect(a.h.length).toBeGreaterThan(b.h.length);
  const c = await lines("drawing view section hatch angle 30 spacing 4.5", "zeichnung ansicht schnitt schraffur auto");
  expect(c.h.length).toBe(a.h.length);
  const x = await run([...SEGMENT, "výkres pohled řez šrafy úhel 30 rozteč 0,2", "výkres pohled přední šrafy 30"]);
  expect(errs(x)).toHaveLength(2);
}, 300000);

it("revizní obláček: písmeno poslední revize, kolem kóty, posun a jiné písmeno", async () => {
  const r = await run([...SEGMENT, 'výkres revize B "změna poloměru"', "výkres obláček pohled přední 100,5 5 140 35", "drawing cloud on a1 revision C", 'výkres upravit a4 posun="5 0" hodnota=D']);
  expect(errs(r)).toEqual([]);
  const c = of(r, "cloud");
  expect(c.map((x) => [x.rev, x.view])).toEqual([["D", "front"], ["C", "sheet"]]);
  expect(c[0].a[0]).toBeCloseTo(105.5);
  const x = await run([...SEGMENT, "výkres obláček 10 10 10 30", "výkres obláček na a77"]);
  expect(errs(x)).toHaveLength(2);
}, 200000);

it("složený rámeček tolerance: společná značka, rámečky pod sebou, úprava a odebrání řádků", async () => {
  const mk = "výkres značka tolerance poloha Ø0,2 A B / Ø0.05 A pohled přední v 80 60";
  const r = await run([...SEGMENT, mk, 'výkres upravit a4 řádky="Ø0,1 A / kolmost 0,02 B"']);
  expect(errs(r)).toEqual([]);
  expect(of(r, "gdt")[0]).toMatchObject({ symbol: "pos", value: "Ø0,2", datum: "A|B", rows: [{ value: "Ø0,1", datum: "A" }, { symbol: "perp", value: "0,02", datum: "B" }] });
  const one = await run([...SEGMENT, mk, "drawing edit a4 rows=no"]);
  expect(of(one, "gdt")[0].rows).toBeUndefined();
  const x = await run([...SEGMENT, "výkres značka tolerance poloha Ø0,2 A / / Ø0,05 pohled přední v 80 60", "výkres značka tolerance poloha 1 A / 2 A / 3 A / 4 A pohled přední v 80 60"]);
  expect(errs(x)).toHaveLength(2);
}, 200000);

describe("tvary", () => {
  it("řádek bez značky ji sdílí s předchozím, se značkou má vlastní", () => {
    expect(gdtFrame("Ø0,2", "A", [{ value: "Ø0,05" }]).syms).toHaveLength(1);
    expect(gdtFrame("Ø0,2", "A", [{ symbol: "perp", value: "0,05" }]).syms).toHaveLength(2);
    expect(gdtHeight([{ value: "1" }])).toBe(2 * gdtHeight());
  });
  it("navazující oblouky téhož středu jsou jeden, celá kružnice délku nemá", () => {
    const e = (a0: number, a1: number) => ({ t: "arc", c: [0, 0], r: 10, a0, da: a1 - a0 });
    const two = [e(0, 1), e(1, 2)] as never;
    expect(viewArcs(two).map((x) => Math.round(x.da * 100) / 100)).toEqual([2]);
    expect(findArc(two, [0, 0], 10, 1.5)?.da).toBeCloseTo(2);
  });
  it("obláček obepíná obdélník a je uzavřený", () => {
    const l = cloudLine([0, 0], [30, 20]);
    expect(Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1])).toBeLessThan(1e-6);
    expect(Math.min(...l.map((p) => p[0]))).toBeLessThan(0);
    expect(Math.max(...l.map((p) => p[1]))).toBeGreaterThan(20);
  });
  it("zarovnání jen délkových kót", () => {
    const rad = { id: "r", view: "front", type: "dim", kind: "radius", c: [0, 0], r: 5, ang: 0, offset: 8 } as DrawingAnnotation;
    expect(isRowDim(rad)).toBe(false);
    expect(() => alignDims([], [rad], ["r"], "row", () => "a1")).toThrow();
  });
});
