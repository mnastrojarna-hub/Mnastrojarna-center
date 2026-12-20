/** Kolo 18 (fronta, NS18-06): neznámá normálie v dílu nezaloží záložku – chyba se nepřipíše předchozímu dílu. */
import { describe, expect, it } from "vitest";
import type { BuildResult, CadDoc, ComponentSource } from "../types";
import { emptyDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";

const result = (d: CadDoc): BuildResult =>
  ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: d.features.length ? { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 } : null, ms: 1 }) as unknown as BuildResult;
const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => result(d),
  asmParts: async (parts: { key: string; source: ComponentSource }[]) => parts.map((p) => ({ key: p.key, result: result(p.source.kind === "part" ? p.source.doc : emptyDoc()) })),
  stepSplit: async () => null,
} as unknown as KernelApi;
const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };

describe("NS18-06 chyba neznámé normálie bez cizí záložky", () => {
  it("✗ op.failed nemá doc předchozího dílu; v sestavě doc sestavy zůstává", async () => {
    const r = await runScript(new MemoryWorkspace(), "nový díl Deska\nkvádr 10 10 2\nnormálie qwzx 123", host);
    const e = r.entries.find((x) => x.code === "op.failed")!;
    expect(e.line).toBe(3);
    expect(e.doc).toBeUndefined();
    const r2 = await runScript(new MemoryWorkspace(), "nová sestava S\nnormálie qwzx 123", host);
    expect(r2.entries.find((x) => x.code === "op.failed")?.doc).toBe("S");
  });
});
