/**
 * Vlna 28, SI28-08 – změřené vlastnosti profilů lopatek: součinitel vztlaku a odporu podle úhlu náběhu a Reynoldsova čísla.
 *
 * NACA 0012 a NACA 4412: L. K. Loftin, H. A. Smith, NACA TN 1945 (1949) a I. H. Abbott a kol., NACA TR 824 (1945) – odečteno z grafů,
 * hladký povrch, Re 0,7 až 6 mil. Clark Y: M. Selig a kol., Summary of Low-Speed Airfoil Data, sv. 3 (1997), model Clark-Y (B), Re 60 až 400 tisíc,
 * číselné tabulky. Mezi změřenými Re se interpoluje v log Re. Vliv stlačitelnosti: Prandtl–Glauert, nárůst odporu podle Korna a Locka.
 * Za odtržením pokračuje křivka podle Viterny a Corrigana (1982) – to už není měření a výsledek se tak označí.
 */
import { tr } from "../i18n";
import { RAD, TurboError } from "./gas";

/** úhel náběhu °, cl, cd */
type Row = readonly [number, number, number];
type Polar = { re: number; rows: readonly Row[] };
export type Foil = { id: string; name: string; source: string; thick: number; /** změřené Re */ re: [number, number]; polars: readonly Polar[] };

/** křivka cd(cl) z grafu se přiřadí k úhlům křivky cl(α) */
function join(re: number, lift: readonly (readonly [number, number])[], drag: readonly (readonly [number, number])[]): Polar {
  const cd = (cl: number): number => {
    const n = drag.length;
    if (cl <= drag[0][0]) return drag[0][1] + (drag[0][0] - cl) * ((drag[0][1] - drag[1][1]) / (drag[1][0] - drag[0][0]));
    for (let i = 1; i < n; i++) if (cl <= drag[i][0]) return drag[i - 1][1] + ((cl - drag[i - 1][0]) / (drag[i][0] - drag[i - 1][0])) * (drag[i][1] - drag[i - 1][1]);
    return drag[n - 1][1] + (cl - drag[n - 1][0]) * 1.5 * ((drag[n - 1][1] - drag[n - 2][1]) / (drag[n - 1][0] - drag[n - 2][0]));
  };
  return { re, rows: lift.map(([a, cl]) => [a, cl, cd(cl)] as const) };
}
const mirror = (p: Polar): Polar => ({ re: p.re, rows: [...p.rows.slice(1).map(([a, l, d]) => [-a, -l, d] as const).reverse(), ...p.rows] });

