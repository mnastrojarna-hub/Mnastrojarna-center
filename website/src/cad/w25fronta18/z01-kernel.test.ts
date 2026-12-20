/** Kolo 18 (fronta, NS18-01): vodicí sloupek Z01 z knihovny je ve všech velikostech platné těleso (skutečné jádro). */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeKernelClient } from "../kernel-client";
import { makeFromText } from "../library";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("NS18-01 Z01 platné těleso", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  for (const q of ["vodicí sloupek bez límce 16x100", "vodicí sloupek bez límce 20x140", "vodicí sloupek bez límce 30x200"])
    it(q, async () => {
      const m = makeFromText(q)!;
      expect(m.result.family.id).toBe("mPillarZ01");
      const r = await kernel.build(m.doc);
      expect(r.metrics?.valid).toBe(true);
    }, 60000);
});
