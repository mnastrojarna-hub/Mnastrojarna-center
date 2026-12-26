/**
 * Vlna 24, kolo 4, stopa m – REG-2-4 (kontrola kola 3, QA2-08): odmítnutý řádek `skica XY: obdélník 30 20 zaoblení-rohů 15`
 * (✗ parse.error, zaoblení se nevejde) nesmí v modelu založit prázdnou „Skica 1“; další skica dostane název „Skica 1“
 * a entity na dalším řádku bloku ohlásí, že skica z odmítnutého řádku nevznikla.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseAgentText } from "../agent";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string) => finalizeReport(await runReport(new MemoryWorkspace(), text, host()), { full: true });

describe("REG-2-4: odmítnutý řádek skici nezaloží prázdnou skicu", () => {
  it("rozbor: řádek s chybnou entitou nedá žádnou operaci skici", () => {
    const p = parseAgentText("skica XY: obdélník 30 20 zaoblení-rohů 15");
    expect(p.errors).toHaveLength(1);
    expect(p.errors[0].message).toMatch(/Zaoblení R15 se do obdélníku 30 × 20 nevejde/);
    expect(p.ops).toEqual([]);
  });

  it("běh: díl má po odmítnutém řádku jen kvádr, další skica je „Skica 1“ a navazující entita ohlásí nevzniklou skicu", { timeout: 300_000 }, async () => {
    const r = await run(["kvádr 50 40 10", "skica XY: obdélník 30 20 zaoblení-rohů 15", "kružnice 5", "stav", "skica XY: obdélník 30 20 zaoblení-rohů 5", "stav"].join("\n"));
    const full = r.full ?? "";
    expect(full).toMatch(/✗ L2 parse\.error .*Zaoblení R15 se do obdélníku 30 × 20 nevejde/);
    expect(full).toMatch(/✗ L3 .*skica z řádku 2 nevznikla/);
    expect(full).toMatch(/= L4 status "Nový díl" part feat=1\/0\/0 /);
    expect(full).not.toMatch(/0 entit/);
    expect(full).toMatch(/= L6 status "Nový díl" part feat=2\/0\/0 /);
    expect(full).toMatch(/2\. Skica 1 \[sketch, id \w+\] ✓ – rovina XY, 1 entit/);
  });
});
