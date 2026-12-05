/** Vlna 24 (stopa h) – regresní testy příkazů samostatného 2D editoru. */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { CmdRun, findCommand, runScript } from "./commands";
import { findPattern } from "./annot/patterns";
import { layoutMText, parseMText } from "./annot/mtext";
import { entityPrims, invalidateGeometry } from "./kinds";
import { plotModel } from "./layout/plot";
import { findLayout, TITLE_BLOCK, titleCellWidth } from "./layout/sheets";
import type { DInsert } from "./layout/types";
import { entityBox } from "./kinds";
import { drawEntities } from "./render";
import { spatialIndex } from "./spatial";
import { pageToSvg } from "./layout/raster";
import { newDraftModel } from "./doc";
import type { DArc, DraftEntity, DraftModel } from "./model";
import { syncAssocHatches } from "./annot/boundary";
import { hatchArea } from "./annot/patterns";
import { pruneSelection, sessionFor, setSelection, type DraftSession } from "./session";
import { createLayer, setLayer } from "./layers";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
const last = <T extends DraftEntity>() => m.entities[m.entities.length - 1] as T;

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("B56 – Oblouk: počátek, střed, konec", () => {
  it("volba sce (nabídka pásu) – druhý bod je střed, ne bod tříbodového oblouku", () => {
    for (const k of ["sce", "psk"]) {
      ok(`oblouk ${k} 10,0 0,0 0,10`);
      const a = last<DArc>();
      expect(a.type).toBe("arc");
      expect(a.c[0]).toBeCloseTo(0, 9);
      expect(a.c[1]).toBeCloseTo(0, 9);
      expect(a.r).toBeCloseTo(10, 9);
      expect([a.a0, a.a1]).toEqual([0, 90]);
    }
  });
});

describe("B79 – pole po dráze se zdrojem mimo dráhu", () => {
  it("základní bod mimo začátek dráhy → kopie i na stanici 0 (5 položek = 5 kopií)", () => {
    ok("čára 0,0 100,0; obdélník 20,30 40,40");
    ok('pole-po-dráze e2 "" e1 základní-bod 20,30 rozdělit 5 ne');
    const copies = m.entities.slice(2);
    expect(copies).toHaveLength(5);
    const xs = copies.map((e) => Math.min(...(e as unknown as { pts: [number, number][] }).pts.map((p) => p[0]))).sort((a, b) => a - b);
    expect(xs.map((x) => +x.toFixed(9))).toEqual([0, 25, 50, 75, 100]);
  });
  it("výchozí základní bod (začátek dráhy) – beze změny: zdroj = stanice 0", () => {
    ok("čára 0,0 100,0; čára 0,0 0,5");
    ok('pole-po-dráze e2 "" e1 rozdělit 5 ano');
    expect(m.entities.slice(2)).toHaveLength(4);
  });
});

describe("B84 – zmrazení hladiny vyřadí její objekty z výběru", () => {
  it("vybraný objekt na zmrazené hladině se z výběru odebere (nejde pak smazat)", () => {
    m = createLayer(m, "H1");
    ok("kružnice 0,0 5; čára 0,0 10,0");
    m = { ...m, entities: m.entities.map((e, i) => (i === 0 ? { ...e, layer: "H1" } : e)) };
    setSelection(s, [m.entities[0].id, m.entities[1].id]);
    m = setLayer(m, "H1", { frozen: true });
    pruneSelection(s, m);
    expect(s.sel).toEqual([m.entities[1].id]);
  });
});

describe("B58 – aktuální textový styl nemění hotové texty bez stylu", () => {
  it("text vytvořený ve Standard se po nastavení jiného aktuálního stylu nezmění", () => {
    ok('text 0,0 5 0 "ABC"');
    const t = last<DraftEntity>();
    expect((t as { style?: string }).style).toBeUndefined();
    const before = JSON.stringify(entityPrims(t, { model: m }));
    ok("styl-textu nový S2 šířka 0.5 sklon 15");
    expect(m.vars.textstyle).toBe("S2");
    invalidateGeometry();
    expect(JSON.stringify(entityPrims(m.entities.find((e) => e.id === t.id)!, { model: m }))).toBe(before);
  });
});

