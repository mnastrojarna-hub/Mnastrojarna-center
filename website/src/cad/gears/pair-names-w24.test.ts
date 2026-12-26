/**
 * Vlna 24, stopa sestava:
 *  * QA3-B06 – průvodce soukolím (GUI, `planPair`) zakládá vždy NOVÉ dokumenty: druhé soukolí se stejnojmenným pastorkem
 *    nepřevezme a nepřepíše otevřený díl z dřívějšího soukolí; původní díl i sestava zůstanou beze změny.
 *  * QA3-B08 – automaticky vytvořené názvy dílů a sestav všech druhů soukolí projdou pravidlem názvů (D5): hypoid „z11/41“
 *    nebyl „list 11/41“ (poznámky), cykloreduktor „N12“ nebyl drsnost.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { planPair } from "@/components/cad/gears/wizard-state";
import { docNameIssue } from "../drawing-notes-rules";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { PAIR_ROWS, pairDefaults, solvePair, type PairKind } from "./index";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("soukolí – názvy a identita (vlna 24)", async () => {
  it("QA3-B08: generovaná jména všech druhů soukolí projdou pravidlem názvů", () => {
    const vals: [PairKind, Record<string, unknown>][] = (Object.keys(PAIR_ROWS) as PairKind[]).map((k) => [k, {}]);
    vals.push(["hypoid", { z1: 11, z2: 41 }], ["cyclodisc", { N: 12 }]);
    for (const [kind, v] of vals) {
      const res = solvePair({ kind, values: { ...pairDefaults(kind), ...v } as never });
      for (const n of [res.wheels[0].name, res.wheels[1].name, res.asmName]) expect(docNameIssue(n), `${kind}: ${n}`).toBeNull();
    }
  });

  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("QA3-B06: druhé soukolí se stejnojmenným pastorkem nepřepíše díl ani sestavu prvního", async () => {
    const ws = new MemoryWorkspace();
    const p1 = planPair("spur", { ...pairDefaults("spur"), m: 2, z1: 20, z2: 50, a: 72 } as never);
    expect(p1.script.length).toBeGreaterThan(0);
    await runScript(ws, p1.script.join("\n"), host());
    const name = p1.res.wheels[0].name;
    const first = ws.findPart(name)!;
    const firstJson = JSON.stringify(first.features);
    const p2 = planPair("helical", { ...pairDefaults("helical"), m: 2, z1: 20, z2: 40, beta: 25 } as never);
    expect(p2.res.wheels[0].name).toBe(name); // stejný automatický název – dřív = pokyn k převzetí záložky
    await runScript(ws, p2.script.join("\n"), host());
    const same = ws.tabs().filter((t) => t.title === name).map((t) => ({ doc: ws.docOf(t.id)! }));
    expect(same).toHaveLength(2); // nový díl = nová záložka, původní zůstal
    expect(JSON.stringify(same[0].doc.features)).toBe(firstJson);
    expect(JSON.stringify(same[1].doc.features)).not.toBe(firstJson);
    const asms = ws.tabs().filter((t) => t.kind === "assembly");
    expect(asms).toHaveLength(2);
  }, 120_000);
});
