/** KT28-13: ověření pohybu proti kritériu – zdvih a natočení ručně spočitatelné; bez kritéria nebo po změně sestavy NEOVĚŘENO. */
import { afterEach, describe, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import { setLang } from "../i18n";
import type { CadDoc } from "../types";
import { fakeEnv, press, runLines } from "../w22/w22-motion-fixture";
import { agentState } from "../engine/agent-state";
import { messageState } from "../w25msg2/msg-state";
import { strokeOf, turnOf } from "./motion-proof";
import { dimsOf, physicsOf } from "./verdict-parts";

afterEach(() => setLang("cs"));
const Z = 'sestava vazba vzdálenost "Deska A" F1 "Rám" F2 hodnota 57,5 název "ZDVIH"';
const MOTOR = 'pohyb motor lineární vazba "ZDVIH" 57,5..27,5 kroky 6 čas 1';
const J = (d: CadDoc) => agentState({ stopped: false, ok: true, counts: { errors: 0, warnings: 0 }, docs: [], files: [], entries: [] } as never, d);

describe("KT28-13: doklad pohybu", () => {
  it("bez kritéria neověřeno: řádek studie, physics=unchecked v J a verified=0", async () => {
    const r = await runLines(press({}), fakeEnv(), Z, MOTOR);
    expect(r.last.log.join("\n")).toMatch(/Pohyb: NEOVĚŘENO – zadej, co má vyjít/);
    const a = J(r.doc);
    expect(a.verdicts).toMatchObject({ physics: "unchecked", dims: "none" });
    expect(a.verified).toBe(false);
    expect(a.header[0]).toMatch(/ rev=\S+ physics=unchecked$/);
    expect(a.header[1]).toMatch(/pohyb neověřen/);
    expect(messageState("hotovo", a.header[0]).state).toBe("k-potvrzeni");
    // ověření bez kritéria čísla vypíše, ale verdikt zůstává neověřeno
    const p = await runLines(r.doc, fakeEnv(), "pohyb ověřit");
    expect(p.doc.motion!.proof).toMatchObject({ state: "unchecked", checks: [], mate: { dev: 0 } });
    expect(physicsOf(p.doc)).toBe("unchecked");
  });
  it("zdvih 57,5 − 27,5 = 30 mm: kritérium splněno, vazby bez chyby, poloviční krok dá totéž → physics=ok; změna motoru doklad zruší", async () => {
    const r = await runLines(press({}), fakeEnv(), Z, MOTOR, 'pohyb kritérium "Deska A" zdvih 30 ±0,1', "pohyb ověřit");
    const p = r.doc.motion!.proof!;
    expect(p.state).toBe("ok");
    expect(p.checks[0]).toMatchObject({ name: "Deska A", kind: "stroke", value: 30, tol: 0.1, ok: true });
    expect(p.checks[0].got).toBeCloseTo(30, 6);
    expect(p.mate.dev).toBeLessThan(1e-5);
    expect(p.step).toMatchObject({ same: 7 });
    expect(p.step.diff).toBeLessThan(1e-6);
    expect(p.step.tol).toBeCloseTo(0.3, 6); // 1 % z 30 mm
    expect(r.last.log.join("\n")).toMatch(/✓ Pohyb OVĚŘEN podle zadaného kritéria\n ✓ „Deska A“ zdvih 30 mm \(má být 30 mm ±0,1\)/);
    expect(String(r.last.kv)).toMatch(/^motion\.proof physics=ok criteria=1 met=1 got=30mm mate\.err=0mm step\.diff=0mm step\.tol=0\.3mm state=/);
    expect(J(r.doc).header[0]).toMatch(/ physics=ok$/);
    const s = await runLines(r.doc, fakeEnv(), 'pohyb motor lineární vazba "ZDVIH" 57,5..37,5 kroky 6 čas 1');
    expect(physicsOf(s.doc)).toBe("unchecked");
    expect(s.last.log.join("\n")).toMatch(/sestava nebo studie se od ověření změnila/);
    const f = await runLines(s.doc, fakeEnv(), "pohyb ověřit");
    expect(f.doc.motion!.proof).toMatchObject({ state: "fail" });
    expect(f.codes.at(-1)).toMatchObject({ code: "motion.proof-fail" });
    expect(f.last.log.join("\n")).toMatch(/⚠ „Deska A“ zdvih 20 mm \(má být 30 mm ±0,1\)/);
    expect(J(f.doc).verified).toBe(false);
    const del = await runLines(f.doc, fakeEnv(), "pohyb kritérium smazat");
    expect(del.doc.motion!.check).toBeUndefined();
    expect(del.doc.motion!.proof).toBeUndefined();
  });
  it("zdvih tam a zpět ze středu a natočení přes 360°; chyby zadání; EN a DE", async () => {
    const pl = (x: number, rz = 0) => ({ position: [x, 0, 0] as [number, number, number], rotation: [0, 0, rz] as [number, number, number] });
    const res = { steps: [0, 10, 0, -10, 0].map((x, i) => ({ i, t: i, place: { a: pl(x, [0, 90, 180, -90, 0][i]) } })) } as never;
    expect(strokeOf(res, "a")).toBe(20);
    expect(turnOf(res, "a")).toBeCloseTo(360, 6);
    await expect(runLines(press({}), fakeEnv(), "pohyb ověřit")).rejects.toThrow(/nemá pohybovou studii/);
    await expect(runLines(press({}), fakeEnv(), Z, MOTOR, 'pohyb kritérium "Deska A" 30')).rejects.toThrow(/pohyb kritérium "díl" zdvih/);
    const en = await runLines(press({}), fakeEnv(), Z, MOTOR, 'motion criterion "Deska A" stroke 30 tol 0.2');
    expect(en.doc.motion!.check).toMatchObject([{ kind: "stroke", value: 30, tol: 0.2 }]);
    const de = await runLines(press({}), fakeEnv(), Z, MOTOR, 'bewegung kriterium "Deska A" drehung 0');
    expect(de.doc.motion!.check).toMatchObject([{ kind: "turn", value: 0, tol: 0.5 }]);
  });
  it("export skriptu nese kritérium, ne doklad", async () => {
    const r = await runLines(press({}), fakeEnv(), Z, MOTOR, 'pohyb kritérium "Deska A" zdvih 30 ±0,2', "pohyb ověřit");
    expect(docToScript(r.doc).text).toMatch(/^pohyb kritérium #\d+ zdvih 30 tolerance 0[.,]2$/m);
    expect(docToScript(r.doc).text).not.toMatch(/ověřit/);
  });
  it("kóty zvlášť: výkres bez předlohy neověřeno, předloha s chybějící kótou missing", () => {
    const d = press({});
    expect(dimsOf(d)).toBe("none");
    expect(dimsOf({ ...d, drawings: [{} as never] })).toBe("unchecked");
    expect(dimsOf({ ...d, refList: { protocol: { counts: { missing: 1, mismatch: 0 } } } as never })).toBe("missing");
    expect(dimsOf({ ...d, refList: { protocol: { counts: { missing: 0, mismatch: 0 } } } as never })).toBe("ok");
  });
});
