/**
 * Vlna 24, kolo 3b (stopa h1) – protokol TEXT/GUI: 2D výpis s výslovným cílem při předvýběru (TXT-03) a skutečné
 * řádky skriptu u dávky navazujících příkazů `2d …` (TXT-04). Přesný scénář protokolu, neutrální názvy.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { runScript as runDraft } from "./commands";
import { newDraftModel } from "./doc";
import { invalidateGeometry } from "./kinds";
import { plotModel } from "./layout/plot";
import { pageToSvg } from "./layout/raster";
import type { DraftModel } from "./model";
import { drawEntities } from "./render";
import { sessionFor } from "./session";
import { spatialIndex } from "./spatial";
import type { BuildResult, CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole, formatShort } from "../engine/protocol";
import { runScript } from "../engine/run";

const fakeKernel = () =>
  ({
    generation: () => 1,
    build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
    asmParts: async () => [],
    stepSplit: async () => null,
  }) as unknown as KernelApi;
const hostOf = (): EngineHost => ({ kernel: fakeKernel(), files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

beforeEach(() => setLang("cs"));

/** vstup 46 protokolu (9 řádků, výpis s předvýběrem na řádku 5) */
const SCEN = ["2d nový Vypis", "2d čára 0,0 30,0", "2d kružnice 15,10 5", "2d vyber e1", "2d výpis e2", "2d výpis", "2d vyber nic", "2d výpis e2", "2d stav"].join("\n");

describe("TXT-03 – výslovný cíl přebíjí předvýběr", () => {
  it("2d vyber e1; 2d výpis e2 → výpis kružnice e2 (dřív „nadbytečné zadání e2“)", () => {
    const m0 = newDraftModel();
    const s = sessionFor(m0);
    const r = runDraft(m0, s, "čára 0,0 30,0\nkružnice 15,10 5\nvyber e1\nvýpis e2\nvýpis");
    const [, , , explicit, pre] = r.results;
    expect(explicit.error).toBeUndefined();
    expect(explicit.log.join("\n")).toMatch(/Kružnice e2/);
    expect(explicit.log.join("\n")).toMatch(/Průměr: 10\.0000/);
    expect(explicit.log.join("\n")).not.toMatch(/Úsečka e1/);
    // samotné „výpis“ dál popíše předvybranou úsečku (PICKFIRST) a předvýběr zůstal
    expect(pre.error).toBeUndefined();
    expect(pre.log.join("\n")).toMatch(/Úsečka e1/);
    expect(s.sel).toEqual(["e1"]);
  });
  it("smazat vše / smazat e2 při předvýběru: výslovný výběr platí, předvýběr se nepoužije", () => {
    const m0 = newDraftModel();
    const s = sessionFor(m0);
    let r = runDraft(m0, s, "čára 0,0 30,0\nkružnice 15,10 5\nvyber e1\nsmazat e2");
    expect(r.results.every((x) => x.ok), JSON.stringify(r.results.map((x) => x.error))).toBe(true);
    expect(r.model.entities.map((e) => e.id)).toEqual(["e1"]);
    r = runDraft(r.model, s, "vyber e1\nzamknout-hladinu-objektu e1");
    expect(r.results.every((x) => x.ok), JSON.stringify(r.results.map((x) => x.error))).toBe(true);
  });
});

