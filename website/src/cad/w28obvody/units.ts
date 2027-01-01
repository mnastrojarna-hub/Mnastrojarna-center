/** Vlna 28, LT28-04 – hodnoty v zápisu obvodu: `100uF`, `4k7`, `4,7 kΩ`, `24 V`, `3000 ot/min`. Předpony rozlišují m (mili) a M (mega). */
const NUM = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+(?![a-z]))?)(.*)$/i;
const PRE: Record<string, number> = { f: 1e-15, p: 1e-12, n: 1e-9, u: 1e-6, U: 1e-6, "µ": 1e-6, "μ": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
/** jednotky s předponou SI */
const SI = { V: ["v"], A: ["a"], ohm: ["ω", "ohm", "ohmu", "r"], F: ["f"], H: ["h"], Hz: ["hz"], W: ["w"], s: ["s"] } as const;
/** jednotky bez předpony: zápis malými písmeny → násobek do SI */
const PLAIN = {
  V: {}, A: {}, ohm: {}, F: {}, H: {}, Hz: {}, W: {},
  s: { min: 60, h: 3600 },
  m: { m: 1, mm: 1e-3, cm: 1e-2, km: 1e3 },
  mm2: { mm2: 1, "mm²": 1 },
  C: { "°c": 1, c: 1 },
  pct: { "%": 1 },
  deg: { "°": 1, deg: 1, st: 1 },
  Nm: { nm: 1, mnm: 1e-3, ncm: 1e-2, knm: 1e3 },
  J: { kgm2: 1, "kg·m2": 1, "kg.m2": 1, kgcm2: 1e-4, gcm2: 1e-7, gm2: 1e-3 },
  /** otáčky → rad/s */
  rad: { "ot/min": Math.PI / 30, "min-1": Math.PI / 30, "1/min": Math.PI / 30, rpm: Math.PI / 30, "u/min": Math.PI / 30, "rad/s": 1 },
  /** konstanta stroje: V·s/rad = N·m/A */
  k: { "vs/rad": 1, vs: 1, "nm/a": 1, "mnm/a": 1e-3, "v/(rad/s)": 1 },
  /** tlumení úměrné otáčkám N·m·s */
  b: { nms: 1, "nms/rad": 1, unms: 1e-6 },
  /** rychlost přeběhu, citlivost mostu, strmost, bity */
  slew: { "v/us": 1e6, "v/µs": 1e6, "v/μs": 1e6, "v/ms": 1e3, "v/s": 1 },
  mvv: { "mv/v": 1e-3 },
  gm: { "a/v2": 1, "a/v²": 1, "ma/v2": 1e-3, "ma/v²": 1e-3, "ua/v2": 1e-6, "µa/v2": 1e-6 },
  bit: { bit: 1, bity: 1, "bitů": 1, bits: 1 },
  none: {},
} satisfies Record<string, Record<string, number>>;
export type Dim = keyof typeof PLAIN;
const low = (s: string) => s.replace(/Ω/g, "Ω").toLowerCase();

/** násobek jednotky `u` pro veličinu, `undefined` = neznám; `bare` dovolí samotnou předponu (10k, 100u) */
export function factor(u: string, d: Dim, bare = true): number | undefined {
  const plain = PLAIN[d] as Record<string, number>;
  const l = low(u);
  if (Object.hasOwn(plain, l)) return plain[l];
  const names = (SI as Record<string, readonly string[]>)[d];
  if (!names) return undefined;
  if (names.includes(l)) return 1;
  const p = Object.hasOwn(PRE, u[0]) ? PRE[u[0]] : undefined;
  if (p === undefined) return undefined;
  return (u.length === 1 && bare) || names.includes(low(u.slice(1))) ? p : undefined;
}
export type Val = { v: number; next: number; unit?: string };
/** číslo s jednotkou na místě `i`; null = číslo tu není; `unit` = neznámá přilepená jednotka */
export function read(w: readonly string[], i: number, d: Dim): Val | null {
  const m = NUM.exec(w[i] ?? "");
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  if (m[2]) {
    // 4k7 = 4,7 k
    const mid = /^([pnuUµμmkKMG]|[rRΩ])(\d+)$/.exec(m[2]);
    if (mid && /^[+-]?\d+$/.test(m[1])) return { v: Number(`${m[1]}.${mid[2]}`) * (PRE[mid[1]] ?? 1), next: i + 1 };
    const f = factor(m[2], d);
    return f === undefined ? { v: NaN, next: i + 1, unit: m[2] } : { v: n * f, next: i + 1 };
  }
  const f = w[i + 1] === undefined ? undefined : factor(w[i + 1], d, false);
  return f === undefined ? { v: n, next: i + 1 } : { v: n * f, next: i + 2 };
}
/** nese číslo jednotku této veličiny (přilepenou nebo za mezerou)? */
export function hasUnit(w: readonly string[], i: number, d: Dim): boolean {
  const m = NUM.exec(w[i] ?? "");
  return !!m && (m[2] ? factor(m[2], d, false) !== undefined : w[i + 1] !== undefined && factor(w[i + 1], d, false) !== undefined);
}
export const isNumber = (s: string | undefined): boolean => !!s && NUM.test(s);
