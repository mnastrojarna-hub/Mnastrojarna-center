/**
 * Vlna 25 kolo 6 (stopa replay): „nový proces“ pro testy determinismu přehrání deníku. Běh A a běh B CLI jsou dva procesy –
 * stav modulů (poslední odkaz běhu, zapamatovaná přehrání, ověření odkazů …) se mezi nimi NEPŘENÁŠÍ. Test to napodobí
 * `vi.resetModules()`: každá relace dostane čerstvý graf modulů enginu; přenáší se jen bajty relace (`ws.save()` →
 * `loadWorkspace`) jako `session.mncad-ws` u `mncad run --resume`. Každý „proces“ má vlastní instanci jádra OCCT (WASM), jako
 * skutečný nový proces CLI. Hlášení se nikam neposílají, sdílení jen na místní úložiště testu.
 */
import fs from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import type { EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

export type Engine = {
  runReport: typeof import("../engine/run-protocol").runReport;
  formatRun: typeof import("../engine/run-protocol").formatRun;
  newWorkspace: () => import("../engine/memory-workspace").MemoryWorkspace;
  loadWorkspace: typeof import("../engine/memory-workspace").loadWorkspace;
  host: (o?: { share?: string; inputs?: Record<string, Uint8Array> }) => EngineHost & { files: ReturnType<typeof import("../engine/host").memoryFileSink> };
  stepOriginOf: typeof import("../provenance").stepOriginOf;
  parseAgentText: typeof import("../agent").parseAgentText;
};

let kernel: KernelApi | null = null;
/** `resetKernel` téže instance modulu jádra, kterou používá přenos (načtená před prvním `vi.resetModules()`) */
let resetOcct: (() => void) | null = null;

/** jádro OCCT (jedno na „proces“ – viz `engine`) */
export async function sharedKernel(): Promise<KernelApi> {
  if (kernel) return kernel;
  const { makeKernelClient } = await import("../kernel-client");
  const { inProcessTransport } = await import("../kernel-inprocess");
  resetOcct = (await import("../kernel-ops")).resetKernel;
  const k = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await k.init();
  kernel = k as unknown as KernelApi;
  return kernel;
}

/**
 * čerstvý graf modulů enginu = nový proces CLI (`fresh: false` = pokračovat v tomtéž procesu). Nový proces má i novou instanci
 * jádra OCCT: jedna instance WASM přes desítky případů korpusu (prvky, které se nepostaví, pády a restarty jádra) se v testu
 * poškodí („memory access out of bounds“) a měření zadání pak selže jen v jednom z běhů – to by nebyla vlastnost přehrání.
 */
export async function engine(fresh = true): Promise<Engine> {
  const k = await sharedKernel();
  if (fresh && resetOcct) {
    resetOcct();
    await (k as unknown as { init: () => Promise<unknown> }).init();
  }
  if (fresh) vi.resetModules();
  const { setHostAssets } = await import("../host-assets");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  await import("../ext/index");
  const rp = await import("../engine/run-protocol");
  const mw = await import("../engine/memory-workspace");
  const h = await import("../engine/host");
  const pv = await import("../provenance");
  const ag = await import("../agent");
  return {
    runReport: rp.runReport,
    formatRun: rp.formatRun,
    newWorkspace: () => new mw.MemoryWorkspace(),
    loadWorkspace: mw.loadWorkspace,
    host: (o = {}) => ({ kernel: k, files: h.memoryFileSink({ replace: true }), inputs: h.memoryFileSource(o.inputs ?? {}), now: () => Date.now(), ...(o.share ? { share: { base: o.share.replace(/\/cad\/share\/$/, "/cad"), store: o.share } } : {}) }),
    stepOriginOf: pv.stepOriginOf,
    parseAgentText: ag.parseAgentText,
  };
}
