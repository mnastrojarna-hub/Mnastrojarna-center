/**
 * Vlna 26 (Q26-02): automatické kótování nesmí vyrobit překryv, který vlastní kontrola listu vzápětí ohlásí
 * (`drawing.overlap` po `výkres dokótovat` / `výkres kontrola úplnosti`). Malé syntetické díly – po automatickém kótování
 * musí být „Překryvy na listu: 0“.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const TAIL = ["výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"];

const CASES: [string, string[]][] = [
  // krátká kóta (osazení 1,5 mm, tloušťka 1 mm): číslo širší než mezera mezi vynášecími čarami (dřív „text kóty × vlastní vynášecí čára“)
  ["osazený čep s tenkými osazeními", ['nový díl "Cep"', "válec 13 3 v 0 0 0", "válec 18 10 v 0 0 3", "válec 29 1,5 v 0 0 13", "válec 11 5 v 0 0 14,5", "válec 4 2 v 0 0 19,5", "materiál S235", "výkres A4 měřítko 2:1 pohledy přední,horní,spodní"]],
  ["tenká podložka", ['nový díl "Podlozka"', "válec 98 1", "skica XY: kružnice 33 v 0 0", "vysunout 2 symetricky odebrat", "materiál S235", "výkres A4 pohledy přední,horní"]],
  ["deska se zkosením, dírami a vývrtem", ['nový díl "Deska"', "kvádr 85 75 25", "díra 2 skrz v 18,5 65,4", "díra 2 skrz v 4,2 52,9", "díra 8 hloubka 17,4 v 65,7 51,8", "skica XY: kružnice 5 v 54,4 29,9", "vysunout 12,4 symetricky odebrat", "skica XZ: čára 61,9 25 85 25 85 11,7 61,9 25", "vysunout 150 symetricky odebrat", "materiál S235", "výkres A4 měřítko 1:2 pohledy přední,horní,pravý"]],
  // popis díry přes hodnotu doplněného úhlu šikmé kapsy (úhel se přesune do vrcholového sektoru)
  ["deska se šikmou kapsou a dírami", ['nový díl "Kapsa"', "kvádr 116 56 22", "skica XZ: obdélník 8,05 2,13 roh 107,95 19,87", "vysunout 112 symetricky odebrat", "skica XY: obdélník 25 17 v 58 28", "vysunout 22 sklon 26,46 k -X odebrat", "skica XZ: čára 100,8 22 116 22 116 12,9 100,8 22", "vysunout 112 symetricky odebrat", "válec 4 2 v 58 28 22", "skica XY: kružnice 17 v 0 50,7", "vysunout 44 symetricky odebrat", "zaoblit 2 hrany svislé", "materiál S235", "výkres A4 pohledy přední,horní,pravý"]],
  ["deska s mělkou šikmou kapsou, vývrty a výkrojem", ['nový díl "Vykroj"', "kvádr 84 67 9", "díra 3,3 skrz v 53,1 58,7", "díra 10 hloubka 2,5 v 17,6 48,7", "skica XY odsazení 9: kružnice 5 v 13,2 53,1, kružnice 5 v 31,3 20,7, kružnice 5 v 50,3 32", "vysunout 6,8 symetricky odebrat", "skica XY: obdélník 18 16 v 42 33,5", "vysunout 9 sklon 14,07 k -X odebrat", "skica XY: kružnice 28 v 0 29,1", "vysunout 18 symetricky odebrat", "materiál S235", "výkres A3 měřítko 1:2 pohledy přední,horní,pravý"]],
  // úhel šikmé stěny s krátkým obloukem (text úhlu mezi rameny)
  ["deska se šikmou kapsou 29,25°", ['nový díl "Klin"', "kvádr 40 20 12", "skica XY: obdélník 12 8 v 20 10", "vysunout 12 sklon 29,25 k +X odebrat", "materiál S235", "výkres A4 měřítko 1:1 pohledy přední,horní,levý"]],
  ["hranol s dírami a zahloubením", ['nový díl "Hranol"', "kvádr 100 60 12", "díra 9 skrz v 20 15", "díra 9 skrz v 80 15", "díra 9 skrz v 20 45", "díra 9 skrz v 80 45", "díra 21 hloubka 8 dno ploché v 50 30", "materiál S235", "výkres A3 měřítko 1:1 pohledy přední,horní,pravý"]],
  ["osazený hřídel", ['nový díl "Hridel"', "válec 20 30", "válec 30 20 v 0 0 30", "válec 16 25 v 0 0 50", "materiál S235", "výkres A4 měřítko 1:1 pohledy přední,horní"]],
  ["příruba s roztečnou kružnicí děr", ['nový díl "Priruba"', "válec 100 12", "díra 30 skrz v 0 0", "díra 9 skrz v 40 0", "pole kruhové 6 osa Z v 0 0 0", "materiál S235", "výkres A3 měřítko 1:1 pohledy přední,horní"]],
];

describe("Q26-02: automatické kótování bez překryvů, které hlásí vlastní kontrola listu", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const run = async (lines: string[]) => {
    setLang("cs");
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    return formatConsole(await runScript(new MemoryWorkspace(), lines.join("\n"), h));
  };
  it.each(CASES)("%s: po dokótování 0 překryvů", async (_name, lines) => {
    const t = await run([...lines, ...TAIL]);
    expect(t, t).not.toMatch(/drawing\.overlap/);
    expect(t).toMatch(/Překryvy na listu: 0/);
  }, 600_000);

  // úchylka uložení za popiskem Ø mezi vynášecími čarami (Ø40 v 1:2 = 20 mm, Ø12 ve 2:1 = 24 mm)
  it.each([
    ["40 100", "1:2", "40"],
    ["12 40", "2:1", "12"],
  ])("čep válec %s v měřítku %s s uložením h6: úchylka není přes vlastní vynášecí čáru", async (cyl, scale, d) => {
    const t = await run(['nový díl "Cep"', `válec ${cyl}`, "srazit 1 hrany horní", "materiál S235", `výkres A4 měřítko ${scale} pohledy přední,horní`, "výkres dokótovat", `výkres uložení Ø${d} h6`, "výkres kontrola úplnosti", "výkres stav vše"]);
    expect(t, t).not.toMatch(/drawing\.overlap/);
    expect(t).toMatch(/Překryvy na listu: 0/);
    expect(t).toMatch(new RegExp(`Ø${d} h6`));
  }, 600_000);
});
