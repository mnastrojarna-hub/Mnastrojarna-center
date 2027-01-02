/** Vlna 26 N22-03 (engine + skutečné jádro): `kolize limit/pokračovat/export`, `pohyb pokračovat`, uložení dvojic mezi běhy CLI. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { clearInterferenceCache } from "../asm-clash";
import { motionStoreOf } from "../motion-cache";
import { clearanceOf } from "../motion-clearance";
import type { MotionResult } from "../motion";
import { memoryFileSink, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import { parseClashText } from "../agent-clash";
import { PAIR_FILE, pairStoreIn } from "./pair-store";

beforeEach(() => clearInterferenceCache());
const run = async (lines: string[], ws = new MemoryWorkspace(), o: Partial<EngineHost> = {}) => {
  const host = { ...hostOf((await realKernel()) as unknown as KernelApi), ...o };
  const r = await runScript(ws, lines.join("\n"), host);
  return { r, ws, txt: formatConsole(r), files: (host.files as ReturnType<typeof memoryFileSink>).files };
};
/** 8 čepů v desce (přesah 0,1) = 8 skutečných kolizí a 8 dvojic s přesným průnikem */
const ASM = [
  'nový díl "Deska K"', "kvádr 200 60 20",
  'nový díl "Čep K"', "válec 20 30",
  'nová sestava "Sada K"', 'vložit "Deska K" v 0 0 0 ukotvit',
  ...Array.from({ length: 8 }, (_, i) => `vložit "Čep K" v ${15 + i * 24} 30 ${10 + i / 10}`),
];

describe("N22-03 kolize po částech", () => {
  it("rozbor: limit, pokračovat, export; nesmysl odmítne", () => {
    expect(parseClashText("limit 120")).toEqual({ op: "check", limit: 120 });
    expect(parseClashText("limit 0,5 s")).toEqual({ op: "check", limit: 0.5 });
    expect(parseClashText("pokračovat")).toEqual({ op: "check", resume: true });
    expect(parseClashText("pokračovat 60")).toEqual({ op: "check", limit: 60, resume: true });
    expect(parseClashText('export "a.csv"')).toEqual({ op: "export", file: "a.csv" });
    expect(() => parseClashText("limit")).toThrow(/sekund/);
    expect(() => parseClashText("limit 10 něco")).toThrow(/sekund/);
  });
  it("limit → ⚠ clash.incomplete s pokrytím; pokračovat → 100 % a stejné kolize; export CSV má nevyhodnocené i kolize", async () => {
    const { r, ws, files, txt } = await run([...ASM, "kolize limit 0,001", 'kolize export "cast.csv"']);
    const inc = r.entries.find((e) => e.code === "clash.incomplete");
    expect(inc, texts(r).join("\n")).toBeTruthy();
    expect(inc!.text).toMatch(/NENÍ hotová: z \d+ dvojic má výsledek \d+ \(\d+(,\d)? %\), \d+ nemá.*Chybí: .+ × .+kolize pokračovat/);
    expect(txt).toMatch(/pokrytí \d+(,\d)? %/);
    const csv = new TextDecoder().decode([...files.values()].find((f) => f.file.name === "cast.csv")!.data);
    expect(csv).toMatch(/NEVYHODNOCENO/);
    const b = await run(["kolize pokračovat", 'kolize export "cele.csv"'], ws);
    expect(b.r.entries.some((e) => e.code === "clash.incomplete")).toBe(false);
    expect(b.txt).toMatch(/skutečné 8 · pokrytí 100 % \(36 dvojic, bez výsledku 0\)/);
    const csv2 = new TextDecoder().decode([...b.files.values()].find((f) => f.file.name === "cele.csv")!.data);
    expect(csv2).not.toMatch(/NEVYHODNOCENO/);
    expect(csv2.trim().split("\r\n")).toHaveLength(9);
  }, 180_000);
  it("CLI: dvojice uložené ve výstupní složce – další běh po ukončení nepočítá hotové; upravený soubor se zahodí", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-kol-"));
    try {
      await run([...ASM, "kolize"], undefined, { pairs: pairStoreIn(dir) });
      const n = Object.keys(pairStoreIn(dir).load()).length;
      expect(n).toBeGreaterThanOrEqual(8);
      clearInterferenceCache();
      const b = await run([...ASM, "kolize limit 0,001"], undefined, { pairs: pairStoreIn(dir) });
      expect(b.r.entries.some((e) => e.code === "clash.incomplete")).toBe(false); // vše převzato
      expect(b.txt).toMatch(/skutečné 8/);
      const f = path.join(dir, PAIR_FILE);
      fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/"v":\d+\.\d+/, '"v":0'));
      expect(pairStoreIn(dir).load()).toEqual({});
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);
});

describe("N22-03 pohyb: neurčené úseky", () => {
  it("pokračovat jen v neurčených úsecích: méně neurčených, kroky a kolize beze změny", async () => {
    const PAIR = "soukolí šnek m 2 q 8 z1 4 z2 28 uložení";
    const { r, ws } = await run([PAIR, 'pohyb motor rotační "Šnek m2 q8 z4" 0..30 kolize kroky 2', "pohyb vůle zjemnit hloubka 2 mezipolohy 16", "pohyb spustit"]);
    const res = () => [...motionStoreOf(ws.asm).byDoc.values()].pop()!.res as MotionResult;
    const a = res();
    const s1 = clearanceOf(a).sweep!;
    expect(s1.unproven, texts(r).join("\n")).toBeGreaterThan(0);
    expect(s1.open!.length).toBeGreaterThan(0);
    for (const o of s1.open!) expect(o.t1).toBeGreaterThan(o.t0);
    const b = await run(["pohyb pokračovat 60"], ws);
    const s2 = clearanceOf(res()).sweep!;
    expect(s2.unproven, texts(b.r).join("\n")).toBeLessThan(s1.unproven);
    expect(res().steps).toHaveLength(a.steps.length);
    expect(b.txt).toMatch(/neurčených úseků \d+ → \d+/);
    expect(s2.bounded + s2.swept + s2.covered).toBeGreaterThanOrEqual(s1.bounded + s1.swept + s1.covered);
  }, 280_000);
});
