/**
 * Vlna 24, kolo 4 (stopa b) – mapa rozhraní, samostatný 2D CAD, panel a stavový řádek (2DP-011, 2DP-016 až 2DP-020,
 * 2DP-023, 2DP-030): ovladače bez textové cesty dostaly příkazy `2d režimy …`, `2d panel …`, `2d historie`.
 * Jeden stav pro tlačítka, klávesy F i text (cad/draft/ui-state.ts); bez okna (CLI) ℹ a nic se nezmění.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { applyDraftText } from "./agent";
import { parseModes } from "./cmd-ui";
import { emptyDraftDoc } from "./doc";
import { attachDraftView, DEFAULT_DRAFT_PREFS, draftPrefs, resetDraftPrefs, setDraftPrefs, type DraftViewRequest } from "./ui-state";
import type { BuildResult, CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";

const fakeKernel = () =>
  ({
    generation: () => 1,
    build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
    asmParts: async () => [],
    stepSplit: async () => null,
  }) as unknown as KernelApi;
const hostOf = (): EngineHost => ({ kernel: fakeKernel(), files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

let detach: (() => void) | null = null;
const reqs: DraftViewRequest[] = [];
/** okno 2D výkresu jako pracovní plocha aplikace (draft-workspace.tsx): panel a historie jdou do `reqs` */
const openView = () => {
  detach = attachDraftView((r) => reqs.push(r));
};

beforeEach(() => {
  setLang("cs");
  resetDraftPrefs({ ...DEFAULT_DRAFT_PREFS });
  reqs.length = 0;
});
afterEach(() => {
  detach?.();
  detach = null;
});

const run = async (text: string) => {
  const r = await applyDraftText(emptyDraftDoc("Okno"), text);
  return { ...r, text: r.log.join("\n") };
};

describe("2DP-016 až 2DP-020, 2DP-023 – přepínače stavového řádku textem (2d režimy)", () => {
  it("rozbor: klávesa F = přepnout, zap / vyp, ORTHO a POLÁRNÍ se vylučují, přírůstek, druhy uchopení, pozadí", () => {
    const p = DEFAULT_DRAFT_PREFS;
    expect(parseModes(["mřížka"], p)).toEqual({ grid: true }); // F7 přepne
    expect(parseModes(["krok", "zap"], p)).toEqual({ gridSnap: true }); // F9
    expect(parseModes(["ortho", "zap"], p)).toEqual({ ortho: true, polar: false }); // F8 vypne POLÁRNÍ
    expect(parseModes(["polární"], p)).toEqual({ polar: false }); // F10 přepne (výchozí zap)
    expect(parseModes(["polární", "úhel", "30"], p)).toEqual({ polar: true, ortho: false, polarInc: 30 });
    expect(parseModes(["polární", "22,5"], p)).toEqual({ polar: true, ortho: false, polarInc: 22.5 });
    expect(parseModes(["uchop", "vyp"], p)).toEqual({ osnap: false }); // F3
    expect(parseModes(["uchop", "koncový", "střed", "průsečík"], p)).toEqual({ osmodes: ["end", "cen", "int"], osnap: true });
    expect(parseModes(["pozadí", "světlé"], p)).toEqual({ dark: false });
    expect(parseModes(["tmavé"], { ...p, dark: false })).toEqual({ dark: true });
    // EN / DE a klávesy F jako slova
    expect(parseModes(["grid", "on", "f9", "off"], p)).toEqual({ grid: true, gridSnap: false });
    expect(parseModes(["raster", "ein", "hintergrund", "hell"], p)).toEqual({ grid: true, dark: false });
  });

  it("neplatný vstup = chyba s nabídkou, nic se tiše neopraví", () => {
    const p = DEFAULT_DRAFT_PREFS;
    expect(() => parseModes(["polární", "úhel", "120"], p)).toThrow(/0 < úhel ≤ 90°.*nabídka 5, 10, 15, 22,5, 30, 45, 90/);
    expect(() => parseModes(["pozadí", "modré"], p)).toThrow(/tmavé nebo světlé/);
    expect(() => parseModes(["mřížkaa"], p)).toThrow(/neznámé slovo „mřížkaa“/);
  });

  it("v okně aplikace: 2d režimy změní stejný stav jako tlačítka (výpis jako stavový řádek)", async () => {
    openView();
    const r = await run("režimy mřížka zap krok zap ortho zap\nrežimy uchop koncový polovina\nrežimy pozadí světlé");
    expect(r.text).toMatch(/✓ režimy: MŘÍŽKA zap \(F7\) · KROK zap \(F9\) · ORTHO zap \(F8\) · POLÁRNÍ 45° vyp \(F10\)/);
    expect(r.text).toMatch(/UCHOP zap \(F3: koncový bod, polovina\)/);
    expect(r.text).toMatch(/POZADÍ světlé/);
    expect(draftPrefs()).toMatchObject({ grid: true, gridSnap: true, ortho: true, polar: false, osnap: true, osmodes: ["end", "mid"], dark: false });
    // výpis bez voleb
    const s = await run("režimy");
    expect(s.text).toMatch(/Režimy okna 2D výkresu: MŘÍŽKA zap/);
    expect(s.results[0].data?.prefs).toMatchObject({ grid: true, ortho: true });
  });

  it("bez okna (CLI / HTTP): ℹ bez účinku, stav se nezmění (žádný tichý ✓)", async () => {
    const r = await run("režimy ortho zap");
    expect(r.text).toMatch(/ℹ bez okna 2D výkresu nemá příkaz účinek: režimy ortho zap/);
    expect(r.text).not.toMatch(/✓/);
    expect(draftPrefs().ortho).toBe(false);
  });

  it("CLI (engine): 2d režimy ortho zap = ℹ, běh bez chyby", async () => {
    const res = await runScript(new MemoryWorkspace(), "2d nový Stav\n2d režimy ortho zap\n2d režimy", hostOf());
    const out = formatConsole(res);
    expect(res.counts.errors, out).toBe(0);
    expect(out).toMatch(/bez okna 2D výkresu nemá příkaz účinek/);
    expect(out).toMatch(/Režimy okna 2D výkresu: MŘÍŽKA vyp \(F7\) · KROK vyp \(F9\) · ORTHO vyp \(F8\) · POLÁRNÍ 45° zap \(F10\)/);
  });

  it("klávesa F a tlačítko používají týž stav (setDraftPrefs), text ho přečte", async () => {
    setDraftPrefs({ ortho: true }); // F8
    expect(draftPrefs().polar).toBe(false);
    const r = await run("režimy");
    expect(r.text).toMatch(/ORTHO zap \(F8\) · POLÁRNÍ 45° vyp \(F10\)/);
  });
});

