/** Vlna 27 (VM27-11), bod 6: revize a nadpis řezu, vyvážený list, zdvojené kóty, řady mezi pohledy, text mimo osu, pájený spoj, osy rozložené sestavy. */
import fs from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { withAnnotations, type DrawingResult } from "../drawing";
import { textBox } from "../drawing-symbols";
import { drawExtras } from "../engine/asm-status";
import { sheetOverlaps } from "../drawing-overlaps";
import { dimDuplicates } from "../drawing-dimdup";
import { deleteAnnotations } from "../drawing-boxsel";
import { readDwgPage } from "../drawing-readback";
import { symbolData, symbolText, weldSymbolGeometry } from "../ext/weld-symbol";
import { drawingToPdf } from "../pdf";
import { weldOfWords } from "../w27znacky/slova";
import type { DrawingAnnotation, Vec2, Vec3 } from "../types";
import { balancedShift } from "./balance";
import { rowHits, takeOver } from "./neat";
import { visibleRuns } from "./shade";
import { testKit } from "../w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120000);

const SEG = ['nový díl "Segment"', "skica XZ", "čára 160 40 160 0 0 0 0 40", "oblouk 0 40 80 60 160 40", "vysunout 40", "materiál 1.0570"];
const ASM = ['nový díl "Deska"', "kvádr 80 60 20", "díra 20 skrz v 40 30", "materiál 1.0570", 'nový díl "Pouzdro"', "válec 20 26", "díra 12 skrz v 0 0", "materiál 1.0570", 'nový díl "Čep"', "válec 12 50", "materiál 1.0570",
  'nová sestava "Uložení"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Pouzdro" v 40 30 0', 'vložit "Čep" v 40 30 0'];
async function sheetOf(lines: string[], name: string) {
  const r = await run(lines);
  const doc = r.ws.present();
  const s = doc.drawings![0];
  const ex = doc.kind === "assembly" ? await drawExtras(r.ws, run.kernel as never, doc) : undefined;
  const base = (await run.kernel.drawing(doc, sheetMeta(doc, s, 0, ex), sheetOptions(s))) as DrawingResult;
  const res = withAnnotations(base, s.annotations);
  if (process.env.LAB) fs.writeFileSync(`${process.env.LAB}/${name}.pdf`, new Uint8Array(await (await drawingToPdf(res)).arrayBuffer()));
  return { r, s, base, res, txt: r.txt, errs: r.errors.map((e) => e.text) };
}
type B = { x0: number; y0: number; x1: number; y1: number };
const meet = (a: B, b: B) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe("rozvržení listu", () => {
  it("nadpis řezu A–A neleží přes tabulku revizí a pohledy vyplní list", async () => {
    const a = await sheetOf([...SEG, "výkres A3 na šířku měřítko 1:1 řez YZ X=40", 'výkres revize B "změna poloměru"'], "b1");
    const t = a.res.tables!.find((x) => x.kind === "revisions")!;
    const T = { x0: t.x, y0: t.y, x1: t.x + t.w, y1: t.y + t.h };
    const title = a.res.texts.find((x) => x.s === "A–A")!;
    expect(meet(textBox(title), T)).toBe(false);
    for (const v of a.res.views) expect(meet({ x0: v.px, y0: v.py, x1: v.px + v.w * v.s, y1: v.py + v.h * v.s }, T), v.key).toBe(false);
  });
  it("horní kóta sestavy na A3 2:1 má odstup od rámu", async () => {
    const a = await sheetOf([...ASM, "výkres A3 na šířku pohledy přední,horní,iso", "výkres pohled iso rozložit 62,5"], "b3");
    const t = a.res.texts.filter((x) => x.s === "80").map((x) => textBox(x).y0);
    expect(Math.min(...t)).toBeGreaterThanOrEqual(12);
  });
});

