/** Vlna 28, LT28-03 – válec v čase: vysunutí a zasunutí, rozptyl výsledku podle nejistých údajů, posouzení proti zadaným mezím. */
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { DM3SBAR, PATM } from "./air";
import { area } from "./ram";
import { ALPHA, anr, checkSpec, moving, needPressure, stroke, type CylSpec, type Stroke, type Supply, type Vary } from "./sim";

export type CylJob = {
  c: CylSpec;
  /** tlumení dané délky: jehlu nastaví výpočet */
  soft?: number;
  s: Supply;
  way?: "out" | "in";
  /** nejdelší dovolený čas zdvihu s */
  limit?: number;
  /** nejvyšší dovolená rychlost dopadu m/s */
  impact?: number;
  /** dvojzdvihů za minutu */
  rate?: number;
  /** 5/3: zastavit při vysouvání v místě m */
  stopAt?: number;
};
export type Run = Stroke & { /** nejkratší a nejdelší čas podle nejistých údajů */ range?: [number, number]; /** některá z možností nedojede */ risky?: boolean; energy?: number };
export type CylResult = { /** zadání i se seřízeným tlumením */ c: CylSpec; runs: Run[]; checks: Check[]; notes: string[]; doubts: string[]; /** vzduch na dvojzdvih m³ (20 °C, 1 bar) */ air: number; flow?: number; steps: number };

export const frictionNote = (): string => tr("tření nezadáno, počítá se 5 % síly pístu a dalších 5 % na každých 0,3 m/s");
export const wayText = (w: "out" | "in"): string => (w === "out" ? tr("vysunutí") : tr("zasunutí"));
export const ms = (v: number): string => `${n3(v)} s`;
/** dopad, nad kterým běžný válec bez nastaveného tlumení trpí */
const HARD = 0.5;
/** možnosti, které rozhodují o rozptylu: výměna tepla, tření, vodivost z katalogu ±10 % */
export const variants = (c: CylSpec): Vary[] => {
  const f = c.friction === undefined ? 0.5 : 0.2;
  return [{ heat: 0 }, { heat: Infinity }, { friction: 1 - f }, { friction: 1 + f }, { C: 0.9 }, { C: 1.1 }];
};
/** rozptyl času: odmocnina součtu čtverců odchylek na každou stranu */
export function spread(base: number, all: readonly (number | undefined)[]): [number, number] {
  let [lo, hi] = [0, 0];
  for (let i = 0; i < all.length; i += 2) {
    const d = [all[i], all[i + 1]].filter((x): x is number => x !== undefined).map((x) => x - base);
    lo += Math.min(0, ...d) ** 2;
    hi += Math.max(0, ...d) ** 2;
  }
  return [base - Math.sqrt(lo), base + Math.sqrt(hi)];
}
/** proč válec nedojel */
export function whyStuck(c: CylSpec, s: Supply, r: Stroke): string {
  const { a, b } = area(c);
  const S = r.way === "out" ? a : b;
  const have = Math.min(s.p, r.tank - PATM) * S;
  const need = needPressure(c, s.p, r.way) * S;
  const where = tr("{0}: válec zůstal stát na {1} mm z {2} mm", wayText(r.way), n3(Math.max(0, r.x) * 1000), n3(c.stroke * 1000));
  if (c.spring && r.way === "in") return `${where}; ${tr("pružina tření a zátěž nepřetlačí")}`;
  if (have < need) return `${where}; ${tr("síla vzduchu {0} N nestačí na {1} N (zátěž, tíha, tření při rozjezdu)", n3(have), n3(need))}`;
  return `${where}; ${tr("pohyb je moc pomalý nebo ho drží tlak v druhé komoře")}`;
}

/**
 * seřízení jehly tlumení jako na stroji: od nejvíc otevřené se přivírá, dokud dopad klesá; bere se nejrychlejší dojezd s dopadem do
 * 0,1 m/s, jinak nejměkčí. `run` zkusí zdvih s daným průchodem; null = nedojel.
 */
