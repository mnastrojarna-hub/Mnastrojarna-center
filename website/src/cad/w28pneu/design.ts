/**
 * Vlna 28, PN28-05 – návrh válce podle úlohy: síla, zdvih, čas, tlak a poloha → průměr z řady ISO 15552 / ISO 6432, vzpěr pístnice,
 * vodivost rozvodiče, škrcení, tlumení a spotřeba. Průtoky se hledají výpočtem v čase (sim.ts), takže návrh je rovnou ověřený.
 */
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { hose as hoseOf, KAPPA, PATM, type Orifice } from "./air";
import { solveCyl, type CylResult } from "./cylinder";
import { area, G } from "./ram";
import { frictionOf, moving, stroke, type CylSpec } from "./sim";

/** píst a pístnice mm podle norem */
export const SERIES = {
  iso6432: [[8, 4], [10, 4], [12, 6], [16, 6], [20, 8], [25, 10]],
  iso15552: [[32, 12], [40, 16], [50, 20], [63, 20], [80, 25], [100, 25], [125, 32], [160, 40], [200, 40], [250, 50], [320, 63]],
} as const;
export type Mount = "free" | "pins" | "guided";
/** vzpěrná délka jako násobek zdvihu: vysunutá pístnice i s tělem válce, nebo jen pístnice u pevného válce */
export const MOUNT: Record<Mount, number> = { free: 2, pins: 2, guided: 1 };
export type DesignIn = {
  f: number;
  pull: boolean;
  stroke: number;
  time?: number;
  p: number;
  mass?: number;
  angle?: number;
  /** nejvyšší využití síly válce (0,7 = rezerva 30 %) */
  use?: number;
  series?: keyof typeof SERIES;
  /** napevno zvolený průměr m */
  D?: number;
  mount?: Mount;
  /** bezpečnost proti vzpěru */
  safety?: number;
  hose?: { d: number; l: number };
  cushion?: number;
  rate?: number;
  friction?: number;
};
export type DesignOut = {
  D: number;
  d: number;
  norm: keyof typeof SERIES;
  /** využití síly při vysouvání a zasouvání (0–1) */
  use: { out: number; in: number };
  force: { out: number; in: number };
  need: { out: number; in: number };
  buckling: { limit: number; safety: number; length: number };
  /** nejmenší vodivost rozvodiče pro daný čas a doporučená s rezervou 50 % */
  cMin?: number;
  valve?: Orifice;
  throttle?: { out: number; in: number };
  /** délka tlumení, která pohltí energii při špičce 10 bar m */
  cushion?: number;
  spec?: CylSpec;
  run?: CylResult;
  air?: number;
  checks: Check[];
  notes: string[];
};
const E = 210e9;
/** Euler: síla na mezi vzpěru N */
export const euler = (d: number, l: number): number => (Math.PI ** 3 * E * d ** 4) / (64 * l * l);
/** délka tlumení, na které stlačený vzduch pohltí pohybovou energii i práci tlaku za pístem (adiabaticky, špička `peak` abs.) */
export function cushionLength(energy: number, push: number, B: number, p2: number, peak = 10e5 + PATM): number {
  // uzavřený objem B·l se stlačí z p2 na peak na dráze l·(1 − ε), ε = (p2/peak)^(1/κ); na téže dráze tlačí i síla za pístem
  const eps = (p2 / peak) ** (1 / KAPPA);
  const w = ((p2 * B) / (KAPPA - 1)) * ((peak / p2) ** ((KAPPA - 1) / KAPPA) - 1) - push * (1 - eps);
  return w > 0 ? energy / w : Infinity;
}

