/** Vlna 28, SI28 – čísla s jednotkou v příkazech výpočtů (`50 l/min`, `50l/min`, `0,5 bar`): převod do SI. */
export const fold = (s: string): string => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

export type Quantity = keyof typeof UNITS;
/** jednotka (malá písmena bez diakritiky) → násobek do SI; první = výchozí, když jednotka chybí */
export const UNITS = {
  flow: { "l/min": 1 / 60_000, lpm: 1 / 60_000, "l/s": 1e-3, "l/h": 1 / 3.6e6, "m3/h": 1 / 3600, "m3/min": 1 / 60, "m3/s": 1, "ml/min": 1 / 6e7, "cm3/min": 1 / 6e7 },
  speed: { "m/s": 1, "mm/s": 1e-3, "m/min": 1 / 60, "km/h": 1 / 3.6 },
  area: { m2: 1, "m²": 1, cm2: 1e-4, mm2: 1e-6 },
  press: { bar: 1e5, mbar: 100, pa: 1, kpa: 1e3, mpa: 1e6, psi: 6894.757 },
  length: { m: 1, mm: 1e-3, cm: 1e-2, km: 1e3 },
  size: { mm: 1e-3, m: 1, cm: 1e-2, in: 0.0254, '"': 0.0254 },
  force: { n: 1, kn: 1e3 },
  power: { w: 1, kw: 1e3 },
  time: { s: 1, ms: 1e-3, min: 60, h: 3600 },
  density: { "kg/m3": 1, "g/cm3": 1000 },
  /** dynamická Pa·s */
  mu: { cp: 1e-3, "mpa.s": 1e-3, "mpa·s": 1e-3, mpas: 1e-3, "pa.s": 1, "pa·s": 1, pas: 1 },
  /** kinematická m²/s */
  nu: { "mm2/s": 1e-6, cst: 1e-6 },
  temp: { "°c": 1, c: 1, "oc": 1 },
  percent: { "%": 1 },
  /** součinitel přestupu tepla, tepelný tok plochou */
  htc: { "w/m2k": 1, "w/(m2k)": 1, "w/m2/k": 1, "w/(m2·k)": 1, "w/m2·k": 1 },
  /** vodivost, měrné teplo */
  lambda: { "w/mk": 1, "w/(mk)": 1, "w/m/k": 1, "w/(m·k)": 1, "w/m·k": 1 },
  cp: { "j/kgk": 1, "j/(kgk)": 1, "j/(kg·k)": 1, "j/kg·k": 1, "kj/kgk": 1e3 },
  flux: { "w/m2": 1, "kw/m2": 1e3, "w/cm2": 1e4, "w/mm2": 1e6 },
  /** pneumatika: objem, vodivost podle ISO 6358, hmotnost, četnost */
  volume: { l: 1e-3, dm3: 1e-3, m3: 1, cm3: 1e-6, ml: 1e-6 },
  conduct: { "dm3/(s·bar)": 1e-8, "dm3/(sbar)": 1e-8, "dm3/(s*bar)": 1e-8, "dm3/s/bar": 1e-8, "l/(s·bar)": 1e-8, "l/s/bar": 1e-8, "m3/(s·pa)": 1, "m3/(spa)": 1 },
  mass: { kg: 1, g: 1e-3, t: 1000 },
  angle: { "°": 1, deg: 1 },
  rate: { "/min": 1, "1/min": 1, "/h": 1 / 60, "/s": 60 },
  /** řízení: frekvence, zesílení smyčky */
  freq: { hz: 1 },
  gain: { "1/s": 1 },
  /** točivé stroje: otáčky v rad/s, hmotnostní průtok */
  turn: { "ot/min": Math.PI / 30, rpm: Math.PI / 30, "u/min": Math.PI / 30, "1/min": Math.PI / 30, "/min": Math.PI / 30, "rad/s": 1 },
  massflow: { "kg/s": 1, "g/s": 1e-3, "kg/h": 1 / 3600, "kg/min": 1 / 60 },
  none: {} as Record<string, number>,
} satisfies Record<string, Record<string, number>>;

const NUM = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?)(.*)$/i;
/** číslo na místě `i`: hodnota v SI, další místo; null = číslo tu není; `unit` = neznámá přilepená jednotka */
export function take(w: readonly string[], i: number, q: Quantity): { v: number; next: number; unit?: string; bare: boolean } | null {
  const m = NUM.exec(w[i] ?? "");
  if (!m) return null;
  const table = UNITS[q] as Record<string, number>;
  const n = Number(m[1].replace(",", "."));
  const own = (u: string) => (Object.hasOwn(table, u) ? table[u] : undefined);
  if (m[2]) {
    const k = own(fold(m[2]));
    return k === undefined ? { v: NaN, next: i + 1, unit: m[2], bare: false } : { v: n * k, next: i + 1, bare: false };
  }
  const k = w[i + 1] === undefined ? undefined : own(fold(w[i + 1]));
  return k !== undefined ? { v: n * k, next: i + 2, bare: false } : { v: n * (Object.values(table)[0] ?? 1), next: i + 1, bare: true };
}
export const isNumber = (s: string | undefined): boolean => !!s && NUM.test(s);
