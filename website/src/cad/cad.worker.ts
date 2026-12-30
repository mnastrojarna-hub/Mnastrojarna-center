/// <reference lib="webworker" />
/* CAD jádro ve web workeru: OpenCascade (WASM) + replicad. UI zůstává plynulé i při složitých operacích.
 * Obsluha požadavků je v kernel-ops.ts (stejná i ve vlákně běhu CLI); worker je jen transport zpráv. */
import "./w28start/fill-build"; // první: ostatní moduly mají místo replicadu a stavby náhradu, kterou plní tohle (VE28-11)
import { handleKernel, init } from "./kernel-ops";
import type { KernelEnvelope } from "./kernel-protocol";
import { setPerfSink } from "./perf-log";
import { onKernelFail } from "./w28hlaseni/kernel-fails";
import { quiet } from "./w28hlaseni/quiet";
import { expectCore, takeCore } from "./w28start/core-parts";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
setPerfSink((e) => ctx.postMessage({ perf: e }));
onKernelFail((f) => ctx.postMessage({ note: f })); // zahozená chyba programu ve vlákně → hlášení stránky
expectCore();
ctx.onmessage = (e: MessageEvent<KernelEnvelope | { core: WebAssembly.Module | null }>) => {
  if (!("core" in e.data)) return handleKernel(e.data, (m, t) => ctx.postMessage(m, t ?? []));
  takeCore(e.data.core); // první část jádra od stránky; jádro naběhne hned, ne až s prvním požadavkem (VE28-11)
  if (e.data.core) void init().catch((bug0) => quiet(bug0, "cad.worker.init", null)); // stejnou chybu dostane první požadavek
};
