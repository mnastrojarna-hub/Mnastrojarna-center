/** ZV28-06: zaseknutý mechanismus řekne polohu, bránící vazbu, díly a co drhne; po provedení rady studie projde celá. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatShort } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { makeKernelClient } from "../kernel-client";
import type { Jam } from "./zasek";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const STROJ = `nový díl "Rám"
kvádr 100 100 10
nový díl "Deska A"
kvádr 100 100 10
nový díl "Přidržovač"
kvádr 60 60 8
nová sestava "Mechanika"
vložit "Rám" ukotvit
vložit "Deska A" v 0 0 67.5
vložit "Přidržovač" v 0 0 34.5
sestava vazba vzdálenost "Deska A" spodní "Rám" horní hodnota 57.5 název "ZDVIH"
sestava vazba vzdálenost "Přidržovač" spodní "Rám" horní hodnota 24.5 název "PEVNÁ"
sestava vazba mez-vzdálenosti "Přidržovač" horní "Deska A" spodní min 5 max 25 název "Mez"
`;

describe("ZV28-06: zaseknutý mechanismus", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const run = async (t: string) => {
    const r = await runReport(new MemoryWorkspace(), t, host());
    return { r, short: formatShort(r, { budget: Infinity, notes: true }) };
  };
  it.each(["", " na mezi chyba"])("motor za mezí%s: poloha, vazba Mez, díly a příkaz, po kterém studie projde", async (end) => {
    const { r, short } = await run(`${STROJ}pohyb motor lineární vazba "ZDVIH" 57.5..27.15 kroky 12${end}`);
    const e = r.entries.find((x) => x.code === (end ? "motion.invalid" : "motion.motor-limit"));
    expect(e, short).toBeTruthy();
    const j = e!.data as Jam;
    expect(j.motor).toBe(1);
    expect(j.mates.map((m) => m.name)).toContain("Mez");
    expect(j.parts.map((p) => p.name)).toEqual(expect.arrayContaining(["Deska A", "Přidržovač"]));
    if (!end) expect(j.reached).toBeCloseTo(37.5, 2); // 24,5 + 8 + 5
    expect(e!.text).toMatch(/díly: .*„Deska A“ \[0; 0; \d+.*rada: zkrať rozsah \(pohyb motor lineární vazba 1 57\.5\.\./);
    expect(short).toMatch(/ jam=step:\d+,t:[\d.]+,motor:1,want:[\d.]+,reached:[\d.]+ jam-mates=[\d,]+ jam-parts="[^"]*Deska A/);
    const again = await run(`${STROJ}${j.cmd}`);
    expect(again.short).not.toMatch(/jam=|motion\.(motor-limit|invalid|conflict)/);
  }, 120_000);
  it("díly, které se v poloze zaseknutí kříží, jmenuje s místem", async () => {
    // Mez 0 až 25 dovolí dojet na dotyk; kostka na desce přitom drhne o přidržovač
    const { r, short } = await run(`nový díl "Zub"\nkvádr 10 10 10\n${STROJ.replace("min 5", "min 2")}vložit "Zub" v 20 20 57.5\nsestava vazba zámek "Zub" "Deska A"\npohyb motor lineární vazba "ZDVIH" 57.5..27.15 kroky 30 kolize`);
    const j = r.entries.find((x) => x.code === "motion.motor-limit")?.data as Jam | undefined;
    expect(j, short).toBeTruthy();
    expect(j!.rub.map((x) => [x.a, x.b].sort().join("×")), short).toContain("Přidržovač×Zub");
    expect(j!.rub[0].at).toHaveLength(3);
  }, 120_000);
});
