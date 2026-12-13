/**
 * Vlna 25 kolo 11 (stopa drw – A18, otevřený bod integrace kola 10): písmeno značky řezu („A“) za hrotem šipky leželo
 * 10–15 mm od čáry řezu – přesně tam, kudy u řezu středem kapsy vedou vynášecí čáry kót kapsy (kapsa 30 × 20, řez XZ v Y = 30:
 * hrany kapsy Y 20 / Y 40 jsou 10 mm od řezu). Chytré kóty pak šířku kapsy 20 a polohu kapsy v horním pohledu neumístily
 * (⚠ „nevešlo se“ + ✗ R8 drawing.dims-incomplete).
 *
 * Písmeno se teď umístí tam, kudy žádná vynášecí čára vést nemůže: zkusí se dosavadní poloha (za hrotem šipky), pak dál za
 * hrotem po 2,5 mm a nakonec vedle dříku šipky vně čáry řezu; první, jejíž pás napříč čarou řezu neobsahuje žádnou souřadnici
 * viditelné hrany pohledu (konce úseček, středy kružnic, krajní body oblouků) – vynášecí čára kóty začíná na hraně a vede rovnoběžně s čarou
 * řezu. Bez kolize zůstává poloha beze změny (listy bez takové hrany se nemění).
 */
import type { Vec2 } from "../types";

type Ent = { t: "line"; a: Vec2; b: Vec2; hidden?: boolean } | { t: "arc"; c: Vec2; r: number; da?: number; hidden?: boolean };
const LETTER = 5;
/** obdélník písmena jako `textBox` (drawing-symbols.ts: −0,72 až +0,2 velikosti od účaří, y dolů; anchor middle) */
const box = (p: Vec2): [number, number, number, number] => [p[0] - 0.4 * LETTER, p[1] - 0.72 * LETTER, p[0] + 0.4 * LETTER, p[1] + 0.2 * LETTER];

/**
 * poloha písmena u konce čáry řezu: `e` = patka šipky na čáře, `a` = jednotkový směr šipky, `u` = jednotkový směr čáry řezu
 * ven z pohledu (od pohledu k tomuto konci), `ents` = hrany rodičovského pohledu převedené na list (`sheet`).
 */
export function cutLetterAt(e: Vec2, a: Vec2, u: Vec2, legacy: Vec2, ents: readonly Ent[], sheet: (q: Vec2) => Vec2): Vec2 {
  const along = (q: Vec2) => q[0] * a[0] + q[1] * a[1];
  const marks: number[] = [];
  for (const x of ents) {
    if (x.hidden) continue;
    if (x.t === "line") marks.push(along(sheet(x.a)), along(sheet(x.b)));
    else if (x.da !== undefined && Math.abs(x.da) >= 2 * Math.PI - 1e-6) marks.push(along(sheet(x.c))); // kružnice: kóta polohy od středu
    else {
      const c = sheet(x.c);
      const r = Math.hypot(sheet([x.c[0] + x.r, x.c[1]])[0] - c[0], sheet([x.c[0] + x.r, x.c[1]])[1] - c[1]);
      marks.push(along(c) - r, along(c) + r);
    }
  }
  const tip: Vec2 = [e[0] + a[0] * 8, e[1] + a[1] * 8];
  const sideX = Math.abs(u[0]) < 1e-9 ? 2.5 : 0;
  const cands: Vec2[] = [
    legacy,
    // dál za hrotem (po 2,5 mm) – písmeno zůstává u šipky, mimo pás hran
    ...[5, 7.5, 10, 12.5].map((d): Vec2 => [tip[0] + a[0] * d + sideX, tip[1] + a[1] * d + 2]),
    // vedle dříku šipky, vně čáry řezu
    [e[0] + a[0] * 4.5 + u[0] * 4.5, e[1] + a[1] * 4.5 + u[1] * 4.5 + 2],
  ];
  const clear = (p: Vec2) => {
    const [x0, y0, x1, y1] = box(p);
    const s = [along([x0, y0]), along([x1, y0]), along([x0, y1]), along([x1, y1])];
    const lo = Math.min(...s) - 0.6;
    const hi = Math.max(...s) + 0.6;
    return !marks.some((m) => m > lo && m < hi);
  };
  return cands.find(clear) ?? legacy;
}
