/** Vlna 28, LT28-02 – válec se servoventilem a zpětnou vazbou polohy: dojezd na žádanou polohu, přesnost, stabilita. */
import { tr } from "../i18n";
import { ms, spread } from "../w28pneu/cylinder";
import { steady } from "../w28pneu/solve";
import type { Check } from "../w28potrubi/flow";
import { n3 } from "../w28potrubi/text";
import { guessNotes, rubNote, type Guess } from "./cylinder";
import type { Oil } from "./oil";
import { build, checkSpec, course, freeSpeed, moving, naturalHz, type Course, type HydRam, type Power, type Servo, type Vary } from "./sim";

export type ServoJob = {
  c: HydRam & { servo: Servo };
  s: Power;
  oil: Oil;
  /** odkud a kam m */
  from: number;
  to: number;
  /** zesílení smyčky 1/s: rychlost na metr odchylky */
  gain: number;
  /** povolená odchylka m; bez zadání 1 % dráhy, nejméně 0,1 mm */
  band?: number;
  limit?: number;
  guess?: Guess & { servo?: true };
};
export type ServoRun = Course & { /** doba, po které zůstane v toleranci */ time?: number; /** přejezd m */ over: number; /** odchylka na konci m */ error: number; sway: boolean };
export type ServoResult = ServoRun & { range?: [number, number]; band: number; /** nejnižší vlastní frekvence na dráze Hz */ f0: number; /** zesílení, při kterém se linearizovaná smyčka s běžným útlumem rozkmitá 1/s */ gainMax: number; checks: Check[]; notes: string[]; doubts: string[] };
/** poměrný útlum válce na oleji, když ho nic dalšího nebrzdí (běžně 0,1 až 0,2) */
const ZETA = 0.15;

