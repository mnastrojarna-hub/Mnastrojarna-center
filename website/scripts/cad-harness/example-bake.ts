/** Vlna 27 (UK27): .mcad ukázky → soubor ukázky s předpočítanými sítěmi dílů (scripts/cad-ukazky/vyrob.mjs). */
import { bomOf, flattenLeaves } from "@/cad/asm-flatten";
import { sourceKey } from "@/cad/assembly";
import type { DrawingOptions } from "@/cad/drawing";
import { sheetMeta, sheetOptions } from "@/cad/drawing-agent";
import { bomItemOf, partInfo } from "@/cad/engine/asm-status";
import type { BomLevel, LevelSet } from "@/cad/w26podsestavy/bom-level";
import { balloonItemsOf } from "@/cad/w26vykres/asm-items";
import { packExample, openExample, examplePart } from "@/cad/w27ukazky/pack";
import { modelPrint, openSheets, packSheets, replaySheet } from "@/cad/w27ukazky/sheets";
import { recordTapes, type TapeData } from "@/cad/w27ukazky/tape";
import { stripModelRev } from "@/cad/engine/project-json";
import type { BuildResult, CadDoc, ComponentSource } from "@/cad/types";
import { setHostAssets } from "@/cad/host-assets";
import { makeKernelClient } from "@/cad/kernel-client";
import { inProcessTransport } from "@/cad/kernel-inprocess";
import { readFileSync } from "node:fs";
import path from "node:path";

async function kernelOf(web: string) {
  setHostAssets({ font: async (n) => new Uint8Array(readFileSync(path.join(web, "public/fonts", n))).buffer });
  const k = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? path.join(web, "node_modules/replicad-opencascadejs/dist/replicad_single.wasm") : f) }));
  await k.init();
  return k;
}

export async function bake(web: string, saved: CadDoc): Promise<{ bytes: Uint8Array; parts: { key: string; name: string; result: BuildResult }[]; leaves: ReturnType<typeof flattenLeaves> }> {
  const doc = stripModelRev(saved);
  const kernel = await kernelOf(web);
  const asm = doc.kind === "assembly";
  const leaves = asm ? flattenLeaves(doc) : [];
  const need = new Map<string, { source: ComponentSource; name: string }>();
  if (asm) for (const l of leaves) need.set(l.key, { source: l.comp.source, name: l.comp.name });
  else need.set(sourceKey({ kind: "part", doc }), { source: { kind: "part", doc }, name: doc.name });
  const parts: { key: string; name: string; result: BuildResult }[] = [];
  for (const [key, p] of need) {
    const [r] = await kernel.asmParts([{ key, source: p.source }], 0, 1, true, true);
    const bad = r.result.status.filter((s) => !s.ok || s.warning);
    if (!r.result.mesh?.triangles.length || bad.length) throw new Error(`${p.name}: ${bad.map((b) => b.error ?? b.warning).join("; ") || "bez sítě"}`);
    parts.push({ key, name: p.name, result: r.result });
    process.stderr.write(`\r${parts.length}/${need.size} ${p.name}                    `);
  }
  process.stderr.write("\n");
  return { bytes: await packExample(doc, parts, "normal"), parts, leaves };
}

/** hotové pohledy výkresu ukázky (UK27-08): list spočítá jádro jednou a zapíše se, co z těles četl; přehrání se hned porovná */
export async function bakeSheets(web: string, doc: CadDoc, parts: { key: string; result: BuildResult }[]): Promise<{ bytes: Uint8Array; ms: number; replayMs: number; diff: string[] }> {
  const kernel = await kernelOf(web);
  const cache = new Map(parts.map((p) => [p.key, p.result]));
  const leaves = flattenLeaves(doc);
  const set = (l: BomLevel): LevelSet => {
    const b = bomOf(doc, l === "parts", (c) => partInfo(cache, c));
    return { bom: b.map(bomItemOf), balloons: balloonItemsOf(doc, b, leaves, (k) => cache.get(k)?.metrics?.bbox) };
  };
  const tapes: Record<string, TapeData> = {};
  const diff: string[] = [];
  const asked: [CadDoc, Parameters<typeof kernel.drawing>[1], DrawingOptions, unknown][] = [];
  recordTapes(tapes);
  const t0 = Date.now();
  for (const [i, s] of doc.drawings!.entries()) {
    const o = sheetOptions(s);
    const meta = sheetMeta(doc, s, i, { ...set("parts"), level: "parts", atLevel: set });
    // první obraz listu velké sestavy (drawing-workspace.tsx): jen nárys a půdorys
    for (const opts of [{ ...o, views: { ...o.views, front: true, left: false, right: false, back: false, bottom: false, iso: false } }, o]) asked.push([doc, meta, opts, await kernel.drawing(doc, meta, opts)]);
  }
  const ms = Date.now() - t0;
  recordTapes(null);
  const bytes = await packSheets({ print: modelPrint(doc), tapes });
  const file = await openSheets(bytes);
  const t1 = Date.now();
  const text = (x: unknown) => (typeof x === "string" ? x : JSON.stringify(x) ?? "");
  const differs = (x: unknown, y: unknown): string | null => {
    const [a, b] = [text(x), text(y)];
    if (a === b) return null;
    let i = 0;
    while (a[i] === b[i]) i++;
    return `…${a.slice(Math.max(0, i - 80), i + 80)}… × …${b.slice(Math.max(0, i - 80), i + 80)}…`;
  };
  for (const [d, m, o, want] of asked) {
    const got = replaySheet(file, JSON.parse(JSON.stringify(d)) as CadDoc, m, o);
    if (!got) diff.push("list se nepřehrál");
    else for (const k of Object.keys(want as object)) {
      const d1 = differs((want as Record<string, unknown>)[k], (got as unknown as Record<string, unknown>)[k]);
      if (d1) diff.push(`${k}: ${d1}`);
    }
  }
  return { bytes, ms, replayMs: (Date.now() - t1) / asked.length, diff };
}

/** hotové pohledy k souboru ukázky, který už na webu je */
export async function bakeSheetsOf(web: string, mnu: Uint8Array): ReturnType<typeof bakeSheets> {
  const { doc, blocks } = await openExample(mnu);
  return bakeSheets(web, doc, (await Promise.all(blocks.map(examplePart))).map((p) => p!));
}
