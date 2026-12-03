/** Vlna 24, kolo 2 (stopa x1) – regresní testy příkazů samostatného 2D editoru. Neutrální geometrie. */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { runScript } from "./commands";
import { hatchArea } from "./annot/patterns";
import { plotModel } from "./layout/plot";
import { newDraftModel } from "./doc";
import type { DraftEntity, DraftModel } from "./model";
import { sessionFor, type DraftSession } from "./session";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
const run = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  return r.results;
};
const byType = <T = DraftEntity>(t: string) => m.entities.filter((e) => e.type === t) as unknown as T[];

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("B72 / 2DHS-010 – asociativní šrafa i bez GUI a nad sítí úseček", () => {
  it("skript: změna poloměru kružnice (vlastnost) přepočte šrafu bez ručního Hranice", () => {
    ok('kružnice 0,0 10; šrafa 0,0 ""');
    const id = byType<{ id: string }>("circle")[0].id;
    ok(`nastavit ${id} r 15`);
    expect(hatchArea(byType("hatch")[0] as never)).toBeCloseTo(Math.PI * 225, 1);
  });
  it("šrafa z vnitřního bodu nad čtyřmi úsečkami sleduje posun jedné z nich", () => {
    ok('úsečka 0,0 40,0 ""; úsečka 40,0 40,20 ""; úsečka 40,20 0,20 ""; úsečka 0,20 0,0 ""; šrafa 10,10 ""');
    const h0 = byType<{ seeds?: number[][]; boundary?: string[] }>("hatch")[0];
    expect(h0.seeds).toEqual([[10, 10]]);
    expect(h0.boundary).toHaveLength(4);
    expect(hatchArea(byType("hatch")[0] as never)).toBeCloseTo(800, 6);
    // pravou svislou úsečku posunout o 20 doprava a prodloužit vodorovné → oblast 60 × 20
    const [b, r, t] = byType<{ id: string }>("line").map((x) => x.id);
    ok(`nastavit ${b} b 60,0; nastavit ${t} a 60,20; nastavit ${r} a 60,0 b 60,20`);
    expect(hatchArea(byType("hatch")[0] as never)).toBeCloseTo(1200, 6);
  });
});

describe("B81 – SVG / PDF: typ čáry DASHED i u křivky se šířkou", () => {
  it("uzavřená křivka DASHED (ltscale 2, šířka 1,5) se vykreslí čárkovaně", () => {
    ok("polyčára 0,0 100,0 100,50 0,50 uzavřít");
    const id = byType<{ id: string }>("polyline")[0].id;
    ok(`vlastnosti ${id} typčáry DASHED měřítkočáry 2; nastavit ${id} width 1.5`);
    const p = byType<{ linetype?: string; width?: number }>("polyline")[0];
    expect(p.linetype).toBe("DASHED");
    expect(p.width).toBe(1.5);
    const page = plotModel(m);
    const strokes = page.items.filter((x) => x.k === "stroke") as { cmds: { k: string }[]; lw: number }[];
    // tloušťka = šířka × měřítko tisku (model se vejde na papír) – nejtlustší tah je ta křivka
    const wide = strokes.reduce((a, b) => (b.lw > a.lw ? b : a));
    expect(wide.lw).toBeGreaterThan(0.5);
    // čárky = mnoho dvojic M/L, ne jeden souvislý obrys
    expect(wide.cmds.filter((c) => c.k === "M").length).toBeGreaterThan(5);
  });
});

describe("B76 – Ekvidistanta Bodem u vnějšího rohu", () => {
  it("bod v rohu vnějšího obdélníku odsazeného o 5 → odsazení 5 (ne 5·√2), bod leží na výsledku", () => {
    ok("polyčára 166.68,128.03 226.68,128.03 226.68,158.03 166.68,158.03 uzavřít");
    const src = byType<{ id: string }>("polyline")[0].id;
    ok(`ekvidistanta bodem ${src} 231.68,163.03 ""`);
    const res = byType<{ pts: number[][] }>("polyline")[1];
    const xs = res.pts.map((p) => p[0]);
    const ys = res.pts.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(70, 6);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(40, 6);
    expect(Math.max(...xs)).toBeCloseTo(231.68, 6);
    expect(Math.max(...ys)).toBeCloseTo(163.03, 6);
  });
});

