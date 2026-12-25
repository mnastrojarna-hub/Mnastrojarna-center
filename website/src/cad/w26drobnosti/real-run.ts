/**
 * Vlna 26 – stopa „drobnosti“ (fronta Q26-10…14): běh skriptu se skutečným jádrem v procesu pro regresní testy stopy.
 * Jen pomocník testů (není součást aplikace) – neutrální syntetické vstupy.
 */
import fs from "node:fs";
import path from "node:path";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { makeKernelClient, type KernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

let real: KernelClient | undefined;
export async function realKernel(): Promise<KernelClient> {
  if (real) return real;
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  real = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await real.init();
  return real;
}
export const hostOf = (kernel: KernelApi, inputs: Record<string, Uint8Array> = {}): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
export async function runReal(text: string, o: Parameters<typeof runScript>[3] = {}, ws = new MemoryWorkspace()): Promise<RunReport> {
  return runScript(ws, text, hostOf((await realKernel()) as unknown as KernelApi), o);
}
/** záznamy s kódem jako „L<n> <úroveň> <kód>“ (bez ✓, měření a poznámek) */
export const coded = (r: RunReport) => r.entries.filter((e) => e.code && e.level !== "ok" && e.level !== "measure" && e.code !== "msg.note" && e.code !== "op.accepted").map((e) => `L${e.line ?? "-"} ${e.level} ${e.code}`);
export const texts = (r: RunReport) => r.entries.map((e) => `L${e.line ?? "-"} ${e.level} ${e.code ?? ""} ${e.text}`);
