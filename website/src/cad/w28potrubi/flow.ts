/**
 * Vlna 28, SI28-02 – tlaková ztráta potrubí z úseků za sebou, čerpadlo a sání. Čisté funkce bez jádra, jednotky SI (m, Pa, m³/s).
 *
 * Tření: Darcy–Weisbach; laminárně 64/Re, turbulentně Colebrook–White (řešeno Newtonem na strojovou přesnost). Mezi Re 2300 a 4000
 * není proudění ustálené – počítá se turbulentní (vyšší) ztráta a výsledek to řekne. Místní ztráty: K · ρv²/2, hodnoty podle
 * Çengel, Cimbala: Fluid Mechanics, tab. 8-4. Plyn: stálá teplota po délce a hustota podle tlaku (jen podzvukově, do 0,3 rychlosti zvuku).
 */
import { cadLocale, tr } from "../i18n";
import { fluidOf, G, PATM, rhoAt, soundOf, type Fluid, type FluidSpec } from "./fluid";

/** místní odpory s pevným součinitelem */
export const LOCAL = {
  elbow: 0.3,
  elbowThread: 0.9,
  elbow45: 0.4,
  teeRun: 0.2,
  teeBranch: 1,
  ball: 0.05,
  gate: 0.2,
  globe: 10,
  angle: 5,
  check: 2,
  inlet: 0.5,
  inletRound: 0.03,
  exit: 1,
} as const;
export type LocalId = keyof typeof LOCAL | "K" | "Kv";
export type Fitting = { id: LocalId; n: number; /** součinitel K, nebo Kv [m³/h při 1 bar] */ v?: number };
export const ROUGH = { steel: 0.045, stainless: 0.015, drawn: 0.0015, plastic: 0.0015, hose: 0.01, zinc: 0.15, iron: 0.26, rust: 0.5 } as const;
export type RoughId = keyof typeof ROUGH;
/** úsek stejného průměru: průměr a délka m, drsnost m (chybí = doplní se ocel), převýšení m */
export type Section = { d: number; l: number; eps?: number; rise: number; fittings: Fitting[]; suction?: boolean; /** rozměry se vezmou z ohýbané trubky v dílu (tube.ts) */ tube?: boolean };
export type PipeIn = {
  fluid: FluidSpec;
  sections: Section[];
  /** m³/s; `normal` = při 0 °C a 1,01325 bar (jen plyn) */
  q?: { v: number; normal?: boolean };
  /** rychlost v prvním úseku m/s */
  v?: number;
  /** rozdíl tlaku k dispozici Pa – dopočítá se průtok */
  drop?: number;
  /** přetlak na vstupu a požadovaný na konci Pa */
  pin?: number;
  pout?: number;
  allow?: number;
  vmax?: number;
  pump?: { eta?: number; npsh?: number };
};
export type SecOut = { v: number; re: number; f: number; regime: "laminar" | "transition" | "turbulent"; K: number; friction: number; local: number; rise: number; /** přetlak na konci úseku Pa; chybí = vstupní tlak neznámý */ p?: number; mach?: number; suction: boolean };
export type Check = { id: "loss" | "outlet" | "speed" | "vapour" | "npsh" | "regime" | "gas" | "local" | "goal" | "bound" | "sway" | "suck"; state: "ok" | "bad" | "warn"; text: string };
export type PipeOut = {
  fluid: Fluid;
  /** průtok při stavu na vstupu m³/s, hmotnostní kg/s, normální m³/s (plyn) */
  q: number;
  m: number;
  qn?: number;
  sections: SecOut[];
  friction: number;
  local: number;
  rise: number;
  /** ztráta celkem Pa (tření a místní) */
  loss: number;
  /** o kolik klesne tlak od vstupu na konec (ztráty, převýšení, změna rychlosti) */
  total: number;
  pump?: { dp: number; head: number; hydraulic: number; shaft?: number; npsha?: number; npshr?: number };
  /** ztráta v závislosti na průtoku [m³/s, Pa] */
  curve: [number, number][];
  checks: Check[];
  notes: string[];
};
export class PipeError extends Error {}

