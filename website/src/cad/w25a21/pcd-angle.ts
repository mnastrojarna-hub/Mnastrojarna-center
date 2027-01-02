/**
 * Vlna 25 kolo 5 (A15 zbytek): poloha natočené díry kruhového pole se kótuje ROZTEČNOU KRUŽNICÍ A ÚHLEM, ne souřadnicemi
 * X / Y (225,926 / 141,07 od obrysu). Popis roztečné kružnice nese úhel první díry od osy pohledu („Ø216 11,25°“) – úhel je
 * nejmenší úhel díry pole od osy v rámci rozteči (360°/n). Leží-li některá díra pole na ose, úhel není potřeba (jako dosud).
 * Čisté funkce: `dim-complete.ts` (položka polohy díry a její splnění) a `drawing-dims.ts` (popis roztečné kružnice).
 */
import type { Vec3 } from "../types";

const mod = (a: number, s: number) => ((a % s) + s) % s;
const fold = (deg: number, step: number) => {
  const a = mod(deg, step);
  return Math.min(a, step - a);
};
/**
 * nejmenší úhel [°] od vodorovné osy v rámci rozteči `step`; 0 = některá díra pole leží na ose – i na svislé (LT28-19: 6 a 10 děr
 * s první nahoře neslo „první díra 30° / 18° od osy“, i když díra na ose je). U hustého
 * pole (rozteč pod 30°) není na listu poznat, která díra na ose leží – tam se úhel píše dál.
 */
export const foldAngle = (deg: number, step: number): number => (step >= 30 && [90, 180, 270].some((x) => fold(deg - x, step) < 0.01) ? 0 : fold(deg, step));

/** položka roztečné kružnice pro díru mimo osovou čáru středu pole: Ø a úhel v rozteči (null = díra ve středu pole) */
export function pcdAngled(ring: { center: Vec3; dir: Vec3; step?: number; partAxis?: boolean }, p: Vec3, ka: 0 | 1 | 2): { center: Vec3; d: number; dir: Vec3; ang?: number; partAxis?: boolean } | null {
  if (!ring.step) return null;
  const [i, j] = ka === 0 ? [1, 2] : ka === 1 ? [0, 2] : [0, 1];
  const du = p[i] - ring.center[i];
  const dv = p[j] - ring.center[j];
  const r = Math.hypot(du, dv);
  if (r < 1e-6) return null;
  const f = foldAngle((Math.atan2(dv, du) * 180) / Math.PI, ring.step);
  return {
    center: ring.center,
    d: 2 * r,
    dir: ring.dir,
    ...(f > 0.01 ? { ang: Math.round(f * 1e4) / 1e4 } : {}),
    ...(ring.partAxis ? { partAxis: true } : {}),
  };
}

/** popis (řádky) obsahuje úhel `ang` („11,25°“) */
export function labelHasAngle(label: string, ang: number): boolean {
  return [...label.matchAll(/(\d+(?:[.,]\d+)?)\s*°/g)].some(
    (m) => Math.abs(Number(m[1].replace(",", ".")) - ang) < 0.011,
  );
}

/** úhel první díry rovnoměrného pole pro popis roztečné kružnice [°] (úhly děr v rad, n kusů) – null = díra na ose */
export function startAngleDeg(
  angsRad: readonly number[],
  n: number,
): number | null {
  if (!angsRad.length || n < 2) return null;
  const step = 360 / n;
  const f = Math.min(
    ...angsRad.map((a) => foldAngle((a * 180) / Math.PI, step)),
  );
  return f > 0.01 ? Math.round(f * 100) / 100 : null;
}
