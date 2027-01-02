/** Vlna 28, RE28-04 – co přenese jeden klínový řemen (ISO 5292) a ozubený řemen HTD. Vždy oba katalogy, počítá se s nižším. */
import { HTD_RATING, V_RATING, type TRating, type VRating } from "./data";

export type VName = keyof typeof V_RATING;
export type TName = keyof typeof HTD_RATING;
export const V_NAMES = Object.keys(V_RATING) as VName[];
export const T_NAMES = Object.keys(HTD_RATING) as TName[];

/** ISO 5292: výkon jednoho řemene [kW] při opásání 180° a základní délce; d = menší řemenice [mm], n [1/min], s = převod ≥ 1 */
export function isoPower([c1, c2, c3, c4]: VRating["a"], d: number, n: number, s: number): number {
  const x = (d * 2 * Math.PI * n) / 60;
  const base = x * (c1 - c2 / d - c3 * 1e-15 * x * x - c4 * Math.log10(x));
  const ratio = s > 1 ? c4 * x * Math.log10(2 / (1 + 10 ** ((c2 / (c4 * d)) * (1 / s - 1)))) : 0;
  return Math.max(0, base + ratio);
}
/** ISO 5292: součinitel opásání, β ve stupních */
export const arcFactor = (beta: number): number => 1.25 * (1 - 5 ** (-beta / 180));
export const lengthFactor = (r: VRating, L: number): number => 1 + r.k * Math.log10(L / r.L0);

/** nižší a vyšší katalog [kW], bez součinitelů */
export function vPower(name: VName, d: number, n: number, s: number): { lo: number; hi: number } {
  const r: VRating = V_RATING[name];
  const [a, b] = [isoPower(r.a, d, n, s), isoPower(r.b, d, n, s)];
  return { lo: Math.min(a, b), hi: Math.max(a, b) };
}

const lerp = (x: number, a: number, b: number, fa: number, fb: number) => (b === a ? fa : fa + ((fb - fa) * (x - a)) / (b - a));
/** výkon HTD řemene šířky `w` z tabulky [kW]; null = katalog pro tyto zuby a otáčky výkon neudává */
export function tPower(r: TRating, z: number, n: number): number | null {
  const zs = r.z;
  if (z < zs[0]) return null;
  // nad poslední sloupec se bere poslední sloupec (větší řemenice přenese víc, počítá se tedy opatrně)
  const zz = Math.min(z, zs[zs.length - 1]);
  const j = Math.max(0, Math.min(zs.length - 2, zs.findIndex((x) => x >= zz) - 1));
  const at = (row: readonly number[]): number | null => {
    const [a, b] = [row[j + 1], row[j + 2]];
    if ((!a && zz < zs[j + 1]) || (!b && zz > zs[j])) return null;
    return lerp(zz, zs[j], zs[j + 1], a, b);
  };
  const rows = r.rows;
  // pod první řádek úměrně otáčkám (moment stejný – opatrně)
  if (n <= rows[0][0]) return at(rows[0])! * (n / rows[0][0]);
  const i = rows.findIndex((q) => q[0] >= n);
  if (i < 0) return null;
  const [p, q] = [at(rows[i - 1]), at(rows[i])];
  return p === null || q === null ? null : lerp(n, rows[i - 1][0], rows[i][0], p, q);
}
export const widthFactor = (r: TRating, w: number): number | null => {
  const q = r.widths;
  if (w < q[0][0] || w > q[q.length - 1][0]) return null;
  const i = Math.max(1, q.findIndex((x) => x[0] >= w));
  return lerp(w, q[i - 1][0], q[i][0], q[i - 1][1], q[i][1]);
};
/** zuby v záběru menšího kola → součinitel */
export const meshFactor = (ze: number): number => (ze >= 6 ? 1 : Math.max(0.2, 1 - 0.2 * (6 - ze)));
