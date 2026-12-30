/** KT28-15 se skutečným jádrem: soukolí z průvodce mají správný smysl – osy skutečných válcových děr, kuželové i šnekové pravé a levé. */
import { beforeAll, describe, expect, it } from "vitest";
import "../ext/index";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { formatConsole } from "../engine/protocol";
import type { EngineHost } from "../engine/host";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const CASES: [string, string][] = [
  ["soukolí čelní m 2 z1 18 z2 36", "točí se proti sobě · vnější ozubení ✓"],
  ["soukolí vnitřní m 2 z1 18 z2 60", "točí se souhlasně · vnitřní ozubení ✓"],
  ["soukolí kuželové m 2 z1 18 z2 30", "kuželové soukolí ✓"],
  ["soukolí šnek m 2 q 10 z1 2 z2 30", "šnekové soukolí ✓"],
  ["soukolí šnek m 2 q 10 z1 2 z2 30 levé", "šnekové soukolí ✓"],
];
describe("KT28-15: soukolí z průvodce se skutečným jádrem", () => {
  it.each(CASES)("%s → %s", async (cmd, want) => {
    const ws = new MemoryWorkspace();
    const out = formatConsole(await runScript(ws, `${cmd}\nsestava smysl`, host()));
    const line = out.split("\n").filter((l) => /^ [✓✗·] vazba 1: /.test(l));
    expect(line).toHaveLength(1);
    expect(line[0]).toMatch(/^ ✓ vazba 1: /);
    expect(line[0].endsWith(want), line[0]).toBe(true);
    expect(out).not.toMatch(/nesedí/);
  }, 240_000);
});
