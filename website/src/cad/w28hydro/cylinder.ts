/** Vlna 28, LT28-02 – hydraulický válec v čase: vysunutí a zasunutí s rozptylem, tlaky, příkon a teplo, posouzení proti mezím. */
import { tr } from "../i18n";
import { ms, pickNeedle, spread, timeCheck, wayText } from "../w28pneu/cylinder";
import { area } from "../w28pneu/ram";
import type { Check } from "../w28potrubi/flow";
import { n3, watt } from "../w28potrubi/text";
import type { Oil } from "./oil";
import { checkSpec, heatOf, moving, naturalHz, needPressure, stroke, type HydRam, type Power, type Stroke, type Vary } from "./sim";

/** co v zadání chybělo a doplnil to program */
export type Guess = { /** tření zadané jen jako stálé, přírůstek s rychlostí doplnil zápis */ film?: true; valve?: true; oil?: true; air?: true; modulus?: true; eta?: true };
export type RamJob = {
  c: HydRam;
  /** tlumení dané délky: jehlu nastaví výpočet */
  soft?: number;
  s: Power;
  oil: Oil;
  way?: "out" | "in";
  limit?: number;
  impact?: number;
  /** nejvyšší dovolený přetlak v komorách Pa */
  pmax?: number;
  /** dvojzdvihů za minutu */
  rate?: number;
  stopAt?: number;
  guess?: Guess;
};
export type Run = Stroke & { range?: [number, number]; risky?: boolean; hit?: number };
export type RamResult = {
  c: HydRam;
  runs: Run[];
  checks: Check[];
  notes: string[];
  doubts: string[];
  /** příkon a teplo na dvojzdvih J, účinnost; při zadaných cyklech i střední hodnoty W */
  energy: { shaft: number; work: number; heat: number };
  mean?: { shaft: number; heat: number };
  /** vlastní frekvence válce uprostřed zdvihu Hz */
  f0: number;
  steps: number;
};
const HARD = 0.3;
/** běžná těsnění */
const VMAX = 0.5;

/** dvojice možností, které rozhodují o rozptylu: pohlcený vzduch, tření, průtoky z katalogu, výměna tepla plynu */
export const variants = (c: HydRam, s: Power): Vary[] => {
  const f = c.friction === undefined ? 0.5 : 0.2;
  return [{ air: 0.2 }, { air: 3 }, { friction: 1 - f }, { friction: 1 + f }, { flow: 0.95 }, { flow: 1.05 }, ...(s.acc && s.acc.n === undefined ? [{ n: 1 }] : [])];
};
function whyStuck(c: HydRam, s: Power, r: Stroke): string {
  const where = tr("{0}: válec zůstal stát na {1} mm z {2} mm", wayText(r.way), n3(Math.max(0, r.x) * 1000), n3(c.stroke * 1000));
  if (c.spring && r.way === "in") return `${where}; ${tr("pružina tření a zátěž nepřetlačí")}`;
  const need = needPressure(c, s, r.way);
  if (need > r.ps - 101_325 || need > s.p) return `${where}; ${tr("tlak {0} bar nestačí, k rozjezdu je potřeba {1} bar – zvedněte tlak nebo zvětšete píst", n3(Math.min(s.p, r.ps - 101_325) / 1e5), n3(need / 1e5))}`;
  return `${where}; ${tr("pohyb je moc pomalý nebo ho drží tlak v druhé komoře")}`;
}
export function tune(c: HydRam, s: Power, oil: Oil, l: number): HydRam {
  const best = { out: c.valve.k, in: c.valve.k };
  // stačí druhá půlka zdvihu: k tlumení má píst dojet ustálený
  const from = Math.max(0, Math.min(0.5 * c.stroke, c.stroke - l - 0.02));
  for (const way of c.spring ? (["in"] as const) : (["out", "in"] as const)) {
    best[way] = pickNeedle(c.valve.k / 3, (C) => {
      const r = stroke({ ...c, cushion: { l, out: C, in: C } }, s, oil, { way, tol: 3e-4, horizon: 60, from: way === "out" ? from : c.stroke - from });
      return r.done ? r : null;
    });
  }
  return { ...c, cushion: { l, ...best } };
}
export const guessNotes = (g: Guess | undefined): string[] => [
  ...(g?.film ? [tr("k zadanému tření se přičítá 1 % síly pístu na každých 0,3 m/s (olejový film)")] : []),
  ...(g?.valve ? [tr("rozvaděč nezadaný, počítá se ztráta 5 bar na hraně při průtoku čerpadla")] : []),
  ...(g?.oil ? [tr("olej nezadaný, počítá se ISO VG 46 při 40 °C")] : []),
  ...(g?.modulus || g?.air ? [tr("stlačitelnost: {0}", [...(g?.modulus ? [tr("modul oleje 1400 MPa")] : []), ...(g?.air ? [tr("pohlcený vzduch 1 %")] : [])].join(", "))] : []),
  ...(g?.eta ? [tr("účinnost čerpadla nezadaná, počítá se objemová 95 % a mechanická 92 %; při nižším tlaku dodá o něco víc oleje")] : []),
];
export const rubNote = (): string => tr("tření nezadáno, počítá se 4 % síly pístu a 5 % při rozjezdu");

