/**
 * Kolo 19 (pravda): N19-22 – `mncad overit` zná --timeout / --max-mem jako `run` a po vypršení vrátí postup obnovy;
 * N19-05 – ✗ run.timeout jmenuje poslední operaci, čas v ní, čas od posledního posunu a poslední použitelný soubor,
 * `--progress` po 5 s ukazuje fázi, číslo prvku a čas od posledního posunu.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseArgs, type RunArgs, type VerifyArgs } from "../cli/args";
import { cmdVerify } from "../cli/overit";
import type { Io } from "../cli/main";
import { ProgressTicker, stallDetail, verifyRecovery } from "./timeout-detail";

describe("N19-22: overit --timeout / --max-mem", () => {
  it("parser přijme --timeout a --max-mem, výchozí = run", () => {
    const a = parseArgs(["overit", "a.step", "b.txt", "--timeout", "20", "--max-mem", "999"]) as VerifyArgs;
    expect(a.timeout).toBe(20);
    expect(a.maxMem).toBe(999);
    const d = parseArgs(["overit", "a.step", "b.txt"]) as VerifyArgs;
    expect(d.timeout).toBe(300);
    expect(d.maxMem).toBe(2048);
  });

  it("limity se předají do běhu a po vypršení (kód 5) přijde postup obnovy", async () => {
    setLang("cs");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "n1922-"));
    try {
      fs.writeFileSync(path.join(dir, "a.step"), "x");
      fs.writeFileSync(path.join(dir, "b.txt"), "kvádr 1 1 1\n");
      const err: string[] = [];
      let seen: RunArgs | null = null;
      const io = { cwd: dir, env: {}, stdout: () => undefined, stderr: (s: string) => err.push(s), entry: "" } as unknown as Io;
      const a = parseArgs(["overit", "a.step", "b.txt", "--timeout", "7", "--max-mem", "1500"]) as VerifyArgs;
      const code = await cmdVerify(a, io, async (r) => {
        seen = r;
        return 5;
      });
      expect(code).toBe(5);
      expect(seen!.timeout).toBe(7);
      expect(seen!.maxMem).toBe(1500);
      expect(err.join("\n")).toMatch(/ověření nedoběhlo v limitu 7 s – výstup zůstává NEOVĚŘENO, nic nepředávej; zopakuj: mncad overit "a\.step" "b\.txt" --timeout 600/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("postup obnovy: čas, paměť, jinak nic", () => {
    setLang("cs");
    expect(verifyRecovery(5, 400, 2048, "o.step", "j.txt")).toMatch(/--timeout 800/);
    expect(verifyRecovery(6, 300, 3000, "o.step", "j.txt")).toMatch(/limit paměti 3000 MB.*--max-mem 6000/);
    expect(verifyRecovery(1, 300, 2048, "o.step", "j.txt")).toBeNull();
  });
});

describe("N19-05: detail zásahu hlídače a průběh", () => {
  it("poslední operace, čas v ní, od posledního posunu, poslední použitelný soubor", () => {
    setLang("cs");
    const t0 = 1_000_000;
    const d = stallDetail({ inFlight: { line: 5, op: "export:step", at: t0 }, files: [], progressAt: t0 + 30_000, snap: { line: 4 } }, t0 + 42_000, "out/session.mncad-ws");
    expect(d.text).toBe(" – poslední operace L5 export:step běžela 42 s, od posledního posunu průběhu 12 s; poslední použitelný soubor: out/session.mncad-ws (relace po řádku 4)");
    expect(d.data).toEqual({ line: 5, op: "export:step", inOpSec: 42, sinceProgressSec: 12, lastFile: "out/session.mncad-ws (relace po řádku 4)" });
    // bez snímku: poslední zapsaný výstup, který neselhal kontrolou
    const e = stallDetail({ inFlight: { line: null, op: "out:pdf", at: t0 }, files: [{ name: "a.step", check: { ok: true, text: "" } }, { name: "b.step", check: { ok: false, text: "" } }] }, t0 + 3_000, "s");
    expect(e.text).toBe(" – poslední operace L- out:pdf běžela 3 s, od posledního posunu průběhu 3 s; poslední použitelný soubor: a.step");
    expect(stallDetail({ inFlight: null, files: [] }, t0, "s").text).toBe(" – použitelný soubor zatím žádný");
  });

  it("--progress po 5 s: fáze, číslo prvku a čas od posledního posunu", () => {
    setLang("cs");
    const t = new ProgressTicker();
    const t0 = 2_000_000;
    t.event({ t: "op-start", line: 3, op: "export:step", at: t0 }, t0);
    expect(t.line(t0 + 4_000)).toBeNull();
    t.event({ t: "progress", op: "export:step", phase: "model" }, t0 + 1_000);
    t.event({ t: "progress", op: "build", index: 1, total: 3, name: "Díra 1" }, t0 + 2_000);
    expect(t.line(t0 + 9_000)).toBe("L3 export:step … 9 s (ve fázi: přestavba modelu, 2/3), od posledního posunu 7 s");
    t.event({ t: "op-end", line: 3, op: "export:step" }, t0 + 10_000);
    expect(t.line(t0 + 20_000)).toBeNull();
  });
});
