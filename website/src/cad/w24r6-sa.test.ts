/**
 * Vlna 24, kolo 6, stopa sa – sestava a vazby: přesné auditní vstupy (testdata/qa4/vstupy, skutečné jádro, textový skript jako CLI).
 *  * VER4-s-VAZ-universal / VER4-s-VER-VAZ-universal / VER4-s-REG-3-1 / REG4-1-1 / RPL-VAZ-universal – M_05 L8–14: uložený Kardan
 *    s fází [0, 0] a natočením čepu [26,03; −66,63; 30]. Fáze [0, 0] je zachycená v poloze [30; 0; 0] (výchozí stav auditu),
 *    starší řešič z ní čep srovnal na [26,03; −66,63; 180] a vstup pak byl při ukotveném výstupu pootočen o 150° (Z 180 → 30).
 *    Vidlice má periodu 180°: Z 0 i Z 180 vazbu splňují, Z 30 ne – ⚠ je pravdivé a nově jmenuje vazbu a odchylku v uložené poloze;
 *  * RPL-VAZ-slot – M_04 L22–28: uložená Drážka F9+F9 (tatáž plocha) – výpis i stav uvedou důvod a běh vydá ⚠;
 *  * REG4-1-2 / RPL-PAIR-02 – druhé soukolí se stejnojmennými díly: první sestava zůstane vázaná na SVŮJ pastorek (bez falešného
 *    ⚠ asm.stale-copy, `sestava obnovit` nepřevezme cizí díl), skutečná změna prvního pastorku ⚠ dál vydá.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { apply3, rotMatrix } from "./assembly";
import { staleCopies } from "./asm-refresh";
import { planPair } from "@/components/cad/gears/wizard-state";
import { pairDefaults } from "./gears";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatFull } from "./engine/protocol";
import { runScript } from "./engine/run";
import type { CadDoc, Vec3 } from "./types";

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
    expect(r.out).toMatch(/⚠ L2,L3 ×2 msg\.warn "R_vazba_universal": polohy v dokumentu vazbám neodpovídají – .* · v uložených polohách nesplněno: „Kardan QA106 CEP → QA106 ZAKLADNA“ odchylka 11,447°/);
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
    expect(r.out).toMatch(/⚠ L2,L3 ×2 msg\.warn "R_vazba_slot": vazba 2 Drážka „QA106 CEP“ F1 → „QA106 ZAKLADNA“ F9\+F9 · poloha 0 mm v konfliktu: vazba Drážka: oba konce drážky jsou tatáž plocha/);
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
});
