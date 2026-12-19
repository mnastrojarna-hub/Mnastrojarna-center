/**
 * Vlna 25 kolo 4, stopa state – A13 bod 3 (nález ver3 1c/1d) se skutečným jádrem: `zakázka ověřit "výstup" "deník"`
 * (= `mncad overit`) v relaci bez zakázky.
 *
 *  - hlavička J popisuje OVĚŘENÝ výstup: `job=<zakázka ze štítku>` a `origin=native`, ne `job=none origin=undetermined`;
 *    prázdná relace nemá `solid=unchecked`;
 *  - STEP z dřívějšího běhu (jen kvádr) proti finálnímu `.mncad` (kvádr + díra): ⚠ `origin.not-latest` „není poslední
 *    revize (rN/rM)“, výpis `latest=0 revs=rN/rM`; STEP poslední revize `latest=1` bez varování.
 * Neutrální „Deska V“ (80 × 50 × 10, díra Ø8).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { runReport } from "../engine/run-protocol";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("mncad overit: J z verdiktu, není poslední revize", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const ws = new MemoryWorkspace();
  const host = (files = memoryFileSink()) => ({ kernel, files, inputs: memoryFileSource({}), now: () => Date.now() }) as EngineHost & { files: ReturnType<typeof memoryFileSink> };
  const hA = host();
  const a = await runScript(ws, ['zakázka začít model "Deska V"', 'nový díl "Deska V"', "kvádr 80 50 10", "export step"].join("\n"), hA);
  const hB = host();
  const b = await runScript(ws, ["díra 8 skrz v 20 20", "export step"].join("\n"), hB);
  // deník se do zakázky zapisuje až na konci běhu → `.mncad` s řádky běhu B uloží až další běh
  const hC = host();
  const c = await runScript(ws, "uložit", hC);
  const file = (h: typeof hA, ext: string) => [...h.files.files.values()].find((f) => f.file.name.endsWith(ext))!.data;
  const inputs = { "stara.step": file(hA, ".step"), "nova.step": file(hB, ".step"), "Deska V.mncad": file(hC, ".mncad") };
  const job = /\bjob=(Z\d{8}-\w{4})/.exec(a.entries.map((e) => e.text).join("\n"))?.[1];
  const verify = (out: string) => runReport(new MemoryWorkspace(), `zakázka ověřit "${out}" "Deska V.mncad"`, { kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });

  it("přípravné běhy bez ✗", () => {
    expect(a.entries.filter((e) => e.level === "error"), JSON.stringify(a.entries.filter((e) => e.level === "error"))).toEqual([]);
    expect(b.entries.filter((e) => e.level === "error"), JSON.stringify(b.entries.filter((e) => e.level === "error"))).toEqual([]);
    expect(c.entries.filter((e) => e.level === "error")).toEqual([]);
    expect(job).toBeTruthy();
  });

  it("STEP poslední revize: verdict=native latest=1, J job=<zakázka> verified=1 origin=native solid=none", async () => {
    const r = await verify("nova.step");
    const m = r.entries.find((e) => e.level === "measure" && /verdict=/.test(e.text))!;
    expect(m.text).toMatch(/verdict=native .*latest=1/);
    expect(r.entries.some((e) => e.code === "origin.not-latest")).toBe(false);
    expect(r.agent!.header[0]).toBe(`J job=${job} verified=1 open=0 missing=0 cmd=ok solid=none origin=native export=none link=none rev=-`);
    expect(r.agent!.header[1]).toMatch(/„nova\.step“: NATIVNÍ – ověřeno přehráním deníku/);
  });

  it("STEP z dřívějšího běhu: verdict=native, ale ⚠ origin.not-latest „není poslední revize (rN/rM)“ a J verified=0", async () => {
    const r = await verify("stara.step");
    const m = r.entries.find((e) => e.level === "measure" && /verdict=/.test(e.text))!;
    expect(m.text).toMatch(/verdict=native .*latest=0 revs=r\d+\/r\d+/);
    const [, at, of] = /revs=r(\d+)\/r(\d+)/.exec(m.text)!.map(Number);
    expect(at).toBeLessThan(of);
    const w = r.entries.find((e) => e.code === "origin.not-latest");
    expect(w?.level).toBe("warn");
    expect(w?.text).toContain(`není poslední revize (r${at}/r${of})`);
    expect(r.agent!.header[0]).toMatch(new RegExp(`^J job=${job} verified=0 open=1 .*origin=native`));
    expect(r.agent!.header[0]).not.toMatch(/job=none|origin=undetermined|solid=unchecked/);
  });
}, 600_000);