export function design(q: DesignIn): DesignOut {
  const checks: Check[] = [];
  const notes: string[] = [];
  const lim = q.use ?? 0.7;
  const safety = q.safety ?? 5;
  const mount = q.mount ?? "free";
  if (q.use === undefined) notes.push(tr("rezerva síly nezadaná, počítá se 30 %"));
  if (q.mass === undefined) notes.push(tr("hmota břemene nezadaná, počítá se jen hmota pístu s pístnicí"));
  const all = (q.series ? [q.series] : (["iso6432", "iso15552"] as const)).flatMap((norm) => SERIES[norm].map(([D, d]) => ({ norm, D: D / 1000, d: d / 1000 })));
  const list = q.D ? all.filter((x) => Math.abs(x.D - q.D!) < 1e-6) : all;
  if (!list.length) throw new Error(tr("pneumatika: průměr {0} mm v řadě není", n3(q.D! * 1000)));
  /** posouzení jednoho průměru */
  const fit = (x: (typeof list)[number]) => {
    const c = { D: x.D, d: x.d, stroke: q.stroke, mass: q.mass ?? 0, angle: q.angle, valve: { C: 1e-8, b: 0.3 } } satisfies CylSpec;
    const { a, b } = area(c);
    const w = moving(c) * G * Math.sin(((q.angle ?? 0) * Math.PI) / 180);
    const fr = q.friction ?? 0.1 * q.p * a;
    const force = { out: q.p * a - fr, in: q.p * b - fr };
    const need = { out: Math.max(0, (q.pull ? 0 : q.f) + w), in: Math.max(0, (q.pull ? q.f : 0) - w) };
    const use = { out: need.out / force.out, in: need.in / force.in };
    const length = MOUNT[mount] * q.stroke;
    // pístnici v krajní poloze zatíží celá síla pístu, ne jen břemeno
    const limit = euler(x.d, length);
    const s = limit / (q.p * a);
    return { ...x, c, force, need, use, buckling: { limit, safety: s, length }, strong: use.out <= lim + 1e-9 && use.in <= lim + 1e-9 && force.in > 0, stiff: s >= safety };
  };
  const tried = list.map(fit);
  const pick = tried.find((x) => x.strong && x.stiff) ?? tried.find((x) => x.strong) ?? tried[tried.length - 1];
  const first = tried.find((x) => x.strong);
  const u = Math.max(pick.use.out, pick.use.in);
  const pct = (v: number) => n3(100 * v);
  if (!pick.strong) checks.push({ id: "loss", state: "bad", text: tr("síla {0} N při {1} bar nestačí ani s průměrem {2} mm (využití {3} %, dovoleno {4} %)", n3(q.f), n3(q.p / 1e5), n3(pick.D * 1000), pct(u), pct(lim)) });
  else checks.push({ id: "loss", state: "ok", text: tr("válec {0}/{1} mm využije {2} % síly (dovoleno {3} %)", n3(pick.D * 1000), n3(pick.d * 1000), pct(u), pct(lim)) });
  const buck = [n3(pick.buckling.safety), n3(safety)] as const;
  checks.push(pick.stiff ? { id: "loss", state: "ok", text: tr("vzpěr pístnice má bezpečnost {0} (požadováno {1})", ...buck) } : { id: "loss", state: "bad", text: tr("pístnice na vzpěr nestačí: bezpečnost {0}, požadováno {1} – zkraťte zdvih, veďte břemeno nebo zvolte silnější pístnici", ...buck) });
  if (pick.strong && first && first.D < pick.D) notes.push(tr("síle by stačil průměr {0} mm, větší je kvůli vzpěru pístnice", n3(first.D * 1000)));
  if (q.mount === undefined) notes.push(tr("vzpěrná délka = dvojnásobek zdvihu (volný konec pístnice nebo kyvné uložení)"));
  const r: DesignOut = { D: pick.D, d: pick.d, norm: pick.norm, use: pick.use, force: pick.force, need: pick.need, buckling: pick.buckling, checks, notes };
  if (!pick.strong) return r;
  if (q.time === undefined) {
    notes.push(tr("čas zdvihu nezadaný – rozvodič, škrcení a tlumení se nenavrhují"));
    return r;
  }
  const supply = { p: q.p };
  const base: CylSpec = { ...pick.c, load: q.f ? { f: q.f, pull: q.pull } : undefined, friction: q.friction === undefined ? undefined : { dry: q.friction }, hose: q.hose };
  const T = q.time;
  const ways = ["out", "in"] as const;
  const tol = 3e-4;
  const time = (c: CylSpec, way: "out" | "in"): number => stroke(c, supply, { way, tol, horizon: 8 * T }).time ?? Infinity;
  /** vodivost, při které zdvih trvá právě T: čas s vodivostí klesá, hledá se v logaritmu */
  const find = (f: (C: number) => number, hi: number): number | null => {
    if (f(hi) > T) return null;
    let [a, b] = [hi / 2, hi];
    while (f(a) <= T && a > hi * 1e-5) [a, b] = [a / 2, a];
    for (let k = 0; k < 9; k++) {
      const m = Math.sqrt(a * b);
      if (f(m) > T) a = m;
      else b = m;
    }
    return b;
  };
  const roomy = 4e-3 * pick.D ** 2; // rychlost kolem 3 m/s – víc pístu nepomůže
  const worst = (C: number) => Math.max(...ways.map((w) => time({ ...base, valve: { C, b: 0.3, shift: 0.02 } }, w)));
  const cMin = find(worst, roomy);
  if (cMin === null) {
    checks.push({ id: "loss", state: "bad", text: q.hose && hoseOf(q.hose.d, q.hose.l).C < roomy ? tr("čas {0} s s touto hadicí nejde stihnout – zvolte větší vnitřní průměr nebo kratší hadici", n3(T)) : tr("čas {0} s nejde stihnout ani s velkým rozvodičem – hmota je na tento průměr moc velká", n3(T)) });
    return r;
  }
  r.cMin = cMin;
  r.valve = { C: 1.5 * cMin, b: 0.3 };
  const valve = { ...r.valve, shift: 0.02 };
  const thr = ways.map((w) => find((C) => time({ ...base, valve, throttle: { [w]: C } }, w), 6 * valve.C)) as (number | null)[];
  r.throttle = { out: thr[0] ?? 6 * valve.C, in: thr[1] ?? 6 * valve.C };
  const spec: CylSpec = { ...base, valve, throttle: r.throttle };
  const plain = solveCyl({ c: spec, s: supply, rate: q.rate });
  const { a, b } = area(spec);
  // tlak v komorách při dojezdu: brzdí vzduch, který v nich před tlumením je
  r.cushion = Math.max(...plain.runs.map((x) => {
    const end = x.samples.filter((z) => z.t <= (x.time ?? 0)).at(-1)!;
    const out = x.way === "out";
    const w = moving(spec) * G * Math.sin(((q.angle ?? 0) * Math.PI) / 180);
    const res = frictionOf(spec, q.p).dry + (q.pull === out ? 0 : q.f); // tření a pracovní odpor brzdí s tlumením
    const push = (out ? end.pa * a - PATM * (a - b) - w : end.pb * b + PATM * (a - b) + w) - res;
    return cushionLength(x.energy ?? 0, Math.max(0, push), out ? b : a, Math.max(PATM, out ? end.pb : end.pa));
  }));
  // vestavěné tlumení bývá dlouhé 15–35 mm; delší potřeba = práce pro vnější tlumič
  if (q.cushion === undefined && r.cushion > 0.04) r.cushion = Infinity;
  notes.push(tr("škrcení je nastavené na jmenovité tření; na stroji ho doladíte šroubem, rozvodič má na to rezervu"));
  r.spec = spec;
  r.run = plain;
  r.air = plain.air;
  const slow = Math.max(...plain.runs.map((x) => x.time ?? Infinity));
  checks.push({ id: "loss", state: slow <= T * 1.02 ? "ok" : "bad", text: tr("zdvih podle výpočtu v čase trvá {0} s, zadáno {1} s", n3(slow), n3(T)) });
  const hit = plain.runs.reduce((m, x) => ((x.energy ?? 0) > (m.energy ?? 0) ? x : m));
  const info = [n3(hit.energy ?? 0), n3(hit.impact ?? 0)] as const;
  if (q.cushion !== undefined) checks.push(q.cushion >= r.cushion ? { id: "speed", state: "ok", text: tr("tlumení {0} mm stačí, potřeba je {1} mm", n3(q.cushion * 1000), n3(r.cushion * 1000)) } : { id: "speed", state: "bad", text: Number.isFinite(r.cushion) ? tr("tlumení {0} mm nestačí, potřeba je {1} mm", n3(q.cushion * 1000), n3(r.cushion * 1000)) : tr("tlumení ve válci energii {0} J nepohltí – použijte vnější tlumič", info[0]) });
  else if ((hit.impact ?? 0) > 0.1) checks.push({ id: "speed", state: "warn", text: Number.isFinite(r.cushion) ? tr("dojezd {1} m/s s energií {0} J: válec potřebuje nastavitelné tlumení dlouhé aspoň {2} mm", ...info, n3(r.cushion * 1000)) : tr("tlumení ve válci energii {0} J nepohltí – použijte vnější tlumič", info[0]) });
  return r;
}
export const designLimits = (): string => tr("Návrh, ne katalogový výběr: tření 10 % síly, rozvodič 5/2 s b 0,3 a přestavením 20 ms, škrcení odvodu. Vodivost rozvodiče má rezervu 50 %, síla a vzpěr podle zadání. Dovolenou energii, boční síly a životnost ověřte v katalogu válce.");
