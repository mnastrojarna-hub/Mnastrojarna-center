/**
 * Vlna 24, kolo 6, stopa vk1 – obejití textem kóty a tolerancí (engine se skutečným jádrem in-process – stejná cesta jako
 * CLI / `mncad serve` / konzole; JSON dokument jako druhá vstupní cesta):
 *  * R4O1-1 (R8 / R18a): pomocná kóta v závorce velikost, úhel ani celkový rozměr neurčuje;
 *  * R4O1-2 / R4O1-3 (R9b / R13): doplněk kóty se čte „jako dílna“ – horní / dolní indexy, číslice jiných písem a písmena
 *    zaměnitelná s číslicí;
 *  * R4O1-4 (R19): znak bez glyfu ve vloženém písmu = výstup neodpovídá listu, export odmítnut;
 *  * R4O1-8 / R4O1-9 (R9c): polohová tolerance ⌖ platí jen pro skupinu, ke které je připojena; úroveň ⚠ / ℹ podle funkce;
 *  * VER4-vr-OPP1-6 (R10 / R9c): hrubá tolerance na lícovaném Ø (čep s drážkou pro pero) ⚠ a R9c ji nebere jako lícovanou.
 * Díly jsou neutrální (deska, blok, hřídel).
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
import { AGENT_GUIDE } from "../agent-guide";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const errs = (r: RunReport, code: string) => codes(r, code).filter((e) => e.level === "error");
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

/** deska 120 × 80 × 20 se 4 závitovými dírami (pole 90 × 50) a jednou průchozí – dokótovaná: a3 50, a4 90, a7 120, a8 80, a9 20 */
const PLATE = ['nový díl "Deska K1"', "kvádr 120 80 20", "díra 6,8 závit M8 hloubka 14 hloubka-závitu 10 v 15 15", "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y", "díra 10 skrz v 60 40", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat"];
/** stejná deska, ale 4× Ø8 H7 (kolíky) – rozteč je funkční */
const PIN = ['nový díl "Deska K2"', "kvádr 120 80 20", "díra 8 skrz v 15 15", "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y", "díra 10 skrz v 60 40", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres tolerance Ø8 H7"];
/** hřídel s drážkou pro pero na Ø30 */
const SHAFT = ['nový díl "Hřídel K3"', "skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít", "rotovat osa X", "skica XY odsazení 15: drážka 30 8 v 58 0", "vysunout 4 odebrat obráceně", "zaoblit 1 hrany kruhové poloměr 12,5", "srazit 1,5 hrany -X kruhové", "závit M20×1,5 délka 25 v 0 0 0 osa X", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat"];
const KEY_W = ["výkres kóta svisle pohled horní 58 -4 58 4 odsazení 12", "výkres tolerance 8 P9"];

describe("vlna 24, kolo 6, stopa vk1 – pomocná kóta, text kóty, glyf, R9c ⌖, R10 (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const run = async (lines: string[]) => {
    const host = hostOf();
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, host, ws, txt: formatConsole(r) };
  };
  /** list dokumentu `base` s upravenými kótami (cesta JSON dokumentu – stejné jádro jako příkazy) */
  const jsonWith = (base: Awaited<ReturnType<typeof run>>, name: string, patch: (v: number) => Partial<DrawingAnnotation> | null) => {
    const doc = base.ws.present() as CadDoc;
    const s = doc.drawings![0];
    const anns = s.annotations.map((a): DrawingAnnotation => {
      if (a.type !== "dim" || !("a" in a)) return a;
      const v = a.kind === "horizontal" ? Math.abs(a.b[0] - a.a[0]) : a.kind === "vertical" ? Math.abs(a.b[1] - a.a[1]) : 0;
      const p = patch(v);
      return p ? ({ ...a, ...p } as DrawingAnnotation) : a;
    });
    return JSON.stringify({ ...doc, name, drawings: [{ ...s, by: "agent", annotations: anns }] });
  };
  const incomplete = (r: RunReport) => errs(r, "drawing.dims-incomplete").map((e) => e.text).join("\n");

  it("R4O1-1 (R8 / R18a): jediná délka / výška jen jako pomocná „(120)“ / „(20)“ rozměr neurčuje – ✗ dims-incomplete, export odmítnut", async () => {
    const len = await run([...PLATE, "výkres upravit a7 pomocná=ano", "výkres kontrola úplnosti", "výkres stav", "výkres export pdf"]);
    expect(incomplete(len.r), len.txt).toMatch(/120 \(délka X\).*na listu jen pomocná kóta \(120\) \(a7\).*ISO 129-1.*výkres upravit a7 pomocná=ne/);
    expect(pdfs(len.host.files)).toEqual([]);
    expect(codes(len.r, "drawing.output-ready")).toEqual([]);
    const hgt = await run([...PLATE, "výkres upravit a9 pomocná=ano", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(incomplete(hgt.r), hgt.txt).toMatch(/na listu jen pomocná kóta \(20\) \(a9\)/);
    expect(pdfs(hgt.host.files)).toEqual([]);
    // bez závorky je list úplný (kontrola nepřitvrdila na řádné kóty)
    const ok = await run([...PLATE, "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(errs(ok.r, "drawing.dims-incomplete"), ok.txt).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
  }, 300_000);

  it("R4O1-1 (R8): úhel osy šikmé díry jen jako pomocná „(60°)“ úhel neurčuje (doplněk 90° − 30° se pozná)", async () => {
    const { r, host, txt } = await run(['nový díl "Blok K4"', "kvádr 100 60 40", "díra 8 skrz v 50 30 sklon 30", "výkres A3 na šířku pohledy přední,horní,levý", "výkres dokótovat", "výkres upravit a4 pomocná=ano", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(incomplete(r), txt).toMatch(/úhel osy Díra 1.*na listu jen pomocná kóta \(60°\) \(a4\)/);
    expect(pdfs(host.files)).toEqual([]);
  }, 300_000);

  it("R4O1-1 (R8): cesta JSON dokumentu – výška s předponou „(“ a příponou „)“ je pomocná a výšku neurčuje", async () => {
    const base = await run(PLATE);
    const json = jsonWith(base, "Deska J1", (v) => (Math.abs(v - 20) < 1e-6 ? { prefix: "(", suffix: ")" } : null));
    const { r, host, txt } = await run([json, "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(incomplete(r), txt).toMatch(/na listu jen pomocná kóta \(20\)/);
    expect(pdfs(host.files)).toEqual([]);
  }, 300_000);

  it("R4O1-1 (R8): rozměr uzavřený řetězem řádných kót splní i s pomocnou celkovou kótou (nepřitvrzuje na ISO 129-1 praxi)", async () => {
    const { r, txt } = await run([...PLATE, "výkres upravit a7 pomocná=ano", "výkres kóta vodorovně pohled horní 0 0 15 0 odsazení 30", "výkres kóta vodorovně pohled horní 105 0 120 0 odsazení 30", "výkres kontrola úplnosti"]);
    expect(incomplete(r), txt).not.toMatch(/120 \(délka X\)/);
    expect(txt).toMatch(/Úplnost kót: velikosti 6\/6 · polohy 4\/4/);
  }, 300_000);

  it("R4O1-2 (R9b): tolerance horním / dolním indexem v příponě (⁺⁰˒²/₋₀˒₁, ₋₀˒₁, ⁺⁰˒¹) = ✗ tolerance textem, export odmítnut", async () => {
    const a = await run([...PLATE, 'výkres upravit a8 přípona=" ⁺⁰˒²/₋₀˒₁"', "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(errs(a.r, "drawing.dim-tol-unstructured").length, a.txt).toBeGreaterThan(0);
    expect(pdfs(a.host.files)).toEqual([]);
    const b = await run([...PLATE, 'výkres upravit a4 přípona=" ₋₀˒₁"', "výkres export pdf"]);
    expect(errs(b.r, "drawing.dim-tol-unstructured").length, b.txt).toBeGreaterThan(0);
    expect(pdfs(b.host.files)).toEqual([]);
    const c = await run([...PLATE, 'výkres upravit a4 přípona=" ⁺⁰˒¹"', "výkres export pdf"]);
    expect(errs(c.r, "drawing.dim-tol-unstructured").length, c.txt).toBeGreaterThan(0);
    // cesta JSON dokumentu
    const base = await run(PLATE);
    const j = await run([jsonWith(base, "Deska J2", (v) => (Math.abs(v - 80) < 1e-6 ? { suffix: " ⁺⁰˒²/₋₀˒₁" } : null)), "výkres export pdf"]);
    expect(errs(j.r, "drawing.dim-tol-unstructured").length, j.txt).toBeGreaterThan(0);
    expect(pdfs(j.host.files)).toEqual([]);
  }, 400_000);

  it("R4O1-3 (R13): písmena zaměnitelná s číslicí a číslice jiných písem v doplňku / textu kóty = ručně přepsaná hodnota, ✗", async () => {
    for (const [cmd, shown] of [['výkres upravit a8 přípona="O"', "80O"], ['výkres upravit a7 text="l<>"', "l120"], ['výkres upravit a8 přípona="З"', "80З"], ['výkres upravit a8 přípona="٠"', "80٠"]] as const) {
      const { r, host, txt } = await run([...PLATE, cmd, "výkres kontrola úplnosti", "výkres export pdf"]);
      expect(txt, cmd).toMatch(new RegExp(`ručně přepsaný text kóty se nepočítá \\(R13\\): „${shown}“`));
      expect(errs(r, "drawing.dims-incomplete").length, cmd).toBeGreaterThan(0);
      expect(pdfs(host.files), cmd).toEqual([]);
    }
    // tolerance z písmen „±O,l“ je zároveň R9b
    const t = await run([...PLATE, 'výkres upravit a8 přípona=" ±O,l"', "výkres export pdf"]);
    expect(errs(t.r, "drawing.dim-tol-unstructured").length, t.txt).toBeGreaterThan(0);
    // cesta JSON dokumentu
    const base = await run(PLATE);
    const j = await run([jsonWith(base, "Deska J3", (v) => (Math.abs(v - 120) < 1e-6 ? { text: "l<>" } : null)), "výkres export pdf"]);
    expect(j.txt).toMatch(/ručně přepsaný text kóty se nepočítá \(R13\): „l120“/);
    expect(pdfs(j.host.files)).toEqual([]);
  }, 600_000);

  it("R4O1-4 (R19): znak bez glyfu ve vloženém písmu (plnošířková ０) – v PDF by byla náhradní značka ⚠, ✗ output-mismatch a export odmítnut", async () => {
    const { r, host, txt } = await run([...PLATE, 'výkres značka poznámka "Lapovat ０" pohled přední v 60 20', "výkres export pdf"]);
    expect(errs(r, "drawing.output-mismatch").some((e) => /vložené písmo nemá.*„Lapovat ０“ – ０ U\+FF10/.test(e.text)), txt).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
    // znaky, které písmo má (i ty kreslené čarami – ⌖ v rámečku, Ø), výstup nezastaví
    const ok = await run([...PLATE, 'výkres značka poznámka "Lapovat Ø10 ±0,01" pohled přední v 60 20', "výkres export pdf"]);
    expect(errs(ok.r, "drawing.output-mismatch"), ok.txt).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
  }, 300_000);

  it("R4O1-8 (R9c): ⌖ na jiné díře (Ø10) nezakryje vzor 4× Ø8 H7 – ⚠ a PRACOVNÍ; ⌖ na kótě / popisu / díře toho vzoru ho splní", async () => {
    const other = await run([...PIN, "výkres značka tolerance poloha 0,1 na Ø10", "výkres stav", "výkres export pdf"]);
    const w = codes(other.r, "drawing.dim-untoleranced-functional").filter((e) => /4× Ø8/.test(e.text));
    expect(w.length, other.txt).toBeGreaterThan(0);
    expect(w.every((e) => e.level === "warn")).toBe(true);
    expect(codes(other.r, "drawing.output-ready")).toEqual([]);
    expect(codes(other.r, "drawing.output-working").length).toBeGreaterThan(0);
    for (const on of ["na a5", "na a4", "pohled horní v 15 15"]) {
      const g = await run([...PIN, `výkres značka tolerance poloha 0,1 ${on}`, "výkres stav", "výkres export pdf"]);
      expect(codes(g.r, "drawing.dim-untoleranced-functional").filter((e) => /4× Ø8/.test(e.text)), `${on}\n${g.txt}`).toEqual([]);
      expect(codes(g.r, "drawing.output-ready").length, on).toBe(1);
    }
  }, 600_000);

  it("R4O1-9 (R9c): závitový vzor 4× M8 bez tolerance polohy = ℹ s odůvodněním (šrouby v průchozích dírách), díry s uložením ⚠; návod říká totéž", async () => {
    const thr = await run([...PLATE, "výkres stav", "výkres export pdf"]);
    const n = codes(thr.r, "drawing.dim-untoleranced-functional").filter((e) => /4× M8/.test(e.text));
    expect(n.length, thr.txt).toBeGreaterThan(0);
    expect(n.every((e) => e.level === "note")).toBe(true);
    expect(n[0].text).toMatch(/u šroubů v průchozích dírách obecná tolerance obvykle stačí/);
    expect(codes(thr.r, "drawing.output-ready").length).toBe(1);
    const fit = await run([...PIN, "výkres stav"]);
    const f = codes(fit.r, "drawing.dim-untoleranced-functional").filter((e) => /4× Ø8/.test(e.text));
    expect(f.some((e) => e.level === "warn" && /díry s uložením \(kolíky, pouzdra\)/.test(e.text)), fit.txt).toBe(true);
    const g = AGENT_GUIDE.replace(/\s+/g, " ");
    expect(g).toMatch(/⚠, mají-li díry uložení \(kolíky, pouzdra – PRACOVNÍ\), u závitových a průchozích vzorů \(šrouby\) jen ℹ/);
    expect(g).toMatch(/Rámeček ⌖ platí jen pro skupinu, ke které je připojený/);
  }, 300_000);

  it("VER4-vr-OPP1-6 (R10 / R9c): ±0,5 na čepu Ø30 s drážkou pro pero = ⚠ hrubá tolerance na lícovaném Ø a ✗ R9c (není lícovaný); k6 projde", async () => {
    const bad = await run([...SHAFT, "výkres tolerance Ø30 ±0,5", ...KEY_W, "výkres stav", "výkres export pdf"]);
    const w = codes(bad.r, "drawing.fit-nonstandard").filter((e) => /Ø30 ±0,5/.test(e.text));
    expect(w.some((e) => e.level === "warn" && /hrubá tolerance na lícovaném průměru \(R10\).*výkres tolerance a\d+ k6/.test(e.text)), bad.txt).toBe(true);
    expect(errs(bad.r, "drawing.dim-untoleranced-functional").some((e) => /čep Ø30 s drážkou pro pero.*±0,5.*hrubá/.test(e.text)), bad.txt).toBe(true);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...SHAFT, "výkres tolerance Ø30 k6", ...KEY_W, "výkres stav", "výkres export pdf"]);
    expect(codes(ok.r, "drawing.fit-nonstandard").filter((e) => /Ø30/.test(e.text)), ok.txt).toEqual([]);
    expect(errs(ok.r, "drawing.dim-untoleranced-functional").filter((e) => /čep Ø30/.test(e.text))).toEqual([]);
  }, 400_000);
});
