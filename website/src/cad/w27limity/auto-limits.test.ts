/** W27: meze běhu, které uživatel nezadal – paměť podle stroje, čas podle postupu výpočtu. */
import { describe, expect, it } from "vitest";
import { parseArgs } from "../cli/args";
import { autoMaxMem, limitWords, nextDeadline } from "./auto-limits";

describe("meze běhu bez voleb", () => {
  it("paměť: polovina stroje v rozsahu 2048 až 6144 MB, ne víc než 70 % volné", () => {
    const m = (totalMB: number, free: number, cgroupMB: number | null = null) => autoMaxMem({ totalMB, cgroupMB }, free);
    expect(m(16_000, 14_000)).toBe(6144);
    expect(m(8_000, 7_000)).toBe(4000);
    expect(m(64_000, 60_000)).toBe(6144);
    expect(m(64_000, 60_000, 8_000)).toBe(4000); // kontejner
    expect(m(16_000, 5_000)).toBe(3500); // paměť drží jiný program
    expect(m(4_000, 1_000)).toBe(2048); // jako dřív
  });
  it("čas: posun podle poslední známky postupu, strop celého běhu", () => {
    const call = { timeoutSec: 300, extendTo: 3_600_000 };
    expect(nextDeadline(call, 290_000, 300_000)).toBe(590_000);
    expect(nextDeadline(call, 0, 300_000)).toBeNull(); // 300 s bez postupu
    expect(nextDeadline(call, 3_500_000, 3_550_000)).toBe(3_600_000);
    expect(nextDeadline(call, 3_599_000, 3_600_000)).toBeNull();
    expect(nextDeadline({ timeoutSec: 300 }, 290_000, 300_000)).toBeNull(); // zadané --timeout
  });
  it("vnitřní běh ověření dostane jen zadané meze", () => {
    const a = (...x: string[]) => limitWords(parseArgs(["overit", "a.step", "b.txt", ...x]) as never);
    expect(a()).toEqual([]);
    expect(a("--timeout", "60")).toEqual(["--timeout", "60"]);
    expect(a("--max-mem", "3000")).toEqual(["--max-mem", "3000"]);
  });
});
