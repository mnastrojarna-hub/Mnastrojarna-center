/**
 * Vlna 26, stopa M1 (M26-06, bod 3): fáze studie v dynamice. Dřív je dynamika tiše přeskočila – motor fáze jel od t = 0 a zapnuté /
 * potlačené vazby se nezměnily. Bod 4: hodnota vazby, kterou nepohání motor, v krocích studie (podmínka procesní operace).
 */
import { describe, expect, it } from "vitest";
import { motionRun } from "../asm-agent-kin";
import { condMateValues } from "../motion";
import { fakeEnv, press, runLines } from "../w22/w22-motion-fixture";
import type { CadDoc } from "../types";

const S = [
  'sestava vazba vzdálenost "Deska A" F1 "Rám" F2 hodnota 57,5 název "ZDVIH"',
  'sestava vazba souosost "Deska A" F3 "Rám" F3',
  'sestava vazba rovnoběžně "Deska A" F2 "Rám" F2',
  'sestava vazba vzdálenost "Přidržovač" F1 "Rám" F2 hodnota 20 název "STOJÍ"',
  'sestava vazba souosost "Přidržovač" F3 "Rám" F3',
];
const z = (d: CadDoc, res: Awaited<ReturnType<typeof motionRun>>, name: string, i: number) => res.steps[i].place[d.components!.find((c) => c.name === name)!.id].position[2];

describe("fáze v dynamice", () => {
  it("motor fáze čeká na podmínku; zapnutý zámek chytí nynější polohu, potlačená vazba přestane platit", async () => {
    const env = fakeEnv();
    const r = await runLines(press({ holder: true }), env, ...S, 'sestava vazba zámek "Přidržovač" "Deska A" název "SEVŘENÍ"', 'sestava vazba "SEVŘENÍ" potlačit',
      'pohyb fáze "Nájezd"', 'pohyb fáze "Zvedání" při vazba "ZDVIH" <= 47,5 zapnout vazba "SEVŘENÍ" potlačit vazba "STOJÍ"',
      'pohyb motor lineární vazba "ZDVIH" 57,5..47,5 pak 57,5 kroky 8 čas 0,4', "pohyb dynamika čas 0,4");
    const res = await motionRun(r.doc, env);
    expect(res.phases!.map((p) => p.reached)).toEqual([true, true]);
    expect(res.phases![1].t!).toBeCloseTo(0.2, 2);
    expect(res.steps.filter((s) => s.conflicts.length)).toHaveLength(0);
    const last = res.steps.length - 1;
    const half = res.steps.findIndex((s) => s.t >= 0.15);
    expect(z(r.doc, res, "Přidržovač", half)).toBeCloseTo(30, 2); // STOJÍ drží
    expect(z(r.doc, res, "Přidržovač", last)).toBeCloseTo(40, 1); // SEVŘENÍ veze o 10 mm výš
    expect(z(r.doc, res, "Deska A", last)).toBeCloseTo(67.5, 2);
  });
  it("motor navázaný na fázi před jejím začátkem nejede (dřív jel od t = 0)", async () => {
    const env = fakeEnv();
    const r = await runLines(press({ holder: true }), env, ...S, 'pohyb fáze "Nájezd"', 'pohyb fáze "Druhá" při vazba "ZDVIH" <= 52,5',
      'pohyb motor lineární vazba "ZDVIH" 57,5..47,5 fáze "Nájezd" kroky 8 čas 0,4', 'pohyb motor lineární vazba "STOJÍ" 20..10 čas 0,1 fáze "Druhá"', "pohyb dynamika čas 0,4");
    const res = await motionRun(r.doc, env);
    const t2 = res.phases![1].t!;
    expect(t2).toBeGreaterThan(0.05);
    const before = res.steps.filter((s) => s.t < t2 - 0.005);
    for (const s of before) expect(s.place[r.doc.components!.find((c) => c.name === "Přidržovač")!.id].position[2]).toBeCloseTo(30, 2);
    expect(z(r.doc, res, "Přidržovač", res.steps.length - 1)).toBeCloseTo(20, 1);
  });
  it("režim jen jedné fáze v dynamice (a dynamika jen jedné fáze) = výslovná chyba", async () => {
    const env = fakeEnv();
    await expect(runLines(press(), env, S[0], 'pohyb fáze "D" dynamika')).rejects.toThrow(/dynamiku nejde zapnout jen pro jednu fázi/);
  });
  it("fáze, jejíž podmínka platila už předtím, to řekne (dřív „nesplnila se“ s nesmyslnou nejbližší hodnotou)", async () => {
    const env = fakeEnv();
    const r = await runLines(press(), env, S[0], 'pohyb fáze "Nájezd"', 'pohyb fáze "Návrat" při vazba "ZDVIH" >= 28', 'pohyb motor lineární vazba "ZDVIH" 57,5..47,5 pak 57,5 kroky 8 čas 0,2');
    expect(r.log.join("\n")).toMatch(/platila už od začátku předchozí fáze/);
  });
});

describe("podmínka operace na vazbě bez motoru", () => {
  it("krok nese hodnotu vazby, i potlačené („měřicí“); vazbu s motorem ne", async () => {
    const env = fakeEnv();
    const r = await runLines(press(), env, S[0], 'sestava vazba vzdálenost "Deska A" F2 "Rám" F1 hodnota 77,5 název "MĚŘENÍ"', 'sestava vazba "MĚŘENÍ" potlačit', 'pohyb motor lineární vazba "ZDVIH" 57,5..47,5 kroky 4');
    const id = r.doc.mates!.find((m) => m.name === "MĚŘENÍ")!.id;
    const study = { ...r.doc.motion!, process: [{ id: "p", kind: "cut" as const, tool: "a", target: "b", at: { mate: id, op: "<=" as const, value: 1 } }] };
    const res = await motionRun({ ...r.doc, motion: study }, env);
    const v = res.steps.map((s) => Math.abs(s.condMates![id]));
    expect(v[0]).toBeCloseTo(77.5, 3);
    expect(v[4]).toBeCloseTo(67.5, 3);
    expect(condMateValues({ ...study, process: [{ ...study.process[0], at: { mate: study.motors[0].mate, op: "<=", value: 1 } }] }, () => 1)).toBeNull();
  });
});
