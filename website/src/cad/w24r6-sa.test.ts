/**
 * Vlna 24, kolo 6, stopa sa – sestava a vazby: přesné auditní vstupy (testdata/qa4/vstupy, skutečné jádro, textový skript jako CLI).
 *  * VER4-s-VAZ-universal / VER4-s-VER-VAZ-universal / VER4-s-REG-3-1 / REG4-1-1 / RPL-VAZ-universal – M_05 L8–14: uložený Kardan
 *    s fází [0, 0] a natočením čepu [26,03; −66,63; 30]. Fáze [0, 0] je zachycená v poloze [30; 0; 0] (výchozí stav auditu),
 *    starší řešič z ní čep srovnal na [26,03; −66,63; 180] a vstup pak byl při ukotveném výstupu pootočen o 150° (Z 180 → 30).
 *    Vidlice má periodu 180°: Z 0 i Z 180 vazbu splňují, Z 30 ne – ⚠ je pravdivé a nově jmenuje vazbu a odchylku v uložené poloze;
 *  * RPL-VAZ-slot – M_04 L22–28: uložená Drážka F9+F9 (tatáž plocha) – výpis i stav uvedou důvod a běh vydá ⚠;
 *  * REG4-1-2 / RPL-PAIR-02 – druhé soukolí se stejnojmennými díly: první sestava zůstane vázaná na SVŮJ pastorek (bez falešného
 *    ⚠ asm.stale-copy, `sestava obnovit` nepřevezme cizí díl), skutečná změna prvního pastorku ⚠ dál vydá;
 *  * RPL-TG2-SOUKOLI-PRUVODCE – `soukolí čelní … b 10 x1 0,3`: zadané posunutí se nezahodí (ℹ auto vypnuto), b₁ 11 vysvětleno;
 *  * RPL-SPRING-01 – `pružina tlačná … materiál 1.4310` v prázdném dílu: materiál dílu i razítko EN 10270-3-1.4310 (nerez);
 *  * RPL-N-BOM-STRUKT – `kusovník strukturovaně csv`: díly podsestavy s úrovní a nadřazenou pozicí, součet hmotností bez dvojího počtu;
 *  * RPL-28_ram – `rám formy 150 120 …`: závit M12 opěrné desky v plném materiálu, šroub bez místa se nevloží (ℹ s radou);
 *  * REG4-3-2 / VER4-b-AS-526 – `pohyb graf vůle`: zjemněné minimum mezi kroky je bod grafu (text i panel), ne jen hodnoty kroků;
 *  * RPL-POH-media – `pohyb export png | webm` v CLI: ℹ motion.export se souborem, velikostí, počtem snímků a SHA-256 (jako aplikace);
 *  * REG4-3-6 – `ukázka příruba` dvakrát: druhá záložka „Příruba DN50 (2)“ (text i menu Ukázky), opakovaný běh obě převezme.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { apply3, rotMatrix } from "./assembly";
import { staleCopies } from "./asm-refresh";
import { clearancePoints } from "./motion-clearance";
import { planPair } from "@/components/cad/gears/wizard-state";
import { pairDefaults, solvePair } from "./gears";
import { parseAgentText } from "./agent";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatFull } from "./engine/protocol";
import { runScript } from "./engine/run";
import { uniqueTabTitle } from "./engine/runs";
import { emptyDoc, type CadDoc, type Feature, type Vec3 } from "./types";
import { springDocMaterial } from "./springs";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../public/fonts");
const VSTUPY = path.resolve(__dirname, "../../testdata/qa4/vstupy");
/** řádky `from`–`to` (1-based, včetně) auditního vstupu */
const lines = (file: string, from: number, to: number) => fs.readFileSync(path.join(VSTUPY, file), "utf8").split("\n").slice(from - 1, to);
const axis = (rot: Vec3) => apply3(rotMatrix(rot), [0, 0, 1]);

