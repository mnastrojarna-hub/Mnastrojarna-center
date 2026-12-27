/**
 * Vlna 27 (starší hlášení z fronty): střed oblouku mimo obrys dílu (R16) a úplnost kót (R8) u tvarů, kde `výkres dokótovat`
 * skončil ✗ `drawing.arc-center` / `drawing.dims-incomplete` bez cesty dál. Kontroly se nemění na mírnější – střed určují
 * poloměr a krajní body oblouku, jak se výkres čte na dílně.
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
const tail = (sheet: string) => ["materiál S235", sheet, "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"];

describe("vlna 27: středy oblouků a úplnost kót ze starších hlášení", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const run = async (lines: string[], sheet = "výkres A3 pohledy přední,horní,pravý") => {
    setLang("cs");
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    return formatConsole(await runScript(new MemoryWorkspace(), ['nový díl "T"', ...lines, ...tail(sheet)].join("\n"), h));
  };
  const BAD = /kóty neúplné|střed oblouku neurčen|nejde doplnit automaticky|přesahuje/;

  it.each<[string, string[], RegExp[]]>([
    ["půlkulaté zářezy v obvodu kotouče", ["válec 34,104 10", "skica XY: kružnice 2,56 v 0 17,052; kružnice 2,56 v 17,052 0; kružnice 2,56 v 0 -17,052; kružnice 2,56 v -17,052 0", "vysunout 10 odebrat", "díra 8 skrz v 0 0"], [/Středy oblouků \(R16\): 4\/4/]],
    ["zářezy v obvodu mimo osy", ["válec 60 10", "skica XY: kružnice 6 v 26 15; kružnice 6 v -26 15; kružnice 6 v 0 -30", "vysunout 10 odebrat"], [/Středy oblouků \(R16\): 3\/3/]],
    ["velké poloměry se středem mimo díl", ["kvádr 500 20 200 v 0 0 0", "skica XZ: kružnice 344,278 v 241 -120", "vysunout 60 symetricky odebrat", "skica XZ: kružnice 560,27 v -211,114 107,522", "vysunout 60 symetricky odebrat"], [/Středy oblouků \(R16\): 2\/2/]],
    ["lišta s vypuklou stranou", ["skica XY: čára 0 0 300 0 280 40; oblouk 280 40 150 62 20 45; čára 20 45 0 0", "vysunout 8"], [/Středy oblouků \(R16\): 1\/1/]],
    ["mělký výřez R140 v hraně desky", ["kvádr 160 30 10", "skica XY: kružnice 280 v 80 160", "vysunout 10 odebrat"], [/Středy oblouků \(R16\): 1\/1/]],
    ["dvě šikmé díry na společné osové čáře", ["kvádr 80 50 30", "díra 6 skrz v 20 25 30 směr 0,2334 0 -0,9724", "díra 6 skrz v 60 25 30 směr -0,2334 0 -0,9724"], [/polohy 4\/4/]],
    ["malé kruhové úběry na osách kotouče", ["válec 40 6", "skica XY: kružnice 4 v 12 0; kružnice 4 v -12 0; kružnice 4 v 0 12; kružnice 4 v 0 -12", "vysunout 6 odebrat"], []],
  ])("%s", async (_n, lines, want) => {
    const t = await run(lines);
    expect(t, t).not.toMatch(BAD);
    for (const w of want) expect(t, t).toMatch(w);
  }, 600_000);

  it("kotouč s otevřeným výřezem na kraji: Ø celého kotouče platí i pro celkovou šířku, dokótovat ho doplní", async () => {
    const t = await run(["válec 160 30", "válec 80 20 v 0 0 30", "skica XY: kružnice 34 v 85 0", "vysunout 30 odebrat", "díra 9 skrz v 0 60"], "výkres A3 pohledy přední,horní");
    expect(t, t).not.toMatch(BAD);
    expect(t).toMatch(/Ø160 \+/);
    expect(t).toMatch(/Duplicity: žádné/);
  }, 600_000);
});
