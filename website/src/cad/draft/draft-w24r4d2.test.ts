/**
 * Vlna 24, kolo 4, stopa d2 – samostatný 2D CAD: scénáře protokolu TEXT/GUI ze 4. 12. na aktuální verzi
 * (2DTR-004 kopie Enter = první bod jako posunutí; duplicity B56, B79, B84, B58, B59, B74, B77, B80).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { CmdRun, findCommand, runScript } from "./commands";
import { entityPrims, invalidateGeometry } from "./kinds";
import { plotModel } from "./layout/plot";
import { pageToSvg } from "./layout/raster";
import { drawEntities } from "./render";
import { spatialIndex } from "./spatial";
import { newDraftModel } from "./doc";
import type { DArc, DraftEntity, DraftModel, Vec2 } from "./model";
import { sessionFor, setSelection, type DraftSession } from "./session";
import { editCurve } from "./edit/param";

let m: DraftModel;
let s: DraftSession;
const run = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  return r.results;
};
const ok = (text: string) => {
  const res = run(text);
  for (const x of res) expect(x.error, `${x.input}`).toBeUndefined();
  return res;
};
const ent = <T = DraftEntity>(id: string) => m.entities.find((e) => e.id === id) as unknown as T;

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("2DTR-004 – Kopie: první bod jako posunutí + Enter", () => {
  for (const mode of ["", "režim jednou ", "režim vícekrát "])
    it(`kopie ${mode || "(výchozí) "}e1 3,6 Enter → kružnice z (25,40) do (28,46)`, () => {
      ok("kružnice 25,40 10");
      const [r] = ok(`kopie e1 ${mode}3,6 ""`);
      expect(r.log.join(" ")).toMatch(/zkopírováno entit: 1/);
      const c = m.entities.filter((e) => e.type === "circle") as unknown as { c: Vec2; r: number }[];
      expect(c).toHaveLength(2);
      expect(c[1].c).toEqual([28, 46]);
      expect(c[1].r).toBe(10);
    });
  it("GUI / interaktivní běh: Enter (prázdný vstup) u výzvy druhého bodu = posunutí, výzva to říká", () => {
    ok("kružnice 25,40 10");
    setSelection(s, ["e1"]);
    const r = new CmdRun(findCommand("kopie")!, m, s, { interactive: true });
    r.start();
    expect(r.feedText("3,6")).toBeNull();
    expect(r.prompt?.msg).toMatch(/Enter = první bod jako posunutí/);
    expect(r.feedText("")).toBeNull();
    expect(r.done).toBe(true);
    const c = r.tx.model.entities.filter((e) => e.type === "circle") as unknown as { c: Vec2 }[];
    expect(c.map((x) => x.c)).toEqual([[25, 40], [28, 46]]);
  });
  it("po první kopii Enter jen ukončí (žádná kopie navíc)", () => {
    ok("kružnice 25,40 10");
    const [r] = ok('kopie e1 0,0 50,0 ""');
    expect(r.log.join(" ")).toMatch(/zkopírováno entit: 1/);
    expect(m.entities).toHaveLength(2);
    ok('kopie e1 0,0 pole 3 10,0 ""');
    expect(m.entities).toHaveLength(4);
  });
  it("výslovné Posunutí dává stejný výsledek (kontrola auditu)", () => {
    ok("kružnice 25,40 10; kopie e1 posunutí 3,6");
    expect(ent<{ c: Vec2 }>("e2").c).toEqual([28, 46]);
  });
});

describe("2DK-008 (B56) – Oblouk Počátek, střed, konec: scénář 4. 12.", () => {
  it("klik počátek / střed / konec (střed 238,93;41,19, R 20,25) → čtvrtkružnice se zadaným středem", () => {
    const C: Vec2 = [238.9288263, 41.1922295];
    const R = 20.2494493;
    // nabídka pásu spouští ARC s volbou „sce“ (draft-ribbon.ts) – druhý bod je střed
    ok(`oblouk sce ${C[0] - R},${C[1]} ${C[0]},${C[1]} ${C[0]},${C[1] - R}`);
    const a = ent<DArc>("e1");
    expect(a.type).toBe("arc");
    expect(a.c[0]).toBeCloseTo(C[0], 7);
    expect(a.c[1]).toBeCloseTo(C[1], 7);
    expect(a.r).toBeCloseTo(R, 7);
    expect(((a.a1 - a.a0) % 360 + 360) % 360).toBeCloseTo(90, 9);
  });
});

describe("2DU-028 (B79) – pole po dráze, základní bod mimo dráhu: varianty ze 4. 12.", () => {
  const minPt = (e: DraftEntity): Vec2 => {
    const pts = (e as unknown as { pts: Vec2[] }).pts;
    return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
  };
  it("spline stupně 3 přes 4 body, Rozdělit 6 / Ano s explicitním rohem → 6 kopií, stanice 0 nechybí, rozestup L/5", () => {
    ok("spline 0,0 40,30 80,0 120,30; obdélník 200,100 220,110");
    const sp = m.entities[0];
    const ec = editCurve(sp, { model: m })!;
    const L = ec.len(ec.lo, ec.hi);
    ok(`pole-po-dráze e2 "" e1 základní-bod 200,100 rozdělit 6 ano`);
    const copies = m.entities.slice(2);
    expect(copies).toHaveLength(6);
    // roh (první vrchol obdélníku) každé kopie leží na dráze ve vzdálenostech 0, L/5 … L
    const corners = copies.map((e) => (e as unknown as { pts: Vec2[] }).pts[0]);
    const at = (len: number) => ec.at(ec.atLen(ec.lo, len));
    for (let i = 0; i < 6; i++) {
      const P = at((L * i) / 5);
      expect(Math.hypot(corners[i][0] - P[0], corners[i][1] - P[1])).toBeLessThan(1e-6);
    }
  });
  it("uzavřená kružnice R40, 5 stanic → 5 kopií po 72°", () => {
    ok("kružnice 0,0 40; obdélník 100,100 110,105");
    ok(`pole-po-dráze e2 "" e1 základní-bod 100,100 rozdělit 5 ne`);
    const copies = m.entities.slice(2);
    expect(copies).toHaveLength(5);
    const ang = copies.map((e) => ((Math.atan2(minPt(e)[1], minPt(e)[0]) * 180) / Math.PI + 360) % 360).sort((a, b) => a - b);
    expect(ang.map((a) => Math.round(a))).toEqual([0, 72, 144, 216, 288]);
  });
  it("Měřit 300 > délka dráhy → 1 položka na začátku dráhy (ne 0 nových)", () => {
    ok("čára 0,0 100,0; obdélník 20,30 40,40");
    const [r] = ok(`pole-po-dráze e2 "" e1 základní-bod 20,30 měřit 300 ne`);
    expect(m.entities.slice(2)).toHaveLength(1);
    expect(minPt(m.entities[2])).toEqual([0, 0]);
    expect(r.log.join(" ")).toMatch(/1 položek/);
  });
  it("uzavřená obdélníková dráha + dva zdroje, Rozdělit 8 → 8 skupin (16 nových entit)", () => {
    ok("obdélník 0,0 80,40; obdélník 200,200 210,205; čára 200,210 210,210");
    ok(`pole-po-dráze e2 e3 "" e1 základní-bod 200,200 rozdělit 8 ne`);
    expect(m.entities.length - 3).toBe(16);
  });
});

describe("2DH-005 (B84) – Zmrazit hladinu objektu s předvýběrem, pak Smazat", () => {
  it("výběr se vyprázdní i ve skriptu / CLI / HTTP (společné runCommandLine); Smazat pak nic nesmaže", () => {
    ok("hladina nová H1; kružnice 25,40 10; čára 0,0 10,0; čára 0,5 10,5");
    m = { ...m, entities: m.entities.map((e) => (e.id === "e1" ? { ...e, layer: "H1" } : e)) };
    setSelection(s, ["e1"]);
    ok("zmrazit-hladinu-objektu");
    expect(m.layers.find((l) => l.name === "H1")?.frozen).toBe(true);
    expect(s.sel).toEqual([]);
    const [r] = ok("smazat");
    expect(r.deleted).toEqual([]);
    expect(m.entities.map((e) => e.id)).toEqual(["e1", "e2", "e3"]);
    // kontrola auditu: Vše vybere jen viditelné objekty
    ok("vyber vše");
    expect(s.sel).toEqual(["e2", "e3"]);
  });
});

describe("2DTS-004 (B58) – Nastavit aktuální styl (tlačítko panelu = styl-textu aktuální)", () => {
  it("starý text bez stylu se po přepnutí aktuálního stylu nezmění na plátně ani v SVG", () => {
    ok('styl-textu nový SIROKY šířka 2 sklon 20; styl-textu aktuální Standard; text 0,0 5 0 "STARY"');
    const t = m.entities[0];
    expect((t as { style?: string }).style).toBeUndefined();
    invalidateGeometry();
    const prims0 = JSON.stringify(entityPrims(t, { model: m }));
    const svgText = () => pageToSvg(plotModel(m, { size: "A4", ratio: 1 })).match(/<text[^>]*>STARY<\/text>/)?.[0];
    const svg0 = svgText();
    expect(svg0).toBeTruthy();
    ok("styl-textu aktuální SIROKY");
    expect(m.vars.textstyle).toBe("SIROKY");
    invalidateGeometry();
    expect(JSON.stringify(entityPrims(ent("e1"), { model: m }))).toBe(prims0);
    expect(svgText()).toBe(svg0);
    // nový text dostane aktuální styl výslovně
    ok('text 0,20 5 0 "NOVY"');
    expect((ent("e2") as { style?: string }).style).toBe("SIROKY");
  });
});

describe("2DMF-001 (B59) – tlačítko B (tučně) v editoru odstavcového textu → SVG", () => {
  it("kód tlačítka {\\f<písmo stylu>|b1;…} dá v SVG font-weight=bold i pro písmo stylu ISO", () => {
    m = { ...m, textStyles: [...m.textStyles, { name: "ISO", font: "isocpeur", height: 0, wf: 1, oblique: 0 }], vars: { ...m.vars, textstyle: "ISO" } };
    ok('mtext 0,20 80,0 "Obycejne {\\fisocpeur|b1;TUCNE} konec"');
    invalidateGeometry();
    const svg = pageToSvg(plotModel(m, { size: "A4", ratio: 1 }));
    expect(svg).toMatch(/font-weight="bold"[^>]*>TUCNE</);
    expect(svg).not.toMatch(/font-weight="bold"[^>]*>Obycejne/);
  });
});

describe("2DHS-012 (B74) – Zpět během tvorby šrafy, pak Hranice", () => {
  it("vrácená oblast nezůstane v hranicích (boundary) a dokončená šrafa ji nemá", () => {
    ok('kružnice 0,0 5; kružnice 50,0 5; kružnice 100,0 5; šrafa 0,0 50,0 zpět 100,0 ""');
    const h = m.entities.find((e) => e.type === "hatch") as unknown as { boundary?: string[]; loops: unknown[] };
    expect(h.boundary).toEqual(["e1", "e3"]);
    expect(h.loops).toHaveLength(2);
  });
});

describe("2DSE-002 (B77) – Uzavřít otevřenou geometricky uzavřenou spline", () => {
  it("spline z uzavřené křivky → Otevřít → Uzavřít: řídicí body (7) i uzly beze změny, tvar stejný", () => {
    ok("křivka 0,0 40,0 40,30 0,30 uzavřít");
    ok('upravit-křivku e1 spline ""');
    const sp0 = m.entities.find((e) => e.type === "spline") as unknown as { id: string; ctrl: Vec2[]; knots: number[] };
    ok(`upravit-spline ${sp0.id} otevřít ""`);
    ok(`upravit-spline ${sp0.id} uzavřít ""`);
    const sp1 = ent<typeof sp0 & { closed?: boolean }>(sp0.id);
    expect(sp1.closed).toBe(true);
    expect(sp1.ctrl).toEqual(sp0.ctrl);
    expect(sp1.knots).toEqual(sp0.knots);
  });
});

describe("2DOR-001…004 (B80) – Pořadí Dopředu / Dozadu / Nad / Pod objekty: data, plátno i SVG", () => {
  const hatch = (id: string, color: string, solid: boolean, x: number) =>
    ({ id, layer: "0", type: "hatch", color, pattern: solid ? "SOLID" : "ANSI32", ...(solid ? { solid: true } : {}), scale: 1, angle: 0, loops: [{ outer: true, pts: [[x, 0], [x + 40, 0], [x + 40, 40], [x, 40]] }] }) as unknown as DraftEntity;
  const line = (id: string) => ({ id, layer: "0", type: "line", a: [200, 0], b: [210, 0] }) as unknown as DraftEntity;
  const setup = (ents: DraftEntity[]) => {
    m = { ...m, entities: ents, seq: 99 };
    invalidateGeometry();
  };
  const canvasOps = () => {
    const ops: string[] = [];
    const st: Record<string, unknown> = {};
    const ctx = new Proxy(st, {
      get: (t, k) => (k in t ? t[k as string] : () => { if (k === "fill") ops.push(`fill ${t.fillStyle}`); if (k === "stroke") ops.push(`stroke ${t.strokeStyle}`); }),
      set: (t, k, v) => ((t[k as string] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    drawEntities(ctx, m, m.entities, spatialIndex(m.entities, { model: m }), { cx: 100, cy: 20, scale: 3, w: 900, h: 400, dpr: 1 }, { dark: false, lwdisplay: false });
    return ops;
  };
  const svgIdx = (color: string) => {
    const svg = pageToSvg(plotModel(m, { size: "A3", ratio: 1 }));
    return svg.search(new RegExp(`(fill|stroke)="${color}"`, "i"));
  };
  const order = () => m.entities.map((e) => e.id);

  it("Dozadu: šrafa ANSI32 (e18) za plnou výplní (e19) – čáry šrafy se kreslí dřív než výplň (plátno i SVG)", () => {
    setup([line("e1"), hatch("e19", "#0000ff", true, 20), hatch("e18", "#00aa00", false, 0)]);
    ok("pořadí e18 dozadu");
    expect(order()).toEqual(["e18", "e1", "e19"]);
    const ops = canvasOps();
    expect(ops.indexOf("stroke #00aa00")).toBeGreaterThanOrEqual(0);
    expect(ops.indexOf("stroke #00aa00")).toBeLessThan(ops.indexOf("fill #0000ff"));
    expect(svgIdx("#00aa00")).toBeLessThan(svgIdx("#0000ff"));
  });
  it("Dopředu: modrá SOLID (e19) nad červenou SOLID (e18) – poslední v seznamu i poslední v obrazu", () => {
    setup([hatch("e19", "#0000ff", true, 20), hatch("e18", "#ff0000", true, 0), line("e1")]);
    ok("pořadí e19 dopředu");
    expect(order()).toEqual(["e18", "e1", "e19"]);
    expect(canvasOps().filter((o) => o.startsWith("fill"))).toEqual(["fill #ff0000", "fill #0000ff"]);
    expect(svgIdx("#ff0000")).toBeLessThan(svgIdx("#0000ff"));
  });
  it("Nad objekty / Pod objekty: e18 ihned za / před e19 a obraz to respektuje", () => {
    setup([hatch("e18", "#ff0000", true, 0), line("e1"), hatch("e19", "#0000ff", true, 20), line("e2")]);
    ok("pořadí e18 nad-objekty e19");
    expect(order()).toEqual(["e1", "e19", "e18", "e2"]);
    expect(canvasOps().filter((o) => o.startsWith("fill"))).toEqual(["fill #0000ff", "fill #ff0000"]);
    expect(svgIdx("#0000ff")).toBeLessThan(svgIdx("#ff0000"));
    ok("pořadí e18 pod-objekty e19");
    expect(order()).toEqual(["e1", "e18", "e19", "e2"]);
    expect(canvasOps().filter((o) => o.startsWith("fill"))).toEqual(["fill #ff0000", "fill #0000ff"]);
    expect(svgIdx("#ff0000")).toBeLessThan(svgIdx("#0000ff"));
  });
});

describe("2DX-007 / 2DX-014 (B92) – DIMLWD/DIMLWE po ASCII i binárním DXF: −1 / −2 / −3 i kladné hodnoty", () => {
  // −1 = DleHladiny (v modelu undefined), −2 = DleBloku, −3 = Výchozí (v modelu undefined = „výchozí“ v panelu – panel ani
  // parser jinou hodnotu „Default“ nenabízí); nikdy ne číslo 2,11 mm
  const cases: [unknown, unknown, unknown, unknown][] = [
    ["ByBlock", "ByLayer", "ByBlock", undefined],
    ["ByLayer", "ByBlock", undefined, "ByBlock"],
    ["Default", "ByBlock", undefined, "ByBlock"],
    [0.25, "Default", 0.25, undefined],
    [0.5, 0.18, 0.5, 0.18],
  ];
  for (const binary of [false, true])
    it(`${binary ? "binární" : "ASCII"} DXF: export → import`, async () => {
      const { draftExport, draftImport } = await import("./io/index");
      const { fullModel } = await import("./io/__fixtures__/full-model");
      for (const [d, e, d2, e2] of cases) {
        const m0 = fullModel();
        const ds = { ...m0.dimStyles![0], dimlwd: d, dimlwe: e };
        const f = await draftExport({ ...m0, dimStyles: [ds] } as DraftModel, "dxf", { binary });
        const back = (await draftImport("t.dxf", f.data)).model;
        for (const b of back.dimStyles!) for (const v of [b.dimlwd, b.dimlwe]) expect(v === 2.11).toBe(false);
        const b = back.dimStyles!.find((x) => x.name === ds.name)!;
        expect([b.dimlwd, b.dimlwe], `${d}/${e}`).toEqual([d2, e2]);
      }
    });
});
