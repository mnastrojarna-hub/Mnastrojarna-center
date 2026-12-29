/** Přání majitele (vlna 26): desetinné číslo jde v každém poli napsat čárkou i tečkou – 23,5 i 23.5. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseInput, parseNum } from "@/cad/sketch-tools";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { tokenToInput } from "@/cad/draft/commands";
import { parsePoint } from "@/cad/draft/coords";
import { emptyDraftDoc } from "@/cad/draft/doc";
import { cadUiFiles } from "./controls-scan";
import { numList } from "./num-list";

describe("čárka i tečka", () => {
  it("číselná pole: hodnota, výraz, skica", () => {
    for (const [a, b] of [["23,5", "23.5"], ["-0,25", "-0.25"], ["40/2+1,5", "40/2+1.5"]]) {
      expect(evalNumText(a)).toEqual(evalNumText(b));
      expect(parseNum(a)).toBe(parseNum(b));
      expect(parseInput(a)).toEqual(parseInput(b));
    }
  });
  it("seznam souřadnic nerozdělí číslo na čárce", () => {
    expect(numList("12,5; 3; 4")).toEqual([12.5, 3, 4]);
    expect(numList("12,5 3 -4,25")).toEqual([12.5, 3, -4.25]);
    expect(numList("12.5, 3, 4")).toEqual([12.5, 3, 4]);
    expect(numList("10,5,3")).toEqual([10, 5, 3]);
  });
  it("2D výkres: vzdálenost, úhel a bod", () => {
    const ctx = { model: emptyDraftDoc().draft!, list: [], last: [0, 0] as [number, number] };
    expect(tokenToInput("23,5", { k: "dist", text: "", base: [0, 0] } as never, ctx as never)).toEqual({ k: "num", v: 23.5 });
    expect(tokenToInput("22,5", { k: "angle", text: "" } as never, ctx as never)).toEqual({ k: "num", v: 22.5 });
    expect(parsePoint("10,5,20,25", ctx as never)).toEqual([10.5, 20.25]);
    expect(parsePoint("10,20", ctx as never)).toEqual([10, 20]);
  });
  it("žádné pole není type=number (to by čárku nebo tečku podle jazyka prohlížeče zahodilo) a holé Number() nečte psané číslo", () => {
    const root = path.resolve(__dirname, "../../components/cad");
    const bad: string[] = [];
    for (const f of cadUiFiles(root)) {
      const src = fs.readFileSync(f, "utf8");
      if (/type="number"/.test(src)) bad.push(`${path.relative(root, f)}: type=number`);
      // <input …> bez type=range, jehož onChange / onBlur volá Number(e.target.value)
      for (const m of src.matchAll(/<input\b(?:[^>]|=>)*?\/>/g)) if (!/type="(range|radio|checkbox)"/.test(m[0]) && /(Number|parseFloat)\(e\.(target|currentTarget)\.value\)/.test(m[0])) bad.push(`${path.relative(root, f)}: ${m[0].slice(0, 90)}`);
    }
    expect(bad).toEqual([]);
  });
});