describe("vyvážené rozmístění", () => {
  it("skupina se posune ke středu, překážky respektuje a ISO pohled nezmenší", () => {
    const frame = { x: 0, y: 0, w: 400, h: 280 };
    const v = { x: 10, y: 10, w: 100, h: 60 };
    const d = balancedShift({ views: [v], feet: [v], fixed: [{ x: 220, y: 215, w: 180, h: 65 }], frame })!;
    expect(d[0]).toBeGreaterThan(20);
    expect(d[1]).toBeGreaterThan(10);
    expect(v.y + d[1] + v.h).toBeLessThanOrEqual(280);
    // posun, při kterém by se ISO pohled zmenšil, se nepoužije
    expect(balancedShift({ views: [v], feet: [v], fixed: [], frame, iso: (x, y) => ({ x: 0, y: 0, w: 1, h: 1, s: x || y ? 0.4 : 0.5 }) })).toBeNull();
  });
  const mid = (r: DrawingResult) => {
    const F = r.frameRect!;
    const b = r.views.map((v) => [v.px, v.py, v.px + v.w * v.s, v.py + v.h * v.s]);
    return { l: Math.min(...b.map((x) => x[0])) - F.x, t: Math.min(...b.map((x) => x[1])) - F.y };
  };
  it("nový list je vyvážený, příkazem (cs, en, de) se vrátí vlevo nahoru a zase zpět", async () => {
    const part = ['nový díl "Hranol"', "kvádr 120 50 40", "materiál 1.0570", "výkres A3 na šířku měřítko 1:1"];
    const a = await sheetOf(part, "b4");
    const o = await sheetOf([...part, "výkres rozmístění nahoře"], "b4-nahore");
    expect((a.s.options as { balance?: boolean }).balance).toBe(true);
    expect(mid(a.res).l).toBeGreaterThan(mid(o.res).l + 10);
    expect(a.res.scaleValue).toBe(o.res.scaleValue);
    expect(sheetOverlaps(a.res).total).toBe(0);
    for (const [off, on] of [["placement top", "placement balanced"], ["anordnung oben", "anordnung ausgewogen"]]) {
      const x = await run([...part, `výkres ${off}`]);
      expect((x.ws.present().drawings![0].options as { balance?: boolean }).balance).toBeUndefined();
      const y = await run([...part, `výkres ${off}`, `výkres ${on}`]);
      expect((y.ws.present().drawings![0].options as { balance?: boolean }).balance).toBe(true);
    }
  });
});

it("list bez ISO pohledu je vystředěný; vyvážení ho neposune do rohu", async () => {
  const part = ['nový díl "Hranol"', "kvádr 120 50 40", "materiál 1.0570", "výkres A3 na šířku měřítko 1:1 pohledy přední,horní"];
  const [a, o] = [await sheetOf(part, "bez-iso"), await sheetOf([...part, "výkres rozmístění nahoře"], "bez-iso-nahore")];
  expect(a.res.views.map((v) => [v.key, v.px, v.py])).toEqual(o.res.views.map((v) => [v.key, v.px, v.py]));
  const f = a.res.views.find((v) => v.key === "front")!;
  expect(Math.abs(f.px + (f.w * f.s) / 2 - a.res.sheet.w / 2)).toBeLessThan(15);
});

const HOLES = ['nový díl "Lišta"', "kvádr 160 40 40", "díra 12 skrz v 40 0 20 směr 0 1 0", "díra 12 skrz v 120 0 20 směr 0 1 0", "materiál 1.0570", "výkres A3 na šířku měřítko 1:1 pohledy přední,horní,pravý,iso"];
const lin = (l: DrawingAnnotation[]) => l.filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> & { a: Vec2; b: Vec2; offset: number; jog?: number } => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical"));

