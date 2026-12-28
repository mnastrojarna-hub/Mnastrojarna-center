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

/**
 * R9c (OPP1-16): čep s drážkou pro pero lícovaný, šířka drážky kótovaná s polem P9. Od kola 7 (z8, RES6-VD2-KAPSA) je šířka
 * drážky položka R8 a dokótovat ji v SHAFT okótuje sám (místo „2× R4“ koncových oblouků) – ruční kóta 8 by byla druhá stejná
 * a „výkres tolerance 8“ nejednoznačná; tolerance se dává na doplněnou kótu šířky.
 */
const KEY_TOL = ["výkres tolerance Ø30 k6", "výkres tolerance 8 P9"];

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
    const ok = await run([...SHAFT, ...KEY_TOL, "výkres kontrola kót", "výkres stav", "výkres export pdf"]);
    expect(ok.txt).toMatch(/délka drážky Vysunutí 1 – 30/);
    expect(ok.txt).toMatch(/poloha Vysunutí 1 – X 43/);
    // R16 (OPP1-20, kolo 4 vr2): průměty průsečnice konců drážky s čepem (proložené oblouky R15,4 v pohledu zepředu) na obrys
    // čepu tečně navazují – značku středu nepotřebují; zůstávají dva koncové oblouky R4 drážky (dřív 5/5)
    expect(ok.txt).toMatch(/Středy oblouků \(R16\): 2\/2 určeno/);
    // vlna 27: dno drážky není v podélném pohledu vidět – hloubka od protější površky je ve vyneseném průřezu (ISO 128-3)
    expect(ok.txt).toMatch(/přidán vynesený průřez [A-Z]–[A-Z] osazením Ø30/);
    expect(ok.txt).toMatch(/· a\d+ 26 \(ře[zs] [A-Z]–[A-Z]\)|ře[zs] [A-Z]–[A-Z]: [^\n]*\b26\b/);
    expect(errs(ok.r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
    const bad = await run([...SHAFT, "výkres smazat a15", "výkres stav", "výkres export pdf"]);
    expect(bad.txt).toMatch(/chybí[^\n]*délka drážky Vysunutí 1 – 30/);
    expect(bad.txt).toMatch(/Středy oblouků \(R16\): \d\/2 určeno – R4/);
    expect(errs(bad.r, "drawing.dims-incomplete").length).toBeGreaterThan(0);
    expect(pdfs(bad.host.files)).toEqual([]);
  }, 240_000);
  it("OPP1-11 (R22b): list sestavy agenta bez kusovníku a pozic = ✗ drawing.asm-incomplete a export odmítnut (ne HOTOVO)", async () => {
    const asm = ['nový díl "Základ V5"', "kvádr 60 40 10", 'nový díl "Sloupek V5"', "válec 10 40", 'nová sestava "Stojan V5"', 'vložit "Základ V5" ukotvit', 'vložit "Sloupek V5" v 30 20 10'];
    const bad = await run([...asm, "výkres kusovník ne", "výkres balónky ne", "výkres stav", "výkres export pdf"]);
    expect(errs(bad.r, "drawing.asm-incomplete").some((e) => /export odmítnut/.test(e.text))).toBe(true);
    expect(codes(bad.r, "drawing.output-ready")).toEqual([]);
    expect(pdfs(bad.host.files)).toEqual([]);
    // obsah listu úplný, ale vyráběné díly bez výkresu: jeden verdikt s `výkres stav` – export agenta odmítnut (int3, R22)
    const noParts = await run([...asm, "výkres stav", "výkres export pdf"]);
    expect(errs(noParts.r, "drawing.asm-incomplete").some((e) => /export odmítnut/.test(e.text) && /výkres dílu/.test(e.text)), noParts.txt).toBe(true);
    expect(pdfs(noParts.host.files)).toEqual([]);
    const ok = await run([...asm, "výkresy dílů", 'záložka "Stojan V5"', "sestava obnovit vše", "výkres stav", "výkres export pdf"]);
    expect(errs(ok.r, "drawing.asm-incomplete"), ok.txt).toEqual([]);
    expect(pdfs(ok.host.files)).toHaveLength(1);
  }, 240_000);

  it("OPP1-12 (R22a): díl s ozubením – vypnutá tabulka ozubení na listu agenta = ✗ drawing.gear-table-missing, export odmítnut", async () => {
    const gear = ['nový díl "Kolo V6"', "kolo čelní m 2 z 24 b 20 díra 20", "výkres A3", "výkres dokótovat"];
    const bad = await run([...gear, "výkres tabulka ozubení ne", "výkres stav", "výkres export pdf"]);
    expect(errs(bad.r, "drawing.gear-table-missing").length).toBeGreaterThan(0);
    expect(errs(bad.r, "drawing.gear-table-missing").some((e) => /export odmítnut/.test(e.text)), bad.txt).toBe(true);
    expect(pdfs(bad.host.files)).toEqual([]);
    const on = await run([...gear, "výkres tabulka ozubení ano", "výkres stav"]);
    expect(codes(on.r, "drawing.gear-table-missing")).toEqual([]);
  }, 240_000);
  it("OPP1-5 (R9a): vlastní obecná tolerance „±…“ v hlavičce musí být věrohodná a mít i úhly – ±999 / jen délky = ✗, export odmítnut", async () => {
    const huge = await run([...PLATE, "výkres nepředepsané ±999", 'výkres razítko geometrie="K"', "výkres stav", "výkres export pdf"]);
    expect(errs(huge.r, "drawing.title-tolerances-missing").some((e) => /±999 mm není věrohodná/.test(e.text))).toBe(true);
    expect(pdfs(huge.host.files)).toEqual([]);
    const noAng = await run([...PLATE, "výkres nepředepsané ±0,2", 'výkres razítko geometrie="K"', "výkres stav"]);
    expect(errs(noAng.r, "drawing.title-tolerances-missing").some((e) => /tolerance úhlů chybí/.test(e.text))).toBe(true);
    const ok = await run([...PLATE, "výkres nepředepsané ±0,2", 'výkres razítko geometrie="K" úhly="±0°30′"', "výkres stav"]);
    expect(codes(ok.r, "drawing.title-tolerances-missing")).toEqual([]);
  }, 240_000);

  it("OPP1-7 (R10): pole díry na vnějším Ø čepu = ✗ záměna díra / hřídel; nepřednostní pole hřídele = ⚠ s nejbližším přednostním", async () => {
    const { r, host } = await run([...SHAFT, "výkres tolerance Ø40 ZC11", "výkres tolerance Ø25 a9", "výkres stav", "výkres export pdf"]);
    expect(errs(r, "drawing.fit-nonstandard").some((e) => /ZC11 je pole díry, kóta je hřídel/.test(e.text))).toBe(true);
    expect(codes(r, "drawing.fit-nonstandard").some((e) => e.level === "warn" && /a9 není přednostní uložení ISO 286.*nejbližší h\d+/.test(e.text))).toBe(true);
    expect(pdfs(host.files)).toEqual([]);
    const ok = await run([...SHAFT, "výkres tolerance Ø40 h6", "výkres stav"]);
    expect(codes(ok.r, "drawing.fit-nonstandard").filter((e) => /Ø40/.test(e.text))).toEqual([]);
  }, 240_000);
  it("OPP1-8 (R11): třída závitu díry vlastností (upravit … threadClass=\"9Z\") projde validací ISO 965 – chyba prvku, popis „M8-9Z“ na list nejde", async () => {
    const { r, host, txt } = await run([...PLATE, 'upravit "Díra 1" threadClass="9Z"', "výkres stav", "výkres export pdf"]);
    expect(txt, txt).toMatch(/„9Z“ není toleranční třída závitu ISO 965/);
    expect(r.entries.some((e) => e.level === "error" && /9Z/.test(e.text))).toBe(true);
    // popis „M8-9Z“ se na list nedostane (prvek je chybný – model stav vypíše ✗ Díra 1)
    expect(stavLine(r, "horní")).not.toContain("9Z");
    void host;
    const ok = await run([...PLATE, 'upravit "Díra 1" threadClass="6H"', "výkres stav"]);
    expect(ok.txt).not.toMatch(/není toleranční třída/);
  }, 240_000);
  it("OPP1-16 (R9c): čep / díra s drážkou pro pero a šířka drážky jsou funkční z geometrie – bez tolerance ✗, export odmítnut", async () => {
    const bad = await run([...SHAFT, "výkres stav", "výkres export pdf"]);
    const e = errs(bad.r, "drawing.dim-untoleranced-functional").map((x) => x.text).join("\n");
    expect(e, bad.txt).toMatch(/čep Ø30 s drážkou pro pero/);
    expect(e).toMatch(/šířka drážky pro pero 8/);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...SHAFT, ...KEY_TOL, "výkres stav"]);
    expect(errs(ok.r, "drawing.dim-untoleranced-functional").filter((x) => /drážk/.test(x.text)), ok.txt).toEqual([]);
    const gear = await run(['nový díl "Kolo V7"', "kolo čelní m 2 z 24 b 20 díra 20 pero náboj 40 15", "výkres A3", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(errs(gear.r, "drawing.dim-untoleranced-functional").some((x) => /díra Ø20 s drážkou pro pero/.test(x.text)), gear.txt).toBe(true);
    expect(pdfs(gear.host.files)).toEqual([]);
  }, 300_000);
  it("REG-1-5: popis díry s číselnou tolerancí má mezeru („Ø20 ±0,01“); H7 na 2× Ø8 není zároveň ℹ „není funkční“ a ⚠ „spojovací funkce“", async () => {
    const hub = ['nový díl "Náboj V8"', "kvádr 100 60 20", "díra 20 skrz v 30 30", "díra 8 skrz v 70 15", "díra 8 skrz v 70 45", 'funkční "Díra 1"', "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat"];
    const a = await run([...hub, "výkres tolerance Ø20 ±0,01", "výkres stav"]);
    expect(stavLine(a.r, "horní")).toMatch(/Ø20 ±0,01 skrz/);
    const b = await run([...hub, "výkres tolerance Ø8 H7", "výkres stav"]);
    expect(stavLine(b.r, "horní")).toMatch(/Ø8H7 skrz/);
    expect(codes(b.r, "drawing.tol-nonfunctional").filter((e) => /Ø8/.test(e.text))).toEqual([]);
    expect(codes(b.r, "drawing.dim-untoleranced-functional").some((e) => /2× Ø8/.test(e.text))).toBe(true);
  }, 240_000);
  it("OPP1-15 (R8 – původ): soubor otevřený agentem (otevřít) bez kót, s „by“ odstraněným / „user“ = list agenta – ✗ a export odmítnut", async () => {
    const base = await run(['nový díl "Deska V9"', "kvádr 120 80 20", "díra 10 skrz v 60 40", "výkres A3 na šířku pohledy přední,horní", "kótovat nic"]);
    const doc = base.ws.present() as CadDoc;
    const strip = (by?: string) => new TextEncoder().encode(JSON.stringify({ ...doc, drawings: doc.drawings!.map((s) => ({ ...s, annotations: [], by })) }));
    for (const by of [undefined, "user"]) {
      const { r, host } = await run(['otevřít "deska-v9.mncad"', "výkres stav", "výkres export pdf"], { "deska-v9.mncad": strip(by) });
      expect(errs(r, "drawing.dims-incomplete").some((e) => /export odmítnut/.test(e.text)), formatConsole(r)).toBe(true);
      expect(pdfs(host.files)).toEqual([]);
    }
    // i brány R9 (tolerance) platí pro „loaded“ list: dokótovaná hřídel s perem bez lícování otevřená ze souboru = ✗, bez PDF
    const sh = await run(SHAFT);
    const sdoc = sh.ws.present() as CadDoc;
    const file = new TextEncoder().encode(JSON.stringify({ ...sdoc, drawings: sdoc.drawings!.map((x) => ({ ...x, by: "user" })) }));
    const t = await run(['otevřít "hridel-v9.mncad"', "výkres export pdf"], { "hridel-v9.mncad": file });
    expect(errs(t.r, "drawing.dim-untoleranced-functional").some((e) => /export odmítnut/.test(e.text)), t.txt).toBe(true);
    expect(pdfs(t.host.files)).toEqual([]);
  }, 300_000);
  it("OPP1-9 (R18b): řetěz 60 + 60 v čelním pohledu a celková 120 v půdorysu je týž uzavřený řetězec osy X – ⚠ (a ne HOTOVO)", async () => {
    const { r, txt } = await run([...PLATE, "výkres kóta vodorovně pohled přední 0 0 60 0", "výkres kóta vodorovně pohled přední 60 0 120 0", "výkres stav", "výkres export pdf"]);
    const w = codes(r, "drawing.dim-chain-closed");
    expect(w.some((e) => /60/.test(e.text) && /120/.test(e.text)), txt).toBe(true);
    expect(codes(r, "drawing.output-ready")).toEqual([]);
    // jediná kóta 60 v čelním pohledu (bez druhé) řetěz neuzavře
    const ok = await run([...PLATE, "výkres kóta vodorovně pohled přední 0 0 60 0", "výkres stav"]);
    expect(codes(ok.r, "drawing.dim-chain-closed")).toEqual([]);
  }, 240_000);
  it("REG-1-3 / K1-6a: dokótovat na osazeném kvádru nepřidá duplicitní kóty a uzavřený řetězec dá do závorky (celková)", async () => {
    const { r, txt } = await run(['nový díl "Blok V10"', "kvádr 100 40 20", "kvádr 30 40 15 v 0 0 20", "kvádr 55 40 8 v 0 0 35", "výkres A3 měřítko 1:1 pohledy přední,horní", "kótovat nic", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(txt).toMatch(/Duplicity: žádné/);
    expect(codes(r, "drawing.dim-chain-closed"), txt).toEqual([]);
    expect(txt).toMatch(/Úplnost kót po dokótování: velikosti 8\/8 · polohy 3\/3/);
    expect(stavLine(r, "přední")).toMatch(/\(43\)/);
    expect(codes(r, "drawing.output-ready").length, txt).toBe(1);
  }, 240_000);
  it("OPP1-19 / OPP1-23: kolo – boky a patní kružnici určuje tabulka ozubení (R8 je nežádá), Ø dₐ jednou, drážka v náboji od osy díry", async () => {
    const spr = await run(['nový díl "Řetězka V11"', "kolo řetězové 08B z 19 díra 25 pero náboj 50 25", "výkres A3", "výkres dokótovat", "výkres stav"]);
    expect(spr.txt).not.toMatch(/R29,138/);
    expect(spr.txt).toMatch(/Úplnost kót po dokótování: velikosti 6\/6 · polohy 6\/6/);
    expect(errs(spr.r, "drawing.dims-incomplete")).toEqual([]);
    const g = await run(['nový díl "Kolo V12"', "kolo čelní m 2 z 24 b 20 díra 20 pero náboj 40 15", "výkres A3", "výkres dokótovat", "výkres tolerance Ø20 H7", "výkres tolerance 6 JS9", "výkres stav", "výkres export pdf"]);
    // hlavová kružnice jednou jako Ø52 (ne „52“ i „Ø52“), patní Ø43 se nekótuje, šířka drážky 6 souměrně k ose díry, dno d + t2
    expect(stavLine(g.r, "přední")).toMatch(/Ø52/);
    expect(stavLine(g.r, "přední")).not.toMatch(/(^|· )52( |$)/);
    expect(g.txt).not.toMatch(/Ø43/);
    expect(stavLine(g.r, "horní")).toMatch(/6 JS9|6JS9/);
    expect(stavLine(g.r, "horní")).toMatch(/22,8/);
    expect(stavLine(g.r, "horní")).not.toMatch(/25,99/);
    expect(errs(g.r, "drawing.dims-incomplete")).toEqual([]);
    expect(errs(g.r, "drawing.dim-untoleranced-functional")).toEqual([]);
    expect(pdfs(g.host.files).length, g.txt).toBe(1);
    // OPP1-23: kolo s nábojem po dokótování a tolerancích bez překryvů – HOTOVO (dřív „Ø20 H7 (+0,021/0)“ a „20“ přes obrys = PRACOVNÍ)
    expect(codes(g.r, "drawing.overlap"), g.txt).toEqual([]);
    expect(codes(g.r, "drawing.output-ready").length, g.txt).toBe(1);
    expect(g.txt).toMatch(/odsunuto bez překryvu/);
    const plain = await run(['nový díl "Kolo V13"', "kolo čelní m 2 z 24 b 20 díra 20", "výkres A3", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(codes(plain.r, "drawing.output-ready").length, plain.txt).toBe(1);
  }, 300_000);
  /** katalogové kolo → dokótovat → tolerance díry s perem (H7) a šířky drážky (JS9) → export: HOTOVO, žádný překryv na listu */
  const gearSheet = async (name: string, gear: string, tols: string[]) => {
    const x = await run([`nový díl "${name}"`, gear, "výkres A3", "výkres dokótovat", ...tols, "výkres stav", "výkres export pdf"]);
    expect(codes(x.r, "drawing.overlap"), x.txt).toEqual([]);
    expect(errs(x.r, "drawing.dims-incomplete"), x.txt).toEqual([]);
    expect(codes(x.r, "drawing.output-ready").length, x.txt).toBe(1);
    expect(pdfs(x.host.files).length, x.txt).toBe(1);
    return x;
  };
  it("OPP1-23 (R21): katalogová kola S NÁBOJEM – dokótovat a tolerance rozmístí kóty bez překryvu s obrysem / texty / tabulkou ozubení → HOTOVO", async () => {
    const h = await gearSheet("Kolo V24", "kolo šikmé m 2 z 30 b 18 díra 25 pero náboj 45 12 obě strany", ["výkres tolerance Ø25 H7", "výkres tolerance 8 JS9"]);
    expect(h.txt).toMatch(/rozmístěno bez překryvů: /);
    await gearSheet("Řetězka V25", "kolo řetězové 08B z 19 díra 25 pero náboj 50 25", ["výkres tolerance Ø25 H7", "výkres tolerance 8 JS9"]);
    await gearSheet("Kolo V26", "kolo kuželové m 2 z 20 díra 15 pero náboj 30 12", ["výkres tolerance Ø15 H7", "výkres tolerance 5 JS9"]);
    await gearSheet("Kolo V27", "kolo čelní m 2 z 24 b 20 díra 20 náboj 40 15", []);
  }, 600_000);
  it("OPP1-23 (R21 / R22): katalogová kola BEZ NÁBOJE – tabulka ozubení nepřekryje pohled (mřížka ji obchází), kóty drážky od osy díry → HOTOVO", async () => {
    // m3 z40 (Ø126) na A3: dřív „Tabulka ozubení překrývá pohled Zleva“ a polohy drážky ∓4 nesplněné (díra jen popisem „Ø30 skrz“)
    const a = await gearSheet("Kolo V28", "kolo čelní m 3 z 40 b 30 díra 30 pero", ["výkres tolerance Ø30 H7", "výkres tolerance 8 JS9"]);
    expect(a.txt).not.toMatch(/Tabulka ozubení překrývá/);
    expect(a.txt).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    await gearSheet("Kolo V29", "kolo čelní m 2 z 30 b 20 díra 25 pero", ["výkres tolerance Ø25 H7", "výkres tolerance 8 JS9"]);
  }, 600_000);
  it("OPP1-17 / OPP1-18 (R8): roztečná kružnice + „n× … rovnoměrně“ určuje polohy děr pole, souosý středový otvor polohu nepotřebuje – návodový příklad B exportuje", async () => {
    const f = await run(['nový díl "Příruba V14"', "válec 120 10", "válec 10 20 v 45 0 -5 odebrat", "pole kruhové 6", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(f.txt).toMatch(/Úplnost kót po dokótování: velikosti 5\/5 · polohy 8\/8/);
    expect(stavLine(f.r, "horní")).toMatch(/^\s*horní: Ø90 · 6× Ø10 skrz rovnoměrně$/);
    expect(pdfs(f.host.files).length, f.txt).toBe(1);
    // návodový příklad B (agent-guide.ts) doslova + export
    const { AGENT_GUIDE } = await import("../agent-guide");
    const at = AGENT_GUIDE.indexOf("### Příklad B");
    const block = /```\n([\s\S]*?)```/.exec(AGENT_GUIDE.slice(at))![1];
    expect(block).toMatch(/výkres dokótovat/);
    const b = await run([...block.trim().split("\n"), "výkres export pdf"]);
    expect(b.txt).toMatch(/polohy 4\/4/);
    expect(stavLine(b.r, "horní")).not.toMatch(/ 80 /);
    expect(codes(b.r, "drawing.output-ready").length, b.txt).toBe(1);
    // bez „rovnoměrně“ a bez úhlu polohy děr pole určené nejsou
    const bad = await run(['nový díl "Příruba V16"', "válec 120 10", "válec 10 20 v 45 0 -5 odebrat", "pole kruhové 6", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", "výkres kóta průměr pohled horní střed 0 0 r 45", "výkres kontrola úplnosti"]);
    expect(bad.txt).toMatch(/poloha osy Ø10/);
  }, 300_000);
  it("OPP1-21 / OPP1-20 (R8): toroidní drážka – R v pohledu kolmém na osu a poloha drážky (dokótovat obojí); prolis plechu – skutečné poloměry R1 / R2,5", async () => {
    const t = await run(['nový díl "Kotouč V17"', "válec 60 40", "skica XZ: kružnice 6 v 30 20", "rotovat odebrat", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(t.txt).toMatch(/Úplnost kót po dokótování: velikosti 5\/5 · polohy 3\/3/);
    expect(stavLine(t.r, "přední")).toMatch(/R3/);
    expect(t.txt).toMatch(/poloha drážky R3 – Z 20/);
    expect(t.txt).not.toMatch(/oblouk zaoblení v pohledu nenalezen/);
    expect(codes(t.r, "drawing.output-ready").length, t.txt).toBe(1);
    // bez kóty polohy drážky R8 chybí (dřív „polohy 2/2“ bez ní)
    const miss = await run(['nový díl "Kotouč V18"', "válec 60 40", "skica XZ: kružnice 6 v 30 20", "rotovat odebrat", "výkres A3 na šířku pohledy přední,horní", "výkres kontrola úplnosti"]);
    expect(miss.txt).toMatch(/poloha drážky R3 – Z 20/);
    const sh = await run(['nový díl "Plech V18"', "skica XY: obdélník 120 80", "prvek sheet.base sketchId=$last t=1,5 r=1", "plech prolis 12 2 v 45 -15 v 45 15", "plech lem díry 8 3 v -45 -25 dolů", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres kontrola úplnosti"]);
    expect(sh.txt).not.toMatch(/R1,708|R0,683/);
    // vlna 24 kolo 6 (R4O1-10): prolis má položky Ø a hloubka, kuželová stěna už není sražení „4× 0,25×30°“ → 9 velikostí
    expect(sh.txt).toMatch(/Úplnost kót po dokótování: velikosti 9\/9/);
  }, 300_000);
  it("OPP1-20 (R16): plech s prolisem a lemem díry – tečné oblouky R1 / R2,5 tvářeného prvku určuje tečnost a R (bez značky a polohy) → dokótovat → HOTOVO", async () => {
    const SHEET = ['nový díl "Plech V30"', "skica XY: obdélník 120 80", "prvek sheet.base sketchId=$last t=1,5 r=1", "plech prolis 12 2 v 45 -15 v 45 15", "plech lem díry 8 3 v -45 -25 dolů", "výkres A3 na šířku pohledy přední,horní"];
    // dřív „Středy oblouků (R16): 12/16 určeno – R2,5 … chybí poloha středu vodorovně“ → ✗ a export odmítnut
    const a = await run([...SHEET, "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    // vlna 24, kolo 6 (vd2, REG4-2-7): půlky kružnic prolisu v pohledu shora (šev, středy posunuté o tisíciny mm) se sjednotí na
    // kružnice – R16 je nekontroluje (polohu osy prolisu žádá R8); řádek R16 buď chybí, nebo je úplný
    expect(a.txt).not.toMatch(/Středy oblouků \(R16\): \d+\/\d+ určeno –/);
    expect(a.txt).not.toMatch(/R2,5 \[pohled/);
    expect(codes(a.r, "drawing.arc-center"), a.txt).toEqual([]);
    expect(codes(a.r, "drawing.output-ready").length, a.txt).toBe(1);
    expect(pdfs(a.host.files).length, a.txt).toBe(1);
    // s řezem prolisem (řez přidaný před dokótováním): kóty se rozmístí bez překryvu, HOTOVO
    const b = await run([...SHEET, "výkres řez XZ odsazení 15", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(b.txt).not.toMatch(/Středy oblouků \(R16\): \d+\/\d+ určeno –/);
    // vlna 24 kolo 6 (vd2, R4O1-12): kontrola listu vidí i text kóty přeťatý čarou / šipkou jiné kóty – dřív tu byly čtyři
    // („Ø11“, „2“, „15“, „15“) a list prošel jako HOTOVO; dokótovat je teď obchází. Zbývá svislá „4,5“ v předním pohledu plechu
    // tloušťky 6,5: text je delší než pohled a každá řada vně vede pomocné čáry přes texty „6,5“ / „2“ → poctivě 1 překryv
    // vlna 24 kolo 10 (v, VER6-PROLIS-TEXT): krátká kóta smí mít hodnotu za šipkou (`jog`, ISO 129-1) → i „4,5“ bez překryvu
    expect(b.txt).not.toMatch(/text kóty × čára jiné kóty/);
    expect(b.txt).toMatch(/Překryvy na listu: 0/);
    expect(b.txt).toMatch(/rozmístěno bez překryvů: .*a\d+ 4,5/);
  }, 600_000);
  it("OPP1-20 (R16): skutečná chyba se hlídá dál – výřez R10 mimo osu na hraně desky (oblouk končí v rohu) bez polohy středu = ✗ a export odmítnut; dokótovat ji doplní", async () => {
    const NOTCH = ['nový díl "Deska V31"', "kvádr 120 80 2", "válec 20 10 v 40 80 -1 odebrat", "výkres A3 na šířku pohledy přední,horní"];
    const bad = await run([...NOTCH, "kótovat nic", "výkres kóta vodorovně pohled horní 0 0 120 0 odsazení -10", "výkres stav", "výkres export pdf"]);
    expect(bad.txt).toMatch(/Středy oblouků \(R16\): 0\/1 určeno – R10 \[pohled horní, střed 40; 80\]: chybí poloha středu vodorovně/);
    expect(errs(bad.r, "drawing.arc-center").length, bad.txt).toBeGreaterThan(0);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...NOTCH, "kótovat nic", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(ok.txt).toMatch(/Středy oblouků \(R16\): 1\/1 určeno/);
    expect(codes(ok.r, "drawing.output-ready").length, ok.txt).toBe(1);
  }, 600_000);
  // ---- M1-18 (R8, kolo 4 vr2): šikmá díra, šikmá rovina, kužel – úhel a Ø / polohy z B-repu, dokótovat s pomocným pohledem
  const DRAW = (views: string) => [`výkres A3 na šířku pohledy ${views}`, "výkres nepředepsané ISO 2768-mK", 'výkres razítko drsnost="Ra 3,2" hrany="ISO 13715 ±0,3"'];
  const HOLE_B = ['nový díl "Blok V40"', "kvádr 100 60 30", "díra 8 skrz v 50 30 30 sklon 30", ...DRAW("přední,horní,pravý")];
  it("M1-18 (R8): šikmá díra – Ø jen v pohledu kolmém na osu a úhel osy z B-repu; dokótovat založí pomocný pohled ve směru osy a doplní Ø, úhel, polohu → HOTOVO", async () => {
    // bez pohledu kolmého na osu: Ø nelze ověřit ani okótovat, úhel osy chybí – ✗ a export odmítnut (dřív úhel „nezkontrolováno“ a HOTOVO)
    const bad = await run([...HOLE_B, "kótovat nic", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(bad.txt).toMatch(/úhel osy Díra 1 – 30° od osy Z/);
    expect(bad.txt).toMatch(/Ø8/);
    expect(errs(bad.r, "drawing.dims-incomplete").length, bad.txt).toBeGreaterThan(0);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...HOLE_B, "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(ok.txt).toMatch(/pomocný pohled B ve směru osy šikmé díry Díra 1 \(směr -0,5 0 0,87\)/);
    expect(ok.txt).toMatch(/60° \(úhel osy Díra 1 – 30° od osy Z\)/);
    expect(ok.txt).toMatch(/Úplnost kót po dokótování: velikosti 5\/5 · polohy 2\/2/);
    expect(ok.txt).not.toMatch(/Vynecháno/);
    expect(codes(ok.r, "drawing.overlap"), ok.txt).toEqual([]);
    expect(codes(ok.r, "drawing.output-ready").length, ok.txt).toBe(1);
    expect(pdfs(ok.host.files).length, ok.txt).toBe(1);
    // smazaný úhel → položka chybí, export odmítnut (žádná zelená podle čísla)
    const del = await run([...HOLE_B, "výkres dokótovat", "výkres smazat a4", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(del.txt).toMatch(/chybí[^\n]*úhel osy Díra 1/);
    expect(pdfs(del.host.files)).toEqual([]);
    // řez kolmý na osu díry (řez lomenou čarou o jednom úseku) Ø také nese – dokótovat pak pomocný pohled nezakládá
    const sec = await run([...HOLE_B, "výkres řez zalomený přední body 32,5 0,3 84,5 30,3", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(sec.txt).not.toMatch(/pomocný pohled B/);
    expect(sec.txt).toMatch(/a5 Ø8 \(řez B–B\)/);
    expect(sec.txt).toMatch(/Úplnost kót po dokótování: velikosti 5\/5 · polohy 2\/2/);
    expect(codes(sec.r, "drawing.output-ready").length, sec.txt).toBe(1);
  }, 600_000);
  it("M1-18 (R8): šikmá rovina (klín) – úhel stopy od osy X a poloha šikmé plochy; dokótovat → HOTOVO; úhel jinde než na šikmé ploše položku nesplní", async () => {
    const WEDGE = ['nový díl "Klín V41"', "skica XZ: čára 0 0 80 0 80 10 50 40 0 40 uzavřít", "vysunout 40", ...DRAW("přední,horní,levý")];
    // vlna 27, doplňky výkresu: nový list úhel i polohu šikmé plochy okótuje sám; smazané položky kontrola dál hlásí
    const own = await run([...WEDGE, "výkres kontrola úplnosti"]);
    expect(own.txt).toMatch(/Úplnost kót: velikosti 4\/4 · polohy 1\/1/);
    const bad = await run([...WEDGE, "výkres smazat a1 a5", "výkres kontrola úplnosti"]);
    expect(bad.txt).toMatch(/chybí 2 \(velikosti 3\/4, polohy 0\/1\): úhel šikmé plochy F3 – 45° od osy X[^\n]*; poloha šikmé plochy F3 – X 50/);
    const ok = await run([...WEDGE, "výkres smazat a5", "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    expect(ok.txt).toMatch(/45° \(úhel šikmé plochy F3 – 45° od osy X\)/);
    expect(ok.txt).toMatch(/Úplnost kót po dokótování: velikosti 4\/4 · polohy 1\/1/);
    expect(codes(ok.r, "drawing.output-ready").length, ok.txt).toBe(1);
    expect(pdfs(ok.host.files).length, ok.txt).toBe(1);
    // úhel 90° v rohu klínu (horní a levá hrana) místo úhlu šikmé plochy → ✗, export odmítnut
    // (vlna 24, kolo 6, vd2 R4O1-11: dokótovat doplní úhel až po poloze – úhlová kóta je a5)
    const wrong = await run([...WEDGE, "výkres dokótovat", "výkres smazat a5", "výkres kóta úhel pohled přední 0 40 50 40 0 40 0 0", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(wrong.txt).toMatch(/chybí[^\n]*úhel šikmé plochy F3/);
    expect(pdfs(wrong.host.files)).toEqual([]);
    // vlna 27: dopočtený úhel (26,57°) s okrouhlými rohy se kótuje délkami; bez jedné z nich položka chybí
    const LENS = WEDGE.map((l) => l.replace("80 10 50 40 0 40", "80 10 40 30 0 30"));
    const len = await run([...LENS, "výkres kontrola úplnosti"]);
    expect(len.txt).toMatch(/Úplnost kót: velikosti 4\/4 · polohy 1\/1/);
    expect(len.txt).not.toMatch(/a\d+ 26,57°/);
    const less = await run([...LENS, "výkres smazat 10", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(less.txt).toMatch(/chybí \d[^\n]*šikmé plochy F3/);
    expect(pdfs(less.host.files)).toEqual([]);
  }, 600_000);
  it("M1-18 (R8): kužel na čepu – vrcholový úhel (sklon k ose) a polohy konců kužele; dokótovat → HOTOVO, úhel mimo čerchovanou osu", async () => {
    const PIN = ['nový díl "Čep V42"', "skica XZ: čára 0 0 0 15 30 15 60 8 90 8 90 0 uzavřít", "rotovat osa X", ...DRAW("přední,levý")];
    const bad = await run([...PIN, "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(bad.txt).toMatch(/úhel kužele F3 – vrcholový 26,27° \(sklon k ose 13,13°\)/);
    expect(bad.txt).toMatch(/poloha konce kužele F3 – X 30/);
    expect(bad.txt).toMatch(/poloha konce kužele F3 – X 60/);
    expect(pdfs(bad.host.files)).toEqual([]);
    const ok = await run([...PIN, "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    // vlna 24, kolo 6 (vd2, R4O1-11): Ø obou konců a polohy konců kužel určují (alternativní okótování) – dokótovat úhel
    // nepřidá (byl by předurčený bez závorky)
    expect(ok.txt).not.toMatch(/13,13° \(úhel kužele F3/);
    expect(ok.txt).toMatch(/30 \(poloha konce kužele F3 – X 30\)[^\n]*60 \(poloha konce kužele F3 – X 60\)/);
    expect(ok.txt).toMatch(/Úplnost kót po dokótování: velikosti 6\/6 · polohy 4\/4/);
    expect(codes(ok.r, "drawing.output-ready").length, ok.txt).toBe(1);
    expect(pdfs(ok.host.files).length, ok.txt).toBe(1);
    const del = await run([...PIN, "výkres dokótovat", "výkres smazat a4", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(del.txt).toMatch(/chybí[^\n]*úhel kužele F3/);
    expect(pdfs(del.host.files)).toEqual([]);
  }, 600_000);
  it("OPP1-22 (R22a): tabulka ozubení čelního kola nese stupeň přesnosti ISO 1328-1 (výchozí 8, zadatelný „přesnost 7“)", async () => {
    const a = await run(['nový díl "Kolo V20"', "kolo čelní m 2 z 24 b 20 díra 20", "kolo tabulka"]);
    expect(a.txt).toMatch(/Stupeň přesnosti\s+= 8 ISO 1328-1/);
    const b = await run(['nový díl "Kolo V21"', "kolo čelní m 2 z 24 b 20 díra 20 přesnost 7", "kolo tabulka", "výkres A3", "výkres dokótovat", "výkres export svg"]);
    expect(b.txt).toMatch(/Stupeň přesnosti\s+= 7 ISO 1328-1/);
    const svg = [...b.host.files.files.entries()].find(([n]) => n.endsWith(".svg"));
    expect(new TextDecoder().decode(svg![1].data)).toContain("ISO 1328-1");
    // úchylky kontrolního rozměru W zadá konstruktér (z úchylek tloušťky zubu) – tabulka je uvede; prohozené = chyba prvku
    const w = await run(['nový díl "Kolo V22"', "kolo čelní m 2 z 24 b 20 díra 20 ews -0,05 ewi -0,1", "kolo tabulka"]);
    expect(w.txt).toMatch(/Úchylky rozměru přes zuby E_ws \/ E_wi\s+= −0,050 \/ −0,100 mm/);
    const bad = await run(['nový díl "Kolo V23"', "kolo čelní m 2 z 24 b 20 díra 20 ews -0,1 ewi -0,05"]);
    expect(bad.txt).toMatch(/horní −?-?0,1\d* mm musí být větší než dolní/);
  }, 240_000);
  it("VER-M1-doc (22g): ⚠ material.class-conflict i u `stav` na konci skriptu; razítko textem třídu pozná (ℹ material.class)", async () => {
    const a = await run(['nový díl "Deska V22"', "kvádr 60 40 10", "materiál ČSN 11 423", "materiál nerez", "stav"]);
    const lines = codes(a.r, "material.class-conflict").map((e) => e.line);
    expect(lines).toContain(4); // řádek změny
    expect(lines).toContain(5); // `stav` jako poslední řádek (dřív mlčel)
    const b = await run(['nový díl "Deska V23"', "kvádr 60 40 10", "materiál hliník", "výkres A4", 'výkres razítko materiál="ČSN 11 523"', "stav"]);
    expect(codes(b.r, "material.class").some((e) => e.line === 5 && /zařazen jako Ocel/.test(e.text))).toBe(true);
    expect(b.txt).toMatch(/materiál ČSN 11 523 \(hustota podle: Ocel\)/);
  }, 240_000);
});
