import fs from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";
const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const DIRS = (process.env.PROBE_DIRS ?? "").split(":").filter(Boolean);
describe("probe", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  it("run", async () => {
    const out: string[] = [];
    for (const root of DIRS) for (const d of fs.readdirSync(root).sort()) {
      const f = path.join(root, d, "s.txt");
      if (!fs.existsSync(f)) continue;
      setLang("cs"); clearProofs(); clearDrawingMemo();
      const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-12T10:00:00Z") };
      const src = [`zakázka začít model "Deska"`, ...fs.readFileSync(f, "utf8").split("\n").filter((l) => l.trim())].join("\n");
      const r = await runScript(new MemoryWorkspace(), src, h);
      const t = formatConsole(r);
      const p = t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
      const st = /– stav ([^\n]+)/.exec(p)?.[1];
      const lines = p.split("\n").filter((l) => /NESHODA:|^\s+prvek:|^\s+model:|^\s+kóta:/.test(l)).map((l) => "    " + l.trim());
      out.push(`${d}: ${st}\n${lines.join("\n")}`);
    }
    fs.writeFileSync(process.env.PROBE_OUT!, out.join("\n"));
  }, 1_800_000);
});
