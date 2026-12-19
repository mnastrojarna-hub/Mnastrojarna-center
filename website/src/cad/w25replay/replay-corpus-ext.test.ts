/**
 * Vlna 25 kolo 6 (stopa replay): korpus determinismu přehrání – KAŽDÁ parsovatelná ukázka návodu ve třídě `external`
 * (výsledek závisí na stavu mimo dokument: QR posledního odkazu, dnešní datum). Běh A s ukázkou + předat, běh B v novém
 * procesu o tři dny později jen předat – verdikt stejný. Ostatní ukázky návodu zařadí replay-class.test.ts; ukázku každého
 * řádku AGENT_COMMANDS přehraje replay-corpus-1..4.
 */
import { afterAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { parseAgentText } from "../agent";
import { guideExamples, parses } from "./command-examples";
import { lineReplayClass } from "./replay-class";
import { baseSession, keyOf, runCase } from "./replay-corpus";
import "../ext/index";

let store: LocalStore | null = null;
afterAll(() => store?.stop());

describe.skipIf(!PHP_OK)("ukázky návodu třídy external se přehrají stejně v novém procesu", () => {
  it("A ukázka + předat → B předat (nový proces, +3 dny): stejný stav, původ, J origin, štítek STEP", async () => {
    const ex = guideExamples().filter((e) => !e.includes("\n") && parses(e) && lineReplayClass(parseAgentText(e).ops) === "external");
    expect(ex.length).toBeGreaterThan(0);
    store = await localStore();
    const base = await baseSession(store!.base);
    const bad: string[] = [];
    for (const e of ex) {
      const c = await runCase(base, store!.base, e);
      if (keyOf(c.a) !== keyOf(c.b)) bad.push(`${e}\n  A: ${keyOf(c.a)}\n  B: ${keyOf(c.b)}`);
    }
    expect(bad, `nedeterministické (${bad.length}/${ex.length}):\n${bad.join("\n")}`).toEqual([]);
  }, 1_800_000);
});
