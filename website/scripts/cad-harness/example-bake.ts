/** Vlna 27 (UK27): .mncad ukázky → soubor ukázky s předpočítanými sítěmi dílů (scripts/cad-ukazky/vyrob.mjs). */
import { flattenLeaves } from "@/cad/asm-flatten";
import { sourceKey } from "@/cad/assembly";
import { packExample } from "@/cad/w27ukazky/pack";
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

export async function bake(web: string, doc: CadDoc): Promise<{ bytes: Uint8Array; parts: { key: string; name: string; result: BuildResult }[]; leaves: ReturnType<typeof flattenLeaves> }> {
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
