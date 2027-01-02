/**
 * Vlna 28, RE28-04 – návrh a kontrola řemenového pohonu se dvěma řemenicemi: klínové řemeny (počet) a ozubené HTD (šířka), délka a osová
 * vzdálenost, opásání, předpětí a síla na hřídel. Jednotky: mm, kW, 1/min, N, stupně.
 *
 * Výkon jednoho řemene: ISO 5292 s konstantami z katalogů (rating.ts). Předpětí klínových řemenů: Fv = (k1·Fu + 2·z·m·v²)·sin(β/2),
 * k1 = 1,5 / 1,7 / 1,9 při 180° – první katalog tabulkou, druhý vzorcem (2,5 − c1)/c1; oba dají totéž do 2 %. HTD: Fv = k1·k2·Fu·sin(β/2), jeden katalog.
 */
import { cadLocale, tr } from "../i18n";
import { TIMING } from "../library/belt-timing-tables";
import { V_CLASSIC, V_COGGED, V_NARROW } from "../library/belt-tables";
import { HTD_RATING, V_RATING, type TRating, type VRating } from "./data";
import { arcFactor, lengthFactor, meshFactor, T_NAMES, tPower, vPower, widthFactor, type TName, type VName } from "./rating";

export const LOADS = ["light", "medium", "heavy", "extreme"] as const;
export type Load = (typeof LOADS)[number];
export type BeltIn = {
  profile: VName | TName;
  /** přenášený výkon [kW] a otáčky hnací řemenice */
  p: number;
  n1: number;
  /** požadované otáčky hnané, nebo převod n1/n2 */
  n2?: number;
  i?: number;
  /** výpočtové průměry (klínové) nebo počty zubů (HTD); 1 = hnací */
  w1?: number;
  w2?: number;
  /** osová vzdálenost nebo délka řemene */
  a?: number;
  L?: number;
  load?: Load;
  hours?: number;
  /** rozběh víc než dvojnásobkem jmenovitého momentu */
  hard?: boolean;
  c2?: number;
  /** počet klínových řemenů nebo šířka HTD, které mám – pak se jen kontroluje */
  count?: number;
  width?: number;
};
/** `id` = co se posuzovalo */
export type Check = { id: "table" | "width" | "power" | "small" | "range" | "speed" | "flex" | "arc" | "mesh" | "axis" | "ratio"; state: "ok" | "bad" | "warn"; text: string };
export type BeltOut = {
  timing: boolean;
  /** výpočtové průměry hnací a hnané, u HTD i zuby */
  d1: number; d2: number; z1?: number; z2?: number;
  auto: { w1?: boolean; w2?: boolean; L?: boolean };
  i: number; n2: number; want?: number;
  a: number; L: number; beta: number;
  v: number; flex: number;
  c1: number; c2: number; c3: number; extra: number;
  /** výkon jednoho řemene, u HTD řemene základní šířky, po všech součinitelích; hi = druhý katalog */
  one: { lo: number; hi?: number } | null;
  need: number;
  /** počet řemenů nebo šířka: použité, a kolik by stačilo podle druhého katalogu */
  n: number; nHi?: number; width?: number;
  cap: number;
  service: number;
  fu: number; k1: number; k2?: number;
  /** předpětí jednoho úseku jednoho řemene, síla na hřídel v klidu a za chodu */
  span: number; shaft: number; shaftRun: number;
  lf: number; freq: number; mesh?: number;
  checks: Check[]; notes: string[]; /** co má jen jeden zdroj */ single: string[];
};