describe("řady kót", () => {
  it("stejný rozměr je na listu jednou, měří od děr a po smazání se vygenerovaná kóta vrátí", async () => {
    const a = await sheetOf([...HOLES, "výkres kóta vodorovná pohled přední 40 0 120 0 odsazení 21"], "zdvojena");
    expect(dimDuplicates(a.base.views, a.s.annotations)).toEqual([]);
    const own = lin(a.s.annotations).find((d) => !d.auto && Math.abs(Math.abs(d.a[0] - d.b[0]) - 80) < 1e-6)!;
    expect(own.covers).toHaveLength(1);
    expect(own.a[1]).toBeCloseTo(-20, 3); // střed díry, ne místo na spodní hraně
    expect(own.a[1] + own.offset).toBeCloseTo(21, 2); // řada zůstala, kam ji uživatel dal
    expect(a.txt).toContain("nahrazuje vygenerovanou kótu");
    // znovu vygenerovat = pořád jednou
    const again = await sheetOf([...HOLES, "výkres kóta vodorovná pohled přední 40 0 120 0 odsazení 21", "výkres přegenerovat kóty"], "zdvojena2");
    expect(dimDuplicates(again.base.views, again.s.annotations)).toEqual([]);
    const id = a.s.annotations.indexOf(own) + 1;
    expect(id).toBeGreaterThan(0);
    const back = await sheetOf([...HOLES, "výkres kóta vodorovná pohled přední 40 0 120 0 odsazení 21", "výkres smazat vlastní", "výkres stav"], "zpet");
    expect(lin(back.s.annotations).some((d) => !!d.auto && Math.abs(Math.abs(d.a[0] - d.b[0]) - 80) < 1e-6)).toBe(true);
    expect(deleteAnnotations(a.s.annotations, [own.id]).back).toEqual(own.covers);
  });
  it("tolerance z vygenerované kóty se neztratí; kóta z jiného pohledu bez vazby na vrcholy nic nenahradí", () => {
    const views = [{ key: "front", px: 0, py: 0, x0: 0, y0: -40, w: 160, h: 40, s: 1, cam: { d: [0, 1, 0] as Vec3, x: [1, 0, 0] as Vec3 } }] as unknown as DrawingResult["views"];
    const auto = { id: "1", view: "front", type: "dim", kind: "horizontal", a: [40, -20], b: [120, -20], offset: 30, auto: "k", tolerance: { k: "sym", v: 0.1 } } as unknown as DrawingAnnotation;
    const t = takeOver(views, [auto], { id: "2", view: "front", type: "dim", kind: "horizontal", a: [40, 0], b: [120, 0], offset: 14 } as DrawingAnnotation);
    expect(t.twins).toEqual([auto]);
    expect((t.ann as { tolerance?: unknown }).tolerance).toBeTruthy();
    expect(takeOver(views, [{ ...auto, view: "top" }], { id: "2", view: "front", type: "dim", kind: "horizontal", a: [40, 0], b: [120, 0], offset: 14, snap: ["e", "e"] } as DrawingAnnotation).twins).toEqual([]);
  });
  it("odsazená řada zůstane mezi pohledy: půdorys uhne, měřítko i formát zůstanou", async () => {
    const plain = await sheetOf(HOLES, "rada0");
    const n = plain.s.annotations.findIndex((x) => x.type === "dim" && x.kind === "horizontal" && Math.abs(Math.abs(x.a[0] - x.b[0]) - 160) < 1e-6) + 1;
    const gap = (r: DrawingResult) => r.views.find((v) => v.key === "top")!.py - r.views.find((v) => v.key === "front")!.py;
    const a = await sheetOf([...HOLES, `výkres upravit a${n} odsazení=42,5`], "rada");
    expect(a.txt).toContain("pohledy se rozestoupily");
    expect(gap(a.base)).toBeGreaterThan(gap(plain.base) + 5);
    expect(rowHits(a.base, a.s.annotations)).toEqual([]);
    expect(sheetOverlaps(a.res).total).toBe(0);
    expect([a.res.scaleValue, a.res.sheet.w]).toEqual([plain.res.scaleValue, plain.res.sheet.w]);
    // řada zpět k pohledu nebo smazaná = pohledy se vrátí k sobě
    for (const c of [`výkres upravit a${n} odsazení=14`, `výkres smazat a${n}`]) {
      const b = await sheetOf([...HOLES, `výkres upravit a${n} odsazení=42,5`, c], "rada-zpet");
      expect(b.txt, c).toContain("pohledy se vrátily blíž");
      expect(gap(b.base), c).toBeCloseTo(gap(plain.base), 1);
    }
    // kam se nevejde ani po posunu, řekne proč a rozvržení nechá
    const no = await sheetOf([...HOLES, `výkres upravit a${n} odsazení=160`], "rada-ne");
    expect(no.txt).toMatch(/řada kóty .* leží přes: .* nemá místo/);
    expect(gap(no.base)).toBeCloseTo(gap(plain.base), 3);
  });
  it("hodnota kóty uhne ose i obrysu; ruční posun textu (cs, en, de, čárka i tečka) platí", async () => {
    const part = [...SEG, "výkres A3 na šířku měřítko 1:1", "výkres kóta vodorovná pohled přední 40 20 120 20 odsazení -31", "výkres kóta vodorovná pohled přední 120 20 160 0 odsazení -26"];
    const a = await sheetOf(part, "osa");
    const [m, r] = lin(a.s.annotations).filter((d) => !d.auto);
    expect(Math.abs(m.jog!)).toBeGreaterThan(1);
    expect(r.jog).toBeTruthy();
    const lines = a.base.polys.filter((p) => p.layer === "center" || p.layer === "visible").flatMap((p) => p.pts.slice(1).map((q, i) => [p.pts[i], q] as const));
    for (const t of a.res.texts.filter((x) => x.layer === "dim" && ["80", "40"].includes(x.s) && !x.rotate)) {
      const b = textBox(t);
      for (const [p, q] of lines) for (let i = 0; i <= 40; i++) {
        const [x, y] = [p[0] + ((q[0] - p[0]) * i) / 40, p[1] + ((q[1] - p[1]) * i) / 40];
        expect(x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1, `${t.s} ${x} ${y}`).toBe(false);
      }
    }
    const id = `a${a.s.annotations.indexOf(m) + 1}`;
    for (const [cmd, v] of [[`výkres upravit ${id} posun-textu=12,5`, 12.5], [`drawing edit ${id} text-shift=-12.5`, -12.5], [`zeichnung bearbeiten ${id} textversatz=8,25`, 8.25]] as const) {
      const x = await run([...part, cmd]);
      const d = lin(x.ws.present().drawings![0].annotations)[a.s.annotations.filter((q) => lin([q]).length).indexOf(m)];
      expect((d.jog ?? 0) * Math.sign(d.b[0] - d.a[0]), cmd).toBeCloseTo(v, 3);
    }
  });
});

