/**
 * Vlna 25, stopa mat (A18, plán kap. 4b): společná obsluha metamorfních zkoušek na skutečném jádře (OCCT in-process).
 * Běh skriptu → souhrn dokumentu (objem, platnost BRepCheck, počet těles, obálka) + těžiště z `měřit těleso`.
 * Jen syntetická geometrie, žádné soubory mimo paměť, žádná síť.
 */
import fs from "node:fs";
import path from "node:path";
import { setHostAssets } from "../host-assets";
import { makeKernelClient, type KernelClient } from "../kernel-client";
import { summarize } from "../cli/job";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { ReportBuilder } from "../engine/protocol";
import type { Entry } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import type { Vec3 } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

export type Shot = {
  /** objem dílu mm³ (B-rep) */
  V: number;
  valid: boolean | null;
  solids: number;
  bbox: [Vec3, Vec3] | null;
  /** těžiště z `měřit těleso` (když se měřilo) */
  com: Vec3 | null;
  errors: Entry[];
  warns: Entry[];
  /** dokument po běhu (JSON .mncad) */
  json: string;
  /** zapsané soubory (export) */
  files: Map<string, Uint8Array>;
};

let kernelP: Promise<KernelClient> | null = null;
export function kernel(): Promise<KernelClient> {
  return (kernelP ??= (async () => {
    setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
    const { inProcessTransport } = await import("../kernel-inprocess");
    const k = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
    await k.init();
    return k;
  })());
}

const vec = (s: string | undefined): Vec3 | null => {
  if (!s) return null;
  const v = s.split(",").map(Number);
  return v.length === 3 && v.every(Number.isFinite) ? (v as Vec3) : null;
};

/** Spustí skript (text nebo JSON dokumentu) v čisté relaci; `inputs` = vstupní soubory (otevřít "x.step"). */
export async function shot(script: string, inputs: Record<string, Uint8Array> = {}): Promise<Shot> {
  const k = await kernel();
  const sink = memoryFileSink();
  const host: EngineHost = { kernel: k, files: sink, inputs: memoryFileSource(inputs), now: () => Date.now() };
  const ws = new MemoryWorkspace();
  // těžiště jen u dílu (sestava: `měřit těleso` nemá jedno těleso)
  const r = await runScript(ws, /(^|\n)\s*(nová sestava|new assembly)/i.test(script) ? script : `${script}\nměřit těleso`, host);
  const d = await summarize(ws.present(), k, new ReportBuilder({ lang: "cs", lines: 1 }), true, ws, ws.docKey());
  const m = r.entries.filter((e) => e.level === "measure" && e.code === "measure").at(-1);
  const com = vec(/ com=(\S+)/.exec(m?.text ?? "")?.[1]);
  const s = d.summary;
  const files = new Map<string, Uint8Array>();
  for (const [n, f] of sink.files) files.set(n, f.data);
  return {
    V: s.volume_mm3 ?? NaN,
    valid: s.valid ?? null,
    solids: s.solids ?? 0,
    bbox: s.bbox ?? null,
    com,
    errors: r.entries.filter((e) => e.level === "error"),
    warns: r.entries.filter((e) => e.level === "warn"),
    json: JSON.stringify(ws.present()),
    files,
  };
}

/** relativní shoda objemů */
export const sameV = (a: number, b: number, rel = 1e-6) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));
export const sameBox = (a: [Vec3, Vec3] | null, b: [Vec3, Vec3] | null, tol = 1e-3) =>
  !!a && !!b && a.every((p, i) => p.every((x, j) => Math.abs(x - b[i][j]) <= tol));