export const bandOf = (j: Pick<ServoJob, "band" | "from" | "to">): number => j.band ?? Math.max(1e-4, 0.01 * Math.abs(j.to - j.from));
export function servoRun(j: ServoJob, vary: Vary = {}, tol = 1e-4, long = 1): ServoRun {
  const way = j.to > j.from ? "out" : "in";
  const v0 = Math.min(freeSpeed(j.c, j.c.servo.k, j.s.p, way), j.s.q / ((Math.PI * j.c.D ** 2) / 4));
  // dráha, doznění smyčky a aspoň deset kmitů nejpomalejší části
  const horizon = (2.5 * Math.abs(j.to - j.from)) / v0 + (14 * long) / j.gain + 10 / Math.min(j.c.servo.f, naturalHz(j.c, j.oil, (j.from + j.to) / 2, j.s.p / 2)) + 0.05;
  const r = steady(tol, (t, maxSteps) => {
    const p = build([{ spec: j.c, side: "in", from: j.from, goal: { at: () => j.to, gain: j.gain } }], j.s, j.oil, vary);
    return course(p, j.s, { tol: t, maxSteps, horizon, hmax: horizon / 400, friction: vary.friction, stop: (now, _y, calm) => calm && now > 2 / j.gain + 0.1 });
  });
  const band = bandOf(j);
  const s = r.samples;
  let k = s.length;
  while (k > 0 && Math.abs(s[k - 1].x - j.to) <= band) k--;
  const sign = Math.sign(j.to - j.from);
  const over = s.reduce((a, q) => Math.max(a, sign * (q.x - j.to)), 0);
  // kmitání: v poslední třetině se rychlost mnohokrát otočí, odchylka je znát a neutlumuje se; co se utlumuje, počítá se déle
  const part = (from: number, to: number) => s.filter((q) => q.t > from * horizon && q.t <= to * horizon);
  const wide = (w: readonly Course["samples"][number][]) => (w.length ? w.reduce((a, q) => Math.max(a, q.x), 0) - w.reduce((a, q) => Math.min(a, q.x), Infinity) : 0);
  const tail = part(0.67, 1);
  let turns = 0;
  for (let i = 1; i < tail.length; i++) if (tail[i].v * tail[i - 1].v < 0) turns++;
  const shaky = turns >= 3 && wide(tail) > 0.2 * band;
  const sway = shaky && wide(tail) > 0.6 * wide(part(0.34, 0.67));
  if (shaky && !sway && long < 9) return servoRun(j, vary, tol, 3 * long);
  return { ...r, ...(k < s.length && k > 0 ? { time: s[k].t } : k === 0 ? { time: 0 } : {}), over, error: s[s.length - 1].x - j.to, sway };
}
export function solveServo(j: ServoJob): ServoResult {
  checkSpec(j.c);
  const { c, s } = j;
  if (j.to < 0 || j.to > c.stroke || j.from < 0 || j.from > c.stroke) throw new Error(tr("hydraulika: poloha musí ležet ve zdvihu 0 až {0} mm", n3(c.stroke * 1000)));
  if (j.to === j.from) throw new Error(tr("hydraulika: válec už v žádané poloze je"));
  const checks: Check[] = [];
  const doubts: string[] = [];
  const notes: string[] = [];
  const r = servoRun(j);
  const band = bandOf(j);
  const mm = (v: number) => n3(v * 1000);
  const f0 = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => naturalHz(c, j.oil, j.from + k * (j.to - j.from), s.p / 2)));
  const gainMax = 2 * ZETA * 2 * Math.PI * Math.min(f0, c.servo.f);
  let range: [number, number] | undefined;
  if (r.sway) checks.push({ id: "loss", state: "bad", text: tr("válec kolem polohy kmitá – snižte zesílení (vlastní frekvence válce je {0} Hz, obvyklá mez zesílení asi {1} 1/s)", n3(f0), n3(gainMax)) });
  else if (r.time === undefined) checks.push({ id: "loss", state: "bad", text: tr("válec nedojede do tolerance ±{0} mm, zůstane o {1} mm vedle – zvyšte zesílení nebo zmenšete tření a zátěž", mm(band), mm(Math.abs(r.error))) });
  else {
    const f = c.friction === undefined ? 0.5 : 0.2;
    const all = ([{ air: 0.2 }, { air: 3 }, { friction: 1 - f }, { friction: 1 + f }, { flow: 0.95 }, { flow: 1.05 }] as Vary[]).map((v) => servoRun(j, v, 3e-4));
    range = spread(r.time, all.map((x) => x.time));
    if (all.some((x) => x.sway || x.time === undefined)) doubts.push(tr("při jiném množství vzduchu v oleji, tření nebo průtoku se válec může rozkmitat nebo nedojet do tolerance"));
    const ok = tr("na {0} mm dojede za {1}, zůstane {2} mm vedle (tolerance ±{3} mm)", mm(j.to), ms(r.time), mm(Math.abs(r.error)), mm(band));
    if (j.limit !== undefined && r.time > j.limit) checks.push({ id: "loss", state: "bad", text: tr("{0}; dovoleno je {1}", ok, ms(j.limit)) });
    else if (j.limit !== undefined && range[1] > j.limit) checks.push({ id: "loss", state: "warn", text: tr("{0}; dovoleno je {1}, ale nejistota sahá do {2}", ok, ms(j.limit), ms(range[1])) });
    else if (j.limit !== undefined || j.band !== undefined) checks.push({ id: "loss", state: "ok", text: ok });
    if (r.over > band) checks.push({ id: "speed", state: "warn", text: tr("přejede žádanou polohu o {0} mm – snižte zesílení", mm(r.over)) });
  }
  if (r.suck > 0.01) checks.push({ id: "speed", state: "warn", text: tr("v komoře vznikne podtlak {0} bar, olej se trhá", n3(-r.dip / 1e5)) });
  if (!r.sway && j.gain > gainMax) doubts.push(tr("zesílení je nad obvyklou mezí {0} 1/s, skutečný válec se může rozkmitat", n3(gainMax)));
  if (c.friction === undefined) notes.push(rubNote());
  notes.push(...guessNotes(j.guess));
  if (j.guess?.servo) notes.push(tr("dynamika ventilu nezadaná, počítá se {0} Hz s poměrným útlumem {1}", n3(c.servo.f), n3(c.servo.zeta)));
  if (j.band === undefined) notes.push(tr("tolerance polohy nezadaná, bere se ±{0} mm", mm(band)));
  if (c.mass === undefined) notes.push(tr("hmota břemene nezadaná, pohybuje se jen píst s pístnicí ({0} kg)", n3(moving(c))));
  if (!c.line) notes.push(tr("vedení nezadané – rozvaděč se bere přímo na válci"));
  return { ...r, ...(range ? { range } : {}), band, f0, gainMax, checks, notes, doubts };
}
export const servoLimits = (): string => tr("Meze výpočtu: regulátor jen se zesílením (P), snímač polohy bez zpoždění a šumu, ventil jako kmitavý článek 2. řádu s malou netěsností v nule. Ověřeno proti přesnému řešení smyčky 1. a 3. řádu.");
