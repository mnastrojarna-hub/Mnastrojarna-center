/**
 * Vlna 28, LT28-08 a 09 – letadlo pro let z nakresleného draku: hmotnost, těžiště a setrvačnost ze změřených těles, součinitele
 * z vírové mříže, polohy motorů, nádrží a podvozku z parametrů. Co drak neví (tah, pérování, rychlost kormidel), je odhad, který jde
 * v příkazu přepsat; u každého údaje je napsané, odkud je.
 */
import { tr } from "../i18n";
import { n3 } from "../w28potrubi/text";
import { aeroTable, defaults } from "../w28drak/aero";
import { checkCraft } from "../w28drak/check";
import { cutAt, planform, spanOf, stations, type Craft } from "../w28drak/craft";
import { parseCraft } from "../w28drak/parse";
import type { Weight } from "../w28drak/weigh";
import { fold } from "../w28potrubi/units";
import { G0, isa } from "./atmos";
import { deckOf, readCycle } from "./cycle";
import { joinAero, type AeroSource } from "./join";
import { easySpeed, parseFlightLine, shares, type FlightCmd } from "./parse";
import { FlightError, type Engine, type Leg, type Plane, type Source, type Tank, type V3 } from "./plane";
import { fan, leg } from "./sample";
import { trueSpeed } from "./trim";

/** otevřený drak: jeho zadání a zvážený model; jen data, aby prošla do pracovního vlákna */
export type Drawn = { text: string; w: Pick<Weight, "total" | "model" | "given" | "cog" | "I" | "bad"> };
/** tah motoru z jeho hmotnosti: dvouproudové motory mají tah na místě 5 až 6násobek své tíhy */
const PULL = 5;
/** Machova čísla sad součinitelů */
const GRID = [0.1, 0.3, 0.45, 0.6, 0.7, 0.8, 0.9];
/** hmota, která je palivo */
export const isFuel = (id: string): boolean => FUEL.some((f) => fold(id).includes(f));
const FUEL = ["paliv", "fuel", "kraftstoff", "nadrz", "tank", "benzin", "kerosin", "petrolej"];
const m = (p: readonly number[]): V3 => [p[0] / 1000, p[1] / 1000, p[2] / 1000];

/** bod hmoty vyjmutý z celku (−1) nebo přidaný: příspěvek k tenzoru kolem `c` */
function point(I: number[], kg: number, at: V3, c: V3, sign: 1 | -1): void {
  const [x, y, z] = [at[0] - c[0], at[1] - c[1], at[2] - c[2]];
  [y * y + z * z, x * x + z * z, x * x + y * y, x * y, x * z, y * z].forEach((v, i) => (I[i] += sign * kg * v));
}
/** celek bez paliva: palivo z draku jsou body, ve letu ubývají */
export function withoutFuel(w: Drawn["w"], tanks: readonly Tank[]): Plane["mass"] {
  const all = m(w.cog);
  const kg = w.total - tanks.reduce((s, t) => s + t.kg, 0);
  const cog = all.map((v, k) => (w.total * v - tanks.reduce((s, t) => s + t.kg * t.at[k], 0)) / kg) as V3;
  const I = [...w.I] as [number, number, number, number, number, number];
  for (const t of tanks) point(I, t.kg, t.at, all, -1);
  point(I, kg, cog, all, -1);
  return { m: kg, cog, I };
}
/**
 * Přírůstek odporu vysunutých klapek a podvozku (Raymer: Aircraft Design, A Conceptual Approach, kap. 12): prostá klapka
 * 0,0144·(hloubka)·(plocha s klapkou/S)·(δ − 10°), tady přímkou přes 30°; kola 0,25 a nohy 0,3 své čelní plochy, na souběh 1,2.
 */
