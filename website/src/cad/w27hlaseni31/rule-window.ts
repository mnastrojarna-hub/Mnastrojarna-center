/**
 * Vlna 27: okno pracovního kontaktu zadané kroky patří ke studii, pro kterou vzniklo (`when.of` = její počet kroků). Po změně počtu
 * kroků (120 → 240) by „kroky 40–100“ jinak znamenaly jiný čas a jiný zdvih; okno se proto přepočítá podle času a výpis ukáže obojí.
 */
import type { CadDoc, ClashRule } from "../types";

type Steps = NonNullable<ClashRule["when"]>;
type MotionDoc = Pick<CadDoc, "motion">;

/** okno v krocích nynější studie; bez `of` (starší pravidlo, dynamika) platí čísla kroků tak, jak jsou */
export function windowSteps(w: Steps | undefined, steps: number | undefined): [number, number] | null {
  if (!w?.steps) return null;
  const [a, b] = w.steps[0] <= w.steps[1] ? w.steps : [w.steps[1], w.steps[0]];
  if (!w.of || !steps || w.of === steps) return [a, b];
  const q = steps / w.of;
  return [Math.ceil(a * q - 1e-6), Math.floor(b * q + 1e-6)];
}

/** časy okna [s] (null = studie bez pevného kroku) */
export function windowTime(d: MotionDoc, win: [number, number]): [number, number] | null {
  const m = d.motion;
  if (!m || m.mode === "dynamic" || !(m.steps > 0) || !(m.duration > 0)) return null;
  return [(win[0] * m.duration) / m.steps, (win[1] * m.duration) / m.steps];
}

/** počet kroků, ke kterému nové okno patří */
export const windowOf = (d: MotionDoc): number | undefined => (d.motion && d.motion.mode !== "dynamic" && d.motion.steps > 0 ? d.motion.steps : undefined);

/** totéž okno hodnotami prvního motoru, který se v něm pohne (`steps` = kroky spočítané studie); null = nejde říct */
export function windowStroke(d: CadDoc, win: [number, number], steps: readonly { i: number; motors: readonly number[] }[]): { mate: string; from: number; to: number } | null {
  const inside = steps.filter((s) => s.i >= win[0] && s.i <= win[1]);
  for (const [k, mo] of (d.motion?.motors ?? []).entries()) {
    const all = steps.map((s) => s.motors[k]);
    const v = inside.map((s) => s.motors[k]);
    if (v.length < 2 || [...all, ...v].some((x) => !Number.isFinite(x))) continue;
    const [from, to] = [Math.min(...v), Math.max(...v)];
    // stejná hodnota i mimo okno (zpětný zdvih) – pravidlo podle zdvihu by platilo jinde
    if (!(to > from) || steps.some((s) => (s.i < win[0] || s.i > win[1]) && s.motors[k] > from && s.motors[k] < to)) continue;
    const name = d.mates?.find((m) => m.id === mo.mate)?.name;
    const no = (d.mates ?? []).findIndex((m) => m.id === mo.mate) + 1;
    return { mate: name ? `"${name}"` : String(no), from, to };
  }
  return null;
}
