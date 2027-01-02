/** ZV28-01: každý kód ✗ / ⚠ má místo, velikost a radu; každá dlouhá práce má vlastní popis kroku */
import { describe, expect, it } from "vitest";
import { CODE_ADVICE } from "../engine/code-advice";
import { CODES } from "../engine/codes";
import { setLang } from "../i18n";
import { LONG_OPS } from "../kernel-client";
import { progressLabel } from "./label";
import { doubled, errorCodes, PLACES } from "./soupis";

describe("soupis chyb", () => {
  it("každý kód je zapsaný právě jednou a má radu", () => {
    expect(errorCodes().filter((c) => !PLACES.has(c))).toEqual([]);
    expect([...PLACES.keys()].filter((c) => !errorCodes().includes(c))).toEqual([]);
    expect(doubled()).toEqual([]);
    for (const c of errorCodes()) expect(CODE_ADVICE[c as keyof typeof CODE_ADVICE]?.fix.length ?? 0, c).toBeGreaterThan(10);
  });
  it("kdo slibuje místo nebo velikost ve větě, má je v ní kam zapsat", () => {
    const key = new Map<string, string>(CODES.map((c) => [c.code, c.key]));
    const bad = [...PLACES].filter(([c, r]) => (r.amount === "text" || ["feature", "part", "mate", "sheet", "file"].includes(r.where)) && !/\{\d\}/.test(key.get(c)!)).map(([c]) => c);
    expect(bad).toEqual([]);
  });
  it("každá dlouhá práce jádra má popis kroku", () => {
    setLang("cs");
    for (const op of LONG_OPS) expect(progressLabel({ op, phase: "start", index: -1, total: 0 }), op).toBeTruthy();
    // „Počítám model…“ smí říkat jen stavba sama
    expect([...LONG_OPS].filter((op) => progressLabel({ op, phase: "start", index: -1, total: 0 }) === "Počítám model…")).toEqual(["build"]);
  });
});
