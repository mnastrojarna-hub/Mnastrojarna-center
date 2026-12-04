/**
 * Vlna 24, kolo 3, stopa k – výkres jako strojařský (R16, R17, K5) v enginu se skutečným jádrem in-process (stejná cesta
 * jako CLI / `mncad serve` / konzole). Neutrální díly: deska s oříznutým obloukem R250, čep s drážkou R4 z rotace (anuloid).
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole } from "./protocol";
import { runScript } from "./run";
import { clearDrawingMemo } from "./sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

/** deska 80 × 20 s horní hranou – oblouk R250 oříznutý svislými boky (průhyb 3,2207) */
export const ARC250 = ['nový díl "Deska R250"', "skica XY", "čára 0 30 0 0 80 0 80 30", "oblouk 80 30 40 33,220746 0 30", "vysunout 20"];
/** čep Ø40 × 60 s drážkou R4 z rotace (střed profilu na povrchu, X 30) – anuloid */
export const GROOVE = ['nový díl "Cep R4"', "skica XZ: čára 0 0 0 20 60 20 60 0 uzavřít", "rotovat osa X", "skica XZ: kružnice 8 v 30 20", "rotovat osa X odebrat"];

describe("K5 / R16 / R17 – výkres jako strojařský (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const fileOf = (h: ReturnType<typeof hostOf>, ext: string) => {
    const k = [...h.files.files.keys()].find((n) => n.endsWith(ext));
    return k ? Buffer.from(h.files.files.get(k)!.data) : null;
  };

  it("probe", async () => {
    const T = "/tmp/claude-0/-home-user-Mnastrojarna-center/44f60c59-94c0-5e2a-b8ba-b2db005ec964/scratchpad/w24/tmp-k/";
    for (const [n, part, views] of [["a", ARC250, "přední,horní"], ["g", GROOVE, "přední,levý"]] as const) {
      const host = hostOf();
      const r = await runScript(new MemoryWorkspace(), [...part, `výkres A4 na šířku měřítko 1:1 pohledy ${views}`, "výkres nepředepsané ISO 2768-mK", "kótovat", "výkres doplnit kóty", "výkres stav", "výkres export dxf", "výkres export svg", "výkres export pdf"].join("\n"), host);
      fs.writeFileSync(T + n + ".txt", formatConsole(r));
      fs.writeFileSync(T + n + ".dxf", fileOf(host, ".dxf") ?? "");
      fs.writeFileSync(T + n + ".svg", fileOf(host, ".svg") ?? "");
      fs.writeFileSync(T + n + ".pdf", fileOf(host, ".pdf") ?? "");
    }
    void zlib;
    void expect;
  }, 240_000);
});
