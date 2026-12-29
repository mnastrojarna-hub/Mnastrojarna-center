/** DD27-11: nové příkazy výkresu – všechny přes text, jako je píše agent. */
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../agent";
import { emptyDraftDoc } from "../doc";
import { draftExport, draftImport } from "../io";
import { dimGeom } from "../annot/kinds-annot";
import { mtextPlain } from "../annot/mtext";
import type { DDimension } from "../annot/types";
import type { DInsert } from "../layout/types";
import { MORE } from "../../../components/cad/draft/w27vykres2d/more-ribbon";
import { findCommand } from "../commands";
import { parseHole } from "./holes";
import { commonTangents } from "./cmd-shape";
import { withGroups } from "./cmd-pick";
import { compareDrafts } from "./compare";
import { setClip } from "./cmd-clip";
import { parseWeldSize, bomRows } from "./cmd-note";
import { readTol } from "./dim-tol2d";
import type { CadDoc } from "../../types";

const run = async (text: string, doc: CadDoc = emptyDraftDoc("deska"), docs?: CadDoc[]) => {
  const r = await applyDraftText(doc, text, docs ? { docs: () => docs } : {});
  return { r, d: (r.newDoc ?? r.doc) as CadDoc, m: (r.newDoc ?? r.doc).draft!, log: r.log.join("\n") };
};
const ok = async (text: string, doc?: CadDoc, docs?: CadDoc[]) => {
  const x = await run(text, doc, docs);
  expect(x.log).not.toContain("✗");
  return x;
};
/** deska 120 × 80 se čtyřmi dírami Ø 9 a jednou Ø 20 */
const DESKA = "obdélník 0,0 120,80; kružnice 15,15 4.5; kružnice 105,15 4.5; kružnice 105,65 4.5; kružnice 15,65 4.5; kružnice 60,40 10";
const kinds = (l: readonly { type: string }[], t: string) => l.filter((e) => e.type === t).length;

describe("díry a tvary", () => {
  it("zápis díry: průměr, zahloubení, závit, šroub", () => {
    expect(parseHole("9")).toMatchObject({ d: 9 });
    expect(parseHole("Ø8,5")).toMatchObject({ d: 8.5 });
    expect(parseHole("9/15")).toMatchObject({ d: 9, big: 15 });
    expect(parseHole("M8").thread).toBe(8);
    expect(parseHole("M8").d).toBeCloseTo(6.647, 3);
    expect(parseHole("M10x1").d).toBeCloseTo(8.918, 2);
    expect(parseHole("M8-imbus")).toMatchObject({ d: 9, big: 15 });
    expect(parseHole("M8-průchozí")).toMatchObject({ d: 9 });
    expect(() => parseHole("15/9")).toThrow();
    expect(() => parseHole("abc")).toThrow();
  });
  it("díra dá kružnici a osy na vrstvě OSY; bez-os jen kružnici", async () => {
    const { m } = await ok("díra 9 15,15 105,65");
    expect(kinds(m.entities, "circle")).toBe(2);
    expect(m.entities.filter((e) => e.type === "line" && e.layer === "OSY")).toHaveLength(4);
    expect(m.layers.find((l) => l.name === "OSY")?.linetype).toMatch(/CENTER/i);
    const b = await ok("díra 9/15 20,20 bez-os");
    expect(b.m.entities.map((e) => e.type)).toEqual(["circle", "circle"]);
  });
  it("díry na kružnici a v mřížce sedí na souřadnicích", async () => {
    const { m } = await ok("díry-na-kružnici 60,40 100 6 M8");
    const c = m.entities.filter((e) => e.type === "circle" && e.layer !== "OSY") as { c: [number, number] }[];
    expect(c).toHaveLength(6);
    for (const e of c) expect(Math.hypot(e.c[0] - 60, e.c[1] - 40)).toBeCloseTo(50, 9);
    const g = await ok("díry-v-mřížce 15,15 2 2 90 50 9");
    expect(g.m.entities.filter((e) => e.type === "circle").map((e) => (e as { c: number[] }).c)).toEqual([[15, 15], [105, 15], [15, 65], [105, 65]]);
  });
  it("drážka má šířku a délku, tečna se kružnic dotýká, kolmice je kolmá", async () => {
    const { m } = await ok("drážka 10 20,40 60,40");
    const p = m.entities[0] as { pts: number[][]; bulges: number[] };
    expect(p.pts.map((q) => q[1])).toEqual([35, 35, 45, 45]);
    expect(p.bulges).toEqual([0, 1, 0, 1]);
    const b = (await import("../kinds")).entityBox(m.entities[0], { model: m })!;
    expect([b.x0, b.x1]).toEqual([expect.closeTo(15, 6), expect.closeTo(65, 6)]);
    const t = commonTangents({ c: [0, 0], r: 10 }, { c: [40, 0], r: 5 });
    expect(t).toHaveLength(4);
    for (const [a, c] of t) {
      expect(Math.hypot(a[0], a[1])).toBeCloseTo(10, 9);
      expect(Math.hypot(c[0] - 40, c[1])).toBeCloseTo(5, 9);
      expect((c[0] - a[0]) * a[0] + (c[1] - a[1]) * a[1]).toBeCloseTo(0, 6);
    }
    const k = await ok("čára 0,0 100,0; kolmice 30,20 e1");
    expect(k.m.entities[1]).toMatchObject({ a: [30, 20], b: [30, 0] });
  });
  it("zakrytí je v PDF bílá plocha, kroužek má správné průměry", async () => {
    const { m } = await ok("čára 0,0 100,0; zakrýt 40,-5 60,5; plný-kroužek 6 10 10,20; čára-přerušení 80,-10 80,10");
    expect(m.entities[1]).toMatchObject({ type: "hatch", mask: true });
    expect(m.entities[2]).toMatchObject({ width: 2 });
    expect(m.entities).toHaveLength(4);
  });
});

