/**
 * Vlna 25 kolo 18 (pravda, AG1-03): otevřené odlehčení příruby × průchozí díra – skutečné jádro, 12 natočení.
 * Syntetická neutrální příruba Ø160 × 12 s nábojem Ø40, odlehčení = odebraný válec Ø68,2, jehož osa leží 90 mm od osy
 * příruby (válec sahá přes okraj). Dřív: dokótovat dal „Ø68,2 skrz“ (popis díry), kontrola chtěla R34,1 a doplnit ho
 * odmítla jako duplicitu → STOP; poloha středu od kraje „2,058“ / nulová vzdálenost; celkový rozměr 154,1 navíc.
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

describe("AG1-03: otevřené odlehčení = oblouk R s polohou od osy, ne díra Ø skrz", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  it.each(ANGLES)("natočení %i°: dokótovat + kontrola úplnosti bez ✗, R34,1 na listu, žádné Ø68,2 skrz", async (a) => {
    setLang("cs");
    const x = Math.round(90 * Math.cos((a * Math.PI) / 180) * 1000) / 1000;
    const y = Math.round(90 * Math.sin((a * Math.PI) / 180) * 1000) / 1000;
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Priruba"', "válec 160 12", "válec 40 30 v 0 0 12", `válec 68.2 12 v ${x} ${y} 0 odebrat`, "materiál S235", "výkres A3 měřítko 1:2 pohledy přední,horní", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav vše"].join("\n"), h);
    const t = formatConsole(r);
    expect(t, t).not.toMatch(/drawing\.dims-incomplete|drawing\.arc-center|by byla duplicitní/);
    expect(t).not.toMatch(/Ø68,2 skrz/);
    expect(t).toMatch(/R34,1/);
  }, 600_000);
});
