/**
 * Vlna 24, kolo 2 (stopa x3): obsluha 2D CAD – regresní testy připomínek QA3-U86…U112 (neutrální geometrie).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { promptDefault, runScript, runScriptAsync } from "./commands";
import { parseHexInput } from "./colors";
import { newDraftModel } from "./doc";
import { matchProps } from "./edit/xform";
import { seriesValue } from "./edit/arrays";
import { kindOf } from "./kinds";
import { findLayer } from "./layers";
import { DraftTx } from "./tx";
import type { DraftEntity, DraftModel } from "./model";
import { sessionFor, setSelection, type DraftSession } from "./session";
import { attributeRows, rowsToCsv } from "./layout/blocks";
import { pngSize } from "./layout/raster";
import { findLayout } from "./layout/sheets";
import type { DInsert, DViewport } from "./layout/types";
import { mergeDraftInto } from "./io/merge";
import { mergeNoteText } from "./io";

let m: DraftModel;
let s: DraftSession;
const run = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  return r.results;
};
const ok = (text: string) => {
  const r = run(text);
  for (const x of r) expect(x.error, x.input).toBeUndefined();
  return r;
};
const logOf = (r: { log: string[] }[]) => r.flatMap((x) => x.log).join("\n");
const lastId = () => m.entities[m.entities.length - 1].id;
const inserts = (list: DraftEntity[] = m.entities) => list.filter((e) => e.type === "insert") as DInsert[];

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("U86 – CSV atributů: výslovný rozsah, kusovník s vnořením, konstantami a počtem pole", () => {
  it("kusovník rozbalí vnořený blok, doplní konstantu a počet pole", () => {
    ok('definice-atributu POZ "Pozice" "B02" 0,0 2.5 0; čára 0,0 5,0');
    ok("blok VNITRNI 0,0 e1 e2 smazat");
    ok('definice-atributu konstantní KON "K1" 0,3 2.5 0; vložit VNITRNI 10,0 1 1 0 B02');
    const ids = m.entities.map((e) => e.id).join(" ");
    ok(`blok VNEJSI 0,0 ${ids} smazat`);
    ok("vložit VNEJSI pole 3 2 20 15 0,0");
    const r = ok("extrahovat-atributy");
    expect(logOf(r)).toMatch(/kusovník/);
    const rows = attributeRows(m, { bom: true });
    const outer = rows.find((x) => x.block === "VNEJSI")!;
    expect(outer).toMatchObject({ count: 6, path: "VNEJSI", values: { KON: "K1" } });
    const inner = rows.find((x) => x.block === "VNITRNI")!;
    expect(inner).toMatchObject({ count: 6, path: "VNEJSI/VNITRNI", values: { POZ: "B02" } });
    const csv = rowsToCsv(rows);
    expect(csv.split("\r\n")[0]).toContain(";COUNT;PATH;");
    // výchozí CSV beze změny formátu (bez sloupců COUNT / PATH)
    expect(rowsToCsv(attributeRows(m)).split("\r\n")[0]).not.toContain("COUNT");
    ok("extrahovat-atributy kusovník");
  });
});

describe("U87 – Rozdělit / Rozměřit s blokem s atributy", () => {
  const setup = () => {
    ok('definice-atributu POZ "Pozice" "A01" 0,2 2.5 0; čára 0,0 2,0');
    ok("blok ZN 0,0 e1 e2 smazat");
    ok("čára 0,0 100,0");
  };
  it("výchozí volba vloží atributy s výchozí hodnotou", () => {
    setup();
    const r = ok(`rozdělit ${lastId()} blok ZN ano 4`);
    expect(inserts().length).toBe(3);
    expect(inserts().every((i) => i.attribs?.[0]?.value === "A01")).toBe(true);
    expect(logOf(r)).toMatch(/výchozími/);
  });
  it("Řada očísluje první atribut, Žádné ponechá bez atributů", () => {
    setup();
    ok(`rozměřit ${lastId()}@0,0 blok ZN ne 25 řada`);
    expect(inserts().map((i) => i.attribs?.[0]?.value)).toEqual(["A01", "A02", "A03", "A04"]);
    ok("čára 0,10 100,10");
    ok(`rozdělit ${lastId()} blok ZN ano 2 žádné`);
    expect(inserts().at(-1)!.attribs).toBeUndefined();
    expect(seriesValue("X", 2)).toBe("X3");
    expect(seriesValue("P09", 1)).toBe("P10");
  });
});

describe("U91 / U92 – hladina objektu: výzva bez předvýběru, odmítnutí a upozornění u aktuální hladiny", () => {
  it("LAYLCK / LAYOFF bez předvýběru vyzve k výběru objektu; zmrazit aktuální odmítne s vysvětlením", () => {
    ok("hladina nová H1; hladina aktuální H1; kružnice 0,0 5");
    const id = m.entities[0].id;
    ok(`zamknout-hladinu-objektu ${id}`);
    expect(findLayer(m, "H1")!.locked).toBe(true);
    const f = run(`zmrazit-hladinu-objektu ${id}`);
    expect(f[0].error).toMatch(/aktuální hladinu „H1“ nelze zmrazit/);
    const off = ok(`vypnout-hladinu-objektu ${id}`);
    expect(findLayer(m, "H1")!.on).toBe(false);
    expect(logOf(off)).toMatch(/aktuální hladina „H1“ je vypnutá/);
  });
  it("předvybraný objekt se použije bez výzvy; LAYMCUR na vypnutou hladinu upozorní", () => {
    ok("hladina nová H2 vypnout; kružnice 0,0 5");
    ok("hladina nová H3; kružnice 20,0 5");
    const [a, b] = m.entities.map((e) => e.id);
    m = { ...m, entities: m.entities.map((e) => (e.id === a ? { ...e, layer: "H2" } : e.id === b ? { ...e, layer: "H3" } : e)) };
    setSelection(s, [b]);
    ok("zamknout-hladinu-objektu");
    expect(findLayer(m, "H3")!.locked).toBe(true);
    const r = ok(`hladinaobjektu ${a}`);
    expect(logOf(r)).toMatch(/je vypnutá/);
  });
});

describe("U95 – zápis pravé barvy", () => {
  it("#RRGGBB, #RGB a RRGGBB přijme normalizované, ostatní odmítne", () => {
    expect(parseHexInput("#ABCDEF")).toBe("#abcdef");
    expect(parseHexInput("#abc")).toBe("#aabbcc");
    expect(parseHexInput("123456")).toBe("#123456");
    for (const bad of ["#GGGGGG", "", "#abcd", "red"]) expect(parseHexInput(bad)).toBeNull();
  });
});

describe("U98 – výřez s ořezem z kružnice", () => {
  it("ořez jemně vzorkovaný, změna šířky ořez úměrně změní, plocha = plocha ořezu", () => {
    ok("rozvržení nové T A3 bez-razítka bez-rámečku bez-výřezu; kružnice 200,150 50");
    const circ = findLayout(m, "T")!.entities.find((e) => e.type === "circle")!.id;
    const r = ok(`výřez objekt ${circ} vejít`);
    expect(logOf(r)).toMatch(/převeden na mnohoúhelník/);
    const lay = findLayout(m, "T")!;
    const vp = lay.entities.find((e) => e.type === "viewport") as DViewport;
    expect(vp.clip!.length).toBeGreaterThanOrEqual(600);
    // odchylka tětivy ≤ 0,001 mm
    const n = vp.clip!.length;
    expect(50 * (1 - Math.cos(Math.PI / n))).toBeLessThan(1e-3);
    const k = kindOf(vp)!;
    const ctx = { model: m };
    const area = k.measure!(vp, ctx).area!;
    expect(Math.abs(area - Math.PI * 2500)).toBeLessThan(1);
    const v2 = k.setField!(vp, "w", "80", ctx) as DViewport;
    expect(v2.w).toBe(80);
    const xs = v2.clip!.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(80, 6);
  });
});

describe("U99 – úchop: Kopie je přepínač", () => {
  it("druhá Kopie kopírování vypne – další bod změní originál a příkaz skončí", () => {
    ok("čára 0,0 100,0");
    const r = ok("úchop e1 0,0 posun kopie kopie 10,0");
    expect(m.entities.length).toBe(1);
    expect(logOf(r)).toMatch(/kopírování vypnuto/);
  });
});

describe("U100 – ruční hodnota razítka v rozporu s rozvržením", () => {
  it("upravit-atributy FORMAT / MERITKO upozorní a nabídne automatickou hodnotu", () => {
    ok("čára 0,0 1000,0; rozvržení nové V A3");
    const lay = findLayout(m, "V")!;
    const tb = inserts(lay.entities).find((i) => i.attribs?.some((a) => a.tag === "FORMAT"))!;
    const r = ok(`upravit-atributy ${tb.id} FORMAT=A5`);
    expect(logOf(r)).toMatch(/FORMAT = „A5“ neodpovídá rozvržení \(A3\)/);
    const r2 = ok(`upravit-atributy ${tb.id} FORMAT=A3`);
    expect(logOf(r2)).not.toMatch(/neodpovídá/);
  });
});

describe("U106 – vložení souboru bez jednotek", () => {
  it("zpráva o vložení upozorní na neurčené jednotky", () => {
    const src = { ...newDraftModel(), vars: { ...newDraftModel().vars, units: "unitless" as const } };
    const srcM = runScript(src, sessionFor(src), "čára 0,0 10,0").model;
    const tx = new DraftTx(m, "model");
    const rep = mergeDraftInto(tx, srcM);
    expect(rep.unitless).toBe("mm");
    expect(mergeNoteText("a.dxf", rep)).toMatch(/Jednotky zdroje nejsou určené/);
  });
});

describe("U107 – malé nenulové hodnoty se nezobrazí jako 0", () => {
  it("výchozí tolerance ve výzvě a krok polárního pole", () => {
    expect(promptDefault({ k: "dist", msg: "x", def: 0.000001 })).toBe("0.000001");
    expect(promptDefault({ k: "dist", msg: "x", def: 2.5 })).toBe("2.5");
    ok("bod 10,0");
    const r = ok("pole-polární poslední 0,0 20000 360 ano");
    expect(logOf(r)).toMatch(/po 0\.018°/);
  });
});

describe("U108 / U111 – tisk: přesah papíru, limit PNG", () => {
  it("pevné měřítko, kresba mimo papír → upozornění s počtem objektů", async () => {
    ok("kružnice 0,0 50; čára -200,0 200,0");
    const r = await runScriptAsync(m, s, "tisk model svg A3 měřítko 10:1");
    expect(r.results[0].error).toBeUndefined();
    expect(logOf(r.results)).toMatch(/2 objektů přesahuje papír/);
    const r2 = await runScriptAsync(m, s, "tisk model svg A3 měřítko vejít");
    expect(logOf(r2.results)).not.toMatch(/přesahuje/);
  });
  it("odhad PNG a nejvyšší DPI pro papír", () => {
    const a4 = pngSize(297, 210, 1200);
    expect(a4.ok).toBe(false);
    expect(a4.maxDpi).toBe(1114);
    expect(pngSize(297, 210, a4.maxDpi).ok).toBe(true);
    expect(pngSize(297, 210, 150)).toMatchObject({ w: 1754, h: 1240, ok: true });
  });
});

describe("U112 – přenos vlastností: řádkování, maska, počátek šrafy jen s volbou", () => {
  it("výchozí nepřenáší, se zapnutou volbou přenese", () => {
    const src = { id: "a", type: "mtext", layer: "0", p: [0, 0], h: 2.5, w: 0, text: "A", lineSpacing: 1.5, bg: { scale: 1.5 } } as unknown as DraftEntity;
    const dst = { id: "b", type: "mtext", layer: "0", p: [9, 9], h: 3, w: 0, text: "B" } as unknown as DraftEntity;
    const base = { text: true, spacing: false, mask: false, horigin: false };
    const o1 = matchProps(src, dst, base) as unknown as Record<string, unknown>;
    expect(o1.lineSpacing).toBeUndefined();
    const o2 = matchProps(src, dst, { ...base, spacing: true, mask: true }) as unknown as Record<string, unknown>;
    expect(o2).toMatchObject({ lineSpacing: 1.5, bg: { scale: 1.5 }, text: "B" });
    const hs = { id: "h", type: "hatch", layer: "0", origin: [5, 5], pattern: "ANSI31" } as unknown as DraftEntity;
    const hd = { id: "g", type: "hatch", layer: "0", pattern: "SOLID" } as unknown as DraftEntity;
    expect((matchProps(hs, hd, { hatch: true }) as unknown as Record<string, unknown>).origin).toBeUndefined();
    expect((matchProps(hs, hd, { hatch: true, horigin: true }) as unknown as Record<string, unknown>).origin).toEqual([5, 5]);
  });
});
