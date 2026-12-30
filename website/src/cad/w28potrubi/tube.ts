/** Vlna 28, SI28-02 – úsek potrubí z ohýbané trubky modelu (TR28): vnitřní průměr, rovná délka a ohyby. */
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { sketchIn, tubesOf, tubeSpec } from "../w28trubky/spec";
import { ROUGH, type PipeIn, type Section } from "./flow";

/** ztráta ohybu 90° podle poměru R/D jako násobek plně drsného tření, i s třením v oblouku (Crane TP-410, str. A-29) */
const BEND: [number, number][] = [[1, 20], [1.5, 14], [2, 12], [3, 12], [4, 14], [6, 17], [8, 24], [10, 30], [12, 34], [14, 38], [16, 42], [20, 50]];
export function bendK(rd: number, deg: number, rel: number): number {
  const x = Math.max(1, Math.min(20, rd));
  const i = Math.max(1, BEND.findIndex(([r]) => r >= x));
  const [a, b] = [BEND[i - 1], BEND[i]];
  const k = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  const fT = 0.25 / Math.log10(Math.max(rel, 1e-6) / 3.7) ** 2;
  return (k * fT * deg) / 90;
}
export const hasTube = (doc: CadDoc | undefined): boolean => !!doc && doc.kind !== "assembly" && doc.kind !== "draft" && tubesOf(doc).length > 0;

/** úseky se slovem „trubka“ doplní z modelu; vrací i větu, odkud rozměry jsou */
export function withTube(c: PipeIn, doc: CadDoc | undefined): { in: PipeIn; note?: string } {
  if (!c.sections.some((s) => s.tube)) return { in: c };
  const f = doc && hasTube(doc) ? tubesOf(doc).at(-1)! : null;
  if (!f || !doc) throw new Error(tr("potrubí: v otevřeném dílu není ohýbaná trubka – zadejte průměr a délku"));
  const s = tubeSpec(f.data ?? {}, sketchIn(doc));
  if (s.sec.kind !== "round" || !s.sec.hollow) throw new Error(tr("potrubí: „{0}“ není kruhová trubka s dutinou – výpočet umí jen kruhový průřez", f.name));
  const d = (s.sec.w - 2 * s.sec.t) / 1000;
  const bends = s.path.segs.flatMap((q) => (q.kind === "bend" ? [q] : []));
  const straight = (s.path.length - bends.reduce((a, b) => a + b.len, 0)) / 1000;
  const fill = (q: Section): Section => {
    const eps = q.eps ?? ROUGH.steel / 1000;
    return { ...q, d, l: straight, fittings: [...q.fittings, ...bends.map((b) => ({ id: "K" as const, n: 1, v: bendK(b.r / 1000 / d, (b.angle * 180) / Math.PI, eps / d) }))] };
  };
  return { in: { ...c, sections: c.sections.map((q) => (q.tube ? fill(q) : q)) }, note: tr("rozměry z trubky „{0}“: vnitřní průměr {1} mm, délka {2} mm, ohybů {3}", f.name, Number((d * 1000).toFixed(2)), Math.round(s.path.length), bends.length) };
}
