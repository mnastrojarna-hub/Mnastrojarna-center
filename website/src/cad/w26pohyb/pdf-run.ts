/**
 * Vlna 26 – stopa „pohyb“: pomocník testů (není součást aplikace) – běh skriptu se skutečným jádrem a pdf.js, aby šlo
 * vlastní PDF vytisknout a hned připojit jako předlohu. Jen neutrální syntetické vstupy.
 */
import { nodePdfJs } from "../w25fronta18/node-pdfjs";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { KernelApi } from "../engine/kernel";
import type { EngineHost } from "../engine/host";
import { runScript } from "../engine/run";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { hostOf, realKernel } from "../w26drobnosti/real-run";

export async function runPdf(text: string, inputs: Record<string, Uint8Array> = {}, ws = new MemoryWorkspace()) {
  const files = memoryFileSink();
  const host = { ...hostOf((await realKernel()) as unknown as KernelApi, inputs), files, inputs: memoryFileSource(inputs), pdfjs: nodePdfJs } as EngineHost;
  const r = await runScript(ws, text, host);
  const out: Record<string, Uint8Array> = {};
  for (const [name, f] of (files as unknown as { files: Map<string, { data: Uint8Array }> }).files) out[name] = f.data;
  return { r, ws, out };
}