describe("TXT-04 – dávka 2d řádků hlásí skutečný řádek skriptu", () => {
  it("vstup 46: chyba ani výpisy nejsou na L1 – každý záznam nese svůj řádek", async () => {
    const r = await runScript(new MemoryWorkspace(), SCEN, hostOf());
    const out = formatConsole(r);
    expect(r.counts.errors, out).toBe(0); // TXT-03: výpis e2 při předvýběru už neselže
    const at = (re: RegExp) => r.entries.filter((e) => re.test(e.text ?? "") || re.test(e.detail ?? "")).map((e) => e.line);
    expect(at(/nový 2D výkres/)).toEqual([1]);
    expect(at(/^Úsečka: e1/)).toEqual([2]);
    expect(at(/^Kružnice: e2/)).toEqual([3]);
    expect(at(/vybráno: 1 \(e1\)/)).toEqual([4]);
    expect(at(/Kružnice e2 ·/)).toEqual([5, 8]);
    expect(at(/Úsečka e1 ·/)).toEqual([6]);
    expect(at(/vybráno: 0/)).toEqual([7]);
    expect(at(/Entit: 2/)).toEqual([9]);
  });
  it("chyba uprostřed dávky jde na svůj řádek (5), ne na první řádek dávky", async () => {
    const r = await runScript(new MemoryWorkspace(), "2d nový Chyba\n2d čára 0,0 30,0\n2d kružnice 15,10 5\n\n2d výpis e9\n2d kružnice x", hostOf());
    const errs = r.entries.filter((e) => e.level === "error");
    expect(errs.map((e) => e.line)).toEqual([5, 6]);
    expect(formatShort(r)).toMatch(/✗ L5 .*entita e9 neexistuje/);
    expect(formatShort(r)).toMatch(/✗ L6 .*CIRCLE/);
  });
  it("dva příkazy na jednom řádku („;“) mají týž řádek", async () => {
    const r = await runScript(new MemoryWorkspace(), "2d nový Dva\n2d čára 0,0 10,0; kružnice 5,5 2\n2d výpis e2", hostOf());
    const at = (re: RegExp) => r.entries.filter((e) => re.test(e.text ?? "") || re.test(e.detail ?? "")).map((e) => e.line);
    expect(at(/^Úsečka: e1/)).toEqual([2]);
    expect(at(/^Kružnice: e2/)).toEqual([2]);
    expect(at(/Kružnice e2 ·/)).toEqual([3]);
  });
});

describe("2D-40-pořadí – široké křivky v překryvu: plátno i SVG kreslí podle pořadí entit", () => {
  const SCR = ["křivka 0,0 100,0", "upravit-křivku e1 šířka 4", "vlastnosti e1 barva 1", "křivka 20,0 120,0", "upravit-křivku e2 šířka 4", "vlastnosti e2 barva 5"].join("\n");
  const canvasOps = (m: DraftModel) => {
    const ops: string[] = [];
    const st: Record<string, unknown> = {};
    const ctx = new Proxy(st, {
      get: (t, k) => (k in t ? t[k as string] : (...a: unknown[]) => { if (k === "fill") ops.push(`fill ${t.fillStyle}`); if (k === "stroke") ops.push(`stroke ${t.strokeStyle}`); void a; }),
      set: (t, k, v) => ((t[k as string] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    drawEntities(ctx, m, m.entities, spatialIndex(m.entities, { model: m }), { cx: 60, cy: 0, scale: 4, w: 800, h: 400, dpr: 1 }, { dark: false, lwdisplay: false });
    return ops.filter((o) => /#ff0000|#0000ff/i.test(o));
  };
  const firstIdx = (s: string, re: RegExp) => s.search(re);
  it("pořadí e1 dopředu → [e2, e1]; plátno i SVG kreslí modrou e2 dřív a červenou e1 navrch", () => {
    const s = sessionFor(newDraftModel());
    let r = runDraft(newDraftModel(), s, SCR);
    expect(r.results.every((x) => x.ok), JSON.stringify(r.results.map((x) => x.error))).toBe(true);
    let m = r.model;
    // výchozí: e1 dřív (modrá e2 navrch)
    let svg = pageToSvg(plotModel(m, { size: "A4", ratio: 1 }));
    expect(firstIdx(svg, /#ff0000/i)).toBeLessThan(firstIdx(svg, /#0000ff/i));
    r = runDraft(m, s, "pořadí e1 dopředu");
    expect(r.results[0].error).toBeUndefined();
    m = r.model;
    expect(m.entities.map((e) => e.id)).toEqual(["e2", "e1"]);
    invalidateGeometry();
    svg = pageToSvg(plotModel(m, { size: "A4", ratio: 1 }));
    expect(firstIdx(svg, /#0000ff/i), svg.slice(0, 2000)).toBeLessThan(firstIdx(svg, /#ff0000/i));
    const ops = canvasOps(m);
    expect(ops.length).toBeGreaterThan(0);
    const lastBlue = Math.max(ops.findLastIndex((o) => /#0000ff/i.test(o)));
    const firstRed = ops.findIndex((o) => /#ff0000/i.test(o));
    expect(lastBlue, ops.join(" | ")).toBeLessThan(firstRed);
  });
});