describe("vlna 24, kolo 6 (sa): sestava – přesné auditní vstupy, skutečné jádro", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("./kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const run = async (script: string[]) => {
    const ws = new MemoryWorkspace();
    const out = formatFull(await runScript(ws, script.join("\n"), host()));
    return { out, ws };
  };

  it("RPL-VAZ-universal / REG4-1-1: M_05 L8–14 – ⚠ jmenuje Kardan a odchylku v uložené poloze; tentýž model ve stavu, který vazbu splňuje, je bez ⚠", async () => {
    const src = lines("M_05.txt", 8, 14);
    const r = await run(src);
    // R: polohy v dokumentu Kardanu neodpovídají – hláška jmenuje vazbu a odchylku (dřív jen „přepočet by posunul …“)
    expect(r.out).toMatch(/⚠ L2,L3 ×2 asm\.unsolved "R_vazba_universal": polohy v dokumentu vazbám neodpovídají – .* · v uložených polohách nesplněno: „Kardan QA106 CEP → QA106 ZAKLADNA“ odchylka 11,447°/);
    // T: nová vazba v téže poloze zachytí fázi v ní (nula = poloha při vytvoření) – beze změny, bez ⚠
    expect(r.out).toMatch(/✓ L5 vazba Kardan „QA106 CEP“ F1 → „QA106 ZAKLADNA“ F9: ok · poloha beze změny/);
    expect(r.out).not.toMatch(/"T_vazba_universal": polohy v dokumentu/);

    // Doklad, že ⚠ u R je pravdivé (ne falešné): R se od stavu, který vazbu splňuje, liší jen pootočením vstupu kolem vlastní osy
    const R = JSON.parse(src[0]) as CadDoc;
    const pin = R.components!.find((c) => c.name === "QA106 CEP")!;
    expect(R.mates!.find((m) => m.type === "universal")!.phase).toEqual([0, 0]);
    const at = (z: number, name: string): string => JSON.stringify({ ...R, name, components: R.components!.map((c) => (c === pin ? { ...c, placement: { ...c.placement, rotation: [pin.placement.rotation[0], pin.placement.rotation[1], z] } } : c)) });
    // osa čepu je při Z 30 / 0 / 180 táž (R = Rx·Ry·Rz, Z se otáčí kolem vlastní osy) – mění se jen natočení vidlice vstupu
    for (const z of [0, 180]) {
      const a = axis([pin.placement.rotation[0], pin.placement.rotation[1], z]);
      const b = axis(pin.placement.rotation);
      expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeGreaterThan(1 - 1e-12);
    }
    const ok = await run([at(180, "Z180"), "sestava vazby", at(0, "Z0"), "sestava vazby", at(30, "Z30"), "sestava vazby"]);
    expect(ok.out).not.toMatch(/"Z180": polohy v dokumentu/); // stav po vytvoření vazby starším řešičem (QA3 …KARDAN_OSY30)
    expect(ok.out).not.toMatch(/"Z0": polohy v dokumentu/); // o 180° dál – vidlice je souměrná, vazba splněna
    expect(ok.out).toMatch(/"Z30": polohy v dokumentu vazbám neodpovídají – .*odchylka 11,447°/); // vstup pootočen o 30° proti výstupu

    // fáze [0, 0] = zachycená při vytvoření vazby v poloze [30; 0; 0] (QA3 …VYCHOZI_OSA30) – myš i text ji zachytí stejně
    const T = JSON.parse(src[3]) as CadDoc;
    const start = JSON.stringify({ ...T, name: "Vychozi", components: T.components!.map((c) => (c.name === "QA106 CEP" ? { ...c, placement: { position: [50, 40, 0], rotation: [30, 0, 0] } } : c)) });
    const c = await run([start, 'sestava vazba kardan "QA106 CEP" F1 "QA106 ZAKLADNA" F9']);
    expect(c.out).toMatch(/✓ L2 vazba Kardan „QA106 CEP“ F1 → „QA106 ZAKLADNA“ F9: ok · poloha beze změny/);
    expect(c.ws.present().mates!.find((m) => m.type === "universal")!.phase).toEqual([0, 0]);
  }, 300_000);

  it("RPL-VAZ-slot: M_04 L22–28 – uložená Drážka F9+F9 ve výpisu s důvodem (tatáž plocha) a ⚠; text vazbu dál odmítne", async () => {
    const r = await run(lines("M_04.txt", 22, 28));
    expect(r.out).toMatch(/⚠ L2,L3 ×2 mate\.in-conflict "R_vazba_slot": vazba 2 Drážka „QA106 CEP“ F1 → „QA106 ZAKLADNA“ F9\+F9 · poloha 0 mm v konfliktu: vazba Drážka: oba konce drážky jsou tatáž plocha/);
    expect(r.out).toMatch(/✗ L5 op\.failed "T_vazba_slot": příkaz selhal: vazba Drážka: oba konce drážky jsou tatáž plocha/);
    expect(r.out).toMatch(/^MNCAD\/1 FAIL .* warn=2/m);
    // platná drážka (různé konce F9 + F7) dál bez ⚠ – pravidlo chytá jen skutečný konflikt
    const R = JSON.parse(lines("M_04.txt", 22, 22)[0]) as CadDoc;
    const good = { ...R, name: "Dobra", mates: R.mates!.map((m) => (m.type === "slot" ? { ...m, c: { ...m.c!, face: 6 } } : m)) };
    const g = await run([JSON.stringify(good), "sestava vazby"]);
    expect(g.out).not.toMatch(/v konfliktu/);
    expect(g.out).toMatch(/Vazby sestavy „Dobra“: 2 \(2 ok\)/);
  }, 300_000);
  it("REG4-1-2 / RPL-PAIR-02: druhé soukolí se stejnými názvy – první sestava bez falešného ⚠, obnova nepřevezme cizí pastorek", async () => {
    // přesný repro kontrolora (s/f_pair02b): přímé + šikmé soukolí m2 z20/z40 v jednom běhu
    const r = await run(["soukolí čelní m 2 z1 20 z2 40", "soukolí šikmé m 2 z1 20 z2 40 beta 25", "záložka 3", 'sestava obnovit "Pastorek m2 z20"', "stav"]);
    expect(r.out).not.toMatch(/asm\.stale-copy/); // dřív ⚠ L2 „díl … je v sestavě vložený na řádku 1 jako kopie“
    expect(r.out).toMatch(/✓ L4 komponenta „Pastorek m2 z20“ už odpovídá dílu v záložce/);
    expect(r.out).toMatch(/= L5 status "Soukolí m2 z20\/z40" asm comp=2 parts=2 mates=1\/1 V\.sum=117\.69cm3/); // dřív 123,45 = šikmý pastorek + přímé kolo
    const asm1 = r.ws.docOf(r.ws.tabs()[2].id)!;
    expect(staleCopies(asm1, (n, w) => r.ws.findPart(n, w))).toEqual([]);
    // skutečná změna PRVNÍHO pastorku po druhém soukolí: ⚠ dál vydá (otisk kopie = díl před změnou)
    const e = await run(["soukolí čelní m 2 z1 20 z2 40", "soukolí šikmé m 2 z1 20 z2 40 beta 25", "záložka 1", "kvádr 5 5 5"]);
    expect(e.out).toMatch(/⚠ L4 asm\.stale-copy "Pastorek m2 z20": díl „Pastorek m2 z20“ je v sestavě „Soukolí m2 z20\/z40“ jako kopie/);
    // jediný díl téhož názvu – chování beze změny (vložený na řádku …)
    const one = await run(["soukolí čelní m 2 z1 20 z2 40", "záložka 1", "kvádr 5 5 5"]);
    expect(one.out).toMatch(/⚠ L3 asm\.stale-copy "Pastorek m2 z20": díl „Pastorek m2 z20“ je v sestavě vložený na řádku 1 jako kopie/);
  }, 300_000);

  it("REG4-1-2: průvodce v GUI (dva běhy, volba nový) – stav kopií první sestavy čistý, panel nehlásí zastaralý díl", async () => {
    const ws = new MemoryWorkspace();
    const p1 = planPair("spur", { ...pairDefaults("spur"), m: 2, z1: 20, z2: 40 } as never);
    const p2 = planPair("helical", { ...pairDefaults("helical"), m: 2, z1: 20, z2: 40, beta: 25 } as never);
    const a = formatFull(await runScript(ws, p1.script.join("\n"), host()));
    const b = formatFull(await runScript(ws, p2.script.join("\n"), host()));
    expect(a + b).not.toMatch(/asm\.stale-copy/);
    const asms = ws.tabs().filter((t) => t.kind === "assembly");
    expect(asms).toHaveLength(2);
    for (const t of asms) expect(staleCopies(ws.docOf(t.id)!, (n, w) => ws.findPart(n, w))).toEqual([]);
  }, 300_000);
  it("RPL-TG2-SOUKOLI-PRUVODCE: x1 zadané bez „auto“ platí (dřív tiše x₁ 0), auto ano = ⚠, b₁ = b + 0,5·m vysvětleno", () => {
    const info = (line: string) => parseAgentText(line).ops.filter((o) => o.k === "info").flatMap((o) => (o as { lines: string[] }).lines).join("\n");
    // přesný repro kontrolora (s/f_souk)
    const a = info("soukolí čelní m 2 z1 21 z2 60 b 10 x1 0,3");
    expect(a).toMatch(/Σx 0,3000 · x₁ 0,3000 · x₂ 0,0000/);
    expect(a).toMatch(/1: Pastorek m2 z21 – čelní m2 z21 x0,3 b11/);
    expect(a).toMatch(/ℹ Zadané posunutí x₁ 0,3 – automatické rozdělení Σx je vypnuté \(jako „auto ne“\)/);
    expect(a).toMatch(/ℹ Šířka pastorku b₁ 11 mm = b \+ 0,5·m .*stejně široký: b1 10\./);
    expect(info("soukolí čelní m 2 z1 21 z2 60 b 10 x1 0.3")).toMatch(/x₁ 0,3000/); // desetinná tečka (f_souk2)
    // x2 samotné, b1 zadané → bez ℹ o šířce
    const b = info("soukolí čelní m 2 z1 21 z2 60 b 10 b1 10 x2 0,2");
    expect(b).toMatch(/x₁ 0,0000 · x₂ 0,2000/);
    expect(b).not.toMatch(/Šířka pastorku/);
    // výslovné auto ano: automatické rozdělení platí, ale zadané posunutí se nezahodí tiše
    const c = info("soukolí čelní m 2 z1 21 z2 60 b 10 x1 0,3 auto ano");
    expect(c).toMatch(/x₁ 0,0000/);
    expect(c).toMatch(/⚠ Zadané posunutí x₁ 0,3 se při „auto ano“ přepíše automatickým rozdělením Σx/);
    // bez zadaného posunutí beze změny (žádná ℹ / ⚠ navíc), auto ne + b1 (f_souk3) dál x₁ 0,3 b 10
    expect(info("soukolí čelní m 2 z1 21 z2 60")).not.toMatch(/Zadané posunutí|Šířka pastorku/);
    expect(info("soukolí čelní m 2 z1 21 z2 60 b 10 b1 10 x1 0,3 auto ne")).toMatch(/x0,3 b10/);
    // průvodce (GUI) – stejné jádro solvePair: vyplněné x₁ bez zaškrtnutí auto platí
    const g = solvePair({ kind: "spur", values: { m: 2, z1: 21, z2: 60, b: 10, x1: 0.3 } });
    expect(g.wheels[0].data.x).toBe(0.3);
    const d = solvePair({ kind: "spur", values: pairDefaults("spur") });
    expect(d.issues.filter((x) => x.code === "x-explicit" || x.code === "x-overridden" || x.code === "b1-auto")).toEqual([]);
  });
  it("RPL-SPRING-01: pružina s materiálem 1.4310 v prázdném dílu – materiál dílu a razítko nerez (text = průvodce)", async () => {
    const W = ["nový díl P_SH", "pružina tlačná d 2 De 20 L0 50 n 8", "stav", "nový díl P_nerez", "pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310", "stav", "výkres A4", "výkres stav"];
    const r = await run(W);
    expect(r.out).toMatch(/✓ L5 materiál „EN 10270-3-1\.4310“ = označení do razítka, třída „Nerez“/);
    expect(r.out).toMatch(/Dokument: „P_nerez“ · díl · materiál EN 10270-3-1\.4310 \(hustota podle: Nerez\)/); // dřív „materiál Ocel (7.85 g/cm³)“
    expect(r.out).toMatch(/Razítko: název P_nerez .* materiál EN 10270-3-1\.4310/);
    expect(r.out).toMatch(/Dokument: „P_SH“ · díl · materiál EN 10270-1-SH \(hustota podle: Ocel\)/); // výchozí drát SH jako průvodce
    const nerez = r.ws.listDocs().find((x) => x.title === "P_nerez")!.doc;
    expect([nerez.material, nerez.materialName]).toEqual(["nerez", "EN 10270-3-1.4310"]);
    // díl s prvky si materiál ponechá (pravidlo průvodce: jen prázdný díl se „stane pružinou“)
    const keep = await run(["nový díl Drzak", "kvádr 40 40 10", "pružina tlačná d 2 De 20 L0 50 n 8 materiál 1.4310 v 20 20 10 přidat"]);
    // vlna 24, kolo 10 (VER6-PRUZINA-MATERIAL): nesoulad nerezové pružiny a ocelového dílu = ⚠ s návrhem (řádek už není zelený)
    expect(keep.out).toMatch(/⚠ L3 spring\.material-mismatch "Drzak": pružina „Tlačná pružina 1“ je z materiálu nerez 1\.4310/);
    expect(keep.out).toMatch(/ℹ L3 feature\.built .*Tlačná pružina 1/);
    expect(keep.out).not.toMatch(/materiál „EN 10270-3-1\.4310“ = označení/);
    expect(keep.ws.present().materialName ?? "").toBe("");
    // stejné jádro jako průvodce (springs/create.ts)
    const f = { id: "f1", name: "P", type: "ext", ext: "spring.compression", data: { material: "1.4310" } } as unknown as Feature;
    expect(springDocMaterial({ ...emptyDoc("X"), features: [] }, f)).toEqual({ material: "nerez", materialName: "EN 10270-3-1.4310" });
  }, 300_000);
  it("RPL-N-BOM-STRUKT: strukturovaný kusovník – díly podsestavy s úrovní a nadřazenou pozicí, součet CSV = Σ (ne dvojnásobek)", async () => {
    // přesný repro kontrolora (s/f_vy59)
    const r = await run(['nový díl VA', 'kvádr 40 30 10', 'nový díl VB', 'válec 10 30', 'nová sestava SA', 'vložit "VA" ukotvit jako "Zakl"', 'vložit "VB" v 0 0 10 jako "Cep"', 'sestava podsestava "Zakl" "Cep" jako "Pod1"', 'kusovník strukturovaně', 'kusovník strukturovaně csv']);
    expect(r.out).toMatch(/Kusovník „SA“ \(strukturovaný\): položek 3, kusů 1, hmotnost Σ 0,113 kg/);
    expect(r.out).toMatch(/2 \| └ VA \|/);
    expect(r.out).toMatch(/3 \| └ VB \|/);
    const csv = r.out.split("\n").map((l) => l.trim()).filter((l) => /^(Pozice|\d+);/.test(l));
    const head = csv[0].split(";");
    expect(head.slice(0, 4)).toEqual(["Pozice", "Úroveň", "Nadřazená pozice", "Název"]);
    expect(csv.slice(1).map((l) => l.split(";").slice(0, 4).join(";"))).toEqual(["1;0;;Pod1", "2;1;1;VA", "3;1;1;VB"]);
    const tot = head.indexOf("Hmotnost celkem [kg]");
    const sum = csv.slice(1).reduce((a, l) => a + (Number(l.split(";")[tot].replace(",", ".")) || 0), 0);
    expect(sum).toBeCloseTo(0.113, 3); // dřív 0,225 (podsestava + její díly)
    // plochý kusovník beze změny (bez sloupců stromu)
    const flat = await run(['nový díl VA', 'kvádr 40 30 10', 'nová sestava SB', 'vložit "VA" ukotvit', 'kusovník csv']);
    expect(flat.out).toMatch(/Pozice;Název;Číslo výkresu \/ norma/);
  }, 300_000);

  it("RPL-28_ram: rám formy 150×120 – závit M12 v plné opěrné desce (dřív v díře vodicího sloupku, ⚠ nástroj se nepřekrývá), nevejde-li se, šroub se nevloží", async () => {
    // přesný vstup auditora 28_ram.txt (všechny řádky)
    const r = await run(lines("28_ram.txt", 1, 4).filter((l) => l.trim()));
    expect(r.out).not.toMatch(/feature\.warning/);
    expect(r.out).not.toMatch(/nepřekrývá/);
    expect(r.out).toMatch(/ℹ Šroubů M12 jen 2 ze 4 \(Y -45\) – další se vedle vodicích sloupků Ø24 na délku 120 mm nevejde; všechny 4 umožní sloupky 22 nebo delší rám\./);
    // šroub sedí v závitu opěrné desky (jádro kontroly sestavy), ne v díře sloupku
    expect(r.out).toMatch(/clash\.thread "Rám formy 150×120": 2× šroub v závitu „Opěrná deska“ × „Šroub M12×\d+“/);
    // geometrie: každý závit M12 opěrné desky má stěnu ≥ 2 mm k díře vodicího sloupku
    const asm = r.ws.present();
    const src = asm.components!.find((c) => c.name === "Opěrná deska")!.source;
    if (src.kind !== "part") throw new Error("opěrná deska není díl");
    const holes = src.doc.features.filter((f) => f.type === "hole") as unknown as { name: string; position: Vec3; diameter: number }[];
    const taps = holes.filter((h) => h.name === "Závit M12");
    const guideHoles = holes.filter((h) => h.diameter === 24 + 8.2);
    expect(taps).toHaveLength(2);
    for (const t of taps) for (const g of guideHoles) expect(Math.hypot(t.position[0] - g.position[0], t.position[1] - g.position[1]) - g.diameter / 2 - t.diameter / 2).toBeGreaterThanOrEqual(2 - 1e-6);
    // stavba desky jádrem (jako export STEP v CLI --full): žádný prvek s ⚠ (dřív „Závit M12: … nástroj se s tělesem nepřekrývá“)
    const built = (await kernel.build(src.doc)) as { status?: { id: string; warning?: string; error?: string }[] };
    expect((built.status ?? []).filter((x) => x.warning || x.error)).toEqual([]);
    // průvodcový rozměr 196×196 (dřív šrouby ±49 v díře sloupku): posunuty, všechny 4, bez ⚠
    const g = await run(["rám formy 196 196"]);
    expect(g.out).not.toMatch(/feature\.warning/);
    expect(g.out).toMatch(/ℹ Šrouby M12 posunuty v ose rozpěrek na Y -37; 37 – ve čtvrtinách délky by padly do díry vodicího sloupku Ø24\./);
    // výchozí rám beze změny polohy šroubů (žádná poznámka)
    const d = await run(["rám formy"]);
    expect(d.out).not.toMatch(/Šroub(y|ů) M12/);
  }, 300_000);

  it("RPL-POH-media: 90_media (pokračování 84_otisk) – pohyb export png / webm v CLI uvede v textu soubor, velikost, počet snímků a SHA-256", async () => {
    const files = memoryFileSink();
    const ws = new MemoryWorkspace();
    const src = [...lines("84_otisk.txt", 1, 5), ...lines("90_media.txt", 1, 3)].filter((l) => l.trim());
    const out = formatFull(await runScript(ws, src.join("\n"), { ...host(), files }));
    const zip = [...files.files.values()].find((f) => f.file.format === "zip")!;
    const apng = [...files.files.values()].find((f) => f.file.name.endsWith("-pohyb-video.png"))!;
    expect(zip && apng).toBeTruthy();
    const sha = async (d: Uint8Array) => (await import("node:crypto")).createHash("sha256").update(d).digest("hex");
    // dřív jen řádek F (název, B) a věta, že SHA-256 uvede jen aplikace
    const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    expect(out).toMatch(new RegExp(`ℹ L7 motion\\.export "TX4_84_otisk": export snímků / videa: soubor ${esc(zip.file.name)} \\(${zip.data.length} B, 2 snímků, SHA-256 ${await sha(zip.data)}\\)`));
    expect(out).toMatch(new RegExp(`ℹ L8 motion\\.export "TX4_84_otisk": export snímků / videa: soubor ${esc(apng.file.name)} \\(${apng.data.length} B, 2 snímků, SHA-256 ${await sha(apng.data)}\\)`));
    // kolo 19 (vstup, N19-11): ověřená náhrada APNG s měnícím se obrazem = ℹ (⚠ jen u nehybných snímků)
    expect(out).toMatch(/ℹ L8 motion\.video-format .*obraz se mění/);
    expect(out).not.toMatch(/⚠ L8 motion\.video-format/);
  }, 300_000);

  it("REG4-3-6: ukázka příruba dvakrát – druhá záložka „Příruba DN50 (2)“, záložka \"…\" rozhodne; opakovaný běh obě převezme", async () => {
    // přesný repro kontrolora (tmp4-v3/s/s1-ukazka.txt ř. 1–3) + výběr záložky
    const ws = new MemoryWorkspace();
    const script = ["ukázka", "ukázka příruba", "ukázka příruba", 'záložka "Příruba DN50"', 'záložka "Příruba DN50 (2)"'].join("\n");
    const out = formatFull(await runScript(ws, script, host()));
    expect(out).toMatch(/✓ L2 ukázka „Příruba DN50“ – nová záložka \(6 prvků\)/);
    expect(out).toMatch(/✓ L3 ukázka „Příruba DN50 \(2\)“ – nová záložka \(6 prvků\)/);
    expect(out).toMatch(/ℹ L3 msg\.note .*záložka „Příruba DN50“ už je otevřená – ukázka má název „Příruba DN50 \(2\)“/);
    expect(out).not.toMatch(/je otevřená 2×/);
    expect(out).not.toMatch(/✗/);
    expect(ws.tabs().map((t) => t.title).filter((t) => t.startsWith("Příruba"))).toEqual(["Příruba DN50", "Příruba DN50 (2)"]);
    // druhý běh téhož skriptu (jako --resume / window.mncad.run podruhé): převezme obě záložky, žádná třetí
    const again = formatFull(await runScript(ws, script, host()));
    expect(again).toMatch(/✓ L2 ukázka „Příruba DN50“ – znovu použitá záložka z dřívějšího běhu/);
    expect(again).toMatch(/✓ L3 ukázka „Příruba DN50 \(2\)“ – znovu použitá záložka z dřívějšího běhu/);
    expect(ws.tabs().filter((t) => t.title.startsWith("Příruba"))).toHaveLength(2);
    // GUI menu Ukázky: stejné pravidlo (uniqueTabTitle)
    expect(uniqueTabTitle("Příruba DN50", ["Příruba DN50"])).toBe("Příruba DN50 (2)");
    expect(uniqueTabTitle("Příruba DN50", ["příruba dn50 ", "Příruba DN50 (2)"])).toBe("Příruba DN50 (3)");
    expect(uniqueTabTitle("Čep", ["Příruba DN50"])).toBe("Čep");
  }, 300_000);

  it("REG4-3-2 / VER4-b-AS-526: graf vůle obsahuje zjemněné minimum mezi kroky (0 mm v t = 0,5 s) – text i body grafu panelu", async () => {
    // přesný repro kontrolora (tmp4-v3/s/s4-motion.txt, ř. 1–13)
    const r = await run([
      'nový díl "Deska"', "kvádr 100 80 10", 'nový díl "Kolík"', "kvádr 20 20 40", 'nová sestava "Průjezd"', 'vložit "Deska" ukotvit', 'vložit "Kolík" v 40 30 50',
      'sestava vazba vzdálenost "Kolík" spodní "Deska" horní hodnota 40 název "POSUV"', "sestava vazby přepočítat", 'pohyb motor lineární vazba "POSUV" 40..-160 kroky 2 kolize',
      'pohyb vůle "Deska" "Kolík" min 1', "pohyb graf", "pohyb graf vůle", "pohyb přejít minimum",
    ]);
    expect(r.out).toMatch(/nejmenší 0 mm mezi kroky 0 a 1/);
    // dřív: „3 hodnot … min 10 (t = 1 s) … 40; 10; 110“ – v rozporu s minimem téhož běhu
    expect(r.out).toMatch(/Graf „Vůle“ \[mm\] – 4 hodnot, t 0–2 s:/);
    expect(r.out).toMatch(/„Deska“ × „Kolík“: min 0 \(t = 0,5 s\) · max 110 \(t = 2 s\) · začátek 40 · konec 110/);
    expect(r.out).toMatch(/\n {2}40; 0 \(t = 0,5 s, zjemněno mezi kroky 0 a 1\); 10; 110/);
    expect(r.out).toMatch(/minimum leží mezi kroky – v hodnotách kroků není; graf v panelu ho ukazuje jako bod navíc/);
    expect(r.out).toMatch(/Minimum vůle „Deska“ × „Kolík“: 0 mm mezi kroky 0 a 1 \(t = 0,5 s\)/);
    // body grafu panelu = tatáž funkce
    const pair = { a: "a", b: "b", min: { d: 0, exact: true, pos: 0.5, t: 0.5, motors: [-10], between: [0, 1] as [number, number] }, series: [40, 10, 110], pts: [], below: [], unproven: 0 };
    expect(clearancePoints(pair, [{ t: 0 }, { t: 1 }, { t: 2 }])).toEqual([{ pos: 0, t: 0, v: 40 }, { pos: 0.5, t: 0.5, v: 0, between: [0, 1] }, { pos: 1, t: 1, v: 10 }, { pos: 2, t: 2, v: 110 }]);
    // minimum v kroku (ne mezi kroky) nepřidá bod navíc
    expect(clearancePoints({ ...pair, min: { d: 10, exact: true, pos: 1, t: 1, motors: [-60] } }, [{ t: 0 }, { t: 1 }, { t: 2 }])).toHaveLength(3);
  }, 300_000);
});
