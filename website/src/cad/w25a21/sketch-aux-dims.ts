/**
 * Vlna 25 kolo 6 (A21, stopa a21c): rozměry deníku bez pomocných souřadnic skic; průsečíky profilů s obálkou tělesa se
 * kontrolují místo nich (sketch-aux.ts). Volá `w25gui/brief-op.ts`.
 */
import type { SketchAux } from "./sketch-aux";

const near = (a: number, b: number) => Math.abs(a - b) <= 0.005;

export function withSketchAux(model: readonly { line: string; values: number[] }[], s: SketchAux | undefined): { line: string; values: number[] }[] {
  if (!s || (!s.aux.length && !s.clipped.length)) return [...model];
  const out = model.map((m) => ({ line: m.line, values: m.values.filter((v) => !s.aux.some((a) => near(a, v))) })).filter((m) => m.values.length);
  if (s.clipped.length) out.push({ line: "sketch ∩ body", values: [...s.clipped] });
  return out;
}