export function solveRam(j: RamJob): RamResult {
  const { s, oil } = j;
  if (j.soft !== undefined) checkSpec({ ...j.c, cushion: { l: j.soft, out: 1, in: 1 } });
  const c = j.soft === undefined ? j.c : tune(j.c, s, oil, j.soft);
  checkSpec(c);
  const checks: Check[] = [];
  const notes: string[] = [];
  const doubts: string[] = [];
  const runs: Run[] = [];
  let p0: number | undefined;
  for (const way of j.stopAt !== undefined ? (["out"] as const) : j.way ? [j.way] : (["out", "in"] as const)) {
    const o = { way, p0, ...(j.stopAt === undefined ? {} : { stopAt: j.stopAt }) };
    const r: Run = stroke(c, s, oil, o);
    p0 = s.acc ? r.ps : undefined;
    const w = wayText(way);
    if (r.done) {
      const all = variants(c, s).map((vary) => stroke(c, s, oil, { ...o, vary, tol: 3e-4, horizon: 20 * r.time! + 1 }));
      r.range = spread(r.time!, all.map((x) => x.time));
      r.risky = all.some((x) => !x.done);
      r.hit = 0.5 * moving(c) * r.impact! ** 2;
    }
    runs.push(r);
    if (r.stop) checks.push({ id: "loss", state: "warn", text: tr("{0}: po povelu v {1} mm válec zastavil na {2} mm (přejezd {3} mm)", w, n3(j.stopAt! * 1000), n3(r.stop.at * 1000), n3(r.stop.over * 1000)) });
    else if (!r.done) checks.push({ id: "loss", state: "bad", text: whyStuck(c, s, r) });
    else {
      if (r.risky) doubts.push(tr("{0}: při větším tření nebo menším průtoku se válec nemusí rozjet", w));
      if (j.limit !== undefined) checks.push(timeCheck(w, r.time!, r.range!, j.limit));
      const hit = [w, n3(r.impact!), n3(r.hit!)] as const;
      if (j.impact !== undefined) checks.push({ id: "speed", state: r.impact! > j.impact ? "bad" : "ok", text: tr("{0}: dopad {1} m/s ({2} J), dovoleno {3} m/s", ...hit, n3(j.impact)) });
      else if (r.impact! > HARD) checks.push({ id: "speed", state: "warn", text: tr("{0}: píst narazí na doraz rychlostí {1} m/s ({2} J) – přidejte tlumení v konci nebo ubrzďte pohyb", ...hit) });
      if (r.vmax > VMAX) checks.push({ id: "speed", state: "warn", text: tr("{0}: rychlost pístu {1} m/s je nad 0,5 m/s, kterou snesou běžná těsnění", w, n3(r.vmax)) });
      if (r.vmean! < 0.01) doubts.push(tr("průměrná rychlost pod 10 mm/s – pohyb může být trhavý"));
    }
    if (j.pmax !== undefined) checks.push({ id: "loss", state: r.peak > j.pmax ? "bad" : "ok", text: tr("{0}: největší tlak ve válci {1} bar, dovoleno {2} bar", w, n3(r.peak / 1e5), n3(j.pmax / 1e5)) });
    else if (r.peak > 1.3 * s.p) checks.push({ id: "loss", state: "warn", text: tr("{0}: tlak ve válci vyskočí na {1} bar, čerpadlo má {2} bar – ověřte, co válec a vedení snesou", w, n3(r.peak / 1e5), n3(s.p / 1e5)) });
    if (r.suck > Math.max(0.01, 0.05 * (r.time ?? 1))) checks.push({ id: "speed", state: "warn", text: tr("{0}: v komoře vznikne podtlak {1} bar – olej nestačí dotékat a zpění; přidejte škrcení na odtoku nebo brzdicí ventil", w, n3(-r.dip / 1e5)) });
    if (s.acc && r.low < s.acc.p0) checks.push({ id: "loss", state: "warn", text: tr("{0}: akumulátor se vyprázdní, tlak klesne na {1} bar", w, n3(r.low / 1e5)) });
  }
  if (s.p > 350e5) doubts.push(tr("tlak nad 350 bar"));
  if (s.acc && s.p > 200e5) doubts.push(tr("dusík nad 200 bar se nechová jako ideální plyn"));
  if (c.line && c.line.l > 0.05 * 1000 * (runs[0].time ?? Infinity)) doubts.push(tr("dlouhé vedení: tlaková vlna se v něm zdrží příliš dlouho, ráz spočítejte zvlášť (hydraulika ráz)"));
  if (c.friction === undefined) notes.push(rubNote());
  notes.push(...guessNotes(j.guess));
  if (c.mass === undefined) notes.push(tr("hmota břemene nezadaná, pohybuje se jen píst s pístnicí ({0} kg)", n3(moving(c))));
  if (!c.line) notes.push(tr("vedení nezadané – rozvaděč se bere přímo na válci"));
  if (c.valve.shift === undefined) notes.push(tr("doba přestavení rozvaděče nezadaná, počítá se 0"));
  if (!c.leak) notes.push(tr("vnitřní netěsnost válce nezadaná, počítá se 0"));
  if (j.soft !== undefined) notes.push(tr("jehlu tlumení nastavil výpočet: {0} l/min při 100 bar vysouvání, {1} zasouvání", n3(c.cushion!.out * 6e4 * Math.sqrt(1e7)), n3(c.cushion!.in * 6e4 * Math.sqrt(1e7))));
  if (c.spring?.auto) notes.push(tr("pružina nezadaná, počítá se {0} N zasunuto a {1} N vysunuto", n3(c.spring.f0), n3(c.spring.f1)));
  const sum = (f: (r: Run) => number) => runs.reduce((a, r) => a + f(r), 0);
  const energy = { shaft: sum((r) => r.energy.shaft), work: sum((r) => r.energy.work), heat: sum((r) => heatOf(r.energy)) };
  let mean: RamResult["mean"];
  if (j.rate) {
    const cycle = 60 / j.rate;
    const busy = sum((r) => r.samples.at(-1)!.t);
    if (runs.every((r) => r.done) && busy <= cycle) {
      const idle = (cycle - busy) * runs.at(-1)!.idle;
      mean = { shaft: (energy.shaft + idle) / cycle, heat: (energy.heat + idle) / cycle };
    } else checks.push({ id: "loss", state: "bad", text: tr("{0} dvojzdvihů za minutu se nestihne, jeden trvá {1}", n3(j.rate), ms(busy)) });
  }
  const idle = runs.at(-1)!.idle;
  if (!s.comp && idle > 0.2 * (s.p * s.q)) notes.push(tr("když válec stojí, čerpadlo dál bere {0} a mění je přepouštěcím ventilem v teplo – odlehčete oběh nebo použijte čerpadlo s regulací", watt(idle)));
  return { c, runs, checks, notes, doubts: [...new Set(doubts)], energy, ...(mean ? { mean } : {}), f0: naturalHz(c, oil, c.stroke / 2, s.p / 2), steps: sum((r) => r.steps) };
}
/** rychlost, kterou dá průtok bez ztrát – pro porovnání s ustáleným výpočtem */
export const plainSpeed = (c: HydRam, q: number, way: "out" | "in"): number => q / (way === "out" ? area(c).a : area(c).b);
export const ramLimits = (): string => tr("Meze výpočtu: olej stlačitelný i s pohlceným vzduchem, tlak v komoře všude stejný, vedení jako jeden sloupec oleje. Rozptyl času zahrnuje vzduch v oleji (0,2 až 3 %), tření a průtoky z katalogu ±5 %. Ověřeno proti vzorcům, ne měřením vašeho stroje.");
