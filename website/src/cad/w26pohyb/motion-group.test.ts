/**
 * Vlna 26 N22-04: skupina dílů pro kolize pohybu se doplní podle vazeb OBĚMA směry (valení, ozubení i pružiny), polohy řeší celá
 * sestava (dráhy shodné) a výsledek řekne, co se nekontrolovalo.
 */
import { describe, expect, it } from "vitest";
import { clearInterferenceCache } from "../asm-kernel";
import { parseMotionText } from "../agent-motion";
import { motionStoreOf } from "../motion-cache";
import type { MotionResult } from "../motion";
import type { EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate } from "../types";
import { groupLines, motionClosure } from "./motion-group";

const comp = (id: string, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, ...(fixed ? { fixed: true } : {}) });
const m = (type: Mate["type"], a: string, b: string, o: Partial<Mate> = {}): Mate => ({ id: `${type}${a}${b}`, type, a: { compId: a, face: 0 }, b: { compId: b, face: 0 }, ...o });
const doc = (mates: Mate[]): CadDoc => ({ ...emptyDoc("S"), kind: "assembly", components: [comp("Rám", true), comp("Motor"), comp("Kolo"), comp("Saně"), comp("Cizí"), comp("Cizí 2")], mates });

describe("N22-04 uzávěr skupiny", () => {
  // Kolo je v ozubení na straně A i B, Saně ho pohánějí hřebenem
  const M = [m("concentric", "Motor", "Rám"), m("gear", "Kolo", "Motor", { value: 2 }), m("rack", "Saně", "Kolo", { value: 10 }), m("concentric", "Cizí", "Rám"), m("concentric", "Cizí 2", "Cizí")];
  it("z libovolného dílu stejný výsledek – směr vazby nerozhoduje; přes rám se nejde", () => {
    for (const s of ["Motor", "Kolo", "Saně"]) expect([...motionClosure(doc(M), [s])].sort(), s).toEqual(["Kolo", "Motor", "Rám", "Saně"]);
  });
  it("potlačená vazba nespojuje; smazaná komponenta nevadí; vybraný rám vezme vše na něm", () => {
    expect([...motionClosure(doc(M.map((x) => (x.type === "rack" ? { ...x, suppressed: true } : x))), ["Saně", "neznámá"])]).toEqual(["Saně"]);
    expect(motionClosure(doc(M), ["Rám"]).size).toBe(6);
  });
  it("popis: vybrané, doplněné a počet mimo skupinu", () => {
    const t = groupLines(doc(M), { group: ["Saně"] }).join("\n");
    expect(t).toMatch(/4 dílů – vybrané „Saně“; doplněno podle vazeb: .*„Motor“/);
    expect(t).toMatch(/mimo skupinu 2 dílů: kolize s nimi NEKONTROLOVÁNY/);
    expect(groupLines(doc(M), {})).toEqual([]);
  });
  it("rozbor příkazu", () => {
    expect(parseMotionText('pohyb skupina "Šnek" #2')).toEqual({ op: "group", comps: ["Šnek", "#2"] });
    expect(parseMotionText("pohyb skupina vše")).toEqual({ op: "group", comps: null });
    expect(() => parseMotionText("pohyb skupina")).toThrow(/vyjmenujte/);
  });
});

describe("N22-04 studie se skutečným jádrem", () => {
  it("skupina z hnaného kola: dráhy shodné s celou sestavou, cizí kolize mimo skupinu nahlášená jako nekontrolovaná", async () => {
    clearInterferenceCache();
    const host = (): EngineHost => hostOf(kernel);
    const kernel = (await realKernel()) as unknown as KernelApi;
    const ws = new MemoryWorkspace();
    const script = [
      'nový díl "Rám G"', "kvádr 120 60 10", "otvor 10 skrz v 30 30", "otvor 12 skrz v 80 30",
      'nový díl "Kolo A"', "válec 10 20", 'nový díl "Kolo B"', "válec 12 20", 'nový díl "Cizí"', "kvádr 20 20 20",
      'nová sestava "Pohon G"', 'vložit "Rám G" v 0 0 0 ukotvit', 'vložit "Kolo A" v 30 30 0', 'vložit "Kolo B" v 80 30 0', 'vložit "Cizí" v 100 0 5 ukotvit',
      'sestava vazba závěs "Kolo A" Ø10 "Rám G" Ø10',
      'sestava vazba závěs "Kolo B" Ø12 "Rám G" Ø12',
      'sestava vazba ozubení "Kolo B" Ø12 "Kolo A" Ø10 zuby 20 20',
      'pohyb motor rotační "Kolo A" 0..90 kroky 3 kolize',
    ].join("\n");
    const a = await runScript(ws, script, host());
    const res = () => [...motionStoreOf(ws.asm).byDoc.values()].pop()?.res as MotionResult;
    const full = res();
    expect(full, texts(a).join("\n")).toBeTruthy();
    expect(full.conflictSteps, texts(a).join("\n")).toBe(0);
    expect(full.steps.some((s) => s.clashes?.length), "cizí díl stojí v rámu").toBe(true);
    const b = await runScript(ws, 'pohyb skupina "Kolo B"', host());
    const g = res();
    expect(formatConsole(b)).toMatch(/doplněno podle vazeb: .*„Kolo A“/);
    for (const s of g.steps) expect(s.place, `krok ${s.i}`).toEqual(full.steps[s.i].place);
    expect(g.group).toEqual({ n: 3, out: 1 });
    expect(g.steps.some((s) => s.clashes?.some((c) => /Cizí/.test(JSON.stringify(c))))).toBe(false);
    expect(formatConsole(b) + texts(b).join("\n")).toMatch(/clash\.group=3 clash\.outside=1/);
    const c = await runScript(ws, "pohyb skupina vše", host());
    expect(res().group, texts(c).join("\n")).toBeUndefined();
  }, 120_000);
});