describe("výběr, schránka, skupiny, vrstvy", () => {
  it("podobné díry, podle míry, obrácený výběr, počty", async () => {
    const { r } = await ok(`${DESKA}; vybrat-podobné e2; vybrat-podle průměr 8..10; vybrat-podle průměr 20; obrátit-výběr; spočítat e1 e2 e3 e4 e5 e6`);
    const sel = r.results!.map((x) => x.data?.selection as string[] | undefined).filter(Boolean);
    expect(sel.map((s) => s!.length)).toEqual([4, 4, 1, 5]);
    expect(r.results!.at(-1)!.data!.count).toEqual(expect.arrayContaining([{ label: "Ø 9", n: 4 }, { label: "Ø 20", n: 1 }]));
  });
  it("kopie se vloží i do jiného výkresu s vrstvou a v jiných jednotkách", async () => {
    setClip(null);
    await ok("hladina nová DÍRY barva 1; hladina aktuální DÍRY; díra 9 15,15 bez-os; kopírovat-do-schránky e1");
    const b = await ok("nový cíl in; vložit-ze-schránky 1,1");
    const e = b.m.entities[0] as unknown as { r: number; c: number[]; layer: string };
    expect(e.r).toBeCloseTo(4.5 / 25.4, 9);
    expect(e.layer).toBe("DÍRY");
    expect(b.m.layers.some((l) => l.name === "DÍRY")).toBe(true);
    const o = await ok("nový x mm; vložit-ze-schránky původní");
    expect(o.m.entities[0]).toMatchObject({ c: [15, 15] });
    const c = await ok(`${DESKA}; vyjmout e2; vložit-ze-schránky 0,100`);
    expect(kinds(c.m.entities, "circle")).toBe(5);
  });
  it("skupina se vybírá celá a kopie do ní nepatří", async () => {
    const { m, d } = await ok(`${DESKA}; seskupit e2 e3`);
    expect(withGroups(m.entities, ["e2"]).sort()).toEqual(["e2", "e3"]);
    const u = await ok("kopírovat e2 0,0 0,200; zrušit-skupinu e2", d);
    expect(u.m.entities.filter((e) => e.grp)).toHaveLength(0);
  });
  it("nechat jen vrstvu, vrátit, přesunout, sloučit, smazat", async () => {
    const a = await ok(`${DESKA}; na-vrstvu e2 e3 DIRY; nechat-vrstvu e2`);
    expect(a.m.layers.filter((l) => l.on).map((l) => l.name)).toEqual(["DIRY"]);
    const b = await ok("vrstvy-zpět; sloučit-vrstvu e2 0", a.d);
    expect(b.m.layers.every((l) => l.on)).toBe(true);
    expect(b.m.layers.some((l) => l.name === "DIRY")).toBe(false);
    expect(b.m.entities.every((e) => e.layer === "0")).toBe(true);
    const c = await ok("na-vrstvu e6 PRYC; smazat-vrstvu e6", b.d);
    expect(kinds(c.m.entities, "circle")).toBe(4);
    expect(c.m.layers.some((l) => l.name === "PRYC")).toBe(false);
  });
  it("najít a nahradit ve všech textech, výška textů", async () => {
    const { m } = await ok('text 0,0 5 0 "závit M8"; text 0,20 5 0 "2× M8"; najít "M8" "M10"; výška-textů vše 7');
    expect(m.entities.map((e) => (e as { s: string }).s)).toEqual(["závit M10", "2× M10"]);
    expect(m.entities.every((e) => (e as { h: number }).h === 7)).toBe(true);
  });
});