/** řada výpočtových průměrů klínových řemenic (řada R20 norem řemenic) */
export const DIAMETERS = [50, 56, 63, 71, 80, 90, 100, 112, 125, 140, 160, 180, 200, 224, 250, 280, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250, 1400, 1600];
/** provozní součinitel klínových řemenů: do 10 h, 10–16 h, přes 16 h denně; běžný a těžký rozběh (oba katalogy shodně) */
const V_SERVICE: Record<Load, [number[], number[]]> = {
  light: [[1, 1.1, 1.2], [1.1, 1.2, 1.3]],
  medium: [[1.1, 1.2, 1.3], [1.2, 1.3, 1.4]],
  heavy: [[1.2, 1.3, 1.4], [1.4, 1.5, 1.6]],
  extreme: [[1.3, 1.4, 1.5], [1.5, 1.6, 1.8]],
};
/** HTD: občasný, denní a nepřetržitý provoz; těžký rozběh +0,2 */
const T_SERVICE: Record<Load, number[]> = { light: [1.3, 1.5, 1.7], medium: [1.5, 1.7, 1.9], heavy: [1.7, 1.9, 2.1], extreme: [2.2, 2.4, 2.6] };
const K1_T: Record<Load, number> = { light: 0.85, medium: 1, heavy: 1.25, extreme: 1.4 };
const K1_ADD: Record<Load, number> = { light: 0, medium: 0.2, heavy: 0.4, extreme: 0.4 };
/** předpětí klínových řemenů při lehkém provozu podle opásání (90° … 180° po 5°) */
const K1 = [2.62, 2.49, 2.38, 2.28, 2.19, 2.11, 2.04, 1.97, 1.91, 1.85, 1.8, 1.75, 1.71, 1.67, 1.63, 1.59, 1.56, 1.53, 1.5];
export function tensionFactor(beta: number, load: Load): number {
  const x = Math.max(0, Math.min(K1.length - 1, (beta - 90) / 5));
  const i = Math.min(K1.length - 2, Math.floor(x));
  return K1[i] + (K1[i + 1] - K1[i]) * (x - i) + K1_ADD[load];
}
/** k2 předpětí HTD podle dosaženého provozního součinitele */
const k2Of = (c: number): number => (c < 1.5 ? 1.12 : c <= 1.75 ? 1.13 + ((c - 1.5) / 0.25) * 0.04 : c <= 2 ? 1.17 + ((c - 1.75) / 0.25) * 0.03 : 1.2);

export const isTiming = (p: BeltIn["profile"]): p is TName => (T_NAMES as string[]).includes(p);
export const serviceOf = (c: Pick<BeltIn, "profile" | "load" | "hours" | "hard" | "c2">): number => {
  if (c.c2) return c.c2;
  const h = c.hours ?? 16;
  const load = c.load ?? "medium";
  if (!isTiming(c.profile)) return V_SERVICE[load][c.hard ? 1 : 0][h <= 10 ? 0 : h <= 16 ? 1 : 2];
  return Number((T_SERVICE[load][h <= 6 ? 0 : h <= 16 ? 1 : 2] + (c.hard ? 0.2 : 0)).toFixed(2));
};

