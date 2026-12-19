/** MAT-O2 (vlna 25, kolo 2): formulář Pole › Kruhové přijme záporný úhel jako text; 0 a |úhel| > 360 odmítne s hláškou. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { setLang } from "../i18n";
import { circularAngleError } from "../pattern-angle";
import { parseAgentText } from "../agent";

describe("MAT-O2: záporný úhel kruhového pole v GUI", () => {
  it("kontrola pole: −90 platí jako text, 0 a 400 ne", () => {
    setLang("cs");
    expect(circularAngleError(-90)).toBeNull();
    expect(circularAngleError(90)).toBeNull();
    expect(circularAngleError(-360)).toBeNull();
    expect(circularAngleError(0)).toMatch(/opačný smysl/);
    expect(circularAngleError(400)).toMatch(/−360° a 360°/);
    expect(circularAngleError(Number.NaN)).toBeTruthy();
  });
  it("formulář už nemá min=1 u celkového úhlu a používá stejnou kontrolu", () => {
    const src = readFileSync(new URL("../../components/cad/forms/pattern-form.tsx", import.meta.url), "utf8");
    const line = src.split("\n").find((l) => l.includes('tr("Celkový úhel")'))!;
    expect(line).toContain("min={-360}");
    expect(line).toContain("check={circularAngleError}");
    expect(line).not.toMatch(/min=\{1\}/);
  });
  it("text `pole kruhové 4 úhel -90` ukládá záporný úhel (stejná hodnota, jakou formulář nově přijme)", () => {
    const prog = parseAgentText("kvádr 10 10 10\npole kruhové 4 úhel -90");
    const angles = JSON.stringify(prog).match(/"angle":(-?\d+(?:\.\d+)?)/g) ?? [];
    expect(angles, JSON.stringify(prog).slice(0, 600)).toContain('"angle":-90');
    expect(circularAngleError(-90)).toBeNull();
  });
});
