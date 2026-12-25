/**
 * Vlna 26 (noční oprava 24. 12.) – `run.killed` a hlášení agenta o velké sestavě (N22-13): záznam rozběhnutého běhu nese
 * fázi, posun průběhu, čas v operaci a paměť z doby těsně před zabitím (zapisuje se i během dlouhé operace) a konec výpisu
 * dokončených řádků – další volání `mncad` je vypíše, takže se výsledky před zabitím neztratí.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../i18n";
import { killedIssue, killedTailLines, killedWhere, RUN_FILE, runBegin, takeKilledRuns, TAIL_LINES } from "../w25obejit18/run-record";

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-killed-"));
  dirs.push(d);
  return d;
};
afterEach(() => {
  vi.useRealTimers();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
/** záznam běhu ve složce jako po zabití procesu: PID, který neexistuje */
const kill = (out: string) => {
  const f = path.join(out, RUN_FILE);
  const all = JSON.parse(fs.readFileSync(f, "utf8")) as Record<string, { pid: number }>;
  const dead = Object.fromEntries(Object.values(all).map((r) => ["4194000", { ...r, pid: 4194000 }]));
  fs.writeFileSync(f, JSON.stringify(dead));
};

describe("run.killed – kde a jak dlouho běh stál", () => {
  it("záznam nese fázi, posun průběhu, čas v operaci a běhu, dokončený řádek; hlášení je uvádí", () => {
    setLang("cs");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T10:00:00Z"));
    const out = tmp();
    const rec = runBegin(out);
    rec.event({ t: "op-start", line: 1, op: "feature" });
    rec.event({ t: "op-end", line: 1, op: "feature", entries: [{ level: "ok", line: 1, text: "Kvádr 1 přidán" }] });
    vi.setSystemTime(new Date("2026-12-24T10:00:05Z"));
    rec.event({ t: "op-start", line: 2, op: "out:export" });
    rec.event({ t: "progress", op: "out:export", phase: "convert", index: 12, total: 400 });
    // dlouhá operace: žádná událost, jen časovač hlavního vlákna
    vi.setSystemTime(new Date("2026-12-24T10:01:05Z"));
    rec.tick();
    kill(out);
    const [r] = takeKilledRuns([out]);
    expect(r).toBeTruthy();
    expect(r.line).toBe(2);
    expect(killedWhere(r)).toBe("phase=convert · item=12/400 · in-op=60s · run=65s · done=L1");
    const issue = killedIssue(r, "0.1.0");
    expect(issue.code).toBe("run.killed");
    expect(issue.actual).toMatch(/rss=\d+MB · phase=convert · item=12\/400 · in-op=60s · run=65s · done=L1/);
    // text výsledků se do hlášení nedostane (jen místní výpis)
    expect(JSON.stringify(issue)).not.toMatch(/Kvádr 1/);
  });

  it("výsledky dokončených řádků zabitého běhu vypíše další volání (nejvýš posledních 40, dlouhý řádek zkrácen)", () => {
    setLang("cs");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T11:00:00Z"));
    const out = tmp();
    const rec = runBegin(out);
    for (let i = 1; i <= 45; i++) rec.event({ t: "op-end", line: i, op: "measure", entries: [{ level: "measure", code: "measure", line: i, text: `value=${i}` }] });
    rec.event({ t: "op-end", line: 46, op: "out:export", entries: [{ level: "ok", line: 46, text: "soubor zapsán " + "x".repeat(500) }, { level: "warn", code: "drawing.overlap", line: 46, text: "překryv\ndruhý řádek" }] });
    rec.event({ t: "op-start", line: 47, op: "check" });
    vi.setSystemTime(new Date("2026-12-24T11:00:02Z"));
    rec.tick();
    kill(out);
    const [r] = takeKilledRuns([out]);
    expect(r.tail).toHaveLength(TAIL_LINES);
    const lines = killedTailLines(r);
    expect(lines[0]).toMatch(/run\.killed: zabitý běh \(PID 4194000\) stál na L47 \(check\)/);
    expect(lines[1]).toMatch(/výsledky jeho dokončených řádků \(posledních 40\)/);
    expect(lines).toContain("  = L45 measure value=45");
    expect(lines).toContain("  ⚠ L46 drawing.overlap překryv");
    expect(lines.some((l) => l.startsWith("  ✓ L46 soubor zapsán") && l.endsWith("…") && l.length <= 303)).toBe(true);
    expect(lines.join("\n")).not.toMatch(/value=7\b/);
    // záznam se po převzetí odebere
    expect(fs.existsSync(path.join(out, RUN_FILE))).toBe(false);
  });

  it("řádný konec záznam smaže – nic se nehlásí", () => {
    const out = tmp();
    const rec = runBegin(out);
    rec.event({ t: "op-start", line: 1, op: "check" });
    rec.tick();
    rec.end();
    expect(takeKilledRuns([out])).toEqual([]);
  });
});