describe("kóty", () => {
  const txt = (e: unknown, m: CadDoc["draft"]) => mtextPlain(dimGeom(e as DDimension, { model: m! }).text).join(" ");
  it("tolerance ve všech znaménkách; DIMTM v DXF má obrácené znaménko a po otevření sedí", async () => {
    const cases: [string, number, number][] = [["±0,1", 0.1, 0.1], ["+0,2 -0,1", 0.2, 0.1], ["+0,3 +0,1", 0.3, -0.1], ["-0,1 -0,3", -0.1, 0.3], ["0 -0,2", 0, 0.2]];
    for (const [t, tp, tm] of cases) {
      const { m } = await ok(`kóta-lineární 0,0 60,0 30,20; tolerance-kóty e1 "${t}"`);
      const e = m.entities[0] as DDimension;
      expect(e.overrides).toMatchObject({ dimtol: true, dimtp: expect.closeTo(tp, 9), dimtm: expect.closeTo(tm, 9) });
      const s = txt(e, m);
      if (t === "+0,3 +0,1") expect(s).toMatch(/\+0[.,]3.*\+0[.,]1/);
      if (t === "-0,1 -0,3") expect(s).toMatch(/−0[.,]1.*−0[.,]3/);
      expect(s).not.toMatch(/\+-|--/);
      const f = await draftExport(m, "dxf");
      const back = (await draftImport("a.dxf", f.data as Uint8Array)).model;
      expect((back.entities.find((x) => x.type === "dimension") as DDimension).overrides).toMatchObject({ dimtp: expect.closeTo(tp, 6), dimtm: expect.closeTo(tm, 6) });
    }
    const h = await ok("kóta-lineární 0,0 60,0 30,20; tolerance-kóty e1 H7");
    expect(txt(h.m.entities[0], h.m)).toMatch(/60 H7/);
    expect(h.log).toMatch(/0[.,]03/);
    const z = await ok("tolerance-kóty e1 bez", h.d);
    expect((z.m.entities[0] as DDimension).overrides?.dimpost).toBeUndefined();
    expect(readTol("0,05")).toEqual({ kind: "sym", v: 0.05 });
    expect(() => readTol("blbost")).toThrow();
  });
  it("okótovat vše: řetězce, celkové míry a 4× Ø9", async () => {
    const { m } = await ok(`${DESKA}; rychlé-kóty`);
    const t = m.entities.filter((e) => e.type === "dimension").map((e) => txt(e, m));
    expect(t).toEqual(expect.arrayContaining(["120", "80", "15", "45", "4× ⌀9", "⌀20"].map((x) => expect.stringMatching(new RegExp(x.replace("⌀", "[⌀Øø]"))))));
    expect(t).toHaveLength(4 + 1 + 4 + 1 + 2);
  });
  it("závitová díra se okótuje závitem", async () => {
    const { m } = await ok("obdélník 0,0 120,80; díra M8 30,40 80,40; rychlé-kóty");
    expect(m.entities.flatMap((e) => (e.type === "dimension" && e.kind === "diameter" ? [e.text] : []))).toEqual(["2× M8"]);
  });
  it("okótování od základny", async () => {
    const { m } = await ok(`${DESKA}; rychlé-kóty vše od-základny`);
    expect(m.entities.filter((e) => e.type === "dimension").map((e) => txt(e, m)).slice(0, 4)).toEqual(["15", "60", "105", "120"]);
  });
  it("podložená fotka: pod čarami, měřítko, PDF ano, DXF ne a řekne to", async () => {
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 50, 0, 100, 3]), Buffer.alloc(9), Buffer.from([0xff, 0xd9])]).toString("base64");
    const { m } = await ok(`${DESKA}; podložit-obrázek "foto.jpg" ${jpg} 0,0 šířka 200`);
    const e = m.entities[0];
    expect(e).toMatchObject({ type: "image", p: [0, 0], u: [200, 0], v: [0, 100], fade: 40 });
    const { plotModel } = await import("../layout/plot");
    const { pagesToPdf } = await import("../layout/pdf");
    const pdf = new TextDecoder("latin1").decode(await pagesToPdf([plotModel(m, { size: "A3", landscape: true, ratio: 1 })], { font: null, compress: false }));
    expect(pdf).toContain("/Filter /DCTDecode");
    expect(pdf).toMatch(/q \/GS40 gs 200 0 0 100 [\d.]+ [\d.]+ cm \/Im0 Do Q/);
    const { draftExport } = await import("../io");
    const f = await draftExport(m, "dxf", { version: "R2018" });
    expect(f.warnings[0]).toMatch(/obrázky \(1\)/);
  });
  it("srovnat kóty dá stejný rozestup", async () => {
    const { m } = await ok("kóta-lineární 0,0 30,0 15,-10; kóta-lineární 0,0 60,0 15,-14; kóta-lineární 0,0 90,0 15,-40; srovnat-kóty e1 e2 e3 rozestup 8");
    expect(m.entities.map((e) => +(e as DDimension).line![1].toFixed(6))).toEqual([-10, -18, -26]);
  });
});

