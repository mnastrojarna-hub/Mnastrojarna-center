/** ZV28-03: odhad jen z naměřeného postupu, jinak „neznámo“; stejná data pro větu, strojový řádek i JSON */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { timeText, WorkMeter, workJson, workLine, workText } from "./prubeh";
import { RunMeter } from "./udalosti";

beforeEach(() => setLang("cs"));
const T = 1_000_000;

describe("WorkMeter", () => {
  it("bez naměřených posunů je zbývající čas neznámý, i když jsou známá procenta", () => {
    const m = new WorkMeter();
    m.start("clash", T);
    expect(m.state(T + 3000)).toMatchObject({ pct: null, left: null, wait: "yes" });
    m.step({ op: "interference", index: 30, total: 100 }, T + 4000, "Kontroluji kolize");
    const s = m.state(T + 5000)!;
    expect(s).toMatchObject({ pct: 30, left: null, elapsed: 5, since: 1 });
    expect(workText(s)).toBe("Kontroluji kolize: 30 % · běží 5 s · kolik zbývá: neznámo – počkej");
    expect(workLine(s)).toBe("= progress state=running op=clash pct=30 elapsed=5 left=? since=1 wait=yes ask=30");
  });
  it("rovnoměrný postup dá zbývající čas; dlouhá práce řekne, kdy se zeptat", () => {
    const m = new WorkMeter();
    m.start("clash", T);
    for (let i = 0; i <= 20; i++) m.step({ op: "interference", index: i, total: 100 }, T + i * 1000);
    expect(m.state(T + 20_000)).toMatchObject({ pct: 20, left: 80, wait: "later", ask: 80 });
    for (let i = 21; i <= 60; i++) m.step({ op: "interference", index: i, total: 100 }, T + i * 1000);
    expect(m.state(T + 60_000)).toMatchObject({ pct: 60, left: 40, wait: "yes" });
    expect(workJson(m.state(T + 60_000)!)).toMatchObject({ percent: 60, remaining_s: 40, wait: "yes" });
  });
  it("odhad sleduje poslední tempo, ne průměr od začátku", () => {
    const m = new WorkMeter();
    for (let i = 0; i <= 50; i++) m.step({ op: "build", index: i, total: 100 }, T + i * 100);
    for (let i = 51; i <= 80; i++) m.step({ op: "build", index: i, total: 100 }, T + 5000 + (i - 50) * 2000);
    expect(m.state(T + 65_000)!.left).toBe(40);
  });
  it("krok mnohem delší než předchozí odhad zruší a po minutě bez posunu to řekne", () => {
    const m = new WorkMeter();
    for (let i = 0; i <= 10; i++) m.step({ op: "build", index: i, total: 20 }, T + i * 1000, "Stavím");
    expect(m.state(T + 11_000)!.left).toBe(9);
    expect(m.state(T + 30_000)!).toMatchObject({ left: null, since: 20 });
    const s = m.state(T + 90_000)!;
    expect(s.wait).toBe("unsure");
    expect(workText(s)).toContain("už 80 s se neohlásil žádný posun");
  });
  it("nová fáze se měří od začátku a polohu pohybu nepřepíšou dvojice uvnitř", () => {
    const m = new WorkMeter();
    for (let i = 0; i <= 10; i++) m.step({ op: "build", index: i, total: 11 }, T + i * 1000);
    m.step({ op: "export", index: 0, total: 4 }, T + 11_000);
    expect(m.state(T + 11_000)).toMatchObject({ pct: 0, left: null });
    for (let i = 0; i <= 10; i++) {
      m.step({ op: "asm:motion", index: i, total: 41 }, T + 20_000 + i * 1000);
      m.step({ op: "interference", index: 900, total: 1000 }, T + 20_500 + i * 1000);
    }
    expect(m.state(T + 30_500)).toMatchObject({ pct: 24, left: 31 });
  });
  it("čas pro člověka", () => expect([5, 89, 120, 4800].map(timeText)).toEqual(["5 s", "89 s", "2 min", "1 h 20 min"]));
});

describe("RunMeter", () => {
  it("řádek skriptu, krok jádra a hlášení po 10 s i bez --progress", () => {
    const r = new RunMeter();
    r.script("kvádr 10 10 10\nkolize", T);
    r.event({ t: "op-start", line: 2, op: "clash", at: T }, T);
    expect(r.due(T + 9000)).toBeNull();
    for (let i = 0; i <= 10; i++) r.event({ t: "progress", op: "interference", index: i * 10, total: 1000 }, T + i * 1000);
    const [text, line] = r.due(T + 10_000)!.split("\n");
    expect(text).toBe("řádek 2 z 2 · Kontroluji kolize – dvojice 101 z 1000: 10 % · běží 10 s · zbývá asi 90 s – čekat nemusíš, zeptej se za 90 s".replaceAll("90 s", "2 min"));
    expect(line).toMatch(/^= progress state=running op=clash pct=10 elapsed=10 left=90 .* line=2\/2$/);
    expect(r.due(T + 30_000)).toBeNull();
    expect(r.due(T + 41_000)).not.toBeNull();
    r.event({ t: "op-end", line: 2, op: "clash" }, T + 42_000);
    expect(r.due(T + 90_000)).toBeNull();
  });
  it("bez kroku jádra řekne příkaz ze skriptu a neznámo", () => {
    const r = new RunMeter();
    r.script("pevnost tlak 5", T);
    r.event({ t: "op-start", line: 1, op: "strength", at: T }, T);
    expect(r.due(T + 12_000)).toContain("pevnost tlak 5: běží 12 s · kolik zbývá: neznámo – počkej");
  });
});