export const RE_LAM = 2300;
export const RE_TURB = 4000;
/** součinitel tření podle Colebrooka a Whitea */
export function colebrook(re: number, rel: number): number {
  // x = 1/√f, x = −2 log(rel/3,7 + 2,51 x/Re); start Haaland, pak Newton
  let x = -1.8 * Math.log10((rel / 3.7) ** 1.11 + 6.9 / re);
  for (let i = 0; i < 20; i++) {
    const a = rel / 3.7 + (2.51 * x) / re;
    const d = (x + 2 * Math.log10(a)) / (1 + ((2 / Math.LN10) * 2.51) / re / a);
    x -= d;
    if (Math.abs(d) < 1e-14 * x) break;
  }
  return 1 / (x * x);
}
export const friction = (re: number, rel: number): { f: number; regime: SecOut["regime"] } =>
  re < RE_LAM ? { f: 64 / re, regime: "laminar" } : { f: colebrook(re, rel), regime: re < RE_TURB ? "transition" : "turbulent" };

const area = (d: number) => (Math.PI * d * d) / 4;
/** součinitel K jednoho kusu vztažený k rychlosti v úseku průměru d */
export const lossK = (q: Fitting, d: number): number => (q.id === "K" ? q.v! : q.id === "Kv" ? (2 * area(d) ** 2 * 1e5 * 3600 ** 2) / (1000 * q.v! ** 2) : LOCAL[q.id]);

type Run = { sections: SecOut[]; friction: number; local: number; rise: number; total: number; /** pokles tlaku v sání */ suction: number };
/** ztráty pro hmotnostní průtok; `p0` = absolutní tlak na vstupu (plyn ho potřebuje); null = plyn takové množství nepropustí */
function runAt(secs: readonly Section[], fl: Fluid, m: number, p0?: number): Run | null {
  const out: SecOut[] = [];
  let p = p0;
  let [fr, lo, hi, total, suction] = [0, 0, 0, 0, 0];
  const speed = (s: Section, rho: number) => m / rho / area(s.d);
  const first = secs[0];
  const last = secs[secs.length - 1];
  const has = (s: Section, ...id: LocalId[]) => s.fittings.some((q) => id.includes(q.id));
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i];
    // změna průměru patří k užšímu úseku (jeho rychlost ztrátu určuje); čerpadlo mezi sáním a výtlakem úseky odděluje
    const change = (o: Section | undefined, wider: (A: number) => number) => (o && !!o.suction === !!s.suction && o.d > s.d ? wider((s.d / o.d) ** 2) : 0);
    const K = s.fittings.reduce((a, q) => a + q.n * lossK(q, s.d), 0) + change(secs[i - 1], (a) => 0.5 * (1 - a)) + change(secs[i + 1], (a) => (1 - a) ** 2);
    const A = area(s.d);
    const re = (m * s.d) / (A * fl.mu);
    const { f, regime } = friction(re, s.eps! / s.d);
    const res = (f * s.l) / s.d;
    let o: SecOut;
    if (fl.R) {
      const RT = rhoAt(fl, 1) ** -1;
      const g2 = (m / A) ** 2 * RT;
      let p2 = p!;
      for (let k = 0; k < 200; k++) {
        const x = p! ** 2 - g2 * (res + K + 2 * Math.log(p! / p2));
        if (!(x > 0)) return null;
        const n = Math.sqrt(x);
        const same = Math.abs(n - p2) < 1e-12 * p!;
        p2 = n;
        if (same) break;
      }
      // za ucpáním (izotermicky při 1/√κ rychlosti zvuku) rovnice řešení nemá nebo dá nesmyslnou větev
      if (g2 >= p2 ** 2) return null;
      const d = p! - p2;
      const share = res + K > 0 ? res / (res + K) : 1;
      const v = speed(s, rhoAt(fl, p2));
      const rise = rhoAt(fl, (p! + p2) / 2) * G * s.rise;
      o = { v, re, f, regime, K, friction: d * share, local: d * (1 - share), rise, mach: v / soundOf(fl), suction: false };
      p = p2 - rise;
      if (!(p > 0)) return null;
      total += d + rise;
    } else {
      const v = speed(s, fl.rho);
      const q = (fl.rho * v * v) / 2;
      o = { v, re, f, regime, K, friction: res * q, local: K * q, rise: fl.rho * G * s.rise, suction: !!s.suction };
      total += o.friction + o.local + o.rise;
      // rychlost před úsekem: z nádrže nula, jinak rychlost předchozího úseku
      const w0 = i ? speed(secs[i - 1], fl.rho) : first.suction || has(first, "inlet", "inletRound") ? 0 : v;
      const w1 = s === last && has(last, "exit") ? 0 : v;
      const ke = (fl.rho * (w1 * w1 - w0 * w0)) / 2;
      total += ke;
      if (p !== undefined) p -= o.friction + o.local + o.rise + ke;
      if (s.suction) suction = total;
    }
    if (p !== undefined) o.p = p - PATM;
    out.push(o);
    fr += o.friction;
    lo += o.local;
    hi += o.rise;
  }
  return { sections: out, friction: fr, local: lo, rise: hi, total, suction };
}

