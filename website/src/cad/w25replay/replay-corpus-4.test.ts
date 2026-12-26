/**
 * Vlna 25 kolo 6 (stopa replay): korpus determinismu přehrání deníku, díl 4/4 – viz replay-corpus.ts. Místní úložiště
 * odkazů (php -S 127.0.0.1, kopie store.php), žádná síť ven, žádná hlášení.
 */
import { afterAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { baseSession, keyOf, rowsPart, runCase } from "./replay-corpus";

let store: LocalStore | null = null;
afterAll(() => store?.stop());

describe.skipIf(!PHP_OK)("přehrání deníku je deterministické pro každý příkaz (díl 4/4)", () => {
  it("běh A s příkazem + předat → běh B jen předat: stav, původ, J open/origin a štítek STEP stejné", async () => {
    store = await localStore();
    const share = store!.base;
    const base = await baseSession(share);
    const bad: string[] = [];
    for (const r of rowsPart(3, 4)) {
      expect(r.example, `řádek bez ukázky v návodu: ${r.row}`).toBeTruthy();
      const c = await runCase(base, share, r.example!);
      const ka = keyOf(c.a);
      const kb = keyOf(c.b);
      if (ka !== kb) bad.push(`${r.head} ⟵ ${r.example}\n  A: ${ka}\n  B: ${kb}\n  B říká: ${c.outB.split("\n").filter((l) => /^[✗⚠] /.test(l)).join(" | ").slice(0, 400)}`);
    }
    expect(bad, `nedeterministické přehrání (${bad.length}):\n${bad.join("\n")}`).toEqual([]);
  }, 1_800_000);
});
