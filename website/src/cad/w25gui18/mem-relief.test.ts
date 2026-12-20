/**
 * Vlna 25 kolo 18 (gui, bod 4): úklid V8 po růstu haldy WASM (w25gui18/mem-relief.ts) a jeho zapojení do vlákna běhu
 * CLI (cli/job.ts opEnd). Skutečné snížení špičky dokládá brána cad-acceptance (synth, peak RSS) – viz gui-notes.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { gcFunction, memRelief } from "./mem-relief";

describe("memRelief", () => {
  it("úklid po růstu haldy o krok a před výstupy, jinak ne", () => {
    let n = 0;
    const m = memRelief({ stepMB: 48, gc: () => void n++ });
    expect(m.afterOp(100, "new")).toBe(false); // první vzorek = základ
    expect(m.afterOp(140, "box")).toBe(false); // +40 < 48
    expect(m.afterOp(150, "hole")).toBe(true); // +50
    expect(m.afterOp(150, "drawingCmd:set")).toBe(false);
    expect(m.afterOp(160, "build")).toBe(true); // před výstupy po jakémkoli růstu
    expect(m.afterOp(160, "out:step")).toBe(false); // bez růstu nic
    expect(m.afterOp(230, "out:step")).toBe(true);
    expect(n).toBe(3);
    expect(m.collections).toBe(3);
  });
  it("bez funkce úklidu (prohlížeč) nic nedělá a chyba úklidu běh nezastaví", () => {
    expect(memRelief({ gc: null }).afterOp(9999, "out:step")).toBe(false);
    const bad = memRelief({ gc: () => {
      throw new Error("x");
    } });
    expect(bad.afterOp(10, "new")).toBe(false);
    expect(bad.afterOp(100, "new")).toBe(false);
  });
  it("v Node se funkce úklidu získá i bez --expose-gc", () => {
    const g = gcFunction();
    expect(typeof g).toBe("function");
    expect(() => g!()).not.toThrow();
  });
  it("vlákno běhu CLI volá úklid po každé operaci (job.ts opEnd)", () => {
    const src = fs.readFileSync(path.join(__dirname, "../cli/job.ts"), "utf8");
    expect(src).toMatch(/const relief = memRelief\(\)/);
    const after = src.slice(src.indexOf("const relief = memRelief()"));
    expect(after.slice(0, 1500)).toMatch(/opEnd\([^)]*\)[^]*?memorySample\(\)[^]*?relief\.afterOp\(mem\.heapMB, op\)/);
  });
});