describe("B59 – SVG zachová tučné písmo a rodinu písma", () => {
  it("odstavcový text s \\f…|b1 → font-weight=bold, styl Courier → monospace rodina", () => {
    m = { ...m, textStyles: [...m.textStyles, { name: "MONO", font: "Courier New", height: 0, wf: 1, oblique: 0 }] };
    m = {
      ...m,
      seq: 2,
      entities: [
        { id: "e1", layer: "0", type: "mtext", p: [0, 20], h: 5, w: 0, s: "{\\fArial|b1;TUCNE}" },
        { id: "e2", layer: "0", type: "text", p: [0, 0], h: 5, s: "MONO", style: "MONO" },
      ] as unknown as DraftEntity[],
    };
    invalidateGeometry();
    const svg = pageToSvg(plotModel(m, { size: "A4", ratio: 1 }));
    expect(svg).toMatch(/font-weight="bold"[^>]*>TUCNE</);
    expect(svg).toMatch(/font-family="[^"]*Courier New[^"]*"[^>]*>MONO</);
  });
});

describe("B72 / B74 – asociativní šrafa", () => {
  const hatch = () => m.entities.find((e) => e.type === "hatch") as unknown as { boundary?: string[]; loops: unknown[] };
  it("B72: změna poloměru zdrojové kružnice přepočte smyčky šrafy", () => {
    ok('kružnice 0,0 10; šrafa 0,0 ""');
    const h0 = hatch();
    expect(h0.boundary).toEqual(["e1"]);
    const prev = m;
    const next = { ...m, entities: m.entities.map((e) => (e.id === "e1" ? { ...e, r: 15 } : e)) } as DraftModel;
    const out = syncAssocHatches(prev, next);
    const h = out.entities.find((e) => e.type === "hatch")!;
    expect(hatchArea(h as never)).toBeCloseTo(Math.PI * 225, 1);
    // beze změny zdroje se model nemění
    expect(syncAssocHatches(prev, { ...m })).toEqual({ ...m });
  });
  it("B74: Zpět během tvorby odebere i hranice zrušené oblasti", () => {
    ok('kružnice 0,0 5; kružnice 50,0 5; šrafa 0,0 50,0 zpět ""');
    expect(hatch().boundary).toEqual(["e1"]);
    expect(hatch().loops).toHaveLength(1);
  });
});

describe("B132 / E10 – víceřádkový vstup do textové výzvy", () => {
  const feedLines = (cmd: string, pre: string[], text: string) => {
    const r = new CmdRun(findCommand(cmd)!, m, s, { interactive: false });
    r.start();
    for (const t of pre) expect(r.feedText(t)).toBeNull();
    expect(r.prompt?.k).toBe("text");
    expect(r.feedText(text)).toBeNull();
    return r;
  };
  it("B132: dvouřádkový PAT (hlavička + řádek) se načte", () => {
    const r = feedLines("upravit-šrafu", ["načíst"], "*QAW24,Horizontal 4 mm\n0,0,0,0,4");
    expect(r.error ?? null).toBeNull();
    expect(findPattern("QAW24")?.rows).toHaveLength(1);
  });
  it("E10: TEXT – každý vložený řádek je samostatný text pod předchozím", () => {
    const r = feedLines("text", ["0,0", "5", "0"], "PRVNÍ\nDRUHÝ");
    r.feed({ k: "none" });
    const ts = r.tx.model.entities.filter((e) => e.type === "text") as unknown as { s: string; p: [number, number] }[];
    expect(ts.map((t) => t.s)).toEqual(["PRVNÍ", "DRUHÝ"]);
    expect(ts[1].p[1]).toBeCloseTo(-7.5, 9);
  });
  it("E10: MTEXT – konce řádků → \\P", () => {
    const r = feedLines("mtext", ["0,0", "50,-20"], "A\nB");
    const t = r.tx.model.entities.find((e) => e.type === "mtext") as unknown as { s: string };
    expect(t.s).toBe("A\\PB");
  });
});

describe("B77 – Uzavřít geometricky uzavřenou spline", () => {
  it("Otevřít a znovu Uzavřít zachová řídicí body i uzly", () => {
    ok("křivka 0,0 40,0 40,30 0,30 uzavřít");
    ok('upravit-křivku e1 spline ""');
    const sp0 = m.entities.find((e) => e.type === "spline") as unknown as { id: string; ctrl: unknown; knots: unknown; closed?: boolean };
    expect(sp0).toBeTruthy();
    ok(`upravit-spline ${sp0.id} otevřít ""`);
    ok(`upravit-spline ${sp0.id} uzavřít ""`);
    const sp1 = m.entities.find((e) => e.id === sp0.id) as unknown as typeof sp0;
    expect(sp1.closed).toBe(true);
    expect(sp1.ctrl).toEqual(sp0.ctrl);
    expect(sp1.knots).toEqual(sp0.knots);
  });
});

