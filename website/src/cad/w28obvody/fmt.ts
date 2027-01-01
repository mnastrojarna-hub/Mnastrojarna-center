/** Vlna 28, LT28-04 – čísla s předponou SI a časy pro věty výsledku. */
import { tr } from "../i18n";
import { n3 } from "../w28potrubi/text";

const STEP: [number, string][] = [[1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
/** `12,3 mA`; pod 10⁻¹² nula */
export function eng(v: number, unit: string): string {
  const a = Math.abs(v);
  if (!(a >= 1e-12)) return `0 ${unit}`;
  const [k, p] = STEP.find(([x]) => a >= x * 0.9995) ?? STEP[STEP.length - 1];
  return `${n3(v / k)} ${p}${unit}`;
}
export function duration(t: number): string {
  if (t === Infinity) return tr("nikdy");
  return t >= 5400 ? `${n3(t / 3600)} h` : t >= 120 ? `${n3(t / 60)} min` : t === 0 ? "0 s" : eng(t, "s");
}