export function pickNeedle(top: number, run: (C: number) => { impact?: number; time?: number } | null): number {
  let pick: { C: number; v: number; t: number } | null = null;
  for (let k = 0; k < 14; k++) {
    const C = top / 1.5 ** k;
    const r = run(C);
    if (!r) break;
    const q = { C, v: r.impact!, t: r.time! };
    if (!pick || (q.v <= 0.1 ? pick.v > 0.1 || q.t < pick.t : q.v < pick.v)) pick = q;
    // dál už dopad jen roste (odraz), nebo je dost měkký a dojezd se jen prodlužuje
    if ((q.v > 1.5 * pick.v && q.v > 0.1) || (q.v <= 0.1 && pick.v <= 0.1 && q.t > 1.03 * pick.t)) break;
  }
  return pick?.C ?? top;
}
export function tuneCushion(c: CylSpec, s: Supply, l: number): CylSpec {
  const top = Math.max(c.throttle?.out ?? c.valve.C, c.throttle?.in ?? c.valve.C);
  const best = { out: top, in: top };
  for (const way of c.spring ? (["in"] as const) : (["out", "in"] as const)) {
    best[way] = pickNeedle(top, (C) => {
      const r = stroke({ ...c, cushion: { l, out: C, in: C } }, s, { way, tol: 3e-4, horizon: 20 });
      return r.done ? r : null;
    });
  }
  return { ...c, cushion: { l, ...best } };
}
/** čas proti dovolenému s ohledem na rozptyl; `what` = vysunutí, zasunutí, vyprázdnění */
export function timeCheck(what: string, time: number, [lo, hi]: readonly [number, number], limit: number): Check {
  const both = [what, ms(time), ms(limit)] as const;
  if (time > limit) return { id: "loss", state: "bad", text: tr("{0} trvá {1}, dovoleno je {2}", ...both) + (lo <= limit ? ` (${tr("v mezích nejistoty {0} až {1}", ms(lo), ms(hi))})` : "") };
  if (hi > limit) return { id: "loss", state: "warn", text: tr("{0} trvá {1} z dovolených {2}, ale nejistota sahá do {3}", ...both, ms(hi)) };
  return { id: "loss", state: "ok", text: tr("{0} trvá {1} z dovolených {2} (rezerva {3} %)", ...both, n3(100 * (1 - time / limit))) };
}

