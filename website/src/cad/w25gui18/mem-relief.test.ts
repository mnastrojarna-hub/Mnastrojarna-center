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
  it("před převodem a kontrolou souboru vždy, před ostatními požadavky po růstu (AU26-05)", () => {
    let n = 0;
    let t = 0;
    const m = memRelief({ stepMB: 48, requestStepMB: 24, highMB: 384, everyMs: 3000, now: () => t, gc: () => void n++ });
    expect(m.beforeRequest(100, "build")).toBe(false);
    expect(m.beforeRequest(110, "measure")).toBe(false);
    expect(m.beforeRequest(124, "measure")).toBe(true);
    expect(m.beforeRequest(124, "export")).toBe(true);
    expect(m.beforeRequest(124, "exportStats")).toBe(true);
    expect(n).toBe(3);
    // růst haldy V8 bez růstu WASM (pohybová studie) – úklid po 64 MB od nejnižšího stavu
    expect(m.afterOp(124, "asm:motion", 120)).toBe(false);
    expect(m.afterOp(124, "asm:motion", 100)).toBe(false);
    expect(m.afterOp(124, "asm:motion", 163)).toBe(false);
    expect(m.afterOp(124, "asm:motion", 164)).toBe(true);
    expect(m.afterOp(124, "asm:motion", 170)).toBe(false);
    // velká halda: i bez růstu, ale nejvýš jednou za 3 s
    expect(m.beforeRequest(400, "build")).toBe(true);
    t = 2999;
    expect(m.beforeRequest(400, "build")).toBe(false);
    t = 3000;
    expect(m.beforeRequest(400, "build")).toBe(true);
    expect(memRelief({ gc: null }).beforeRequest(900, "export")).toBe(false);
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
    // vlna 26 (AU26-05): jeden úklid vlákna i pro požadavky na jádro – vzniká u transportu, běh ho převezme ze stavu
    expect(src).toMatch(/const relief = memRelief\(\)[^]*?beforeRequest: \(op\) => relief\.beforeRequest\(wasmHeapMB\(\), op\)/);
    const after = src.slice(src.indexOf("const relief = st.relief"));
    expect(after.slice(0, 1500)).toMatch(/opEnd\([^)]*\)[^]*?memorySample\(\)[^]*?relief\.afterOp\(mem\.heapMB, op, mem\.jsMB\)/);
  });
});
