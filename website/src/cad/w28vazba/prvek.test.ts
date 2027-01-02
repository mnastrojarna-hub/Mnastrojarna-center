/** ZV28-09: prvek, který se nepostavil – hrana, největší hodnota a oprava; každá rada se provede a prvek se postaví. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatShort } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { makeKernelClient } from "../kernel-client";
import type { FeatureAdvice } from "./prvek";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("ZV28-09: stavba prvku", async () => {
  setLang("cs");
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (t: string) => {
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runReport(new MemoryWorkspace(), t, host);
    const e = r.entries.find((x) => (x.data as { advice?: unknown } | undefined)?.advice);
    return { r, e, a: (e?.data as { advice?: FeatureAdvice } | undefined)?.advice, short: formatShort(r, { budget: Infinity, notes: true }) };
  };
  const bad = /feature\.(failed|warning)/;
  const CASES: [string, string, (a: FeatureAdvice) => void][] = [
    ["zaoblení všech hran desky", 'nový díl "A"\nkvádr 40 30 10\nzaoblit r6', (a) => {
      expect(a).toMatchObject({ cause: "cross", param: "radius", value: 6 });
      expect(a.edges).toHaveLength(2);
      expect(a.max).toBeGreaterThan(4);
      expect(a.max).toBeLessThan(5.01);
    }],
    ["zaoblení u díry na kraji", 'nový díl "B"\nkvádr 40 30 10\ndíra 8 skrz v 5 5\nzaoblit horní r3', (a) => {
      expect(a.max).toBeGreaterThanOrEqual(0.1);
      expect(a.max).toBeLessThanOrEqual(0.5);
    }],
    ["sražení větší než polovina tloušťky", 'nový díl "D"\nkvádr 40 30 10\nzkosit 7', (a) => expect(a).toMatchObject({ param: "distance", value: 7 })],
    ["skořepina tlustší než díl", 'nový díl "E"\nkvádr 20 20 20\nskořepina 11 otevřít F6', (a) => {
      expect(a.param).toBe("thickness");
      expect(a.max).toBeLessThan(10);
      expect(a.max).toBeGreaterThan(9);
    }],
    ["odečtení mimo těleso", 'nový díl "F"\nkvádr 20 20 20\nkvádr 10 10 10 v 50 0 0 odečíst', (a) => expect(a).toMatchObject({ cause: "miss", gap: { axis: 0, dist: 30 } })],
    ["průnik mimo těleso", 'nový díl "G"\nkvádr 20 20 20\nkvádr 10 10 10 v 0 0 35 průnik', (a) => expect(a).toMatchObject({ cause: "miss", gap: { axis: 2, dist: 15 } })],
  ];
  it.each(CASES)("%s", async (_n, text, check) => {
    const { a, e, short } = await run(text);
    expect(a, short).toBeTruthy();
    check(a!);
    expect(a!.cmds.length, short).toBeGreaterThan(0);
    expect(short).toMatch(/= L\d+ featurefix "[^"]+" feature="[^"]+" cause=\w+ .*verified=yes cmd="upravit /);
    expect(e!.code).toMatch(bad);
    for (const c of a!.cmds) expect((await run(`${text}\n${c}`)).short, c).not.toMatch(bad);
  }, 120_000);
  it("hrana, která sama neprojde, je jmenovaná s místem", async () => {
    // úzký hřeben 3 mm na desce: R4 na jeho hranách neprojde ani samo, na desce ano
    const { a, short } = await run('nový díl "H"\nkvádr 60 40 20\nkvádr 60 3 10 v 0 18.5 20\nzaoblit r4');
    expect(a, short).toBeTruthy();
    expect(a!.edges?.length ?? 0, short).toBeGreaterThan(0);
    for (const x of a!.edges!) expect(x.at[2]).toBeGreaterThanOrEqual(20); // jen hřeben
    expect(a!.cause).toBe("edges");
    for (const c of a!.cmds) expect((await run(`nový díl "H"\nkvádr 60 40 20\nkvádr 60 3 10 v 0 18.5 20\nzaoblit r4\n${c}`)).short, c).not.toMatch(bad);
  }, 120_000);
  it("díl v pořádku radu nedostane", async () => expect((await run('nový díl "I"\nkvádr 20 20 20\nzaoblit r2')).a).toBeUndefined(), 60_000);
});
