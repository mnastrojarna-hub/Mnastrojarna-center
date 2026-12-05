/**
 * Vlna 24, kolo 6 – souhra stop po integraci (int4):
 *  * sa × int3 / vk2 – doplňky výkresu sestavy (`drawExtras`: zastaralé kopie jako otevřený bod R21, výkresy dílů pro R22,
 *    `partOf` pro radu u bom.make-incomplete) hledají díl v záložce podle otisku kopie (`findPart(name, want)`), ne jen podle
 *    názvu: druhé soukolí se stejnojmennými díly nesmí z výkresu první sestavy udělat PRACOVNÍ „kopie je starší“;
 *  * tc1 × tc2 – JSON řádek `{"cmd": "skica stav"}` je tentýž řádek jako text (výpis stavu, žádná nová skica).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { sameOrigin } from "../asm-refresh";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { drawExtras } from "../engine/asm-status";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("vlna 24 kolo 6 – souhra stop (int4)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("sa × int3: dvě soukolí se stejnojmenným pastorkem – doplňky výkresu první sestavy bez falešné zastaralé kopie", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ["soukolí čelní m 2 z1 20 z2 40", "soukolí šikmé m 2 z1 20 z2 40 beta 25"].join("\n"), host());
    expect(formatFull(r)).not.toMatch(/asm\.stale-copy/);
    const asms = ws.tabs().filter((t) => t.kind === "assembly");
    expect(asms.length).toBe(2);
    const first = ws.docOf(asms[0].id)!;
    const ex = await drawExtras(ws, kernel, first);
    // dřív (findPart jen podle názvu) bral díl druhého soukolí → „kopie je starší než díl v záložce“ = otevřený bod R21
    expect(ex.staleCopies ?? []).toEqual([]);
    // partOf pro radu u bom.make-incomplete vrací díl s otiskem kopie první sestavy
    const pin = first.components!.find((c) => c.name === "Pastorek m2 z20")!;
    expect(ex.partOf).toBeTypeOf("function");
    const own = ex.partOf!(pin.name, pin.origin);
    expect(own && pin.origin && sameOrigin(pin.origin, own)).toBe(true);
  }, 300_000);

  it("tc1 × tc2: {\"cmd\": \"skica stav\"} = textový řádek `skica stav` (výpis, skicu nezaloží)", async () => {
    const t = parseAgentText("skica stav");
    const j = parseAgentText('{"cmd": "skica stav"}');
    expect(j.errors).toEqual([]);
    expect(j.ops.map((o) => o.k)).toEqual(t.ops.map((o) => o.k));
    expect(j.ops.map((o) => o.k)).toEqual(["status"]);
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ['nový díl "Deska S"', "kvádr 40 30 10", '{"cmd": "skica stav"}', '{"cmd": "skica blbost"}'].join("\n"), host());
    const out = formatFull(r);
    expect(out).not.toMatch(/Skica 1/); // výpis stavu skicu nezaloží
    expect(out).toMatch(/✗ L4 .*skica: neznámé slovo „blbost“/); // jiné slovo = chyba zápisu i v JSON řádku
  }, 300_000);
});
