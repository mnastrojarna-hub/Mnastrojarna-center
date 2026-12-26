/**
 * Vlna 25 kolo 19, N19-04: mez hlídače paměti CLI nikdy nad pamětí stroje / kontejneru – jinak proces zabije systém
 * (kód 137, bez PDF a bez hlášky) dřív, než hlídač ✗ run.memory ohlásí; zabitý běh nese v hlášení paměť a radu.
 */
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { killedIssue } from "../w25obejit18/run-record";
import { machineStarved } from "../w26pohyb/mem-start";
import { retryMemoryHint, cgroupLimitMB, effectiveMaxMem, killedMemoryHint } from "./mem-budget";

describe("N19-04 – paměťový rozpočet běhu", () => {
  it("--max-mem 0 / nad pamětí stroje se sníží na 85 % (cgroup i RAM) a CLI to řekne", () => {
    setLang("cs");
    const p = { totalMB: 16000, cgroupMB: 3000 };
    const r0 = effectiveMaxMem(0, p);
    expect(r0.mb).toBe(2550);
    expect(r0.note).toMatch(/mez paměti běhu snížena na 2550 MB \(--max-mem 0 \(bez meze\) je nad pamětí stroje 3000 MB\) – při vyčerpání skončí běh srozumitelně ✗ run\.memory, ne zabitím procesu \(kód 137\)/);
    expect(effectiveMaxMem(8192, p).mb).toBe(2550);
    expect(effectiveMaxMem(2048, p)).toEqual({ mb: 2048 }); // v rozpočtu beze změny, bez řádku
    expect(effectiveMaxMem(2048, { totalMB: 16000, cgroupMB: null })).toEqual({ mb: 2048 });
  });
  it("mez cgroup v2 / v1; „max“ = bez meze", () => {
    expect(cgroupLimitMB((f) => (f.endsWith("memory.max") ? "3221225472\n" : null))).toBe(3072);
    expect(cgroupLimitMB((f) => (f.endsWith("memory.max") ? "max\n" : f.endsWith("limit_in_bytes") ? "2147483648" : null))).toBe(2048);
    expect(cgroupLimitMB(() => "9223372036854771712")).toBeNull();
  });
  it("zabitý běh: hlášení nese RSS, řádek radí rozdělit list", () => {
    setLang("cs");
    const run = { pid: 1, started: "", at: "", line: 7, op: "drawing", errors: [], friction: [], out: "/x", rssMB: 2900 };
    expect(killedIssue(run, "0.1.0").actual).toMatch(/rss=2900MB/);
    expect(killedMemoryHint(2900, { totalMB: 3000, cgroupMB: null })).toMatch(/nejspíš vyčerpaná paměť \(velký list, A0 sestavy\) – rozdělte list nebo exportujte po listech/);
    expect(killedMemoryHint(300, { totalMB: 3000, cgroupMB: null })).toBe("");
  });
});

describe("vlna 26 (M1): mez --max-mem, se kterou jde běh zopakovat", () => {
  const p = { totalMB: 16000, cgroupMB: null };
  it("stroj dovolí víc → číslo; nedovolí → rozdělit; nikdy nad rozpočet stroje", () => {
    expect(retryMemoryHint(2048, 2049, 7000, p)).toMatch(/--max-mem 7168$/);
    expect(retryMemoryHint(2048, 2049, 500, p)).toMatch(/rozdělte práci na menší běhy/);
    expect(retryMemoryHint(2048, 2049, 60000, p)).toMatch(/--max-mem 13568$/);
  });
  it("stroji dochází paměť: velký běh se zastaví sám; malý nebo dost paměti ne", () => {
    expect(machineStarved(200, 3000)).toBe(true);
    expect(machineStarved(200, 300)).toBe(false);
    expect(machineStarved(900, 3000)).toBe(false);
    expect(machineStarved(0, 3000)).toBe(false); // nečitelné /proc/meminfo
  });
});
