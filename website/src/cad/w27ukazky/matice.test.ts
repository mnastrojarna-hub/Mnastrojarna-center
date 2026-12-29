// @vitest-environment node
/** Vlna 27 (UK27): knihovní matice má vnitřní závit – šroub v ní je závitový záběr, ne ⚠ „bez prvku závitu“ (56× u ukázky odlučovače). */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import "../ext/index";
import "../feat/index";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("šroub v knihovní matici", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  await kernel.init();
  const run = async (s: string) => {
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    return formatConsole(await runScript(new MemoryWorkspace(), s, host));
  };
  const asm = (nut: string, z: number) =>
    `normálie šroub M10x30 ISO 4017\nnormálie ${nut}\nnová sestava "S"\nvložit "Šroub M10×30 ISO 4017" v 0 0 0 ukotvit\nvložit "${nut === "matice M10" ? "Matice M10 ISO 4032" : "Matice M12 ISO 4032"}" v 0 0 ${z} otočení 180 0 0 ukotvit\nkolize`;

  it("M10 v M10 = závit", async () => {
    const out = await run(asm("matice M10", -12));
    expect(out).toMatch(/šroub v závitu 1, skutečné 0/);
    expect(out).not.toMatch(/nevyhodnotiteln|nelze vyhodnotit/);
  }, 120_000);

  it("matice nasazená na hlavu zůstane skutečnou kolizí", async () => {
    expect(await run(asm("matice M10", 5))).toMatch(/skutečné 1/);
  }, 120_000);
});
