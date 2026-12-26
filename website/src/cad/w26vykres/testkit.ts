/** Společný běh testů vlny 26 – engine se skutečným jádrem v procesu (stejná cesta jako CLI). Jen pro testy. */
import fs from "node:fs";
import path from "node:path";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";

const ROOT = path.resolve(__dirname, "../../..");
const WASM = path.join(ROOT, "node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

export async function testKit() {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(ROOT, "public/fonts", name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  await kernel.init();
  const run = async (lines: string[]) => {
    clearDrawingMemo();
    const files = memoryFileSink();
    const host = { kernel, files, inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost;
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, ws, files: files.files, txt: formatConsole(r), doc: ws.present(), errors: r.entries.filter((e) => e.level === "error") };
  };
  return Object.assign(run, { kernel });
}
