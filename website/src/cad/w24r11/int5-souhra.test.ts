/**
 * Vlna 24, integrace 5 (kola 7–11) – souhra zápisu STEP (xa × xb × xc) a pravidla materiálu pružiny (s10).
 *
 *  * VER6-PERO-STEP – hřídel s drážkou pro pero (rotovaný profil + drážka vysunutá odebráním): export STEP ✓ věrná kopie,
 *    soubor po znovuotevření přesně platný (kontrola přesně valid=1 vcheck=exact, 0 vadných ploch), týž objem.
 *    Celý řetěz zápisu (exactStepSurfaces → exactFilletTori → refinePcurves → reseamSpheres → conditionCusps).
 *  * Kvádr + pružina v jednom dílu (pružina tlačná z tabulky vedle kvádru): export STEP ✓ (přesné hrany broušených konců
 *    pružiny xb + práh zpřesnění p-křivek xa), po znovuotevření platný, týž objem. Výchozí materiál pružiny (ocel) v ocelovém
 *    dílu nedá ⚠ spring.material-mismatch (s10 nesmí dělat falešné ⚠); nerez 1.4310 v ocelovém dílu ⚠ dá (pravdivé).
 *  * s10 × výpis vazeb: vazba v konfliktu, kterou už ohlásil výpis `sestava vazby` (⚠ s týmž textem a důvodem), konec běhu ani
 *    `stav` podruhé nehlásí (⚠ mate.in-conflict jednou za vazbu a běh) – dřív korpus 66-motion-conflict tutéž ⚠ zdvojil.
 * Neutrální geometrie a názvy.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string, inputs: Record<string, Uint8Array> = {}) => {
  const ws = new MemoryWorkspace();
  const h = { ...host(), inputs: memoryFileSource(inputs) };
  const rep = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r: rep, ws, h, out: (h.files as MemoryFiles).files };
};

const volOf = (full: string) => Number(/check "[^"]*" part V=([\d.]+)cm3/.exec(full)?.[1] ?? NaN) * 1000;

/** export STEP ✓ věrná kopie → otevřít soubor → kontrola přesně valid=1 vcheck=exact → týž objem */
const roundTrip = async (text: string, vol: number) => {
  const a = await run(`${text}\nkontrola přesně\nexport step "dil"`);
  const fa = a.r.full ?? "";
  expect(fa, fa).toMatch(/valid=1 vcheck=exact/);
  expect(fa, fa).toMatch(/→ věrná kopie modelu/);
  expect(fa).not.toMatch(/out\.reload-invalid|out\.check-failed|geom\.exact-invalid/);
  expect(Math.abs(volOf(fa) - vol), fa).toBeLessThan(1);
  const file = [...a.out.values()].find((f) => /\.step$/i.test(f.file.name));
  expect(file, fa).toBeTruthy();
  const b = await run('otevřít "dil.step"\nkontrola přesně', { "dil.step": file!.data });
  const fb = b.r.full ?? "";
  expect(fb, fb).toMatch(/valid=1 vcheck=exact/);
  expect(fb).not.toMatch(/ bad=[1-9]|NEPLATN|geom\.exact-invalid/);
  expect(Math.abs(volOf(fb) - vol), fb).toBeLessThan(1);
  return fa;
};

const PERO = [
  'nový díl "Hřídel s drážkou"',
  "skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít",
  "rotovat osa X",
  "skica XY odsazení 15: drážka 30 8 v 58 0",
  "vysunout 4 odebrat obráceně",
].join("\n");