export function lowered(c: Craft, S: number): { CDdf?: number; CDg?: number } {
  let flap = 0;
  for (const x of c.ctrls.filter((q) => q.kind === "flap")) {
    const f = c.surfs.find((s) => s.kind === x.on);
    if (!f) continue;
    const [st, L] = [stations(c, f), spanOf(f)];
    const [a, b] = [(L * x.from) / 100, (L * x.to) / 100];
    for (let i = 0; i < 20; i++) flap += (2 * (x.depth / 100) * cutAt(st, a + ((b - a) * (i + 0.5)) / 20).chord * (b - a)) / 20 / 1e6;
  }
  let gear = 0;
  for (const g of c.gears) {
    const axle = Math.min(0, ...(c.body ? [] : [g.at[2]]));
    const leg = Math.max(0.2, Math.abs(g.at[2] - axle) / 1000 - (c.body ? Math.max(...c.body.rings.map((r) => r.h)) / 2000 : 0));
    gear += (g.at[1] ? 2 : 1) * 1.2 * (0.25 * g.n * g.d * g.w * 1e-6 + 0.3 * (g.leg / 1000) * leg);
  }
  return { ...(flap ? { CDdf: (0.0144 * 20 * (flap / S)) / (Math.PI / 6) } : {}), ...(gear ? { CDg: gear / S } : {}) };
}
export function craftPlane(c: Craft, w: Drawn["w"], o: { h: number; /** Machovo číslo letu */ mach: number }): Plane {
  if (w.bad.length) throw new FlightError(tr("drak má neplatné díly: {0}", w.bad.join(", ")), tr("oprav je v zadání draku, jinak nejde zvážit"));
  if (!c.surfs.some((s) => s.kind === "wing")) throw new FlightError(tr("drak nemá křídlo"));
  const from: Source[] = [];
  const say = (key: Source["key"], how: Source["how"], text: string) => void from.push({ key, how, text });
  const tanks: (Tank & { pair?: number })[] = [];
  c.masses.filter((q) => isFuel(q.id)).forEach((q, i) => {
    const at = m(q.at);
    if (q.pair && at[1]) tanks.push({ at, kg: q.kg / 2, pair: i + 1 }, { at: [at[0], -at[1], at[2]], kg: q.kg / 2, pair: i + 1 });
    else tanks.push({ at, kg: q.kg });
  });
  const mass = withoutFuel(w, tanks);
  const t = (kg: number) => (kg < 1000 ? `${n3(kg)} kg` : `${n3(kg / 1000)} t`);
  say("mass", "model", tr("{0} bez paliva: {1} zvážené z modelu, {2} zadané hmoty", t(mass.m), t(w.model), t(mass.m - w.model)));
  say("inertia", "model", tr("těžiště a setrvačnost ze změřených těles a zadaných hmot"));
  say("fuel", "given", tanks.length ? tr("{0} z hmot draku s názvem palivo", t(tanks.reduce((s, q) => s + q.kg, 0))) : tr("drak nemá hmotu s názvem palivo, hmotnost se za letu nemění"));

  const near = GRID.reduce((b, v, i) => (Math.abs(v - o.mach) < Math.abs(GRID[b] - o.mach) ? i : b), 0);
  const machs = GRID.slice(Math.max(0, near - 1), Math.max(0, near - 1) + 3);
  const zero = Object.fromEntries(c.ctrls.map((x) => [x.id, 0]));
  const tables = machs.map((mach) => aeroTable(c, { ...defaults(), mach, h: o.h, ref: w.cog as V3, defl: zero }).table);
  const { aero, ctrls } = joinAero(tables as unknown as AeroSource[], 40);
  const more = lowered(c, aero.S);
  aero.sets = aero.sets.map((s) => ({ ...s, c: { ...s.c, ...more } }));
  const big = aero.b > 20;
  if (ctrls.f) ctrls.f = { ...ctrls.f, rate: ((big ? 2 : 8) * Math.PI) / 180 };
  const last = tables[tables.length - 1];
  say("wing", "model", tr("plocha {0} m², rozpětí {1} m, střední tětiva {2} m z parametrů draku", n3(aero.S), n3(aero.b), n3(aero.c)));
  say("coef", "calc", tr("vírová mříž a třecí odpor pro Mach {0} ve výšce {1} m; platí pro náběh {2} až {3}°, výchylky do 15° a Mach asi do {4}", machs.map((v) => n3(v)).join(", "), n3(o.h), n3(Math.min(...aero.sets.map((s) => s.alpha[0])) * 57.29578), n3(Math.max(...aero.sets.map((s) => s.alpha[1])) * 57.29578), n3(last.limits.korn[0] - last.limits.korn[1] * 0.5)));
  if (Object.keys(more).length) say("drag", "estimate", tr("podle Raymera, kap. 12: klapky o 30° přidají {0}, podvozek {1} k součiniteli odporu", n3((more.CDdf ?? 0) * (Math.PI / 6)), n3(more.CDg ?? 0)));
  say("controls", "model", tr("rozsah kormidel z draku, rychlost přestavení {0}°/s je odhad", "40"));

  const cycle = c.engines && readCycle(c.engines.text).cycle;
  const deck = cycle && deckOf(cycle);
  const engines: Engine[] = c.pods.filter((p) => p.engine > 0).flatMap((p) => {
    const at = m(p.at);
    const T = PULL * G0 * p.engine;
    const one = (q: V3): Engine => (deck && cycle ? { ...fan(q, deck.T0), idle: deck.idle, sfc: deck.sfc, cycle } : fan(q, T));
    return at[1] ? [one([at[0], -at[1], at[2]]), one(at)] : [one(at)];
  });
  if (engines.length && deck) say("engine", "given", tr("poloha z draku, tah {0} kN a spotřeba z oběhu motoru v zadání draku", n3(deck.T0 / 1000)));
  else if (engines.length) say("engine", "estimate", tr("poloha z draku, tah {0} kN na motor je odhad: {1}násobek tíhy motoru; přepiš ho: motor 360 kN", n3(engines[0].T0 / 1000), String(PULL)));
  else say("engine", "given", tr("drak nemá gondolu s motorem, letadlo klouže; doplň: motor 3 kN v 0.3 0 0 m vrtule 120 kW"));

  const gear: Leg[] = c.gears.filter((g) => !g.up).flatMap((g) => {
    const p = m(g.at);
    const at: V3 = [p[0], p[1], p[2] - g.d / 2000];
    const side = Math.abs(p[1]) > 1e-3;
    const stroke = Math.max(0.1, 0.42 * (g.d / 1000));
    return (side ? [at, [at[0], -at[1], at[2]] as V3] : [at]).map((q) => leg(q, stroke, 1, { brake: side, steer: !side }));
  });
  if (gear.length) say("legs", "estimate", tr("poloha kol z draku, pérování a zdvih jsou odhad z velikosti kol"));
  const plane: Plane = { name: c.name, from, mass, tanks, aero, ctrls, engines, gear };
  return gear.length ? { ...plane, gear: shares(plane) } : plane;
}
/** poslední letadla: ve stejném okně se mění let, ne drak */
const kept = new Map<string, Plane>();
/** zadání `let drak; …` nad zváženým drakem → hotový příkaz k výpočtu */
export function resolveFlight(cmd: FlightCmd, d: Drawn): FlightCmd {
  if (!cmd.craft) return cmd;
  const q = cmd.craft;
  const craft = parseCraft(d.text);
  checkCraft(craft);
  const wing = craft.surfs.find((s) => s.kind === "wing") ?? craft.surfs[0];
  // vzlet a přistání jdou od nuly, jinak rychlost ze zadání
  const V = q.phase || !wing ? 70 : q.speed ? trueSpeed(q.speed, q.h, { dT: 0 }) : easySpeed(d.w.total, planform(craft, wing).area / 1e6, q.h);
  const o = { h: q.h, mach: V / isa(q.h).a };
  const key = JSON.stringify([d, q.h, GRID.reduce((b, v) => (Math.abs(v - o.mach) < Math.abs(b - o.mach) ? v : b))]);
  let plane = kept.get(key);
  if (!plane) {
    plane = craftPlane(craft, d.w, o);
    if (kept.size > 3) kept.delete(kept.keys().next().value!);
    kept.set(key, plane);
  }
  return parseFlightLine(q.line, plane)!;
}
