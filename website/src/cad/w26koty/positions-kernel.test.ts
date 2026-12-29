/**
 * Vlna 26 (Q26-01): `výkres dokótovat` – polohy vývrtů modelovaných vysunutím kružnice v kruhovém poli (roztečná kružnice
 * jako u prvku díra) a srozumitelné hlášení prvku, který leží mimo obrys dílu (dřív jen „bod … je mimo pohled“).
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

describe("Q26-01: dokótovat – roztečná kružnice vývrtů z vysunutí, prvek mimo obrys dílu", async () => {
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

  it.each([
    ["4", "Ø80", "velikosti 7/7 · polohy 7/7"],
    ["2", "Ø80", "velikosti 7/7 · polohy 5/5"],
  ])("příruba s %s vývrty vysunutím v kruhovém poli: poloha roztečnou kružnicí, žádné „duplicitní“, kóty úplné", async (n, pcd, done) => {
    const t = await run(['nový díl "Priruba"', "válec 111 19", "díra 24 skrz v 0 0", "skica XY: kružnice 6 v 40 0", "vysunout 38 symetricky odebrat", `pole kruhové ${n} osa Z v 0 0 0`, "válec 56 12 v 0 0 19", "materiál S235", "výkres A3 pohledy přední,horní", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"]);
    expect(t, t).not.toMatch(/navržená kóta by byla duplicitní|kóty neúplné/);
    expect(t).toContain(`${pcd} +`);
    expect(t).toContain(`Úplnost kót: ${done}`);
  }, 600_000);

  it("příruba s 5 vývrty vysunutím v kruhovém poli (natočené výskyty): popis „5× Ø… rovnoměrně“ a roztečná kružnice, kóty úplné", async () => {
    const t = await run(['nový díl "Priruba5"', "válec 105 18", "díra 11 skrz v 0 0", "skica XY: kružnice 3,94 v 38 0", "vysunout 36 symetricky odebrat", "pole kruhové 5 osa Z v 0 0 0", "materiál S235", "výkres A3 pohledy přední,horní,levý", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"]);
    expect(t, t).not.toMatch(/navržená kóta|kóty neúplné/);
    expect(t).toContain("5× Ø3,94 rovnoměrně +");
    expect(t).toContain("Ø76 +");
    expect(t).toContain("Úplnost kót: velikosti 6/6 · polohy 10/10");
  }, 600_000);

  it.each([
    ["tři stejné kružnice jednoho vysunutí", ["skica XY odsazení 12: kružnice 3,94 v 15 12; kružnice 3,94 v 40 30; kružnice 3,94 v 65 14", "vysunout 24 symetricky odebrat"], "3× Ø3,94 ↧24", "velikosti 4/4 · polohy 6/6"],
    ["díra a dvě stejné kružnice vysunutí", ["díra 3,94 skrz v 15 12", "skica XY odsazení 12: kružnice 3,94 v 40 30; kružnice 3,94 v 65 14", "vysunout 24 symetricky odebrat"], "2× Ø3,94 ↧24", "velikosti 5/5 · polohy 6/6"],
    ["kružnice vysunutí v lineárním poli", ["skica XY odsazení 12: kružnice 3,94 v 15 12", "vysunout 24 symetricky odebrat", "pole 3 rozteč 20 směr X"], "3× Ø3,94 ↧24", "velikosti 4/4 · polohy 4/4"],
  ])("%s: Chytré kóty píší popis s počtem, dokótovat neskončí „duplicitní“ / „nesplnila“", async (_n, feats, label, done) => {
    const t = await run(['nový díl "Vyvrty"', "kvádr 80 50 12", ...feats, "materiál S235", "výkres A4 pohledy přední,horní,pravý", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"]);
    expect(t, t).not.toMatch(/navržená kóta|kóty neúplné/);
    expect(t).toContain(label);
    expect(t).toContain(`Úplnost kót: ${done}`);
  }, 600_000);

  it("kružnice vysunutí mimo těleso (opačné znaménko Y): dokótovat řekne, že prvek leží mimo obrys dílu, a poradí znaménko", async () => {
    const t = await run(['nový díl "Mimo"', "kvádr 111 46 13", "skica XY: kružnice 8 v 68,8 -35,1", "vysunout 15,2 symetricky odebrat", "válec 19 13 v 55,5 23 13", "materiál S235", "výkres A4 měřítko 1:1 pohledy přední,horní,levý", "výkres dokótovat"]);
    expect(t, t).toMatch(/poloha Vysunutí 1 Ø8 – X 68,8 – prvek leží mimo obrys dílu/);
    expect(t).toMatch(/myslel jste \[0; 35,1\]\? \(opačné znaménko y\)/);
  }, 600_000);

  it("ruční kóta s bodem mimo pohled: rada k opačnému znaménku jen když zrcadlený bod v pohledu leží", async () => {
    const base = ['nový díl "Deska"', "kvádr 100 46 12", "materiál S235", "výkres A4 pohledy přední,horní"];
    const a = await run([...base, "výkres kóta vodorovně pohled horní 0 -20 30 -20"]);
    expect(a, a).toMatch(/bod \[0; −20\] je mimo pohled horní .* – myslel jste \[0; 20\]\? \(opačné znaménko y\)/);
    const b = await run([...base, "výkres kóta vodorovně pohled horní 0 300 30 300"]);
    expect(b, b).toMatch(/bod \[0; 300\] je mimo pohled horní/);
    expect(b).not.toMatch(/myslel jste/);
  }, 600_000);
});