describe("B78 – Upravit křivku → Spojit zachová šířku", () => {
  it("dvě navazující křivky šířky 1 → spojená křivka šířky 1", () => {
    ok("polyčára 0,0 50,0 \"\"; polyčára 50,0 50,30 \"\"");
    const [a, b] = byType<{ id: string }>("polyline").map((x) => x.id);
    ok(`nastavit ${a} width 1; nastavit ${b} width 1`);
    ok(`upravit-křivku ${a} spojit ${b} ""`);
    const ps = byType<{ pts: number[][]; width?: number }>("polyline");
    expect(ps).toHaveLength(1);
    expect(ps[0].pts).toHaveLength(3);
    expect(ps[0].width).toBe(1);
  });
});

describe("B70 – neplatná barva přechodu se nepřijme", () => {
  it("#GGGGGG i ACI 300 → chyba s vysvětlením, šrafa beze změny; #3366cc a 5 projdou", () => {
    ok('obdélník 0,0 20,10; šrafa 5,5 ""');
    const id = byType<{ id: string }>("hatch")[0].id;
    const before = byType("hatch")[0];
    for (const bad of ["#GGGGGG", "300", "modrá"]) {
      const [r] = run(`upravit-šrafu ${id} přechod lineární ${bad} 5 ""`);
      expect(r.error).toMatch(/neplatná.*ACI 1–255 nebo #rrggbb/);
      expect(byType("hatch")[0]).toEqual(before);
    }
    ok(`upravit-šrafu ${id} přechod lineární #3366CC 5 ""`);
    expect((byType<{ gradient?: { color1: unknown; color2: unknown } }>("hatch")[0]).gradient).toMatchObject({ color1: "#3366cc", color2: 5 });
  });
});

import { textFrame } from "./kinds-core";
import type { DText } from "./model";

describe("B57 – anotativní textový styl a jednořádkový TEXT", () => {
  it("text stylu Anotativní je anotativní a jeho výška sleduje měřítko poznámek; DXF ho vrátí", async () => {
    ok('styl-textu nový QA_ANNO anotativní 1; styl-textu aktuální QA_ANNO; text 0,0 2.5 0 "ABC" ""');
    const t = byType<DText & { annotative?: boolean }>("text")[0];
    expect(t.annotative).toBe(true);
    const h1 = textFrame(t, { model: m }).h;
    ok("kótovací-styl měřítko-poznámek 1:10");
    const h10 = textFrame(byType<DText>("text")[0], { model: m }).h;
    expect(h10 / h1).toBeCloseTo(10, 9);
    // uložená výška je výška na papíře
    expect(byType<DText>("text")[0].h).toBe(2.5);
    // neanotativní text se nemění
    ok('styl-textu aktuální Standard; text 0,20 2.5 0 "DEF" ""');
    expect(textFrame(byType<DText>("text")[1], { model: m }).h).toBe(2.5);
  });
});

import { CmdRun, findCommand } from "./commands";
import type { DInsert } from "./layout/types";

describe("B83 – atribut v režimu Ověřit žádá při vložení kontrolní potvrzení", () => {
  const prep = () => ok('čára 0,0 20,0; definice-atributu ověřit VER "Overeni" "V0" 20,5 1 0; blok QA 0,0 e1 e2 smazat');
  const insertGui = (answers: string[]) => {
    const r = new CmdRun(findCommand("vložit")!, m, s, { interactive: true });
    r.start();
    for (const t of ["QA", "0,0", "1", "1", "0"]) expect(r.feedText(t)).toBeNull();
    const prompts: string[] = [];
    for (const a of answers) {
      prompts.push(r.prompt && "msg" in r.prompt ? String(r.prompt.msg) : "");
      expect(r.feedText(a)).toBeNull();
    }
    expect(r.done).toBe(true);
    m = r.tx.model;
    return prompts;
  };
  const value = () => (byType<DInsert>("insert")[0].attribs ?? [])[0]?.value;
  it("GUI: po zadání V1 přijde výzva Ověřte; Enter potvrdí", () => {
    prep();
    const p = insertGui(["V1", ""]);
    expect(p[1]).toMatch(/Ověřte hodnotu atributu VER/);
    expect(value()).toBe("V1");
  });
  it("GUI: v ověření lze hodnotu opravit", () => {
    prep();
    insertGui(["V1", "V2"]);
    expect(value()).toBe("V2");
  });
  it("skript: hodnoty zadané přímo, bez druhé výzvy (pořadí zadání se nemění)", () => {
    prep();
    ok("vložit QA 0,0 1 1 0 V7");
    expect(value()).toBe("V7");
  });
});
