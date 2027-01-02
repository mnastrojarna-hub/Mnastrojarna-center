/** Vlna 28: závady kótování z hlášení uživatelů – půlené díly, závity, drobné díly, stejné díry z více stran (vlastní geometrie). */
import { describe, expect, it } from "vitest";
import type { DrawingAnnotation, DrawingDoc } from "../types";
import { testKit } from "../w26vykres/testkit";

const HEAD = (n: string) => [`nový díl "${n}"`, "materiál C45"];
const STAMP = 'výkres razítko číslo="T-1" kreslil="AI"';
const AUTO = [STAMP, "výkres auto", "výkres stav vše", "výkres dokótovat", "výkres stav vše", "výkres export pdf"];
const BAD = /dims-incomplete|dim-duplicate|dim-chain-closed|arc-center|drawing\.warning|notes-sheet/;

describe("výkres: závady z hlášení (vlna 28)", async () => {
  const run = await testKit();
  const sheet = async (lines: string[]) => {
    const x = await run(lines);
    const anns = ((x.doc as unknown as { drawings: DrawingDoc[] }).drawings[0] as unknown as { annotations: DrawingAnnotation[] }).annotations;
    return { ...x, anns, calls: anns.flatMap((a) => (a.type === "callout" ? a.lines : [])), bad: x.r.entries.filter((e) => e.level !== "note" && BAD.test(e.code ?? "")).map((e) => `${e.code} ${e.text}`) };
  };
  const clean = (x: Awaited<ReturnType<typeof sheet>>) => {
    expect(x.errors).toEqual([]);
    expect(x.bad).toEqual([]);
  };
  const dims = (anns: DrawingAnnotation[]) => anns.filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim");

  it("půlená pánev: poloměr kryje i celkovou šířku a výšku, list je hotový bez duplicit", async () => {
    clean(await sheet([...HEAD("Pánev půlená"), "trubka 59 54 20 osa Y", "kvádr 80 40 40 v -40 -10 -40 odebrat", ...AUTO]));
  }, 240_000);
  it("půlený klínek Ø11: celková hloubka 5,5 je dána poloměrem", async () => {
    clean(await sheet([...HEAD("Klínek"), "válec 11 9", "kužel 6.2 7.4 9 odebrat", "kvádr 20 10 20 v -10 0 -5 odebrat", ...AUTO]));
  }, 240_000);
  it("vnější závit za šestihrannou hlavou se okótuje sám (M8 a délka)", async () => {
    const x = await sheet([...HEAD("Šroub"), "skica XY: mnohoúhelník 6 13 v 0 0", "vysunout 5.3", "válec 8 25 v 0 0 5.3", "závit M8 délka 25 v 0 0 5.3", ...AUTO]);
    clean(x);
    expect(dims(x.anns).filter((a) => a.prefix === "M" && /-6g/.test(a.suffix ?? "")).length).toBe(1);
  }, 240_000);
  it("závitový čep na desce: závit i poloha čepu jsou na listu", async () => {
    const x = await sheet([...HEAD("Čep na desce"), "kvádr 60 40 12", "válec 10 18 v 15 20 12", "závit M10 délka 18 v 15 20 12", "díra 7 skrz v 45 20", ...AUTO]);
    clean(x);
    expect(dims(x.anns).some((a) => a.kind === "horizontal" && Math.abs(Math.abs(a.a[0] - a.b[0]) - 15) < 0.01)).toBe(true);
  }, 240_000);
  it("čtyři stejné závity z jedné strany (dva prvky) = jeden popis 4×", async () => {
    const x = await sheet([...HEAD("Blok"), "kvádr 120 60 60", "díra závit M6 hloubka 22 dno ploché v 20 30 60 v 100 30 60 osa Z", "díra závit M6 hloubka 22 dno ploché v 60 15 60 v 60 45 60 osa Z", ...AUTO]);
    clean(x);
    expect(x.calls.filter((t) => /M6/.test(t))).toEqual([expect.stringMatching(/^4× M6/)]);
  }, 240_000);
  for (const [name, second] of [["zespodu", "v 20 30 0 v 100 30 0 směr 0 0 1"], ["z boku", "v 20 0 30 v 100 0 30 směr 0 1 0"]])
    it(`stejné závity shora a ${name} = 2× + 2×, nejsou duplicita`, async () => {
      const x = await sheet([...HEAD("Blok"), "kvádr 120 60 60", "díra závit M6 hloubka 22 dno ploché v 20 30 60 v 100 30 60 osa Z", `díra závit M6 hloubka 22 dno ploché ${second}`, ...AUTO]);
      clean(x);
      expect(x.calls.filter((t) => /^2× M6/.test(t)).length).toBe(2);
    }, 240_000);
  it("dokótovat doplní popis slepých děr do pohledu z druhé strany", async () => {
    const x = await sheet([...HEAD("Skříň"), "kvádr 60 160 100", "díra 52 hloubka 15 dno ploché v 0 110 30 směr 1 0 0", "díra 52 hloubka 15 dno ploché v 60 110 30 směr -1 0 0", STAMP,
      "výkres A3 měřítko 1:2 pohledy přední,horní,levý,pravý", "výkres dokótovat", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    expect(x.calls.filter((t) => /Ø52 ↧15/.test(t)).length).toBe(2);
  }, 240_000);
  it("drobný okótovaný díl s poznámkou a poznámka v razítku před kótováním nejsou nosič textu", async () => {
    clean(await sheet([...HEAD("Kulička"), "koule 6", 'výkres razítko číslo="T-1" kreslil="AI" poznámka="Kalit 60 HRC"', "výkres auto", 'výkres poznámka "Odmastit"', "výkres export pdf"]));
    clean(await sheet([...HEAD("Deska"), "skica XY: obdélník 60 40; kružnice 8 v 5 5", "vysunout 12", 'výkres razítko číslo="T-1" kreslil="AI" poznámka="Odmastit"', "výkres auto", "výkres export pdf"]));
  }, 240_000);
  const len = (a: Extract<DrawingAnnotation, { type: "dim" }>) => ("b" in a && "a" in a ? Math.round(Math.abs(a.a[a.kind === "horizontal" ? 0 : 1] - a.b[a.kind === "horizontal" ? 0 : 1]) * 1000) / 1000 : 0);
  const PLATE = [...HEAD("Hák"), "kvádr 8 44 192", "válec 12.5 8 v 0 42 174.15 osa X odebrat", "válec 9 8 v 0 22.1 189 osa X odebrat", STAMP, "výkres A2 měřítko 1:1 pohledy přední,horní,pravý"];
  it("střed oříznutého oblouku určí i kóta v jiném pohledu – dokótovat nepřidá náhradní kóty konců oblouku", async () => {
    const x = await sheet([...PLATE, "výkres kóta svisle pohled horní 0 0 0 42", "výkres kóta svisle pohled horní 8 0 8 22.1", "výkres kóta svisle pohled přední 8 0 8 189", "výkres dokótovat", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    expect(dims(x.anns).map(len).filter((v) => v > 0).sort((a, b) => a - b)).toEqual([8, 22.1, 42, 44, 174.15, 189, 192]);
  }, 240_000);
  it("polohy středů oblouků patří do pohledu, kde jsou oblouky vidět", async () => {
    const x = await sheet([...PLATE, "výkres dokótovat", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    for (const v of [22.1, 42, 174.15, 189]) expect(dims(x.anns).filter((a) => len(a) === v).map((a) => a.view)).toEqual(["right"]);
  }, 240_000);
  it("řada výřezů 1–4 mm od kraje: každý střed má svou kótu, žádná se nepřichytí na hranu", async () => {
    const cut = Array.from({ length: 8 }, (_, i) => [`válec ${10 + i} 8 v 0 ${58.5 - i * 0.4} ${20 + i * 25} osa X odebrat`, `válec ${10 + i} 8 v 0 ${1.5 + i * 0.35} ${22 + i * 24} osa X odebrat`]).flat();
    const x = await sheet([...HEAD("Lišta"), "kvádr 8 60 220", ...cut, STAMP, "výkres A2 měřítko 1:1 pohledy přední,horní,pravý", "výkres dokótovat", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    const l = dims(x.anns).map(len);
    expect(l).toEqual(expect.arrayContaining([1.5, 58.5]));
    expect(l.filter((v) => v === 60).length).toBe(1);
  }, 240_000);
  const ANGLE = [...HEAD("Konzola"), "kvádr 60 40 8", "kvádr 8 40 50 v 0 0 8", "díra 9 skrz v 40 10 v 40 30", STAMP];
  const aux = (a: DrawingAnnotation[]) => dims(a).filter((d) => /^\(/.test(d.prefix ?? "") && /\)$/.test(d.suffix ?? "")).map(len);
  it("řetězec 8 + 50 + 58 zapsaný agentem otevře dokótovat závorkou", async () => {
    const x = await sheet([...ANGLE, "výkres A3 měřítko 1:1 pohledy přední,horní,levý", "výkres kóta svisle pohled přední 0 0 0 58", "výkres kóta svisle pohled přední 8 8 8 58", "výkres kóta svisle pohled přední 60 0 60 8", "výkres dokótovat", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    expect(aux(x.anns)).toContain(58);
    // plné hodnoty zůstanou dvě: 8 a 50
    expect(dims(x.anns).filter((d) => d.kind === "vertical" && d.view === "front" && !/^\(/.test(d.prefix ?? "")).map(len).sort()).toEqual([50, 8]);
  }, 240_000);
  it("závorka vygenerované kóty přežije změnu měřítka a pohledů", async () => {
    const x = await sheet([...ANGLE, "výkres A3 měřítko 1:1 pohledy přední,horní,levý", "výkres kóta svisle pohled přední 8 8 8 58", "výkres kóta svisle pohled přední 60 0 60 8", "výkres dokótovat", "výkres A2 měřítko 2:1 pohledy přední,horní,levý", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    expect(aux(x.anns)).toContain(58);
    expect(dims(x.anns).find((d) => len(d) === 58)?.auto).toBeTruthy();
  }, 240_000);
  it("uspořádat otevře uzavřený řetězec i na listu sestavy", async () => {
    const x = await run([...HEAD("Deska"), "kvádr 60 42 8", ...HEAD("Sloupek"), "kvádr 10 42 50", 'nová sestava "Rám"', 'vložit "Deska" ukotvit', 'vložit "Sloupek" v 0 0 8', STAMP, "výkres auto",
      "výkres kóta svisle pohled přední 0 0 0 8", "výkres kóta svisle pohled přední 0 8 0 58", "výkres kóta svisle pohled přední 0 0 0 58", "výkres uspořádat", "výkres stav"]);
    expect(aux((x.doc as unknown as { drawings: DrawingDoc[] }).drawings[0].annotations as DrawingAnnotation[])).toEqual([58]);
  }, 240_000);
  it("díra zadaná bodem nad dílem má na výkresu hloubku od povrchu, ne od bodu ve vzduchu", async () => {
    const top = await sheet([...HEAD("Kostka"), "kvádr 40 30 20", "díra 8 hloubka 20 v 20 15 32 směr 0 0 -1", ...AUTO]);
    clean(top);
    expect(top.calls).toEqual(["Ø8 ↧8"]);
    const side = await sheet([...HEAD("Čep s vrtem"), "válec 30 24 osa X", "díra 8 hloubka 20 v 12 0 -27 směr 0 0 1", ...AUTO]);
    clean(side);
    expect(side.calls).toEqual(["Ø8 ↧8"]);
  }, 240_000);
  it("šikmý závit má v pomocném pohledu popis závitu, ne průměr vrtáku", async () => {
    const x = await sheet([...HEAD("Blok se šikmými závity"), "kvádr 120 80 60", "díra závit M14x1.25 hloubka 19 v 20 20 60 směr 0.5 0 -0.8660254", "díra závit M14x1.25 hloubka 19 v 20 60 60 směr 0.5 0 -0.8660254", ...AUTO]);
    clean(x);
    expect(x.calls.filter((t) => /M14/.test(t))).toEqual(["2× M14×1,25-6H ↧19"]);
    expect(x.calls.join()).not.toMatch(/12,8/);
  }, 240_000);
  const ring = (d: number, l: number, y: number) => Array.from({ length: 12 }, (_, i) => `válec ${d} ${l} v ${(14.25 * Math.cos((i * Math.PI) / 6)).toFixed(4)} ${y} ${(14.25 * Math.sin((i * Math.PI) / 6)).toFixed(4)} osa Y odebrat`);
  it("okna klece: roztečná kružnice s počtem v příčném řezu místo 24 souřadnic", async () => {
    const x = await sheet([...HEAD("Klec"), "trubka 32 25 14 osa Y", ...ring(5, 10, 2), ...AUTO]);
    clean(x);
    expect(x.calls).toContain("Ø28,5");
    expect(x.calls).toContain("12× rovnoměrně");
    expect(x.anns.find((a) => a.type === "callout" && a.lines[0] === "Ø28,5")?.view).toMatch(/^cut:/);
    expect(dims(x.anns).filter((a) => a.kind === "radius").map((a) => a.prefix?.trim())).toEqual(["12×"]);
  }, 300_000);
  it("úklid a rady: smazat neexistující přerušení není chyba, chybějící pohled má příkaz, kolize mají id listu", async () => {
    const x = await run([...HEAD("Deska"), "kvádr 60 40 10", "díra 8 skrz v 20 20", STAMP, "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres přerušení smazat vše", "výkres kóta vodorovně pohled spodní 0 0 60 0"]);
    expect(JSON.stringify(x.errors)).not.toMatch(/přerušení/);
    expect(JSON.stringify(x.errors)).toMatch(/výkres pohledy přední,horní,spodní/);
  }, 240_000);
  it("dvě řady radiálních závitů zevnitř věnce mají každá svůj popis a nejsou duplicita", async () => {
    const x = await sheet([...HEAD("Věnec"), "trubka 200 160 120 osa X", "díra závit M8 hloubka 12 v 30 0 80 osa Z obráceně", "pole kruhové 9 osa X", "díra závit M8 hloubka 12 v 90 0 80 osa Z obráceně", "pole kruhové 9 osa X", ...AUTO]);
    clean(x);
    expect(x.calls.filter((t) => /^9× M8/.test(t)).length).toBe(2);
  }, 300_000);
  it("závity v obou čelech dvou nábojů: protější pohled s popisem všech děr svého čela", async () => {
    const face = (y: number) => [`díra závit M10 hloubka 20 v 60 ${y} 38 osa X`, `pole kruhové 6 osa X v 0 ${y} 0`, `díra závit M10 hloubka 20 v -60 ${y} 38 osa X obráceně`, `pole kruhové 6 osa X v 0 ${y} 0`];
    const x = await sheet([...HEAD("Táhlo"), "válec 70 500 v 0 -250 0 osa Y", "válec 100 120 v -60 250 0 osa X přidat", "válec 100 120 v -60 -250 0 osa X přidat", "válec 50 140 v -70 250 0 osa X odebrat", "válec 50 140 v -70 -250 0 osa X odebrat", ...face(250), ...face(-250), ...AUTO]);
    clean(x);
    expect(x.calls.filter((t) => /^12× M10/.test(t)).length).toBe(2);
  }, 300_000);
});
