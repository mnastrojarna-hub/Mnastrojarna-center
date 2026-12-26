/**
 * Vlna 24 – integrace (e2e cad-drawing-smart, příklad C z návodu pro AI): hloubka odebrání „↧8“, kterou Chytré kóty dají
 * u kapsy ze skici, určuje polohu dna kapsy (dno o 8 pod horní plochou dílu). Kontrola úplnosti kót z výsledného tělesa (R8)
 * ji dřív nepočítala → list agenta podle návodu dostal ✗ drawing.dims-incomplete („poloha plochy … – Z 12“), export se
 * odmítl a `výkres doplnit kóty` přidal kótu 12, která s 20 a ↧8 uzavřela řetězec. Navíc SVG téhož listu zpětné čtení
 * odmítlo (kružnice vrtáku Ø6,8 s rozsahem 2π − 6e-8 se zapsala obloukem se shodným počátkem a koncem – nenakreslí se).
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

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const checkLine = (r: RunReport) => formatConsole(r).split("\n").filter((l) => l.includes("Kontrola kót:")).pop() ?? "";
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

/** deska s kapsou ze skici (vysunutí odebrat 8 od horní plochy), slepými závity a průchozími dírami – jako příklad C návodu */
const PLATE = [
  "nový díl Deska",
  "kvádr 120 80 20",
  "skica XY odsazení 20: obdélník 50 30 v 60 40 zaoblení-rohů 5",
  "vysunout 8 odebrat obráceně",
  "díra 6,8 závit M8 hloubka 14 hloubka-závitu 10 v 15 15",
  "pole 2 rozteč 90 směr X 2 rozteč 50 směr Y",
  "díra 8,5 skrz v 60 10",
  "pole 2 rozteč 60 směr Y",
  "výkres A3 na šířku pohledy přední,horní,iso",
  "kótovat",
];

