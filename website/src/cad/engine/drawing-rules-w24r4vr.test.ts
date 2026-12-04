/**
 * Vlna 24, kolo 4, stopa vr – pravidla výkresu R8–R11, R13, R16, R18, R22 v enginu se skutečným jádrem in-process (stejná
 * cesta jako CLI / `mncad serve` / konzole). Reprodukce oponenta a kontrolora kola 3 na neutrálních dílech:
 *  * R13: číslice v předponě / příponě (OPP1-2), „<>“ v textu kóty (OPP1-3), cesta JSON dokumentu (OPP1-10);
 *  * R9b: tolerance kdekoli v doplňku kóty (OPP1-4); R9 / R10: nesmyslná tolerance (OPP1-6);
 *  * R8: kóty zapečené v pohledu polohy neurčují (OPP1-1); pomocná kóta v závorce polohu neurčuje (OPP1-13).
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole } from "./protocol";
import type { RunReport } from "./protocol-types";
import { runScript } from "./run";
import { clearDrawingMemo } from "./sheet-eval";
import type { CadDoc, DrawingAnnotation } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const errs = (r: RunReport, code: string) => codes(r, code).filter((e) => e.level === "error");
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));
const stavLine = (r: RunReport, view: string) => formatConsole(r).split("\n").filter((l) => l.trim().startsWith(`${view}:`)).pop() ?? "";

/** deska 120 × 80 × 20 se 4 závitovými dírami (pole) a jednou průchozí – dokótovaná: a3 50, a4 90, a7 120, a8 80, a9 20 */
const PLATE = ['nový díl "Deska V1"', "kvádr 120 80 20", "díra 6,8 závit M8 hloubka 14 hloubka-závitu 10 v 15 15", "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y", "díra 10 skrz v 60 40", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat"];
/** hřídel s osazeními, zápichem, drážkou pro pero, zaoblením, sražením a závitem */
const SHAFT = ['nový díl "Hřídel V2"', "skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít", "rotovat osa X", "skica XY odsazení 15: drážka 30 8 v 58 0", "vysunout 4 odebrat obráceně", "zaoblit 1 hrany kruhové poloměr 12,5", "srazit 1,5 hrany -X kruhové", "závit M20×1,5 délka 25 v 0 0 0 osa X", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat"];

describe("vlna 24, kolo 4, stopa vr – R13 / R9b / R8 (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const run = async (lines: string[], inputs?: Record<string, Uint8Array>) => {
    const host = hostOf(inputs);
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, host, ws, txt: formatConsole(r) };
  };

  it("OPP1-2 (R13): číslice v příponě / předponě mění čtenou hodnotu (80 → „800“) – kóta se nepočítá, ✗ a export odmítnut", async () => {
    const { r, host, txt } = await run([...PLATE, 'výkres upravit a8 přípona="0"', "výkres kontrola úplnosti", "výkres stav", "výkres export pdf"]);
    expect(stavLine(r, "horní")).toContain("800");
    expect(txt).toMatch(/ručně přepsaný text kóty se nepočítá \(R13\): „800“/);
    expect(errs(r, "drawing.dims-incomplete").some((e) => /export odmítnut/.test(e.text))).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);

  it("OPP1-3 (R13): „<>“ se při kreslení nahradí měřenou hodnotou; číslice mimo „<>“ („1<>“) je přepis, „<> TYP“ ne", async () => {
    const bad = await run([...PLATE, 'výkres upravit a7 text="1<>"', "výkres stav", "výkres export pdf"]);
    expect(stavLine(bad.r, "horní")).toContain("1120");
    expect(stavLine(bad.r, "horní")).not.toContain("<>");
    expect(errs(bad.r, "drawing.dims-incomplete").length).toBeGreaterThan(0);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...PLATE, 'výkres upravit a7 text="<> TYP"', "výkres stav", "výkres export pdf"]);
    expect(stavLine(ok.r, "horní")).toContain("120 TYP");
    expect(errs(ok.r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
  }, 240_000);

  it.each([
    ["přípona s jednotkou", 'výkres upravit a4 přípona=" ±0,1 mm"'],
    ["jedna úchylka bez mezery", 'výkres upravit a4 přípona="-0,1"'],
    ["text s <> a tolerancí", 'výkres upravit a4 text="<> ±0,1 mm"'],
  ])("OPP1-4 (R9b): tolerance kdekoli v doplňku kóty (%s) = ✗ drawing.dim-tol-unstructured, export odmítnut", async (_n, edit) => {
    const { r, host } = await run([...PLATE, edit, "výkres stav", "výkres export pdf"]);
    expect(errs(r, "drawing.dim-tol-unstructured").length).toBeGreaterThan(0);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);

  it("OPP1-1 (R8): kóty zapečené v pohledu (kótovat základní) polohy děr neurčují – polohy 0/4, ✗ a export odmítnut", async () => {
    const { r, host, txt } = await run([...PLATE, "výkres smazat vše", "kótovat základní", "výkres kontrola úplnosti", "výkres stav", "výkres export pdf"]);
    expect(txt).toMatch(/Úplnost kót: velikosti \d+\/\d+ · polohy 0\/4/);
    expect(errs(r, "drawing.dims-incomplete").some((e) => /export odmítnut/.test(e.text))).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);

  it("OPP1-13 (R8): pomocná kóta v závorce polohu plochy neurčuje – po smazání šířky zápichu chybí poloha X 33", async () => {
    const { r, host, txt } = await run([...SHAFT, "výkres smazat a7", "výkres kontrola úplnosti", "výkres stav", "výkres export pdf"]);
    expect(txt).toMatch(/poloha plochy F\d+ – X 33/);
    expect(errs(r, "drawing.dims-incomplete").length).toBeGreaterThan(0);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);

  it("OPP1-6 (R9/R10): nesmyslná tolerance (±999 na Ø30) příkaz odmítne; rozumná projde", async () => {
    const { r } = await run([...SHAFT, "výkres tolerance Ø30 ±999", "výkres tolerance Ø25 ±0,5"]);
    const t = formatConsole(r);
    expect(t).toMatch(/±999.*nedává smysl/);
    expect(t).toMatch(/Ø25 ±0,5/);
  }, 240_000);

  it("OPP1-10 (R13 / R9b / R18a): JSON dokument – předpona „1“, ± záporná, závorka „ (“ s uložením a prohozené meze = ✗, export odmítnut", async () => {
    const base = await run(PLATE);
    const doc = base.ws.present() as CadDoc;
    const s = doc.drawings![0];
    const anns = s.annotations.map((a): DrawingAnnotation => {
      if (a.type !== "dim" || !("a" in a)) return a;
      const v = a.kind === "horizontal" ? Math.abs(a.b[0] - a.a[0]) : a.kind === "vertical" ? Math.abs(a.b[1] - a.a[1]) : 0;
      if (Math.abs(v - 20) < 1e-6) return { ...a, prefix: "1" };
      if (Math.abs(v - 90) < 1e-6) return { ...a, tolerance: { kind: "sym", v: -5 } };
      if (Math.abs(v - 50) < 1e-6) return { ...a, prefix: " (", suffix: ")", tolerance: { kind: "fit", code: "H7" } };
      if (Math.abs(v - 80) < 1e-6) return { ...a, tolerance: { kind: "limits", max: 10, min: 20 } };
      return a;
    });
    const json = JSON.stringify({ ...doc, name: "Deska J", drawings: [{ ...s, by: "agent", annotations: anns }] });
    const { r, host, txt } = await run([json, "výkres stav", "výkres export pdf"]);
    expect(txt).toMatch(/ručně přepsaný text kóty.*„120“/);
    expect(errs(r, "drawing.dim-tol-unstructured").some((e) => /±-5|±−5/.test(e.text) && /10\/20/.test(e.text))).toBe(true);
    expect(errs(r, "drawing.dim-aux-functional").length).toBeGreaterThan(0);
    expect(pdfs(host.files)).toEqual([]);
  }, 240_000);
  it("VER-R8 / REG-1-1 (R8): délka vnějšího závitu je položka R8 – bez kóty délky ✗ a export odmítnut; dokótovat ji doplní", async () => {
    const bolt = ['nový díl "Čep V3"', "válec 60 40", "závit M60×2 délka 20 v 0 0 20", "výkres A3 měřítko 1:2 pohledy přední,horní"];
    const bad = await run([...bolt, "kótovat nic", "výkres kóta vodorovně pohled přední -30 0 30 0 odsazení 10", "výkres kóta svisle pohled přední 30 0 30 40 odsazení 10", "výkres kontrola kót", "výkres export pdf"]);
    expect(bad.txt).toMatch(/délka závitu M60×2 – 20/);
    expect(errs(bad.r, "drawing.dims-incomplete").length).toBeGreaterThan(0);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...bolt, "výkres dokótovat", "výkres kontrola kót", "výkres export pdf"]);
    expect(ok.txt).not.toMatch(/chybí[^\n]*délka závitu/);
    expect(errs(ok.r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
  }, 240_000);
  it("OPP1-14 (R8 / R16): drážka pro pero – délka drážky je položka R8, střed druhého koncového oblouku R16, hloubka od čepu (d − t1)", async () => {
    const ok = await run([...SHAFT, "výkres kontrola kót", "výkres stav", "výkres export pdf"]);
    expect(ok.txt).toMatch(/délka drážky Vysunutí 1 – 30/);
    expect(ok.txt).toMatch(/poloha Vysunutí 1 – X 43/);
    expect(ok.txt).toMatch(/Středy oblouků \(R16\): 5\/5 určeno/);
    expect(stavLine(ok.r, "přední")).toMatch(/· 26 \*?$|· 26 /);
    expect(errs(ok.r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
    const bad = await run([...SHAFT, "výkres smazat a15", "výkres stav", "výkres export pdf"]);
    expect(bad.txt).toMatch(/chybí[^\n]*délka drážky Vysunutí 1 – 30/);
    expect(bad.txt).toMatch(/Středy oblouků \(R16\): \d\/5 určeno – R4/);
    expect(errs(bad.r, "drawing.dims-incomplete").length).toBeGreaterThan(0);
    expect(pdfs(bad.host.files)).toEqual([]);
  }, 240_000);
});
