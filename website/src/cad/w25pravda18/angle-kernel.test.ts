/**
 * Vlna 25 kolo 18 (pravda): dokótovat a úhel šikmé plochy (fronta hlášení: „úhel nejde okótovat automaticky“ → STOP).
 * Syntetický kvádr se šikmou kapsou (vysunutí se sklonem, odebrat) – stěny kapsy jsou v pohledu skutečné velikosti skryté.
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

describe("dokótovat: úhel šikmé plochy i ze skryté hrany / bez společného rohu", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  it.each([
    ["30 k +X", "30"],
    ["20 k +Y", "20"],
    ["35 k -X", "35"],
  ])("šikmá kapsa sklon %s: dokótovat doplní úhel, kontrola úplnosti bez ✗", async (sk, deg) => {
    setLang("cs");
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Klin"', "kvádr 100 50 30", "skica XY: obdélník 40 20 v 50 25", `vysunout 30 sklon ${sk} odebrat`, "materiál S235", "výkres A4 měřítko 1:2 pohledy přední,horní,levý", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"].join("\n"), h);
    const t = formatConsole(r);
    expect(t, t).not.toMatch(/úhel nejde okótovat automaticky|drawing\.dims-incomplete/);
    expect(t).toMatch(new RegExp(`\\b${deg}°`));
  }, 600_000);
});