it("výstup PDF, DXF a DWG: nahrazená kóta jednou, pájený spoj s metodou a pájkou, bez hlášené ztráty", async () => {
  const r = await run([...HOLES, "výkres kóta vodorovná pohled přední 40 0 120 0 odsazení 21", 'výkres značka svar pájený metoda 912 pájka "Ag 156" pohled přední v 160 30', "výkres export pdf", "výkres export dxf", "výkres export dwg"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const files = [...r.files.entries()].map(([n, x]) => [n, x.data] as const);
  expect(files.map(([n]) => n.split(".").pop()).sort()).toEqual(["dwg", "dxf", "pdf"]);
  expect(new TextDecoder().decode(files.find(([n]) => n.endsWith("dxf"))![1])).toContain("912/Ag 156");
  const back = (await readDwgPage(files.find(([n]) => n.endsWith("dwg"))![1], { w: 420, h: 297 })).texts.map((t) => t.s);
  expect(back).toContain("912/Ag 156");
  expect(back.filter((t) => t === "80")).toHaveLength(1);
}, 300000);

describe("pájený spoj", () => {
  it("slova cs, en, de, metoda a pájka; velikost není povinná", () => {
    const w = (t: string) => weldOfWords(t.split(" ").map((s) => ({ s })));
    expect(w("pájený metoda 912 pájka Ag 156 délka 20,5 kolem")).toMatchObject({ kind: "surface", process: "912", filler: "Ag 156", length: 20.5, allAround: true, size: 0 });
    expect(w("brazed process 916 filler BAg-8")).toMatchObject({ kind: "surface", process: "916", filler: "BAg-8" });
    expect(w("gelötet verfahren 921 lot Cu110")).toMatchObject({ kind: "surface", filler: "Cu110" });
    for (const t of ["šikmý pájený", "pájený šikmý", "inclined", "schräg gelötet"]) expect(w(t).kind, t).toBe("inclined");
    expect(() => w("koutový")).toThrow();
  });
  it("značka má dvě rovnoběžky a ve vidličce metodu s pájkou", () => {
    const sym = symbolData({ kind: "surface", size: 0, process: "912", filler: "Ag 156" });
    const g = weldSymbolGeometry(sym, [0, 0], [-10, 10]);
    const flat = g.polys.filter((p) => p.layer === "dim" && p.pts.length === 2 && Math.abs(p.pts[0][1] - p.pts[1][1]) < 1e-9 && p.pts[0][1] < -0.5);
    expect(flat).toHaveLength(2);
    expect(g.texts.map((t) => t.s)).toEqual(["912/Ag 156"]);
    expect(symbolText(sym)).toContain("912/Ag 156");
  });
  it("na listu, v DWG i v úpravě svar=", async () => {
    const a = await sheetOf([...HOLES, 'výkres značka svar pájený metoda 912 pájka "Ag 156" kolem pohled přední v 160 30', "výkres stav"], "pajeny");
    expect(a.res.texts.some((t) => t.s === "912/Ag 156")).toBe(true);
    expect(sheetOverlaps(a.res).total).toBe(0);
    const n = a.s.annotations.findIndex((x) => x.type === "note" && !!x.weld) + 1;
    const x = await run([...HOLES, "výkres značka svar pájený metoda 912 pohled přední v 160 30", `výkres upravit a${n} svar="šikmý metoda 942 pájka Sn97Cu3"`]);
    expect(x.ws.present().drawings![0].annotations.find((q) => q.type === "note" && q.weld)).toMatchObject({ weld: { kind: "inclined", process: "942", filler: "Sn97Cu3" } });
  });
});

it("osy rozložené sestavy vedou jen tam, kde je díl nezakrývá", () => {
  // deska 0–10 × 0–10 ve výšce 5, pohled shora; úsečka vede zespodu nahoru šikmo skrz
  const mesh = { vertices: [0, 0, 5, 10, 0, 5, 10, 10, 5, 0, 10, 5], triangles: [0, 1, 2, 0, 2, 3] };
  const cam = { d: [0, 0, 1] as Vec3, x: [1, 0, 0] as Vec3 };
  const box = { x0: -5, y0: -15, w: 20, h: 20 };
  const over = visibleRuns(mesh, cam as never, box, [[[-4, 5, 9], [14, 5, 9]]]);
  const under = visibleRuns(mesh, cam as never, box, [[[-4, 5, 0], [14, 5, 0]]]);
  const len = (l: [Vec3, Vec3][]) => l.reduce((n, [p, q]) => n + Math.abs(q[0] - p[0]), 0);
  const [near, far] = [len(over), len(under)].sort((p, q) => q - p);
  expect(near).toBeCloseTo(18, 1);
  expect(far).toBeCloseTo(8, 0);
});