export function solveCyl(j: CylJob): CylResult {
  const { s } = j;
  if (j.soft !== undefined) checkSpec({ ...j.c, cushion: { l: j.soft, out: 1, in: 1 } });
  const c = j.soft === undefined ? j.c : tuneCushion(j.c, s, j.soft);
  checkSpec(c);
  const checks: Check[] = [];
  const notes: string[] = [];
  const doubts: string[] = [];
  const runs: Run[] = [];
  let tank0: number | undefined;
  for (const way of j.stopAt !== undefined ? (["out"] as const) : j.way ? [j.way] : (["out", "in"] as const)) {
    const o = { way, tank0, ...(j.stopAt !== undefined ? { stopAt: j.stopAt } : {}) };
    const r: Run = stroke(c, s, o);
    tank0 = s.tank === undefined ? undefined : r.tank;
    if (r.done) {
      r.energy = 0.5 * moving(c) * r.impact! ** 2;
      const v = variants(c).map((vary) => stroke(c, s, { ...o, tank0: o.tank0, vary, horizon: 20 * r.time! + 1 }));
      r.range = spread(r.time!, v.map((x) => x.time));
      r.risky = v.some((x) => !x.done);
    }
    runs.push(r);
    const w = wayText(way);
    if (r.stop) checks.push({ id: "loss", state: "warn", text: tr("{0}: po povelu v {1} mm válec zastavil na {2} mm (přejezd {3} mm)", w, n3(j.stopAt! * 1000), n3(r.stop.at * 1000), n3(r.stop.over * 1000)) });
    else if (!r.done) checks.push({ id: "loss", state: "bad", text: whyStuck(c, s, r) });
    else {
      if (r.risky) doubts.push(tr("{0}: při větším tření nebo menší vodivosti se válec nemusí rozjet", w));
      if (j.limit !== undefined) checks.push(timeCheck(w, r.time!, r.range!, j.limit));
      const hit = [w, n3(r.impact!), n3(r.energy!)] as const;
      if (j.impact !== undefined) checks.push({ id: "speed", state: r.impact! > j.impact ? "bad" : "ok", text: tr("{0}: dopad {1} m/s ({2} J), dovoleno {3} m/s", ...hit, n3(j.impact)) });
      else if (r.impact! > HARD) checks.push({ id: "speed", state: "warn", text: tr("{0}: píst narazí na doraz rychlostí {1} m/s ({2} J) – přiškrťte ho nebo nastavte tlumení a ověřte dovolenou energii v katalogu", ...hit) });
      if (r.bounce > 1e-3) notes.push(tr("{0}: píst se v tlumení před koncem vrátí o {1} mm", w, n3(r.bounce * 1000)));
      if (r.bounce > 1e-3 && j.soft === undefined) checks.push({ id: "speed", state: "warn", text: tr("{0}: píst se v tlumení odrazí zpět – povolte jehlu tlumení", w) });
      if (r.peak > 1e6) checks.push({ id: "speed", state: "warn", text: tr("{0}: tlak v brzdicí komoře vyskočí na {1} bar, běžné válce jsou na 10 bar", w, n3(r.peak / 1e5)) });
      if (r.vmax > 3) doubts.push(tr("rychlost nad 3 m/s"));
      if (r.vmean! < 0.03) doubts.push(tr("průměrná rychlost pod 30 mm/s – pohyb může být trhavý"));
      if (c.hose && c.hose.l / 343 > 0.1 * r.time!) doubts.push(tr("dlouhá hadice: tlaková vlna se v ní zdrží přes 10 % času zdvihu"));
    }
  }
  if (s.p > 10e5) doubts.push(tr("tlak nad 10 bar"));
  if (c.friction === undefined) notes.push(frictionNote());
  if (c.spring?.auto) notes.push(tr("pružina nezadaná, počítá se {0} N zasunuto a {1} N vysunuto (10 a 15 % síly pístu)", n3(c.spring.f0), n3(c.spring.f1)));
  if (c.hose === undefined) notes.push(tr("hadice nezadaná – rozvodič se bere přímo na válci"));
  if (!c.throttle?.out && !c.throttle?.in) notes.push(tr("bez škrticích ventilů – rychlost omezuje jen rozvodič"));
  if (c.mass === undefined) notes.push(tr("hmota břemene nezadaná, pohybuje se jen píst s pístnicí ({0} kg)", n3(moving(c))));
  if (c.valve.shift === undefined) notes.push(tr("doba přestavení rozvodiče nezadaná, počítá se 0"));
  if (j.soft !== undefined) notes.push(tr("jehlu tlumení nastavil výpočet: C {0} při vysouvání, {1} při zasouvání (dm³/(s·bar))", n3(c.cushion!.out / DM3SBAR), n3(c.cushion!.in / DM3SBAR)));
  if (s.cut) notes.push(tr("vzdušník se nedoplňuje"));
  const air = anr(runs.reduce((a, r) => a + r.air, 0));
  return { c, runs, checks, notes, doubts: [...new Set(doubts)], air, ...(j.rate ? { flow: air * (j.rate / 60) } : {}), steps: runs.reduce((a, r) => a + r.steps, 0) };
}
export const cylLimits = (): string => tr("Meze výpočtu: vzduch jako ideální plyn do 10 bar, průtok podle ISO 6358, tlak v komoře všude stejný. Rozptyl času zahrnuje výměnu tepla (bez ní až stálá teplota, jmenovitě {0} W/(m²·K)), tření a vodivost ±10 %. Ověřeno proti vzorcům, ne měřením vašeho válce.", ALPHA);