/** délka řemene kolem dvou kol a opásání menšího [°] */
export function geometry(d1: number, d2: number, a: number): { L: number; beta: number } {
  const g = Math.asin(Math.min(1, Math.abs(d2 - d1) / (2 * a)));
  return { L: 2 * a * Math.cos(g) + (Math.PI / 2) * (d1 + d2) + g * Math.abs(d2 - d1), beta: 180 - (2 * g * 180) / Math.PI };
}
/** osová vzdálenost k délce; null = řemen je na obě kola krátký */
export function axisOf(d1: number, d2: number, L: number): number | null {
  let lo = Math.max((d1 + d2) / 2, Math.abs(d2 - d1) / 2);
  if (geometry(d1, d2, lo).L > L) return null;
  let hi = L;
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2;
    if (geometry(d1, d2, m).L < L) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
/** běžné délky profilu [mm]; prázdné = řadu nemáme */
export function lengths(p: BeltIn["profile"]): number[] {
  const list = (s: string | undefined) => (s ? s.split(" ").map(Number) : []);
  if (isTiming(p)) return list(TIMING[p].teeth).map((z) => z * TIMING[p].p);
  return list((V_NARROW[p] ?? V_COGGED[p] ?? V_CLASSIC[p]).lens);
}
const near = (list: readonly number[], v: number): number => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const f = (v: number, d = 0): string => v.toLocaleString(cadLocale(), { maximumFractionDigits: d });
const fail = (t: string): never => {
  throw new Error(`${tr("řemenový pohon")}: ${t}`);
};

export function solveBelt(c: BeltIn): BeltOut {
  const timing = isTiming(c.profile);
  const T: TRating | null = isTiming(c.profile) ? HTD_RATING[c.profile] : null;
  const V: VRating | null = isTiming(c.profile) ? null : V_RATING[c.profile];
  if (!(c.p > 0) || !(c.n1 > 0)) fail(tr("výkon i otáčky musí být větší než nula"));
  if (c.a === undefined && c.L === undefined) fail(tr("chybí osová vzdálenost (osa 500) nebo délka řemene (délka 1600)"));
  const want = c.n2 ?? (c.i ? c.n1 / c.i : undefined);
  if (want === undefined && !(c.w1 && c.w2)) fail(tr("chybí otáčky hnané řemenice (na 720), převod, nebo obě řemenice"));
  const ratio = want === undefined ? c.w2! / c.w1! : c.n1 / want;
  const unit = T ? T.p / Math.PI : 1;
  const c2 = serviceOf(c);
  const need = c.p * c2;
  const steps: readonly number[] = T ? T.z : DIAMETERS.filter((d) => d >= V!.dmin && d <= V!.dmax);
  const round = (w: number) => (T ? Math.max(1, Math.round(w)) : w < 50 ? w : near(DIAMETERS, w));

  const pair = (small: number): [number, number] => (ratio >= 1 ? [small, round(small * ratio)] : [round(small / ratio), small]);
  const run = (w1: number, w2: number) => {
    const [d1, d2] = [w1 * unit, w2 * unit];
    const i = w2 / w1;
    const small = Math.min(d1, d2);
    const nk = d1 <= d2 ? c.n1 : c.n1 / i;
    const s = Math.max(i, 1 / i);
    let L = c.L;
    let autoL = false;
    if (L === undefined) {
      if (c.a! <= (d1 + d2) / 2) return { err: tr("osa {0} mm je kratší než součet poloměrů řemenic ({1} mm) – řemenice by se dotýkaly; zvětšete osu", f(c.a!, 1), f((d1 + d2) / 2, 1)) };
      const exact = geometry(d1, d2, c.a!).L;
      const row = lengths(c.profile).filter((x) => axisOf(d1, d2, x) !== null);
      const pick = row.length ? near(row, exact) : exact;
      // řada končí: dál než 5 % od potřebné délky se nenabízí cizí délka
      autoL = Math.abs(pick - exact) <= 0.05 * exact && row.length > 0;
      L = autoL ? pick : T ? Math.round(exact / T.p) * T.p : Math.round(exact);
    }
    const a = axisOf(d1, d2, L);
    if (a === null) return { err: tr("řemen délky {0} mm je na tyto řemenice krátký – potřebuje víc než {1} mm", f(L), f(geometry(d1, d2, Math.max((d1 + d2) / 2, Math.abs(d2 - d1) / 2)).L)) };
    const beta = geometry(d1, d2, a).beta;
    const v = (Math.PI * d1 * c.n1) / 60_000;
    const ze = T ? Math.floor((Math.min(w1, w2) * beta) / 360 + 1e-9) : undefined;
    const c1 = T ? meshFactor(ze!) : arcFactor(beta);
    const c3 = T ? T.len.find((q) => L! <= q[0])![1] : lengthFactor(V!, L);
    // převod do rychla přidává HTD k provoznímu součiniteli
    const up = T && i < 1 ? 1 / i : 1;
    const extra = up < 1.25 ? 0 : up < 1.75 ? 0.1 : up < 2.5 ? 0.2 : up < 3.5 ? 0.3 : 0.4;
    let one: { lo: number; hi?: number } | null;
    if (T) {
      const q = tPower(T, Math.min(w1, w2), nk);
      one = q === null ? null : { lo: q * c1 * c3 };
    } else {
      const q = vPower(c.profile as VName, small, nk, s);
      one = q.lo > 0 ? { lo: q.lo * c1 * c3, hi: q.hi * c1 * c3 } : null;
    }
    const full = need + c.p * extra;
    let n = 1;
    let nHi: number | undefined;
    let width: number | undefined;
    let cap = 0;
    if (T) {
      const enough = one && T.widths.find((q) => one!.lo * q[1] >= full * (1 - 1e-9));
      width = c.width ?? (enough || T.widths[T.widths.length - 1])[0];
      cap = (one?.lo ?? 0) * (widthFactor(T, width) ?? 0);
    } else {
      n = c.count ?? (one ? Math.max(1, Math.ceil(full / one.lo - 1e-9)) : 1);
      nHi = one ? Math.max(1, Math.ceil(full / one.hi! - 1e-9)) : undefined;
      cap = (one?.lo ?? 0) * n;
    }
    return { d1, d2, w1, w2, i, nk, small, L, autoL, a, beta, v, ze, c1, c3, extra, one, full, n, nHi, width, cap };
  };
  type Run = Extract<ReturnType<typeof run>, { d1: number }>;

  // řemenice: co chybí, dopočítá se z převodu; když chybí obě, nejmenší, se kterou stačí 4 řemeny nebo druhá nejširší řada HTD
  const auto: BeltOut["auto"] = {};
  let r: ReturnType<typeof run>;
  if (c.w1 || c.w2) {
    auto.w1 = !c.w1;
    auto.w2 = !c.w2;
    r = run(c.w1 ?? round(c.w2! / ratio), c.w2 ?? round(c.w1! * ratio));
  } else {
    auto.w1 = auto.w2 = true;
    const all = steps.map((s) => run(...pair(s)));
    const good = all.filter((q): q is Run => !("err" in q) && !!q.one && q.v <= (V?.vmax ?? Infinity) && (1000 * q.v * 2) / q.L <= (V?.fmax ?? Infinity));
    const limit = T ? T.widths[Math.max(0, T.widths.length - 2)][0] : 4;
    const size = (q: Run) => (T ? q.width! : q.n);
    const ok = (q: Run) => q.cap >= q.full * (1 - 1e-9);
    r = good.find((q) => ok(q) && size(q) <= limit) ?? good.filter(ok).sort((p, q) => size(p) - size(q))[0] ?? good.sort((p, q) => q.cap - p.cap)[0] ?? all[0];
  }
  if ("err" in r) return fail(r.err!);
  const q: Run = r;
  auto.L = q.autoL;
  const load = c.load ?? "medium";
  const fu = (c.p * 1000) / q.v;
  const half = Math.sin((q.beta * Math.PI) / 360);
  const service = q.cap / c.p;
  const mass = T ? T.m * q.width! : V!.m;
  const k1 = T ? K1_T[load] : tensionFactor(q.beta, load);
  const k2 = T ? k2Of(service) : undefined;
  const shaft = T ? k1 * k2! * fu * half : (k1 * fu + 2 * q.n * mass * q.v * q.v) * half;
  // tahový úsek HTD nese vždy aspoň obvodovou sílu
  const shaftRun = (T ? Math.max(1, k1 * k2!) : k1) * fu * half;
  const span = shaft / (2 * q.n * half);
  const lf = q.a * half;
  const freq = (1000 / (2 * lf)) * Math.sqrt(span / mass);
  const flex = (1000 * q.v * 2) / q.L;
  const n2 = c.n1 / q.i;

  const checks: Check[] = [];
  const add = (id: Check["id"], state: Check["state"], text: string) => checks.push({ id, state, text });
  const what = T ? tr("řemen {0} šířky {1} mm", c.profile, f(q.width!)) : q.n === 1 ? tr("1 řemen {0}", c.profile) : tr("{0} × řemen {1}", q.n, c.profile);
  const needs = tr("potřeba je {0} kW ({1} kW × {2})", f(q.full, 2), f(c.p, 2), f(q.full / c.p, 2));
  if (!q.one) add("table", "bad", T
    ? tr("pro {0} zubů při {1} ot/min katalog výkon řemene {2} neudává – zvolte jiný počet zubů, menší otáčky nebo jinou rozteč", Math.min(q.w1, q.w2), f(q.nk), c.profile)
    : tr("malá řemenice {0} mm při {1} ot/min už řemenem {2} nic nepřenese – zvolte jiný průměr nebo profil", f(q.small, 1), f(q.nk), c.profile));
  else if (T && widthFactor(T, q.width!) === null) add("width", "bad", tr("šířku {0} mm řada {1} nemá (od {2} do {3} mm)", f(q.width!), c.profile, T.widths[0][0], T.widths[T.widths.length - 1][0]));
  else if (q.cap >= q.full * (1 - 1e-9)) add("power", "ok", tr("{0} přenese {1} kW, {2}", what, f(q.cap, 2), needs));
  else add("power", "bad", tr("{0} přenese jen {1} kW, {2}, chybí {3} kW – {4}", what, f(q.cap, 2), needs, f(q.full - q.cap, 2), T ? tr("zvolte širší řemen, víc zubů nebo větší rozteč") : tr("stačilo by {0} řemenů, nebo zvolte větší řemenici či profil", Math.ceil(q.full / q.one.lo - 1e-9))));
  const small = Math.min(q.w1, q.w2);
  if (T ? small < T.zmin : q.small < V!.dmin - 1e-6) add("small", "bad", T ? tr("malá řemenice má {0} zubů, řemen {1} jich chce nejméně {2} – ohyb by ho zničil", small, c.profile, T.zmin) : tr("malá řemenice má {0} mm, řemen {1} chce nejméně {2} mm – ohyb by ho zničil", f(q.small, 1), c.profile, V!.dmin));
  if (V) {
    if (q.small > V.dmax + 1e-6) add("range", "warn", tr("malá řemenice {0} mm je větší než v katalozích (do {1} mm); výkon je dopočítaný vzorcem", f(q.small, 1), V.dmax));
    if (q.v > V.vmax) add("speed", "bad", tr("rychlost řemene {0} m/s je o {1} m/s nad dovolenou {2} m/s – zmenšete řemenice nebo otáčky", f(q.v, 1), f(q.v - V.vmax, 1), V.vmax));
    if (flex > V.fmax) add("flex", "bad", tr("řemen se ohne {0}× za sekundu, dovoleno je {1}× – zvětšete osu, aby byl řemen delší", f(flex), V.fmax));
    if (q.beta < 90) add("arc", "bad", tr("opásání malé řemenice je jen {0}°, tabulky končí u 90° – zvětšete osu nebo zmenšete převod", f(q.beta)));
    else if (q.beta < 120) add("arc", "warn", tr("opásání malé řemenice je jen {0}°, řemen bude snáz prokluzovat", f(q.beta)));
  } else if (q.ze! < 6) add("mesh", "warn", tr("v záběru je jen {0} zubů malé řemenice, výkon je proto snížený na {1} %", q.ze!, f(q.c1 * 100)));
  const sum = q.d1 + q.d2;
  if (V && q.a < 0.7 * sum) add("axis", "warn", tr("osa {0} mm je krátká, doporučuje se {1} až {2} mm", f(q.a), f(0.7 * sum), f(2 * sum)));
  else if (V && q.a > 2 * sum) add("axis", "warn", tr("osa {0} mm je dlouhá a řemen se může rozkmitat, doporučuje se {1} až {2} mm", f(q.a), f(0.7 * sum), f(2 * sum)));
  const off = want === undefined ? 0 : (n2 / want - 1) * 100;
  if (Math.abs(off) > 3) add("ratio", "warn", tr("hnaná řemenice poběží {0} ot/min místo {1} ({2} %)", f(n2), f(want!), `${off > 0 ? "+" : "−"}${f(Math.abs(off), 1)}`));

  const notes: string[] = [];
  const single: string[] = [];
  if (c.c2 === undefined) notes.push(tr("provozní součinitel {0} podle zátěže: {1}, {2} hodin denně, {3}", f(c2, 2), loadText(load), f(c.hours ?? 16), c.hard ? tr("těžký rozběh") : tr("běžný rozběh")) + (c.load === undefined || c.hours === undefined ? ` – ${tr("nezadáno, předpokládám")}` : ""));
  if (q.extra) notes.push(tr("převod do rychla: k provoznímu součiniteli přidáno {0}", f(q.extra, 1)));
  if (auto.w1 || auto.w2) notes.push(T ? tr("řemenice zvolené programem: {0} / {1} zubů", q.w1, q.w2) : tr("řemenice zvolené programem: {0} / {1} mm", f(q.d1, 1), f(q.d2, 1)));
  if (c.L === undefined) notes.push(q.autoL ? tr("nejbližší délka z řady {0} mm → osa {1} mm", f(q.L), f(q.a, 1)) : tr("délka {0} mm není z katalogové řady; ověřte ji u dodavatele", f(q.L)));
  if (V && q.one && q.nHi! !== q.n && c.count === undefined) notes.push(tr("podle druhého katalogu by stačilo řemenů: {0}; počítám s opatrnějším", q.nHi!));
  if (T) {
    single.push("tension", "mass");
    notes.push(tr("NEOVĚŘENO, jen jeden zdroj: součinitele předpětí a hmotnost ozubeného řemene"));
    if (c.profile === "5M" && small < 28) single.push("teeth"), notes.push(tr("NEOVĚŘENO, jen jeden zdroj: výkon řemene 5M pod 28 zubů"));
    if (c.profile === "5M" && q.width! > 15) single.push("width"), notes.push(tr("NEOVĚŘENO, jen jeden zdroj: výkon řemene 5M širšího než 15 mm"));
    if (small > T.z[T.z.length - 1]) notes.push(tr("nad {0} zubů katalog výkon neudává, počítám jako pro {0}", T.z[T.z.length - 1]));
  }
  return {
    timing, d1: q.d1, d2: q.d2, ...(T ? { z1: q.w1, z2: q.w2 } : {}), auto, i: q.i, n2, want, a: q.a, L: q.L, beta: q.beta, v: q.v, flex,
    c1: q.c1, c2, c3: q.c3, extra: q.extra, one: q.one, need: q.full, n: q.n, nHi: q.nHi, width: q.width, cap: q.cap, service, fu, k1, k2, span, shaft, shaftRun, lf, freq, mesh: q.ze,
    checks, notes, single,
  };
}
export const loadText = (l: Load): string => ({ light: tr("lehká"), medium: tr("střední"), heavy: tr("těžká"), extreme: tr("velmi těžká") })[l];
