/**
 * Vlna 25 kolo 18 (pravda, AG1-02): jeden seznam požadavků kót (dokótovat × kontrola úplnosti × export) a neúčinné opakování
 * `výkres dokótovat`. Syntetická deska s dírou bez pohledu podél osy – Ø díry dokótovat doplnit neumí.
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
import { fillRepeat } from "./fill-repeat";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("fillRepeat (jednotka)", () => {
  it("opakování jen beze změny a se stejnými chybějícími položkami; mlčky vynechané položky se vypíší", () => {
    const a = fillRepeat(undefined, ["Ø8"], ["Ø8", "výška 20"], false);
    expect(a.repeat).toBe(false);
    expect(a.silent).toEqual(["výška 20"]);
    expect(fillRepeat(a.key, ["Ø8"], ["výška 20", "Ø8"], false).repeat).toBe(true);
    expect(fillRepeat(a.key, ["Ø8"], ["Ø8", "výška 20"], true).repeat).toBe(false);
    expect(fillRepeat(a.key, [], ["Ø8"], false).repeat).toBe(false);
    expect(fillRepeat("", [], [], false).repeat).toBe(false);
  });
});

describe("dokótovat dvakrát beze změny → ⚠ drawing.fill-repeat (jádro)", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const base = ['nový díl "Deska"', "kvádr 100 60 20", "díra 8 skrz v 15 15 20", "materiál S235", // vlna 27: chybějící pohled si dokótovat přidá – tady se vedle předního pohledu při zadaném měřítku na list nevejde
    "výkres A4 na šířku měřítko 2:1 pohledy přední", "výkres nepředepsané ISO 2768-mK", "výkres smazat vše"];
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 });

  it("první dokótovat: bez ⚠ opakování; druhé beze změny: ⚠ s radou (kóta ručně / předat blokováno)", async () => {
    setLang("cs");
    const one = await runScript(new MemoryWorkspace(), [...base, "výkres dokótovat"].join("\n"), host());
    expect(one.entries.filter((e) => e.code === "drawing.fill-repeat")).toEqual([]);
    const two = await runScript(new MemoryWorkspace(), [...base, "výkres dokótovat", "výkres dokótovat"].join("\n"), host());
    const t = formatConsole(two);
    const rep = two.entries.filter((e) => e.code === "drawing.fill-repeat");
    expect(rep.length, t).toBe(1);
    expect(rep[0].line).toBe(base.length + 2);
    expect(t).toMatch(/dokótovat znovu beze změny – chybí tytéž položky .*Ø8/);
    expect(t).toMatch(/předat blokováno/);
  }, 600_000);
});