const N0012: Polar[] = [
  join(0.7e6, [[0, 0], [2, 0.215], [4, 0.42], [6, 0.62], [8, 0.79], [10, 0.93], [12, 1.03], [13, 1.05]], [[0, 0.0064], [0.17, 0.0066], [0.24, 0.007], [0.34, 0.0072], [0.42, 0.0086], [0.51, 0.0098], [0.64, 0.012], [0.8, 0.0159], [0.94, 0.0196]]),
  join(3e6, [[0, 0], [2, 0.215], [4, 0.43], [6, 0.65], [8, 0.87], [10, 1.09], [12, 1.26], [14, 1.43], [15, 1.5], [17, 1.51]], [[0, 0.0058], [0.25, 0.0062], [0.47, 0.0068], [0.65, 0.0085], [0.88, 0.0102], [1.08, 0.013], [1.27, 0.0158]]),
  join(6e6, [[0, 0], [2, 0.215], [4, 0.43], [6, 0.65], [8, 0.87], [10, 1.09], [12, 1.31], [14, 1.49], [16, 1.59]], [[0, 0.0058], [0.35, 0.0065], [0.65, 0.0078], [0.88, 0.0092], [1.08, 0.0113], [1.27, 0.0134]]),
].map(mirror);
const N4412: Polar[] = [
  join(0.7e6, [[-8, -0.37], [-6, -0.18], [-4, 0], [-2, 0.19], [0, 0.37], [2, 0.55], [4, 0.74], [6, 0.9], [8, 1.02], [10, 1.13], [12, 1.25], [14, 1.34], [15, 1.38]], [[-0.27, 0.014], [-0.17, 0.013], [-0.1, 0.0122], [0, 0.0105], [0.1, 0.0098], [0.22, 0.0086], [0.38, 0.0081], [0.5, 0.0073], [0.64, 0.0082], [0.82, 0.0088], [0.92, 0.0103], [1.07, 0.016], [1.13, 0.0192]]),
  join(3e6, [[-10, -0.68], [-8, -0.45], [-6, -0.26], [-4, -0.02], [-2, 0.19], [0, 0.41], [2, 0.62], [4, 0.84], [6, 1.04], [8, 1.18], [10, 1.33], [12, 1.44], [14, 1.51]], [[-0.64, 0.0115], [-0.42, 0.0092], [-0.23, 0.0079], [-0.02, 0.0071], [0.2, 0.007], [0.42, 0.0068], [0.6, 0.0068], [0.83, 0.0067], [1.03, 0.0085], [1.2, 0.0125], [1.33, 0.0162], [1.45, 0.0206]]),
  join(6e6, [[-10, -0.66], [-8, -0.46], [-6, -0.24], [-4, -0.02], [-2, 0.19], [0, 0.41], [2, 0.63], [4, 0.84], [6, 1.04], [8, 1.23], [10, 1.42], [12, 1.54], [14, 1.64]], [[-0.62, 0.0098], [-0.43, 0.008], [-0.2, 0.007], [0, 0.0063], [0.2, 0.0062], [0.42, 0.0062], [0.62, 0.0061], [0.85, 0.0064], [1.04, 0.0081], [1.23, 0.0107], [1.42, 0.0136], [1.55, 0.0172]]),
];
const CLARK: Polar[] = [
  { re: 60_700, rows: [[-2.07, -0.084, 0.0265], [-0.45, 0.076, 0.0232], [1.02, 0.222, 0.0295], [2.54, 0.389, 0.0333], [4.16, 0.604, 0.0339], [5.71, 0.744, 0.0357], [7.19, 0.884, 0.0389], [8.74, 1.016, 0.039], [10.26, 1.127, 0.0349], [11.31, 1.169, 0.0355], [12.8, 1.221, 0.0374]] },
  { re: 100_000, rows: [[-3.07, -0.125, 0.0249], [-1.42, 0.07, 0.022], [0.01, 0.235, 0.0229], [1.64, 0.436, 0.024], [3.17, 0.605, 0.0225], [4.64, 0.759, 0.0206], [6.2, 0.907, 0.0193], [7.72, 1.033, 0.0207], [9.29, 1.152, 0.0255], [12.3, 1.299, 0.0326]] },
  { re: 200_000, rows: [[-4.64, -0.177, 0.0213], [-2.92, 0.038, 0.0156], [-1.57, 0.166, 0.0132], [0.1, 0.338, 0.0105], [1.74, 0.526, 0.0111], [3.11, 0.654, 0.0115], [4.76, 0.81, 0.0125], [6.24, 0.944, 0.0147], [7.78, 1.073, 0.017], [9.3, 1.197, 0.0192], [10.78, 1.29, 0.0225], [12.35, 1.309, 0.0349]] },
  { re: 299_800, rows: [[-4.56, -0.111, 0.0156], [-2.97, 0.032, 0.0124], [-1.44, 0.177, 0.0102], [0.14, 0.348, 0.0088], [1.71, 0.541, 0.009], [3.28, 0.694, 0.0097], [4.95, 0.846, 0.0108], [6.28, 0.963, 0.0125], [7.87, 1.104, 0.0148], [9.26, 1.219, 0.0168], [10.77, 1.304, 0.0212], [12.32, 1.334, 0.0316]] },
  { re: 399_900, rows: [[-4.7, -0.132, 0.0142], [-3, 0.027, 0.0111], [-1.48, 0.181, 0.0095], [0.1, 0.337, 0.0074], [1.69, 0.55, 0.0079], [3.21, 0.696, 0.0086], [4.78, 0.836, 0.0098], [6.51, 0.99, 0.0116], [8.06, 1.129, 0.0138], [9.56, 1.245, 0.0165], [10.96, 1.303, 0.0223], [12.39, 1.332, 0.0307]] },
];
const range = (p: readonly Polar[]): [number, number] => [p[0].re, p[p.length - 1].re];
export type FoilId = "0012" | "4412" | "clark-y";
export const FOILS: Record<FoilId, () => Foil> = {
  "0012": () => ({ id: "0012", name: "NACA 0012", source: "NACA TN 1945, TR 824", thick: 0.12, re: range(N0012), polars: N0012 }),
  "4412": () => ({ id: "4412", name: "NACA 4412", source: "NACA TN 1945, TR 824", thick: 0.12, re: range(N4412), polars: N4412 }),
  "clark-y": () => ({ id: "clark-y", name: "Clark Y", source: "UIUC Low-Speed Airfoil Data, sv. 3", thick: 0.117, re: range(CLARK), polars: CLARK }),
};
/** vlastní změřená polára: body α, cl, cd při jednom Re */
export function ownFoil(rows: readonly Row[], re: number): Foil {
  const r = [...rows].sort((a, b) => a[0] - b[0]);
  if (r.length < 4) throw new TurboError(tr("vlastní polára potřebuje aspoň čtyři body"), tr("napiš třeba: polára -4:0:0.01 0:0.4:0.008 6:1:0.012 12:1.4:0.03"));
  if (r.some((p, i) => i && p[0] <= r[i - 1][0])) throw new TurboError(tr("vlastní polára má dva body pro stejný úhel"));
  if (r.some((p) => !(p[2] > 0))) throw new TurboError(tr("součinitel odporu v poláře musí být kladný"));
  return { id: "own", name: tr("vlastní polára"), source: tr("zadání"), thick: 0.12, re: [re / 2, re * 2], polars: [{ re, rows: r }] };
}
export type Lift = { cl: number; cd: number; /** úhel za posledním změřeným bodem */ stalled: boolean; /** rezerva do největšího změřeného vztlaku ° */ spare: number };
function onPolar(p: Polar, a: number): Lift {
  const r = p.rows;
  const top = r.reduce((m, q, i) => (q[1] > r[m][1] ? i : m), 0);
  const spare = r[top][0] - a;
  if (a >= r[0][0] && a <= r[top][0]) {
    const i = Math.max(1, r.findIndex((q) => q[0] >= a));
    const t = (a - r[i - 1][0]) / (r[i][0] - r[i - 1][0]);
    return { cl: r[i - 1][1] + t * (r[i][1] - r[i - 1][1]), cd: r[i - 1][2] + t * (r[i][2] - r[i - 1][2]), stalled: false, spare };
  }
  if (a > r[top][0]) return { ...viterna(r[top], a), stalled: true, spare };
  // pod změřeným úhlem: přímkou ještě 6°, dál zrcadlově za odtržením
  const [q0, q1] = [r[0], r[Math.min(3, r.length - 1)]];
  const slope = (q1[1] - q0[1]) / (q1[0] - q0[0]);
  const end: Row = [q0[0] - 6, q0[1] - 6 * slope, q0[2] + 0.02];
  if (a >= end[0]) return { cl: q0[1] + slope * (a - q0[0]), cd: q0[2] + ((q0[0] - a) / 6) ** 2 * 0.02, stalled: true, spare };
  const v = viterna([-end[0], -end[1], end[2]], -a);
  return { cl: -v.cl, cd: v.cd, stalled: true, spare };
}
function viterna(s: Row, a: number): { cl: number; cd: number } {
  const x = Math.min(Math.abs(a), 180 - Math.abs(a)) * RAD;
  const s0 = Math.max(1, s[0]) * RAD;
  const top = 1.29;
  const a2 = ((s[1] - top * Math.sin(s0) * Math.cos(s0)) * Math.sin(s0)) / Math.cos(s0) ** 2;
  const b2 = (s[2] - top * Math.sin(s0) ** 2) / Math.cos(s0);
  return { cl: ((top / 2) * Math.sin(2 * x) + (a2 * Math.cos(x) ** 2) / Math.sin(Math.max(x, s0))) * (Math.abs(a) > 90 ? -1 : 1), cd: Math.max(0.01, top * Math.sin(x) ** 2 + b2 * Math.cos(x)) };
}
/** vztlak a odpor řezu; úhel v radiánech */
export function foilAt(f: Foil, alpha: number, re: number, mach: number): Lift {
  const a = alpha / RAD;
  const p = f.polars;
  const at = (q: Polar) => onPolar(q, a);
  let v: Lift;
  const hi = p.findIndex((q) => q.re >= re);
  if (hi > 0) {
    const t = Math.log(re / p[hi - 1].re) / Math.log(p[hi].re / p[hi - 1].re);
    const [u, w] = [at(p[hi - 1]), at(p[hi])];
    v = { cl: u.cl + t * (w.cl - u.cl), cd: u.cd + t * (w.cd - u.cd), stalled: t < 0.5 ? u.stalled : w.stalled, spare: u.spare + t * (w.spare - u.spare) };
  } else {
    // mimo změřená Re: vztlak stejný, odpor úměrný třecímu (laminárně Re^−½, turbulentně Re^−0,2)
    const q = hi < 0 ? p[p.length - 1] : p[0];
    const u = at(q);
    v = { ...u, cd: u.cd * (re / q.re) ** (hi < 0 ? -0.15 : -0.5) };
  }
  const m = Math.min(mach, 0.9);
  const cl = v.stalled ? v.cl : v.cl / Math.sqrt(1 - Math.min(m, 0.8) ** 2);
  const crit = 0.87 - f.thick - Math.abs(cl) / 10 - Math.cbrt(0.1 / 80);
  return { ...v, cl, cd: v.cd + (m > crit ? 20 * (m - crit) ** 4 : 0) };
}