describe("R8 – hloubka odebrání ↧ u kapsy určuje polohu dna (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());

  it("Chytré kóty s ↧8 u kapsy → polohy n/n, žádné ✗, export PDF agenta projde", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PLATE, "výkres kontrola kót", "výkres stav", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/horní: .*↧8/);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    // dno kapsy je položka kontroly (z tělesa) – splněná popisem ↧8, ne chybějící
    // kolo 7 (z8): položka dna jmenuje kapsu a její hloubku – „(dno Vysunutí 1 – hloubka 8)“
    expect(txt).toMatch(/→ \d+\. poloha plochy F\d+ – Z 12 \(dno Vysunutí 1 – hloubka 8\) \(výsledné těleso\)/);
    expect(txt).not.toMatch(/chybí: [^\n]*Z 12/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("výkres doplnit kóty nepřidá kótu dna kapsy (20 a ↧8 ji už určují – žádný uzavřený řetězec)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PLATE, "výkres doplnit kóty", "výkres stav"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).not.toMatch(/doplněno kót: [1-9]/);
    expect(txt).toMatch(/přední: 20$/m);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
  }, 240_000);

  it("export SVG / DXF / PDF agenta projde zpětným čtením (kružnice děr se závitem jsou v SVG celé – drawing-arcs)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...PLATE, "výkres export svg", "výkres export dxf", "výkres export pdf"].join("\n"), host);
    expect(codes(r, "drawing.output-mismatch")).toEqual([]);
    const names = [...host.files.files.keys()];
    expect(names.filter((n) => /\.(svg|dxf|pdf)$/.test(n)).length).toBeGreaterThanOrEqual(3);
    expect(formatConsole(r)).toMatch(/SVG ověřeno zpětným čtením: .*čáry (\d+)\/\1/);
  }, 240_000);

  it("sedlo z odebraného válce: popis „Ø25 ↧15“ v horním pohledu určuje dno Z 45 (hloubka = délka válce)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Sedlo"', "kvádr 100 100 60 v -50 -50 0", "válec 25 15 v -30 -30 60 osa -Z odebrat", "výkres A3 pohledy přední,horní", "výkres stav", "výkres kontrola kót"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/horní: .*Ø25 ↧15/);
    expect(txt).toMatch(/→ \d+\. poloha plochy F\d+ – Z 45 \(výsledné těleso\)/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
  }, 240_000);

  it("totéž s hloubkou 20: „Ø25 ↧20“ určuje dno Z 40 (spojí se konce právě toho válce)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Sedlo 2"', "kvádr 100 100 60 v -50 -50 0", "válec 25 20 v -30 -30 60 osa -Z odebrat", "výkres A3 pohledy přední,horní", "výkres stav", "výkres kontrola kót"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/horní: .*Ø25 ↧20/);
    expect(txt).toMatch(/→ \d+\. poloha plochy F\d+ – Z 40 \(výsledné těleso\)/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
  }, 240_000);

  it("závit v odebraném válci: popis „M8-6H ↧12 / Ø6,8 ↧16“ určuje Ø vrtáku i dno díry Z 4", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Závit ve válci"', "kvádr 60 40 20", "válec 6,8 16 v 15 20 20 osa -Z odebrat", "závit M8 délka 12 na střed kružnice E10 osa -Z vnitřní", "výkres A3 na šířku pohledy horní,přední", "kótovat", "výkres stav", "výkres kontrola kót"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/horní: .*M8-6H ↧12 \/ Ø6,8 ↧16/);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    expect(txt).toMatch(/→ \d+\. poloha plochy F\d+ – Z 4 \(výsledné těleso\)/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
  }, 240_000);

  it("úkos 2° stěn průchozího okna: šikmé plochy jsou „nezkontrolováno“, ne poloha plochy se středem šikmé stěny", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Okno"', "kvádr 120 80 20", "skica XY odsazení 20: obdélník 40 20 v 45 40", "vysunout skrz odebrat obráceně úkos 2 ven", "výkres A3 na šířku pohledy horní,přední", "kótovat", "výkres kontrola kót"].join("\n"), host);
    const txt = formatConsole(r);
    // vlna 24, kolo 6 (vd2, R4O1-5): úhel úkosu z historie je položka R8 (dřív „nezkontrolováno: šikmé rovinné plochy“ a list
    // bez úhlu prošel) – „kótovat“ ho nekótuje, chybí; poloha plochy se středem šikmé stěny dál žádná
    expect(txt).toMatch(/chybí: [^\n]*úhel úkosu 2° \(Vysunutí 1 · F\d+, F\d+, F\d+, F\d+\)/);
    expect(txt).not.toMatch(/poloha plochy F\d+ – [XY] /);
    expect(codes(r, "drawing.dims-incomplete")).toHaveLength(1);
  }, 240_000);

  it("díra Ø20 celá uvnitř pozdější díry Ø30 skrz: v tělese není → kóta se nepožaduje (nezkontrolováno), export projde", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Deska dvě díry"', "kvádr 120 80 20 střed", "díra 8 skrz v -45 -25 20 v 45 -25 20", "díra 20 skrz v 0 0 20", "díra 30 skrz v 0 0 20", "výkres A3 na šířku pohledy přední,horní", "výkres stav", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    expect(checkLine(r)).toMatch(/nezkontrolováno: [^\n]*Díra 2: díra v geometrii nenalezena/);
    expect(txt).not.toMatch(/chybí: [^\n]*Ø20 skrz/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("díra jen částečně překrytá jinou dírou zůstává položkou kontroly (Ø10 vedle Ø30)", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Deska díra vedle"', "kvádr 120 80 20 střed", "díra 10 skrz v 18 0 20", "díra 30 skrz v 0 0 20", "výkres A3 na šířku pohledy přední,horní", "výkres kontrola kót"].join("\n"), host);
    expect(formatConsole(r)).toMatch(/\d+\. Ø10 skrz \(Díra 1\)/);
    expect(formatConsole(r)).not.toMatch(/díra v geometrii nenalezena/);
  }, 240_000);

  it("tupý svar V: převýšení housenky (část válce R…) ani boky svarového kovu nejsou položkou kontroly – značka svaru je určí", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Tupý spoj"', "kvádr 100 200 10 v -100 0 0", "kvádr 100 200 10 v 2 0 0 nové", "těleso 1", "svar tupý V 60 otupení 1 mezera 2 plocha +X", "výkres A3 na šířku pohledy přední,horní,levý", "výkres stav", "výkres dokótovat", "výkres kontrola kót", "výkres export svg"].join("\n"), host);
    const txt = formatConsole(r);
    // vlna 24 kolo 4 (OPP1-13): pomocné kóty Chytrých kót „(10)“, „(100)“ polohu desky neurčují – dokótovat je převede na
    // funkční (na jejich místě, bez duplicity); převýšení housenky dál není položkou. Kolo 6 (R4O1-1): pomocná kóta neurčuje
    // ani velikost – dokótovat ji převede už jako položku velikosti (tloušťka 10, šířka desky 100), výsledek je stejný
    // Kolo 11 (RES9-PRESAH, k11): rozměr prvního tělesa je pomocný jen, když ho kóty ostatních prvků opravdu určují – u tupého
    // spoje (deska, mezera 2, deska) ho nic neurčuje, Chytré kóty dají tloušťku 10 a šířku desky 100 rovnou jako určující kóty
    // (vědomá změna: dokótovat už nemá co převádět, mezera 2 zůstává nekótovaná – plyne z 202 − 100 − 100, žádný uzavřený řetězec)
    expect(txt).toMatch(/^\s*přední: (?=[^\n]*(?<![(\d,])10(?![\d,)]))(?=[^\n]*(?<![(\d,])100(?![\d,)]))[^\n]*$/m);
    expect(txt).not.toMatch(/^\s*přední:[^\n]*\((?:10|100)\)/m);
    expect(txt).toMatch(/žádná kóta nedoplněna/);
    expect(txt).not.toMatch(/uzavřený řetězec/);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    expect(txt).not.toMatch(/chybí: [^\n]*R18,0/);
    // úkosy desek (příprava svaru) zůstávají „nezkontrolováno“, ne vynechané potichu
    expect(checkLine(r)).toMatch(/nezkontrolováno: šikmé rovinné plochy F\d+, F\d+ \(/);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect([...host.files.files.keys()].filter((n) => n.endsWith(".svg"))).toHaveLength(1);
  }, 240_000);

  it("T spoj s ½V: oblouk převýšení housenky není položkou R16 (značka středu, poloha středu) – export listu agenta projde", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "T spoj"', "kvádr 200 100 12 v -100 0 0", "kvádr 10 100 80 v -5 0 12 nové", "svar tupý HV otupení 1 mezera 0 hrana u 5 50 12", "svar koutový a4 hrana u -5 50 12", "výkres A3 na šířku pohledy přední,horní,levý", "výkres doplnit kóty", "výkres kontrola kót", "výkres export svg"].join("\n"), host);
    const txt = formatConsole(r);
    expect(checkLine(r)).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    // převýšení ½V (úseč nad spárou: R ≈ 9,08) dřív chtělo značku a polohu středu ve dvou osách → ✗ a export odmítnut
    expect(codes(r, "drawing.arc-center")).toEqual([]);
    expect(txt).not.toMatch(/R9,08/);
    const svg = [...host.files.files.entries()].filter(([n]) => n.endsWith(".svg"));
    expect(svg).toHaveLength(1);
    const body = new TextDecoder().decode(svg[0]![1].data);
    expect(body).toContain(">s10<");
    expect(body).toContain(">a4<");
  }, 240_000);

  it("kapsa z odebraného kvádru (Chytré kóty bez popisu ↧) dál chce polohu dna Z 12 – beze změny", async () => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Kapsa"', "kvádr 100 60 20", "kvádr 40 20 8 v 30 20 12 odebrat", "výkres A3 na šířku pohledy přední,horní", "výkres nepředepsané ISO 2768-mK", "kótovat", "výkres kontrola kót"].join("\n"), host);
    expect(formatConsole(r)).toMatch(/poloha plochy F\d+ – Z 12/);
  }, 240_000);
});
