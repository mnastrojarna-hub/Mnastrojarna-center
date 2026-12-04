/** Vlna 24, kolo 6, stopa vd2 – pomocník testů se skutečným jádrem: textový skript → relace, list výkresu, kontrola kót, R16. */
import fs from "node:fs";
import path from "node:path";
import { setHostAssets } from "../host-assets";
import { makeKernelClient, type KernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { sheetDimCheck } from "../drawing-dimcheck";
import { centerCheck } from "../drawing-centers";
import type { DrawingResult } from "../drawing";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

let kernelP: Promise<KernelClient> | null = null;
/** jádro v procesu (jedno na soubor testů) */
export function kernelOnce(): Promise<KernelClient> {
  kernelP ??= (async () => {
    setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
    const { inProcessTransport } = await import("../kernel-inprocess");
    const k = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
    await k.init();
    return k;
  })();
  return kernelP;
}

/** běh skriptu: protokol (text), soubory, aktivní dokument a list výkresu (výsledek jádra, kontrola kót R8, R16) */
export async function runLines(lines: string[]) {
  const kernel = await kernelOnce();
  const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, lines.join("\n"), host);
  const txt = formatConsole(r);
  const doc = ws.present();
  const sheet = async (i = 0) => {
    const s = doc.drawings?.[i];
    if (!s) return null;
    const o = sheetOptions(s);
    const res = (await kernel.drawing(doc, sheetMeta(doc, s, i), o)) as DrawingResult;
    const dc = sheetDimCheck(doc, res, s.annotations, o);
    if (!dc) throw new Error("kontrola kót listu nevrátila výsledek");
    const cc = centerCheck(res.views, s.annotations, o);
    return { s, o, res, dc, cc };
  };
  return { r, txt, doc, host, sheet, pdfs: [...host.files.files.keys()].filter((n) => n.endsWith(".pdf")) };
}