describe("2DP-011 – otevřít panel textem (2d panel)", () => {
  it("v okně: panel vlastnosti / hladiny / tisk / zavřít = požadavek na pracovní plochu", async () => {
    openView();
    const r = await run("panel hladiny\npanel tisk\npanel zavřít");
    expect(reqs).toEqual([{ panel: "layers" }, { panel: "plot" }, { panel: null }]);
    expect(r.text).toMatch(/✓ panel hladiny otevřen/);
    expect(r.text).toMatch(/✓ panel zavřen/);
  });
  it("výpis panelů, neznámý panel = chyba s nabídkou, bez okna ℹ", async () => {
    const l = await run("panel");
    expect(l.text).toMatch(/Panely: vlastnosti, hladiny, styly, dwg, bloky, stránka, tisk/);
    const e = await run("panel kreslení");
    expect(e.results[0].ok).toBe(false);
    expect(e.results[0].error).toMatch(/neznámý panel „kreslení“ – vlastnosti, hladiny/);
    const n = await run("panel vlastnosti");
    expect(n.text).toMatch(/ℹ bez okna 2D výkresu nemá příkaz účinek: panel vlastnosti/);
  });
});

describe("2DP-030 – historie příkazového řádku (F2) textem (2d historie)", () => {
  it("vypíše zadané příkazy a v okně rozbalí historii; sbalit ji sbalí", async () => {
    openView();
    const doc = emptyDraftDoc("Historie");
    const a = await applyDraftText(doc, "čára 0,0 10,0\nkružnice 5,5 2");
    const r = await applyDraftText(a.doc, "historie 5");
    const text = r.log.join("\n");
    expect(text).toMatch(/Historie příkazového řádku – posledních 2 z 2/);
    expect(text).toMatch(/1\. čára 0,0 10,0/);
    expect(text).toMatch(/2\. kružnice 5,5 2/);
    expect(text).toMatch(/✓ historie rozbalena \(F2\)/);
    expect(r.results[0].data?.history).toEqual(["čára 0,0 10,0", "kružnice 5,5 2"]);
    const s = await applyDraftText(r.doc, "historie sbalit");
    expect(s.log.join("\n")).toMatch(/✓ historie sbalena/);
    expect(reqs).toEqual([{ history: true }, { history: false }]);
  });
  it("bez okna jen výpis (rozbalit = ℹ), neplatný počet = chyba", async () => {
    const r = await run("historie rozbalit");
    expect(r.text).toMatch(/ℹ bez okna 2D výkresu nemá příkaz účinek: rozbalit historii/);
    const e = await run("historie 0");
    expect(e.results[0].error).toMatch(/počet řádků 1–200/);
  });
});
