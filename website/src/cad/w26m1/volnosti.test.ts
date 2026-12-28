/** Vlna 26, stopa M1 (M26-06, bod 2): stupně volnosti sestavy z rovnic vazeb – příkaz `sestava volnosti` (cs / en / de). */
import { afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { fakeEnv, press, runLines } from "../w22/w22-motion-fixture";
import { nullSpace } from "./volnosti";

afterEach(() => setLang("cs"));
const Z = 'sestava vazba vzdálenost "Deska A" F1 "Rám" F2 hodnota 57,5 název "ZDVIH"';
const OSA = 'sestava vazba souosost "Deska A" F3 "Rám" F3';

describe("stupně volnosti sestavy", () => {
  it("bez vazeb 6; Vzdálenost nechá 3, se Souosostí 1; samotná Souosost 2", async () => {
    const none = await runLines(press(), fakeEnv(), "sestava volnosti");
    expect(none.kv).toMatch(/dof=6 free=1\/2/);
    const a = await runLines(press(), fakeEnv(), Z, "sestava volnosti");
    expect(a.kv).toMatch(/dof=3 free=1\/2/);
    expect(a.last.log.join("\n")).toMatch(/„Deska A“: 3 – posuv X, posuv Y, natočení kolem Z/);
    const b = await runLines(press(), fakeEnv(), Z, OSA, "sestava stupně volnosti");
    expect(b.last.log.join("\n")).toMatch(/„Deska A“: 1 – natočení kolem Z$/m);
    const c = await runLines(press(), fakeEnv(), OSA, "assembly degrees of freedom");
    expect(c.last.log.join("\n")).toMatch(/„Deska A“: 2 – posuv Z, natočení kolem Z/);
  });
  it("mez volnost nebere, jen ji omezuje; zámek dá tuhý celek; potlačená vazba se nepočítá; dokument beze změny", async () => {
    const r = await runLines(press({ holder: true }), fakeEnv(), Z, OSA, 'sestava vazba zámek "Přidržovač" "Deska A" název "SEVŘENÍ"', "sestava volnosti");
    expect(r.kv).toMatch(/dof=1 free=2\/3/);
    expect(r.last.changed).toBe(false);
    const off = await runLines(r.doc, fakeEnv(), 'sestava vazba "SEVŘENÍ" potlačit', "sestava volnosti");
    expect(off.kv).toMatch(/dof=7 /);
    const lim = await runLines(press(), fakeEnv(), 'sestava vazba mez vzdálenosti "Deska A" F1 "Rám" F2 min 10 max 60 název "DOSED"', "sestava volnosti");
    expect(lim.last.log.join("\n")).toMatch(/„Deska A“: 4 – posuv X, posuv Y, posuv Z, natočení kolem Z · omezuje mez: „DOSED“/);
  });
  it("plně určená sestava = 0; EN a DE", async () => {
    const lock = 'sestava vazba zámek "Deska A" "Rám"';
    expect((await runLines(press(), fakeEnv(), lock, "sestava volnosti")).kv).toMatch(/dof=0 free=0\/2/);
    setLang("en");
    expect((await runLines(press(), fakeEnv(), Z, "assembly freedom")).last.log.join("\n")).toMatch(/Degrees of freedom: 3[\s\S]*translation X, translation Y, rotation about Z/);
    setLang("de");
    expect((await runLines(press(), fakeEnv(), Z, "baugruppe freiheitsgrade")).last.log.join("\n")).toMatch(/Freiheitsgrade: 3[\s\S]*Verschiebung X/);
  });
  it("KT28-14: pohybová studie sama řekne volný posuv, který nic neřídí; motor nebo mez ho odstraní", async () => {
    const loose = (r: Awaited<ReturnType<typeof runLines>>) => (r.last.codes ?? []).filter((c) => c.code === "motion.loose");
    const turn = 'pohyb motor rotační "Deska A" 0..90 kroky 4';
    const a = await runLines(press(), fakeEnv(), OSA, turn);
    expect(loose(a)).toHaveLength(1);
    expect(loose(a)[0].args).toEqual(["„Deska A“ (posuv Z)"]);
    expect(loose(await runLines(press(), fakeEnv(), Z, OSA, turn))).toEqual([]);
    expect(loose(await runLines(press(), fakeEnv(), OSA, 'sestava vazba mez vzdálenosti "Deska A" F1 "Rám" F2 min 10 max 60', turn))).toEqual([]);
  });
  it("nulový prostor: závislé řádky hodnost nezvýší", () => {
    expect(nullSpace([[1, 0, 0], [2, 0, 0], [0, 1, 1]], 3)).toHaveLength(1);
    expect(nullSpace([], 2)).toHaveLength(2);
  });
});