describe("B80 – pořadí vykreslení (plátno i SVG) podle seznamu entit", () => {
  const sq = (x: number, color: string, id: string, solid = true) =>
    ({ id, layer: "0", type: "hatch", color, pattern: solid ? "SOLID" : "ANSI31", ...(solid ? { solid: true } : {}), scale: 1, angle: 0, loops: [{ outer: true, pts: [[x, 0], [x + 40, 0], [x + 40, 40], [x, 40]] }] }) as unknown as DraftEntity;
  const setup = (ents: DraftEntity[]) => {
    m = { ...m, entities: ents, seq: 99 };
    invalidateGeometry();
  };
  const canvasOps = () => {
    const ops: string[] = [];
    const st: Record<string, unknown> = {};
    const ctx = new Proxy(st, {
      get: (t, k) => (k in t ? t[k as string] : (...a: unknown[]) => { if (k === "fill") ops.push(`fill ${t.fillStyle}`); if (k === "stroke") ops.push(`stroke ${t.strokeStyle}`); void a; }),
      set: (t, k, v) => ((t[k as string] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    drawEntities(ctx, m, m.entities, spatialIndex(m.entities, { model: m }), { cx: 50, cy: 20, scale: 4, w: 800, h: 400, dpr: 1 }, { dark: false, lwdisplay: false });
    return ops;
  };
  it("SVG / plátno: výplně v pořadí seznamu, ne prostorového indexu", () => {
    // vpravo první, vlevo druhá (prostorový index by vrátil levou dřív)
    setup([sq(30, "#ff0000", "e1"), sq(0, "#0000ff", "e2")]);
    const svg = pageToSvg(plotModel(m, { size: "A4", ratio: 1 }));
    expect(svg.indexOf('fill="#ff0000"')).toBeLessThan(svg.indexOf('fill="#0000ff"'));
    const ops = canvasOps().filter((o) => o.startsWith("fill"));
    expect(ops).toEqual(["fill #ff0000", "fill #0000ff"]);
  });
  it("plátno: plná výplň za šrafou ji zakryje (šrafovací čáry se kreslí dřív)", () => {
    setup([sq(0, "#00ff00", "e1", false), sq(20, "#0000ff", "e2")]);
    const ops = canvasOps();
    expect(ops.indexOf("stroke #00ff00")).toBeGreaterThanOrEqual(0);
    expect(ops.indexOf("stroke #00ff00")).toBeLessThan(ops.indexOf("fill #0000ff"));
  });
});

describe("B87 – údaj razítka nepřeteče do sousední buňky", () => {
  it("TEPELNE = dlouhý text se zúží na šířku buňky (text zůstane celý)", () => {
    ok('rozvržení nové R A3 "TEPELNE=Bez tepelného zpracování, žíháno na měkko" TVRDOST=—');
    const lay = findLayout(m, "R")!;
    const tb = lay.entities.find((e) => e.type === "insert" && (e as DInsert).block === TITLE_BLOCK) as DInsert;
    const a = tb.attribs!.find((x) => x.tag === "TEPELNE")!;
    expect(a.value).toBe("Bez tepelného zpracování, žíháno na měkko");
    const sub = entityPrims(tb, { model: m }).filter((p) => p.k === "sub").pop() as { entities: DraftEntity[] };
    const t = sub.entities.find((x) => (x as unknown as { s: string }).s === a.value)!;
    const b = entityBox(t, { model: m })!;
    expect(b.x1 - a.p[0]).toBeLessThanOrEqual(titleCellWidth("TEPELNE")! + 1e-6);
  });
});

describe("E6 – skládaná tolerance kóty nepřekrývá jmenovitou hodnotu", () => {
  it("sloupec +0,10 / 0 začíná s mezerou za „42“", () => {
    const h = 2.5;
    const lay = layoutMText(parseMText("42\\S+0,10^0;", { h, fontName: "Arial", wf: 1, oblique: 0 }), { width: 0, baseH: h });
    const main = lay.glyphs.find((g) => g.s === "42")!;
    const up = lay.glyphs.find((g) => g.s === "+0,10")!;
    const lo = lay.glyphs.find((g) => g.s === "0")!;
    expect(up.x).toBeGreaterThanOrEqual(main.x + main.w + 0.2 * h);
    expect(lo.x).toBe(up.x);
    expect(lay.w).toBeGreaterThanOrEqual(up.x + up.w);
  });
});

describe("E7 – výběr oknem se dvěma rohy zadanými z klávesnice", () => {
  it("řádek, který sestaví příkazový řádek po „o“ a dvou rozích, vybere objekty uvnitř okna", () => {
    ok("čára 0,0 10,0; čára 100,0 110,0");
    ok("vyber výběr o -1,-1 11,1");
    expect(s.sel).toEqual(["e1"]);
  });
});