describe("int5 souhra xa × xb × xc: celý řetěz zápisu STEP", () => {
  it("VER6-PERO-STEP: hřídel s drážkou pro pero – STEP ✓ věrná kopie, po znovuotevření 0 vadných, týž objem", { timeout: 300_000 }, async () => {
    await roundTrip(PERO, 84_048);
  });

  it("kvádr + pružina tlačná v jednom dílu – STEP ✓, po znovuotevření platný, výchozí materiál bez ⚠", { timeout: 300_000 }, async () => {
    const fa = await roundTrip('nový díl "Kvádr s pružinou"\nkvádr 10 10 10\npružina tlačná d 2 De 20 L0 50 n 8', 2586); // přesný objem (jemná síť 1689, dřív jádro o 1 % víc – MO28-15)
    expect(fa).not.toMatch(/spring\.material-mismatch/);
    expect(fa).toMatch(/^MCAD\/1 OK [^\n]* warn=0 /m);
  });

  it("kvádr + pružina z nerezu v ocelovém dílu – pravdivé ⚠ spring.material-mismatch, STEP dál ✓", { timeout: 300_000 }, async () => {
    const fa = await roundTrip('nový díl "Kvádr s nerez pružinou"\nkvádr 10 10 10\npružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310', 2586); // přesný objem (jemná síť 1689, dřív jádro o 1 % víc – MO28-15)
    expect(fa).toMatch(/⚠ L3 spring\.material-mismatch/);
  });

  it("tažná pružina (bez L0, F0) v prázdném dílu převezme materiál – bez ⚠", { timeout: 300_000 }, async () => {
    const r = await run('nový díl "Tažná nerez"\npružina tažná d 1,5 De 15 n 10 F0 5 materiál 1.4310\nstav');
    const f = r.r.full ?? "";
    expect(f, f).toMatch(/^MCAD\/1 OK [^\n]* err=0 warn=0 /m);
  });
});

describe("int5 souhra s10 × výpis vazeb: vazba v konfliktu jednou za běh", () => {
  const RIG = [
    'nový díl "Rám"',
    "kvádr 100 100 10",
    'nový díl "Deska A"',
    "kvádr 100 100 10",
    'nový díl "Přidržovač"',
    "kvádr 60 60 8",
    'nová sestava "Mechanika"',
    'vložit "Rám" ukotvit',
    'vložit "Deska A" v 0 0 67.5',
    'vložit "Přidržovač" v 0 0 34.5',
    'sestava vazba vzdálenost "Deska A" spodní "Rám" horní hodnota 57.5 název "ZDVIH"',
    'sestava vazba vzdálenost "Přidržovač" spodní "Rám" horní hodnota 24.5 název "PEVNÁ"',
    'sestava vazba mez-vzdálenosti "Přidržovač" horní "Deska A" spodní min 5 max 25 název "Mez"',
    'sestava vazba "ZDVIH" hodnota=37.15',
    "sestava vazby",
  ];
  const conflictWarns = (r: Awaited<ReturnType<typeof run>>) => r.r.entries.filter((e) => e.level === "warn" && /ZDVIH „Deska A“ .* v konfliktu: /.test(e.text));
  it("po výpisu `sestava vazby` konec běhu ⚠ nezopakuje", { timeout: 300_000 }, async () => {
    const r = await run(RIG.join("\n"));
    expect(conflictWarns(r), r.r.full).toHaveLength(1);
    // Q26-11: ⚠ výpisu teď nese kód mate.in-conflict (dřív msg.warn) – jediný záznam je ten z řádku výpisu, konec běhu ho nezopakuje
    expect(r.r.entries.filter((e) => e.code === "mate.in-conflict").map((e) => e.line)).toEqual([RIG.length]);
  });
  it("`stav` za výpisem: týž konflikt jednou, řádek „Vazby:“ stavu důvod uvede", { timeout: 300_000 }, async () => {
    const r = await run([...RIG, "stav"].join("\n"));
    expect(conflictWarns(r), r.r.full).toHaveLength(1);
    expect(r.r.full).toMatch(/Vazby: 3 \(1 konflikt, 2 ok\)\n\s+⚠ vazba 1 ZDVIH „Deska A“ F5 → „Rám“ F6 · 37,15 mm v konfliktu: /);
  });
  it("`stav` bez výpisu vazeb: ⚠ mate.in-conflict s důvodem (s10 dál platí)", { timeout: 300_000 }, async () => {
    const r = await run([...RIG.slice(0, -1), "stav"].join("\n"));
    const w = r.r.entries.filter((e) => e.code === "mate.in-conflict");
    expect(w.map((e) => [e.line, e.level]), r.r.full).toEqual([[RIG.length, "warn"]]);
  });
});