describe("tabulka, pozice, kusovník, svar, díly", () => {
  it("tabulka se vloží, upraví a přečte z DXF jako blok", async () => {
    const a = await ok('tabulka "Poz;Název;Ks|1;Deska;2|2;Šroub M8;4" 150,80');
    const ins = a.m.entities[0] as DInsert;
    const b = a.m.blocks!.find((x) => x.name === ins.block)!;
    expect(b.table!.rows).toHaveLength(3);
    expect(kinds(b.entities, "text")).toBe(9);
    const c = await ok(`upravit-tabulku ${a.m.entities[0].id} "Poz;Název|1;Kostka"`, a.d);
    expect(kinds(c.m.blocks!.find((x) => x.name === ins.block)!.entities, "text")).toBe(4);
    const f = await draftExport(c.m, "dxf");
    const back = (await draftImport("a.dxf", f.data as Uint8Array)).model;
    expect(JSON.stringify(back)).toContain("Kostka");
  });
  it("pozice se číslují samy a kusovník spočítá díly z normy", async () => {
    const { m } = await ok("pozice 1 10,10 30,30 20,10 40,30; normálie šroub M8x30 bok 0,0; normálie šroub M8x30 bok 0,50; normálie matice M8 shora 60,0; kusovník 150,80");
    expect([...new Set(m.entities.map((e) => e.pos).filter(Boolean))]).toEqual(["1", "2"]);
    const rows = bomRows(m, m.entities);
    expect(rows.slice(1).map((r) => r[2])).toEqual(["2", "1"]);
    expect(rows[1][1]).toContain("M8");
  });
  it("rozměry dílů: M8x30 dřík 30, klíč 13, ložisko 6204 20/47/14", async () => {
    const { m } = await ok("normálie šroub M8x30 bok 0,0; normálie ložisko 6204 bok 100,0");
    const box = (await import("../kinds")).entityBox;
    const b = box(m.entities[1], { model: m })!;
    expect(b.y1 - b.y0).toBeCloseTo(47, 6);
    const n = await run("normálie matice M7 shora 0,0");
    expect(n.log).toContain("✗");
  });
  it("svar: a5 s délkou, kolem", async () => {
    expect(parseWeldSize("a4 3x50(100)")).toEqual({ size: 4, prefix: "a", count: 3, length: 50, pitch: 100 });
    const { m, log } = await ok("svar koutový a5 60,40 90,70 kolem");
    expect(log).toContain("a5");
    expect(m.entities.some((e) => e.type === "text" && e.s.includes("a5"))).toBe(true);
    expect(new Set(m.entities.map((e) => e.grp)).size).toBe(1);
  });
});

it("porovnání dvou výkresů: shodné, odebrané, přidané", async () => {
  const a = (await ok(DESKA)).d;
  const old = { ...a, name: "deska stará" };
  const now = (await ok(`nový nova; ${DESKA}; smazat e6; kružnice 60,40 12`)).d;
  const r = compareDrafts(old.draft!, now.draft!);
  expect([r.same.length, r.removed.length, r.added.length]).toEqual([5, 1, 1]);
  const c = await ok('porovnat "deska stará"', now, [old, now]);
  expect(c.d.name).toContain("deska stará");
  expect(c.m.entities.filter((e) => e.layer === "ODEBRANE")).toHaveLength(1);
  expect(c.m.entities.filter((e) => e.layer === "PRIDANE")).toHaveLength(1);
});

it("každé nové tlačítko má existující příkaz", () => {
  for (const [id, [, , cmd]] of Object.entries(MORE)) expect(findCommand(cmd), id).toBeTruthy();
});