const n = (v: number, d = 2) => (Number(v.toFixed(d)) + 0).toLocaleString(cadLocale(), { maximumFractionDigits: d });

export function solvePipe(c: PipeIn): PipeOut {
  const fl = fluidOf(c.fluid);
  const notes = [...fl.notes];
  if (!c.sections.length) throw new PipeError(tr("potrubí: chybí úsek – průměr a délka"));
  if (c.sections.some((s) => s.eps === undefined)) notes.push(tr("drsnost nezadána, počítá se nová ocelová trubka {0} mm", n(ROUGH.steel, 4)));
  const secs = c.sections.map((s) => ({ ...s, eps: s.eps ?? ROUGH.steel / 1000 }));
  for (const s of secs) if (s.eps / s.d > 0.05) throw new PipeError(tr("potrubí: drsnost {0} mm je na průměr {1} mm příliš velká – vzorec platí do 5 % průměru", n(s.eps * 1000, 4), n(s.d * 1000, 3)));
  const pump = c.pump;
  if (fl.R && pump) throw new PipeError(tr("potrubí: čerpadlo platí jen pro kapaliny; kompresor program neumí"));
  if (fl.R && secs.some((s) => s.suction)) throw new PipeError(tr("potrubí: sání se počítá jen u čerpadla kapaliny"));
  if (!pump && secs.some((s) => s.suction)) throw new PipeError(tr("potrubí: úsek sání potřebuje čerpadlo – přidejte slovo čerpadlo"));
  if (fl.R && c.pin === undefined) throw new PipeError(tr("potrubí: u plynu závisí hustota na tlaku – zadejte přetlak na vstupu (tlak 6 bar)"));
  if (secs.findIndex((s) => !s.suction) >= 0 && secs.slice(secs.findIndex((s) => !s.suction)).some((s) => s.suction)) throw new PipeError(tr("potrubí: úseky sání patří před výtlak"));
  if (pump && c.pin === undefined) notes.push(tr("tlak nad hladinou nezadán, počítá se otevřená nádrž"));
  if (pump && c.pout === undefined) notes.push(tr("tlak na konci nezadán, počítá se volný výtok (0 bar)"));
  const pin = c.pin ?? (pump ? 0 : undefined);
  const p0 = pin === undefined ? undefined : pin + PATM;
  if (p0 !== undefined && !(p0 > 0)) throw new PipeError(tr("potrubí: tlak na vstupu je pod úplným vakuem"));
  const rho0 = p0 !== undefined ? rhoAt(fl, p0) : fl.rho;
  const rhoN = fl.R ? PATM / (fl.R * 273.15) : 0;
  let m: number;
  if (c.drop !== undefined) {
    if (pump) throw new PipeError(tr("potrubí: zadejte buď rozdíl tlaku, nebo čerpadlo s průtokem"));
    const need = (x: number) => runAt(secs, fl, x, p0)?.total ?? Infinity;
    if (need(1e-12) >= c.drop) throw new PipeError(tr("potrubí: rozdíl tlaku {0} bar nestačí ani na převýšení – nic nepoteče", n(c.drop / 1e5, 3)));
    let [a, b] = [1e-12, 1e-6];
    while (need(b) < c.drop) b *= 2;
    for (let i = 0; i < 200 && b - a > 1e-13 * b; i++) {
      const x = (a + b) / 2;
      if (need(x) < c.drop) a = x;
      else b = x;
    }
    m = a;
  } else if (c.q) {
    if (c.q.normal && !fl.R) throw new PipeError(tr("potrubí: normální litry (Nl/min) platí jen pro plyn"));
    if (fl.R && !c.q.normal) notes.push(tr("průtok plynu se bere při tlaku a teplotě na vstupu; normální litry se píší Nl/min"));
    m = c.q.v * (c.q.normal ? rhoN : rho0);
  } else if (c.v !== undefined) m = c.v * area(secs[0].d) * rho0;
  else throw new PipeError(tr("potrubí: chybí průtok (průtok 50 l/min), rychlost, nebo rozdíl tlaku k dispozici"));
  const r = runAt(secs, fl, m, p0);
  if (!r) throw new PipeError(tr("potrubí: tolik plynu potrubím při zadaném tlaku neprojde – zvětšete průměr nebo tlak"));

  const checks: Check[] = [];
  const at = (i: number) => (secs.length > 1 ? tr("úsek {0}", i + 1) : tr("potrubí"));
  const loss = r.friction + r.local;
  const bar = (x: number, d = 3) => n(x / 1e5, d);
  if (c.allow !== undefined) {
    const worst = r.sections.reduce((a, s, i) => (s.friction + s.local > r.sections[a].friction + r.sections[a].local ? i : a), 0);
    checks.push(loss <= c.allow
      ? { id: "loss", state: "ok", text: tr("ztráta {0} bar je do dovolených {1} bar", bar(loss), bar(c.allow)) }
      : { id: "loss", state: "bad", text: tr("ztráta {0} bar je nad dovolenými {1} bar; nejvíc ubírá {2} ({3} bar)", bar(loss), bar(c.allow), at(worst), bar(r.sections[worst].friction + r.sections[worst].local)) });
  }
  const end = r.sections[r.sections.length - 1].p;
  if (!pump && c.pout !== undefined) {
    if (end === undefined) throw new PipeError(tr("potrubí: tlak na konci jde posoudit jen se zadaným tlakem na vstupu (tlak 6 bar)"));
    checks.push({ id: "outlet", state: end >= c.pout ? "ok" : "bad", text: end >= c.pout ? tr("na konci zbývá {0} bar, stačí {1} bar", bar(end, 2), bar(c.pout, 2)) : tr("na konci zbývá jen {0} bar, potřeba je {1} bar", bar(end, 2), bar(c.pout, 2)) });
  }
  r.sections.forEach((s, i) => {
    const lim = c.vmax ?? fl.vmax[s.suction ? 0 : 1];
    if (s.v > lim) checks.push({ id: "speed", state: c.vmax !== undefined ? "bad" : "warn", text: c.vmax !== undefined ? tr("{0}: rychlost {1} m/s je nad dovolenou {2} m/s", at(i), n(s.v), n(lim)) : tr("{0}: rychlost {1} m/s je nad obvyklou {2} m/s – hluk, opotřebení a rázy; zvětšete průměr", at(i), n(s.v), n(lim)) });
    else if (c.vmax !== undefined) checks.push({ id: "speed", state: "ok", text: tr("{0}: rychlost {1} m/s je do dovolené {2} m/s", at(i), n(s.v), n(lim)) });
    if (s.regime === "transition") checks.push({ id: "regime", state: "warn", text: tr("{0}: Re {1} je v přechodové oblasti 2300–4000, ztráta může být až o polovinu menší", at(i), n(s.re, 0)) });
    if (s.regime === "laminar" && s.local > 0.2 * (s.friction + s.local)) checks.push({ id: "local", state: "warn", text: tr("{0}: proudění je laminární (Re {1}), součinitele místních ztrát platí pro turbulentní – skutečná místní ztráta bude větší", at(i), n(s.re, 0)) });
    if ((s.mach ?? 0) > 0.3) checks.push({ id: "gas", state: "bad", text: tr("{0}: rychlost {1} m/s je přes 0,3 rychlosti zvuku, tam výpočet neplatí – zvětšete průměr nebo tlak", at(i), n(s.v, 1)) });
  });
  let pumpOut: PipeOut["pump"];
  if (pump) {
    const dp = r.total + (c.pout ?? 0) - pin!;
    const q = m / fl.rho;
    if (!(dp > 0)) throw new PipeError(tr("potrubí: čerpadlo není potřeba – kapalina poteče sama"));
    pumpOut = { dp, head: dp / (fl.rho * G), hydraulic: dp * q, ...(pump.eta ? { shaft: (dp * q) / pump.eta } : {}) };
    if (!pump.eta) notes.push(tr("účinnost čerpadla nezadána – příkon na hřídeli se nepočítá"));
    if (secs.some((s) => s.suction)) {
      if (fl.pv === undefined) notes.push(tr("tlak par kapaliny není známý – sací výška (NPSH) se neposuzuje"));
      else {
        // celkový tlak před čerpadlem (statický + rychlostní) nad tlakem par
        const si = r.sections.filter((s) => s.suction);
        const vs = si[si.length - 1].v;
        const npsha = (p0! - r.suction + (fl.rho * vs * vs) / 2 - fl.pv) / (fl.rho * G);
        Object.assign(pumpOut, { npsha, ...(pump.npsh !== undefined ? { npshr: pump.npsh } : {}) });
        if (pump.npsh === undefined) notes.push(tr("NPSH čerpadla nezadáno – kavitace se neposoudila (hodnota je v listu čerpadla)"));
        else checks.push(npsha >= pump.npsh + 0.5
          ? { id: "npsh", state: "ok", text: tr("sání: k dispozici NPSH {0} m, čerpadlo potřebuje {1} m a 0,5 m rezervy", n(npsha), n(pump.npsh)) }
          : { id: "npsh", state: "bad", text: tr("sání: NPSH k dispozici je jen {0} m, čerpadlo potřebuje {1} m a 0,5 m rezervy – hrozí kavitace; zkraťte nebo rozšiřte sání, čerpadlo dejte níž", n(npsha), n(pump.npsh)) });
      }
    } else notes.push(tr("úsek sání nezadán – kavitace čerpadla se neposuzuje"));
    // přetlaky za čerpadlem
    r.sections.forEach((s) => !s.suction && s.p !== undefined && (s.p += dp));
  }
  if (!fl.R) {
    if (p0 === undefined) notes.push(tr("tlak na vstupu nezadán – odpařování kapaliny se neposoudilo"));
    else if (fl.pv === undefined && !pump) notes.push(tr("tlak par kapaliny není známý – odpařování se neposuzuje"));
    const low = r.sections.findIndex((s) => s.p !== undefined && s.p + PATM < (fl.pv ?? 0));
    if (low >= 0) checks.push({ id: "vapour", state: "bad", text: tr("{0}: absolutní tlak na konci klesne na {1} bar, kapalina se začne odpařovat a tok se přeruší", at(low), bar(Math.max(0, r.sections[low].p! + PATM), 2)) });
  }
  const curve: [number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const x = (m * 1.5 * i) / 40;
    const q = i ? runAt(secs, fl, x, p0) : null;
    if (i && !q) break;
    curve.push([x / rho0, q ? q.friction + q.local : 0]);
  }
  return { fluid: fl, q: m / rho0, m, ...(fl.R ? { qn: m / rhoN } : {}), sections: r.sections, friction: r.friction, local: r.local, rise: r.rise, loss, total: r.total, ...(pumpOut ? { pump: pumpOut } : {}), curve, checks, notes };
}
