/** MT28-19: export velké sestavy – vadný díl jmenuje, průběh ukazuje počítaný díl, hotový tvar se v pomocném jádře nestaví znovu. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as r from "replicad";
import { sourceKey } from "../assembly";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { modelBytes, verifyExport } from "../engine/files";
import { splitStepAssembly } from "../formats/step-assembly";
import type { KernelClient } from "../kernel-client";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { withAsmWorkers } from "../w26vykon/asm-jobs";
import { packBody } from "../w28rychlost/exact-body";

const plate = (i: number) => ({ ...emptyDoc(`Deska ${i}`), features: [{ id: "b", name: "Kvádr", type: "box", size: [10 + i, 20, 5], position: [0, 0, 0], centered: false, mode: "new" }] }) as unknown as CadDoc;
const comp = (doc: CadDoc, i: number): AsmComponent => ({ id: `p${i}`, name: doc.name, source: { kind: "part", doc }, placement: { position: [0, i * 300, 0], rotation: [0, 0, 0] } }) as unknown as AsmComponent;
const asm = (parts: CadDoc[]) => ({ ...emptyDoc("Velká sestava"), kind: "assembly", components: parts.map(comp) }) as unknown as CadDoc;

describe("MT28-19: export velké sestavy", () => {
  it("vadný díl soubor nepustí a hláška i průběh ho jmenují", async () => {
    const ws = new MemoryWorkspace();
    await runReal(fs.readFileSync(path.join(__dirname, "vzorky", "sedlo.txt"), "utf8").replace(/\nkontrola přesně\s*$/, "\n"), {}, ws);
    const seat = ws.present();
    const raw = await realKernel();
    const k = withAsmWorkers(raw, { count: () => 1, make: () => ({ ...raw, shutdown: () => undefined, onRestart: () => () => undefined }), split: async (d) => splitStepAssembly(d) });
    const doc = asm([...Array.from({ length: 100 }, (_, i) => plate(i)), seat]);
    const first: string[] = [];
    k.onProgress((p) => p && p.op === "export" && first.push(`${p.index + 1} ${p.name}`));
    const t0 = Date.now();
    const step = await modelBytes(k, doc, "step");
    // díl je v průběhu, dokud se počítá – ne až po něm
    const n = first.findIndex((x) => x.endsWith("Sedlo řidiče"));
    expect(n).toBeGreaterThanOrEqual(0);
    expect(Date.now() - t0).toBeLessThan(120_000);
    const c = await verifyExport(k, doc, step, "step");
    expect(c.line).not.toMatch(/^✓/);
    expect(c.line).toMatch(/neodpovídá: „Sedlo řidiče“ \(díl je neplatný už v modelu, opravte ho\)/);
  }, 300_000);

  it("pomocné jádro dostane hotové těleso a díl nestaví", async () => {
    const raw = await realKernel();
    const parts = Array.from({ length: 101 }, (_, i) => plate(i));
    const source = { kind: "part" as const, doc: parts[7] };
    const key = sourceKey(source);
    // schválně jiné těleso, než dá postup: pozná se, že se bere hotový tvar
    const exact = (await packBody(r.makeBox([0, 0, 0], [17, 20, 50])))!;
    const k = withAsmWorkers(raw, { count: () => 2, make: () => ({ ...raw, shutdown: () => undefined, onRestart: () => () => undefined }) as KernelClient, split: async (d) => splitStepAssembly(d) });
    await k.asmKnow([{ key, source, ready: { exact, faces: 6, status: [{ id: "b", ok: true }] } }]);
    const step = await modelBytes(k, asm(parts), "step");
    const st = await raw.stepStats(step);
    const sum = parts.reduce((s, _, i) => s + (10 + i) * 20 * 5, 0);
    expect(st.volume).toBeCloseTo(sum + 17 * 20 * 45, 1);
  }, 200_000);
});
