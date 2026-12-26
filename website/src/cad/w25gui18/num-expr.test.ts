/**
 * Kolo 18 (gui, „vzorce všude“): společné vyhodnocení textu číselných polí a strážce, že žádné číselné pole GUI
 * nezůstalo bez vzorců (`type="number"` vzorec nepřijme – prohlížeč „15-5“ zahodí; `Number(e.target.value)` v onChange
 * vzorec rozbije už při psaní).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evalNumText, fmtNum, isFormulaText, numLimitError, numOf, plainNumber } from "./num-expr";
import { getNumScope, setNumScope } from "./num-scope";

describe("evalNumText – vzorce v číselných polích", () => {
  it("zadání majitele: 15-5 → 10, 2*12,5 → 25, (40-2)/2 → 19", () => {
    expect(evalNumText("15-5")).toEqual({ ok: true, value: 10 });
    expect(evalNumText("2*12,5")).toEqual({ ok: true, value: 25 });
    expect(evalNumText("(40-2)/2")).toEqual({ ok: true, value: 19 });
  });
  it("čísla s čárkou i tečkou, úvodní =, typografické znaky × · − ÷", () => {
    expect(evalNumText("12,5")).toEqual({ ok: true, value: 12.5 });
    expect(evalNumText("12.5")).toEqual({ ok: true, value: 12.5 });
    expect(evalNumText("=3*4")).toEqual({ ok: true, value: 12 });
    expect(evalNumText("3×4")).toEqual({ ok: true, value: 12 });
    expect(evalNumText("10 − 2,5")).toEqual({ ok: true, value: 7.5 });
    expect(evalNumText("9÷3")).toEqual({ ok: true, value: 3 });
  });
  it("proměnné modelu (scope) a funkce", () => {
    expect(evalNumText("delka/2", { delka: 80 })).toEqual({ ok: true, value: 40 });
    expect(evalNumText("sqrt(16)+1")).toEqual({ ok: true, value: 5 });
    const r = evalNumText("sirka*2", {});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/sirka/);
  });
  it("chyba = text hlášky (nic se tiše nenahradí)", () => {
    for (const bad of ["15-", "abc", "2**", "(1+2", "1/0", ""]) {
      const r = evalNumText(bad);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error.length, bad).toBeGreaterThan(5);
    }
  });
  it("meze: min / max / celé číslo / vlastní kontrola", () => {
    expect(evalNumText("2-5", {}, { min: 0 }).ok).toBe(false);
    expect(evalNumText("20*3", {}, { max: 40 }).ok).toBe(false);
    expect(evalNumText("7/2", {}, { integer: true }).ok).toBe(false);
    expect(evalNumText("6/2", {}, { integer: true })).toEqual({ ok: true, value: 3 });
    expect(evalNumText("0", {}, { check: (v) => (v > 0 ? null : "kladné") })).toEqual({ ok: false, error: "kladné" });
    expect(numLimitError(5, { min: 1, max: 30, integer: true })).toBeNull();
  });
  it("pomocné: plainNumber, numOf, isFormulaText, fmtNum", () => {
    expect(plainNumber("1,5")).toBe(1.5);
    expect(plainNumber("15-")).toBeNull();
    expect(numOf("150*2")).toBe(300);
    expect(Number.isNaN(numOf("150*"))).toBe(true);
    expect(isFormulaText("15-5")).toBe(true);
    expect(isFormulaText("-15,5")).toBe(false);
    expect(fmtNum(12.5, "cs")).toBe("12,5");
    expect(fmtNum(12.5, "en")).toBe("12.5");
    expect(fmtNum(1 / 3, "de")).toBe("0,333333");
  });
  it("num-scope: proměnné aktivního modelu sdílené všemi poli", () => {
    setNumScope({ a: 2 });
    expect(numOf("a*10", getNumScope())).toBe(20);
    setNumScope(null);
    expect(getNumScope()).toEqual({});
  });
});

describe("strážce: každé číselné pole GUI přijme vzorec", () => {
  const root = process.env.NUM_GUARD_ROOT ?? path.resolve(__dirname, "../../components/cad"); // NUM_GUARD_ROOT = důkaz na starém stromu
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (p.endsWith(".tsx")) files.push(p);
    }
  };
  walk(root);
  /** značky <input …> (bez zaškrtávátek, posuvníků, souborů) */
  const inputs = (src: string) => {
    const out: { tag: string; line: number }[] = [];
    const re = /<input\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      let i = m.index + 6;
      let depth = 0;
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === "{") depth++;
        else if (c === "}") depth--;
        else if (depth === 0 && c === ">") break;
      }
      const tag = src.slice(m.index, i + 1);
      if (/type="(range|checkbox|radio|file|color|hidden)"/.test(tag)) continue;
      out.push({ tag, line: src.slice(0, m.index).split("\n").length });
    }
    return out;
  };
  /** pole, která číslo nečtou (seznamy hodnot, číslo plochy „F3“) – výslovně a s důvodem */
  const EXEMPT = new Set(["drawing-smart-extra.tsx:data-functional", "section-panel.tsx:faceNo"]);

  it("žádné type=\"number\" ani Number(e.target.value) v číselném poli (vše přes NumField / numText / evalNumText)", () => {
    const bad: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      const rel = path.relative(root, f);
      for (const { tag, line } of inputs(src)) {
        const numeric = /type="number"|inputMode="(decimal|numeric)"|Number\(e\.(target|currentTarget)\.value|parseFloat\(e\.|replace\(",", "\."\)/.test(tag);
        if (!numeric) continue;
        if ([...EXEMPT].some((x) => x.startsWith(`${path.basename(f)}:`) && tag.includes(x.split(":")[1]))) continue;
        if (rel.startsWith("w25gui18/")) continue;
        // pole s vlastním textem musí mít vyhodnocení vzorce (formulaCommitProps / numText / evalNumText v souboru)
        const formulaAware = /formulaCommitProps|numText\(|evalNumText\(|evalExpr\(|parseDecimal|isFormulaText/.test(src);
        if (/type="number"/.test(tag) || !formulaAware) bad.push(`${rel}:${line}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
