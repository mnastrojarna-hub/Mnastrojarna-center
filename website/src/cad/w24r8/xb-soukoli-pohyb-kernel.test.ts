/**
 * Vlna 24, kolo 8 (xb) – RES7-XV-PAIR08-POHYB se skutečným jádrem (engine + runReport, jako CLI):
 *  - `soukolí šnek m 2 q 8 z1 4 z2 28 uložení` → 4 komponenty (šnek, kolo, ložisko šneku, čep kola), 5 vazeb ok, statická
 *    kolize 0; `pohyb kolize diskrétně` + `pohyb motor rotační "Šnek m2 q8 z4" 0..90 kroky 4 kolize` → šnek 90°, kolo 12,857°
 *    (jedna rozteč), průnik nad 0,001 mm³ v žádné z 5 poloh (clash.steps=0/5, real=0), bez chyby;
 *  - bez uložení: motor ✗ s přesným příkazem `soukolí šnek m 2 q 8 z1 4 z2 28 uložení` (dřív jen „nemá vazbu Závěs“).
 * Čisté části (skript, rozbor textu, zpětný příkaz) testuje xb-soukoli-pohyb.test.ts.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import "../ext/index";
import "../feat/index";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const WORM = "Šnek m2 q8 z4";
const WHEEL = "Šnekové kolo m2 z28";

describe("RES7-XV-PAIR08-POHYB – pohyb šnekového soukolí textem (jádro)", () => {
  it("soukolí … uložení: 5 vazeb ok, kolize 0; motor na šnek 0..90° ve 4 krocích s kolizemi – žádný průnik v 5 polohách, kolo o jednu rozteč", async () => {
    const script = ["soukolí šnek m 2 q 8 z1 4 z2 28 uložení", "kolize", "pohyb kolize diskrétně", `pohyb motor rotační "${WORM}" 0..90 kroky 4 kolize`, "pohyb detail"].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    const errors = rep.entries.filter((e) => e.level === "error").map((e) => e.text);
    expect(errors).toEqual([]);
    const txt = rep.entries.map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n");
    // uložení: ložisko šneku a čep kola, ukotvené, závěsy ok
    expect(txt).toMatch(/vazba Závěs „Šnek m2 q8 z4“ F\d+ → „Ložisko Šnek m2 q8 z4“ F\d+: ok/);
    expect(txt).toMatch(/vazba Závěs „Šnekové kolo m2 z28“ F\d+ → „Čep Šnekové kolo m2 z28“ F\d+: ok/);
    // protokol soukolí řekne další krok
    expect(txt).toContain('pohyb hned (vazby Závěs): pohyb motor rotační "Šnek m2 q8 z4" 0..90 kroky 12');
    const clash = rep.entries.find((e) => e.code === "clash");
    expect(clash?.text).toMatch(/total=0 .*real=0/);
    const mo = rep.entries.filter((e) => /motion steps=4 /.test(e.text)).pop();
    expect(mo?.text).toMatch(/clash\.steps=0\/5 .*real=0/);
    expect(mo?.text).toMatch(/clash\.mode=discrete/);
    expect(rep.entries.filter((e) => e.code === "clash.real")).toEqual([]);
    expect(txt).toMatch(/„Šnek m2 q8 z4“: Δ 0 mm · natáčí se 90°/);
    expect(txt).toMatch(/„Šnekové kolo m2 z28“: Δ 0 mm · natáčí se 12,857°/);
    expect(txt).toMatch(/Vazby splněny ve všech krocích/);
  }, 900_000);

  it("bez uložení: rotační motor na šnek ✗ s přesným příkazem soukolí … uložení", async () => {
    const script = ["soukolí šnek m 2 q 8 z1 4 z2 28", `pohyb motor rotační "${WORM}" 0..90 kroky 4`].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    const err = rep.entries.filter((e) => e.level === "error").map((e) => e.text);
    expect(err).toHaveLength(1);
    expect(err[0]).toMatch(/komponenta „Šnek m2 q8 z4“ nemá vazbu Závěs, Souosost ani Šroub/);
    expect(err[0]).toContain("vytvoří příkaz: soukolí šnek m 2 q 8 z1 4 z2 28 uložení");
    expect(err[0]).toContain("pohyb kolize diskrétně");
    expect(rep.entries.some((e) => e.text.includes(WHEEL))).toBe(true);
  }, 300_000);
});
