/**
 * Vlna 28, LT28-09 – příkaz `let …` (EN `flight`, DE `flug`): části oddělené středníkem, na pořadí nezáleží.
 *
 *   let ukázka; výška 11 km; rychlost M 0.8                         vyvážený let a vlastní kmity
 *   let ukázka; výška 3 km; rychlost 150 m/s; výškovka skok -1° v 1 s po 2 s; čas 60 s; graf
 *   let ukázka; vzlet; klapky 15°; graf                             vzlet z dráhy, přistání stejně
 *   let hmotnost 1200 kg těžiště 2.1 0 0 m; setrvačnost 1400 4000 4800; křídlo 17 m² rozpětí 10.2 m tětiva 1.7 m; součinitele CL0 0.3 …; motor …
 *
 *   let drak; výška 3 km; rychlost 150 m/s                         letadlo z otevřeného draku: hmotnost, těžiště, setrvačnost a součinitele
 *
 * Bez letadla se vezme ukázkové; jakmile je zadaná hmotnost, křídlo nebo součinitele bez slova ukázka, je letadlo celé vlastní.
 */
import { tr } from "../i18n";
import { fold } from "../w28potrubi/units";
import { CALM, EARTH, isa, type Earth, type Wind } from "./atmos";
import { deckOf, readCycle } from "./cycle";
import { approach, type Channel, type Job, type Move } from "./job";
import { COEFS, FlightError, RAD, type AeroPoint, type Coef, type Ctrl, type CtrlId, type Engine, withCoef, type Leg, type Plane, type Source, type V3 } from "./plane";
import { leg, sample } from "./sample";
import { designQ, letter, rigFor, type Axis, type Circuit, type Given, type Pilot } from "./rig";
import { type Speed } from "./trim";
import { headOf, isNum, optOf, readNum, RIG_KEYS, signal, splitParts, type Head, type Kind, type Opt, type Read } from "./words";

export type Bound = { key: string; max?: number; min?: number };
export type FlightCmd = { k: "run"; job: Job; bounds: Bound[]; show: string[]; chart: boolean; record: boolean; /** vlastní kmity kolem vyváženého letu */ modes: boolean; sample: boolean; notes: string[]; /** letadlo z otevřeného draku, které se teprve dosadí (craft.ts): řádek a co je z něj potřeba předem */ craft?: { line: string; h: number; speed?: Speed; phase?: boolean }; /** délka dráhy m, do které se má vzlet nebo přistání vejít */ runway?: number };
const HEAD = new Set(["let", "flight", "flug"]);
export const FLIGHT_COMMANDS = [
  { cmd: "let [ukázka] [; výška 11 km] [; rychlost M 0.8] [; náklon 25°] [; výškovka skok -1° v 1 s po 2 s] [; poryv svislý 10 m/s délka 100 m v 2 s] [; čas 60 s] [; graf]", en: "flight [sample] [; altitude 11 km] [; speed M 0.8] [; bank 25°] [; elevator step -1° at 1 s for 2 s] [; gust up 10 m/s length 100 m at 2 s] [; time 60 s] [; chart]", de: "flug [beispiel] [; höhe 11 km] [; geschwindigkeit M 0.8] [; querneigung 25°] [; höhenruder sprung -1° bei 1 s für 2 s] [; böe vertikal 10 m/s länge 100 m bei 2 s] [; zeit 60 s] [; diagramm]", desc: "Let letadla v šesti stupních volnosti: vyvážený let, vlastní kmity, odezva na kormidla a poryv, palivo a těžiště; letadlo ukázkové nebo zadané hmotností, křídlem a součiniteli." },
  { cmd: "let drak [; výška 3 km] [; rychlost 150 m/s] [; motor 360 kN] [; náklon 25°] [; výpadek motor 1 v 2 s] [; čas 60 s] [; graf]", en: "flight airframe [; altitude 3 km] [; speed 150 m/s] [; engine 360 kN] [; bank 25°] [; failure engine 1 at 2 s] [; time 60 s] [; chart]", de: "flug flugwerk [; höhe 3 km] [; geschwindigkeit 150 m/s] [; triebwerk 360 kN] [; querneigung 25°] [; ausfall triebwerk 1 bei 2 s] [; zeit 60 s] [; diagramm]", desc: "Let nakresleného draku: hmotnost, těžiště a setrvačnost ze změřeného modelu, součinitele z vírové mříže; výpis řekne, které údaje jsou z modelu a které odhad." },
  { cmd: "let [ukázka]; vzlet | přistání [; klapky 15°] [; vítr 5 m/s od 360] [; graf] [; záznam]", en: "flight [sample]; takeoff | landing [; flaps 15°] [; wind 5 m/s from 360] [; chart] [; record]", de: "flug [beispiel]; start | landung [; klappen 15°] [; wind 5 m/s von 360] [; diagramm] [; aufzeichnung]", desc: "Vzlet z dráhy nebo přistání s podvozkem a brzdami: délky, rychlosti, svislá rychlost dosednutí; záznam uloží průběh letu pro přístroje a pohyb ve 3D." },
  { cmd: "let [ukázka]; řízení signál | táhla [; okruh A 207 bar] [; autopilot výška 3100 m kurz 90° rychlost 155 m/s] [; tlumič vybočení] [; knipl pulz 20 % v 1 s po 2 s] [; porucha okruh A v 5 s] [; graf]", en: "flight [sample]; controls signal | cables [; circuit A 207 bar] [; autopilot altitude 3100 m heading 90° speed 155 m/s] [; damper yaw] [; stick pulse 20 % at 1 s for 2 s] [; failure circuit A at 5 s] [; chart]", de: "flug [beispiel]; steuerung signal | gestänge [; kreis A 207 bar] [; autopilot höhe 3100 m kurs 90° geschwindigkeit 155 m/s] [; dämpfer gieren] [; steuerknüppel impuls 20 % bei 1 s für 2 s] [; ausfall kreis A bei 5 s] [; diagramm]", desc: "Řízení letadla: řídidla přes táhla nebo signál k hydraulickým válcům a kormidlům se závěsovým momentem, autopilot, tlumič vybočení, ztráta hydraulického okruhu." },
];
export const flightUsage = (): string => tr("let ukázka; výška 11 km; rychlost M 0.8; výškovka skok -1° v 1 s po 2 s; čas 60 s; graf – nebo: let ukázka; vzlet; klapky 15°; graf");

const CHAN: Partial<Record<Head, Channel>> = { elevator: "e", aileron: "a", rudder: "r", flaps: "f", spoilers: "s", throttle: "thr", brake: "brk", gear: "gear" };
/** řídidla: který kanál ovládají; přitažení, vychýlení vpravo a pravý pedál jsou kladné, kormidlo jde do záporné výchylky */
const LEVER: Partial<Record<Head, Axis>> = { stick: "e", wheel: "a", pedals: "r" };

/** čtení jedné části */
class Part {
  i = 1;
  constructor(readonly w: string[], readonly text: string) {}
  bad(what: string, fix = ""): never {
    throw new FlightError(tr("část „{0}“: {1}", this.text, what), fix);
  }
  get end(): boolean {
    return this.i >= this.w.length;
  }
  opt(...want: Opt[]): Opt | undefined {
    const o = optOf(this.w[this.i]);
    if (!o || (want.length && !want.includes(o))) return undefined;
    this.i++;
    return o;
  }
  read(): Read {
    const r = readNum(this.w, this.i);
    if (!r) return this.bad(tr("čekám číslo, je tu „{0}“", this.w[this.i] ?? "–"));
    if (r.bad) this.bad(tr("jednotku „{0}“ neznám", r.bad));
    this.i = r.next;
    return r;
  }
  num(kind: Kind, lo = -Infinity, hi = Infinity): number {
    const r = this.read();
    if (r.kind && r.kind !== kind) this.bad(tr("jednotka „{0}“ sem nepatří", r.unit ?? ""));
    // úhly a procenta se píšou i bez jednotky
    const v = r.kind ? r.v : kind === "angle" || kind === "arate" ? r.v * RAD : kind === "pc" ? r.v / 100 : r.v;
    if (!(v >= lo && v <= hi)) this.bad(tr("hodnota {0} je mimo rozumný rozsah", this.w[this.i - (r.unit && this.w[this.i - 1] === r.unit ? 2 : 1)] ?? ""));
    return v;
  }
  more(): boolean {
    return isNum(this.w[this.i]);
  }
  /** tři souřadnice v osách draku; jednotka za poslední platí pro všechny */
  point(): V3 {
    const r = [this.read(), this.read(), this.read()];
    if (r.some((q) => q.kind && q.kind !== "len")) this.bad(tr("poloha je v metrech: dozadu od přídě, doprava, nahoru"));
    const last = r[2].kind ? { m: 1, mm: 1e-3, cm: 0.01, km: 1000, ft: 0.3048 }[r[2].unit!.toLowerCase()]! : 1;
    return r.map((q) => (q.kind ? q.v : q.v * last)) as V3;
  }
  rest(): void {
    if (!this.end) this.bad(tr("slovu „{0}“ tady nerozumím", this.w[this.i]));
  }
}
/** `motor stroj [zadání jako u stroj motor]`: tah na místě, volnoběh i spotřeba vyjdou z oběhu */
function cycled(s: Part): { engine: Engine; notes: string[] } {
  const w = s.w[s.i] ?? "";
  if (!/^\[.*\]$/.test(w)) return s.bad(tr("zadání motoru patří do hranatých závorek"), tr("napiš třeba: motor stroj [průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K]"));
  s.i++;
  const { cycle, notes } = readCycle(w.slice(1, -1));
  const d = deckOf(cycle);
  return { engine: { at: [0, 0, 0], kind: "fan", T0: d.T0, idle: d.idle, tau: 1.5, rate: 0.2, sfc: d.sfc, cycle }, notes: [tr("motor z oběhu: na místě {0} kN a {1} g/(kN·s), ve výšce a za letu podle stroje, ne podle vzorce", (d.T0 / 1000).toFixed(1), (d.sfc * 1e6).toFixed(2)), ...notes] };
}
const mirror = (v: V3): V3 => [v[0], -v[1], v[2]];
const empty = (): Plane => ({ name: tr("vlastní letadlo"), mass: { m: 0, cog: [0, 0, 0], I: [0, 0, 0, 0, 0, 0] }, tanks: [], aero: { S: 0, b: 0, c: 0, ref: [0, 0, 0], axes: 0, beta: 15 * RAD, sets: [] }, ctrls: {}, engines: [], gear: [] });
const COEF = new Map(COEFS.map((c) => [c.toLowerCase(), c]));
/** CL vztlak a Cl klonění se liší jen velikostí písmene; přesný zápis má přednost */
const coefOf = (s: string): Coef | undefined => (COEFS as readonly string[]).includes(s) ? (s as Coef) : /^c[lndmy]/i.test(s) && !/^cl/i.test(s) ? COEF.get(s.toLowerCase()) : undefined;

/** klidná rychlost letu m/s: při ní letadlo letí se součinitelem vztlaku 0,4 */
export const easySpeed = (kg: number, S: number, h: number): number => Math.round(Math.sqrt((2 * kg * 9.80665) / (isa(h).rho * S * 0.4)));

/** `base` = letadlo z draku pro řádek `let drak …`; bez něj se řádek jen přečte a výsledek má `craft` */
export function parseFlightLine(line: string, base?: Plane): FlightCmd | null {
  const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(line.trim());
  if (!m || !HEAD.has(fold(m[1]).replace(/;$/, ""))) return null;
  const parts = splitParts(m[2] ?? "");
  // `let` je i běžné slovo: bez známé první části to není tento příkaz
  if (parts.length && !headOf(parts[0].split(/\s+/)[0])) throw new FlightError(tr("neznám „{0}“", parts[0].split(/\s+/)[0]), flightUsage());
  const heads = parts.map((t) => ({ h: headOf(t.split(/\s+/)[0]), t }));
  const drawn = heads.some((q) => q.h === "craft");
  if (drawn && heads.some((q) => q.h === "sample")) throw new FlightError(tr("ukázka i drak najednou nejdou, vyber jedno letadlo"));
  const from: Source[] = drawn && base?.from ? [...base.from] : [];
  const given = (key: Source["key"], text: string) => {
    const i = from.findIndex((q) => q.key === key);
    if (i >= 0) from[i] = { key, how: "given", text: tr("zadáno v příkazu: {0}", text) };
  };
  const own = !drawn && !heads.some((q) => q.h === "sample") && heads.some((q) => q.h === "wing" || q.h === "coef" || q.h === "inertia" || (q.h === "mass" && / /.test(q.t)) || q.h === "leg" || (q.h === "engine" && !optOf(q.t.split(/\s+/)[1])));
  const p: Plane & { tanks: Plane["tanks"][number][]; engines: Engine[]; gear: Leg[] } = (() => {
    const q = own ? empty() : drawn && base ? base : sample();
    return { ...q, tanks: [...q.tanks], engines: [...q.engines], gear: [...q.gear] };
  })();
  const notes: string[] = [];
  const moves: Move[] = [];
  const bounds: Bound[] = [];
  const show: string[] = [];
  const fail: Job["fail"][number][] = [];
  let wind: Wind = { ...CALM };
  let [speed, h, gamma, thr, bank, psi, flap, spoiler, gear, burned]: [Speed?, number?, number?, number?, number?, number?, number?, number?, boolean?, number?] = [];
  let [dT, ground, time] = [0, 0, 0];
  let earth: Earth | undefined;
  let phase: Job["phase"];
  let runway: number | undefined;
  let [chart, record] = [false, false];
  const had = { engine: false, leg: false, fuel: false, coef: false, cog: false, ref: false };
  const todo: (() => void)[] = [];
  const rig: Omit<Given, "path" | "drive"> & { circuits: Partial<Circuit>[]; path?: Given["path"]; drive?: Given["drive"]; on: boolean } = { circuits: [], hinge: {}, rams: {}, on: false };
  const axis = (s: Part): Axis => {
    const c = CHAN[headOf(s.w[s.i]) ?? "sample"];
    if (c !== "e" && c !== "a" && c !== "r") return s.bad(tr("napiš výškovka, křidélka nebo směrovka"));
    s.i++;
    return c;
  };
  const circuit = (s: Part): number => {
    const i = "abc123".indexOf((s.w[s.i] ?? "?").toLowerCase());
    if (i < 0) s.bad(tr("napiš okruh A, B nebo C"));
    s.i++;
    return i % 3;
  };

  for (const { h: head, t } of heads) {
    const s = new Part(t.replace("[", " [").match(/"[^"]*"|„[^“]*“|\[.*\]|\S+/g) ?? [], t);
    if (!head) s.bad(tr("neznám slovo „{0}“", s.w[0]), flightUsage());
    const ch = CHAN[head!] ?? LEVER[head!];
    switch (head!) {
      case "sample": case "craft": break;
      case "name": {
        const n = s.w.slice(1).join(" ").replace(/^["„]|["“]$/g, "").trim();
        if (!n) s.bad(tr("chybí název"));
        p.name = n;
        s.i = s.w.length;
        break;
      }
      case "mass": {
        const kg = s.num("kg", 0.1, 2e6);
        p.mass = { ...p.mass, m: kg };
        if (s.opt("cog")) (p.mass = { ...p.mass, cog: s.point() }), (had.cog = true);
        given("mass", t);
        if (drawn) notes.push(tr("momenty setrvačnosti zůstaly z modelu, změnila se jen hmotnost bez paliva"));
        else if (!own) notes.push(tr("momenty setrvačnosti zůstaly z ukázky, změnila se jen hmotnost bez paliva"));
        break;
      }
      case "inertia": {
        const v = [s.num("J", 0), s.num("J", 0), s.num("J", 0)];
        let xz = 0;
        if (fold(s.w[s.i] ?? "") === "xz") s.i++, (xz = s.num("J"));
        p.mass = { ...p.mass, I: [v[0], v[1], v[2], 0, xz, 0] };
        given("inertia", t);
        break;
      }
      case "fuel": {
        const kg = s.num("kg", 0, 1e6);
        if (!s.opt("at")) {
          if (own) s.bad(tr("chybí poloha nádrže"), tr("napiš třeba: palivo 100 kg v 2.2 1.5 0 m souměrně"));
          todo.push(() => {
            const all = p.tanks.reduce((a, q) => a + q.kg, 0);
            if (kg > all) s.bad(tr("do nádrží se vejde {0} t", String(all / 1000)));
            burned = all - kg;
          });
          break;
        }
        if (!had.fuel) p.tanks.length = 0;
        had.fuel = true;
        given("fuel", t);
        const at = s.point();
        const pair = p.tanks.length + 1;
        if (s.opt("pair")) p.tanks.push({ at, kg: kg / 2, pair }, { at: mirror(at), kg: kg / 2, pair });
        else p.tanks.push({ at, kg });
        break;
      }
      case "wing": {
        const a = { ...p.aero, S: s.num("area", 1e-3, 2000) };
        while (!s.end) {
          const o = s.opt("span", "chord", "ref");
          if (o === "span") a.b = s.num("len", 0.01, 200);
          else if (o === "chord") a.c = s.num("len", 0.001, 50);
          else if (o === "ref") (a.ref = s.point()), (had.ref = true);
          else s.rest();
        }
        p.aero = a;
        given("wing", t);
        break;
      }
      case "coef": {
        const set: { -readonly [K in keyof AeroPoint]: AeroPoint[K] } = { M: 0.2, alpha: [-8 * RAD, 12 * RAD], c: {} };
        if (!had.coef && !own && !drawn) notes.push(tr("součinitele ukázky se mění jen v těch, které jsou napsané"));
        let given = false;
        const c: Partial<Record<Coef, number>> = {};
        while (!s.end) {
          const k = coefOf(s.w[s.i]);
          if (k) {
            s.i++;
            c[k] = s.num("");
            continue;
          }
          const o = s.opt("mach", "alpha", "axes", "side");
          if (o === "mach") (set.M = s.num("", 0, 2)), (given = true);
          else if (o === "alpha") set.alpha = [s.num("angle", -1.6, 1.6), s.num("angle", -1.6, 1.6)];
          else if (o === "axes") p.aero = { ...p.aero, axes: s.num("angle", -1, 1) };
          else if (o === "side") p.aero = { ...p.aero, beta: s.num("angle", 0.01, 1.5) };
          else s.bad(tr("součinitel „{0}“ neznám", s.w[s.i]), tr("známé jsou: {0}", COEFS.join(" ")));
        }
        set.c = c;
        if (own) p.aero = { ...p.aero, sets: [...(had.coef ? p.aero.sets : []), set] };
        else p.aero = { ...p.aero, sets: p.aero.sets.map((q) => (!given || Math.abs(q.M - set.M) < 1e-6 ? withCoef(q, c) : q)) };
        if (drawn) notes.push(tr("zadané součinitele nahradily vypočtené: {0}", Object.keys(c).join(", ")));
        had.coef = true;
        break;
      }
      case "engine": {
        if (optOf(s.w[1]) === undefined && !isNum(s.w[1])) s.bad(tr("čekám tah motoru"), tr("napiš třeba: motor 120 kN v 20.3 9.6 -3.3 m souměrně"));
        const made = s.opt("cycle") ? cycled(s) : null;
        if (made) notes.push(...made.notes);
        const e: Engine = made?.engine ?? { at: [0, 0, 0], kind: "fan", T0: s.num("force", 0, 1e6), idle: 0.05, tau: 1.5, rate: 0.2, sfc: 1.27e-5 };
        let [placed, pair] = [false, false];
        while (!s.end) {
          const o = made ? s.opt("at", "pair", "lag") : s.opt("at", "pair", "prop", "const", "eta", "burn", "idle", "lag");
          if (o === "at") (e.at = s.point()), (placed = true);
          else if (o === "pair") pair = true;
          else if (o === "prop") Object.assign(e, { kind: "prop", P: s.num("power", 1, 1e8), eta: e.eta ?? 0.8, tau: 0.3, rate: 1, sfc: 8.5e-8 });
          else if (o === "const") Object.assign(e, { kind: "plain", tau: 0.5, rate: 1 });
          else if (o === "eta") e.eta = s.num("pc", 0.05, 1);
          else if (o === "burn") e.sfc = s.num("sfc", 0, 1);
          else if (o === "idle") e.idle = s.num("pc", 0, 1);
          else if (o === "lag") e.tau = s.num("time", 0.01, 60);
          else s.rest();
        }
        // motor bez polohy v draku: nový tah na místech nakreslených motorů; motor ze stroje i na místech motorů ukázky
        const spots = (drawn || (made && !own)) && !placed && !had.engine ? p.engines.map((q) => q.at) : [];
        if (!had.engine) p.engines.length = 0;
        had.engine = true;
        given("engine", t);
        if (spots.length) {
          for (const at of spots) p.engines.push({ ...e, at });
          break;
        }
        const where = placed ? null : e;
        p.engines.push(e);
        if (pair) p.engines.push({ ...e, at: mirror(e.at) });
        if (where) todo.push(() => void (where.at = [...p.mass.cog])), notes.push(tr("motor bez polohy táhne těžištěm"));
        break;
      }
      case "leg": {
        if (!s.opt("at")) s.bad(tr("chybí poloha kola"), tr("napiš třeba: noha v 29.3 5 -5.9 m zdvih 0.5 m brzda souměrně"));
        const at = s.point();
        const o = { stroke: 0.3, brake: false, steer: false, pair: false };
        while (!s.end) {
          const k = s.opt("stroke", "brake", "steer", "pair");
          if (k === "stroke") o.stroke = s.num("len", 0.01, 3);
          else if (k) o[k as "brake"] = true;
          else s.rest();
        }
        if (!had.leg) p.gear.length = 0;
        had.leg = true;
        given("legs", t);
        for (const q of o.pair ? [at, mirror(at)] : [at]) p.gear.push(leg(q, o.stroke, 1, o));
        break;
      }
      case "height": h = s.num("len", -500, 47_000); break;
      case "speed": {
        if (s.opt("mach")) speed = { kind: "M", v: s.num("", 0.001, 5) };
        else {
          const cas = s.opt("cas");
          const v = s.num("speed", 0.1, 3000);
          speed = { kind: cas || s.opt("cas") ? "cas" : "V", v };
        }
        break;
      }
      case "slope": gamma = s.num("angle", -1, 1); break;
      case "bank": {
        bank = s.num("angle", -1.4, 1.4);
        if (s.opt("left")) bank = -Math.abs(bank);
        else s.opt("right");
        break;
      }
      case "heading": psi = s.num("angle", -2 * Math.PI, 2 * Math.PI); break;
      case "stick": case "wheel": case "pedals": case "elevator": case "aileron": case "rudder": case "flaps": case "spoilers": case "throttle": case "brake": case "gear": {
        const c = ch!;
        const lever = !!LEVER[head!];
        const kind: Kind = c === "thr" || c === "brk" || lever ? "pc" : "angle";
        if (lever) {
          // podíl zdvihu řídidla na výchylku kormidla; rozsah kormidla může být zapsaný až později
          rig.on = true;
          todo.push(() => {
            const q = p.ctrls[c as CtrlId];
            if (!q) return s.bad(tr("řídidlo potřebuje rozsah kormidla"), tr("napiš třeba: výškovka meze -25 20"));
            moves.forEach((m, i) => m.ch === c && mine.has(m) && (moves[i] = { ...m, pts: m.pts.map(([t, v]) => [t, v > 0 ? v * q.min : -v * q.max]) }));
          });
        }
        const mine = new Set<Move>();
        const put = (m: Move) => (mine.add(m), void moves.push(m));
        if (s.opt("limits")) {
          const q: Ctrl = { min: s.num("angle", -1.6, 1.6), max: s.num("angle", -1.6, 1.6), rate: 40 * RAD };
          if (s.opt("rate")) q.rate = s.num("arate", 1e-3, 100);
          if (!(q.max > q.min)) s.bad(tr("meze jsou obráceně"));
          if (c.length > 1) s.bad(tr("meze má jen kormidlo"));
          p.ctrls = { ...p.ctrls, [c as CtrlId]: q };
          if (drawn) notes.push(tr("rozsah ze zadání místo z draku: {0}", t));
          break;
        }
        if (c === "gear") {
          const on = s.opt("down", "up");
          if (!on) s.bad(tr("napiš dole nebo zasunutý"));
          if (s.opt("at")) {
            const t0 = s.num("time", 0, 1e5);
            if (gear === undefined) gear = on === "up";
            put({ ch: c, pts: [[t0, on === "down" ? 0 : 1], [t0, on === "down" ? 1 : 0]], rel: false });
          } else gear = on === "down";
          break;
        }
        const rel = c === "e" || c === "a" || c === "r";
        const o = s.opt("step", "pulse", "doublet", "points");
        if (o === "points") {
          const pts: [number, number][] = [];
          while (s.more()) pts.push([s.num("time", 0, 1e5), s.num(kind, -1.6, 1.6)]);
          if (pts.length < 2 || pts.some((q, i) => i > 0 && q[0] < pts[i - 1][0])) s.bad(tr("body jsou dvojice čas a hodnota, čas roste"), tr("napiš třeba: {0} body 0 0 1 5 3 5 4 0", s.w[0]));
          put({ ch: c, pts, rel });
          break;
        }
        const v = s.num(kind, -1.6, 1.6);
        let [t0, len]: [number?, number?] = [];
        while (!s.end) {
          const k = s.opt("at", "for");
          if (k === "at") t0 = s.num("time", 0, 1e5);
          else if (k === "for") len = s.num("time", 1e-3, 1e5);
          else s.rest();
        }
        if (o === undefined && t0 === undefined) {
          // bez času je to nastavení pro celý let
          if (c === "thr") thr = v;
          else if (c === "f") flap = v;
          else if (c === "s") spoiler = v;
          else if (c === "brk") put({ ch: c, pts: [[0, v], [1, v]], rel: false });
          else s.bad(tr("výchylka potřebuje čas; ve vyváženém letu ji najde program"), tr("napiš třeba: {0} skok 1° v 1 s po 2 s", s.w[0]));
          break;
        }
        const a = t0 ?? 1;
        if (o === "doublet") {
          const d = len ?? 1;
          put({ ch: c, rel, pts: [[a, 0], [a, v], [a + d, v], [a + d, -v], [a + 2 * d, -v], [a + 2 * d, 0]] });
        } else {
          const back = o === "pulse" ? (len ?? 1) : len;
          const pts: [number, number][] = rel ? [[a, 0], [a, v]] : [[a, NaN], [a, v]];
          if (back !== undefined) pts.push([a + back, v], [a + back, rel ? 0 : NaN]);
          put({ ch: c, rel, pts });
        }
        break;
      }
      case "wind": {
        const v = s.num("speed", 0, 150);
        const from = s.opt("from") ? s.num("angle", -7, 7) : s.bad(tr("chybí směr větru"), tr("napiš třeba: vítr 10 m/s od 270"));
        wind = { ...wind, n: -v * Math.cos(from), e: -v * Math.sin(from) };
        break;
      }
      case "gust": {
        const o = s.opt("up", "side", "head") ?? "up";
        const g = { dir: o as "up" | "side" | "head", U: s.num("speed", -100, 100), L: 100, t: 1 };
        while (!s.end) {
          const k = s.opt("length", "at");
          if (k === "length") g.L = s.num("len", 1, 1e5);
          else if (k === "at") g.t = s.num("time", 0, 1e5);
          else s.rest();
        }
        wind = { ...wind, gusts: [...wind.gusts, g] };
        break;
      }
      case "temp": s.opt("plus"), (dT = s.num("temp", -60, 60)); break;
      case "earth": {
        if (!s.opt("round")) s.bad(tr("napiš: země kulatá šířka 50"));
        const e = { ...EARTH, lat: 50 * RAD, lon: 0 };
        while (!s.end) {
          const k = s.opt("lat", "lon");
          if (k === "lat") e.lat = s.num("angle", -89 * RAD, 89 * RAD);
          else if (k === "lon") e.lon = s.num("angle", -7, 7);
          else s.rest();
        }
        earth = e;
        break;
      }
      case "runway": runway = s.num("len", 10, 20_000); break;
      case "ground": ground = s.num("len", -500, 6000); break;
      case "fail": {
        if (s.opt("circuit")) {
          const i = circuit(s);
          rig.circuits[i] = { ...rig.circuits[i], fail: s.opt("at") ? s.num("time", 0, 1e5) : 0 };
          rig.on = true;
          break;
        }
        s.opt("engine");
        const n = s.num("", 1, 12);
        fail.push({ engine: Math.round(n) - 1, t: s.opt("at") ? s.num("time", 0, 1e5) : 0 });
        break;
      }
      case "control": {
        rig.on = true;
        while (!s.end) {
          const o = s.opt("cable", "signal", "hand", "ram", "delay", "play", "stiff");
          if (o === "cable" || o === "signal") rig.path = o;
          else if (o === "hand" || o === "ram") rig.drive = o;
          else if (o === "delay") rig.delay = s.num("time", 1e-3, 1);
          else if (o === "play") rig.play = s.num("angle", 0, 0.2);
          else if (o === "stiff") rig.stiff = s.num("turn", 1, 1e9);
          else s.rest();
        }
        break;
      }
      case "circuit": {
        rig.on = true;
        const i = circuit(s);
        const c: Partial<Circuit> = { ...rig.circuits[i] };
        while (!s.end) {
          if (s.opt("acc")) {
            const V = s.num("vol", 1e-5, 1);
            c.acc = { V, p0: s.more() ? s.num("press", 1e5, 1e8) : 0.5 * (c.p ?? 207e5) };
            continue;
          }
          const r = s.read();
          if (r.kind === "press" && r.v > 0) c.p = r.v;
          else if (r.kind === "flow" && r.v > 0) c.q = r.v;
          else s.bad(tr("okruh má tlak v bar a průtok v l/min"), tr("napiš třeba: okruh A 207 bar 120 l/min akumulátor 5 l"));
        }
        rig.circuits[i] = c;
        break;
      }
      case "servo": {
        rig.on = true;
        const x = axis(s);
        const q = { ...rig.rams[x] };
        while (!s.end) {
          const o = s.opt("circuit", "area", "arm", "rate", "gain", "freq");
          if (o === "circuit") {
            const on: number[] = [];
            while (/^[abc123]$/i.test(s.w[s.i] ?? "")) on.push(circuit(s));
            if (!on.length) s.bad(tr("napiš okruh A, B nebo C"));
            q.on = [...new Set(on)];
          } else if (o === "area") q.A = s.num("area", 1e-6, 1);
          else if (o === "arm") q.arm = s.num("len", 1e-3, 2);
          else if (o === "rate") q.rate = s.num("arate", 1e-2, 20);
          else if (o === "gain") q.gain = s.num("", 0.5, 200);
          else if (o === "freq") q.f = s.num("freq", 1, 500);
          else s.rest();
        }
        rig.rams[x] = q;
        break;
      }
      case "surface": {
        rig.on = true;
        const x = axis(s);
        const q = { ...rig.hinge[x] };
        while (!s.end) {
          const o = s.opt("area", "chord");
          const w = fold(s.w[s.i] ?? "");
          if (o === "area") q.S = s.num("area", 1e-4, 500);
          else if (o === "chord") q.c = s.num("len", 1e-3, 20);
          else if (w === "cha" || w === "chd") s.i++, (q[w === "cha" ? "Cha" : "Chd"] = s.num("", -5, 5));
          else s.rest();
        }
        rig.hinge[x] = q;
        break;
      }
      case "pilot": {
        rig.on = true;
        const q: Pilot = { bank: 25 * RAD, climb: 10, t: 1 };
        while (!s.end) {
          if (s.opt("at")) {
            q.t = s.num("time", 0, 1e5);
            continue;
          }
          const o = headOf(s.w[s.i++]);
          if (o === "height") q.h = s.num("len", -500, 20_000);
          else if (o === "heading") q.psi = s.num("angle", -2 * Math.PI, 2 * Math.PI);
          else if (o === "speed") q.V = s.num("speed", 1, 300);
          else if (o === "bank") q.bank = s.num("angle", 1 * RAD, 1);
          else if (o === "slope") q.climb = s.num("speed", 0.1, 50);
          else s.i--, s.bad(tr("autopilot drží výšku, kurz a rychlost; slovu „{0}“ nerozumí", s.w[s.i]), tr("napiš třeba: autopilot výška 3100 m kurz 90° rychlost 155 m/s"));
        }
        rig.pilot = q;
        break;
      }
      case "damper": s.opt("yaw"), (rig.on = rig.damper = true); break;
      case "takeoff": {
        const q: { k: "takeoff"; vr?: number; pitch: number } = { k: "takeoff", pitch: 10 * RAD };
        while (!s.end) {
          const o = s.opt("rotate", "pitch");
          if (o === "rotate") q.vr = s.num("speed", 1, 300);
          else if (o === "pitch") q.pitch = s.num("angle", 0, 0.6);
          else s.rest();
        }
        phase = q;
        break;
      }
      case "landing": phase = { k: "land", from: s.more() ? s.num("len", 3, 500) : 50 * 0.3048 }; break;
      case "time": time = s.num("time", 0.01, 36_000); break;
      case "bound": {
        const q = signal(s.w[s.i++] ?? "");
        if (!q) return s.bad(tr("veličinu „{0}“ neznám", s.w[1] ?? ""), known());
        const b: Bound = { key: q.key };
        while (!s.end) {
          const o = s.opt("max", "min");
          if (!o) s.rest();
          const r = s.read();
          const v = r.kind && r.kind !== "pc" ? r.v : r.kind === "pc" ? r.v : r.v / q.k;
          b[o as "max"] = v;
        }
        if (b.max === undefined && b.min === undefined) s.bad(tr("chybí mez"), tr("napiš třeba: mez nz nejvýš 2.5"));
        bounds.push(b);
        break;
      }
      case "show":
        for (const w of s.w.slice(1)) show.push((signal(w) ?? s.bad(tr("veličinu „{0}“ neznám", w), known())).key);
        s.i = s.w.length;
        break;
      case "chart": chart = true; break;
      case "record": record = true; break;
    }
    s.rest();
  }
  if (drawn && !base)
    return { k: "run", bounds, show, chart, record, modes: !phase, sample: false, notes, craft: { line, h: h ?? (phase ? ground : 3000), ...(speed ? { speed } : {}), ...(phase ? { phase: true } : {}) }, ...(runway === undefined ? {} : { runway }), job: { plane: p, want: { h: h ?? 3000, speed: speed ?? { kind: "V", v: 1 } }, wind, dT, ground, time, moves, fail, ...(phase ? { phase } : {}) } };
  for (const f of todo) f();
  if (drawn) p.from = from;
  if (own) {
    const need = (ok: boolean, what: string, fix: string) => {
      if (!ok) throw new FlightError(what, fix);
    };
    need(p.mass.m > 0 && had.cog, tr("chybí hmotnost a těžiště letadla"), tr("napiš třeba: hmotnost 1200 kg těžiště 2.1 0 0 m"));
    need(p.mass.I[0] > 0, tr("chybí momenty setrvačnosti"), tr("napiš třeba: setrvačnost 1400 4000 4800 – klonění, klopení, zatáčení v kg·m²"));
    need(p.aero.S > 0 && p.aero.b > 0 && p.aero.c > 0, tr("chybí křídlo"), tr("napiš třeba: křídlo 17 m² rozpětí 10.2 m tětiva 1.7 m"));
    need(p.aero.sets.length > 0, tr("chybí součinitele letadla"), tr("napiš třeba: součinitele CL0 0.3 CLa 5.5 CD0 0.02 CDk 0.045 Cma -1.2"));
    if (!had.ref) (p.aero = { ...p.aero, ref: [...p.mass.cog] }), notes.push(tr("součinitele momentů platí k těžišti prázdného letadla"));
  }
  // nohy nesou podíl hmotnosti podle polohy; tuhost se z něj dopočítá
  if (had.leg) p.gear = shares(p);
  for (const f of fail) if (f.engine >= p.engines.length) throw new FlightError(tr("motor {0} letadlo nemá", String(f.engine + 1)));
  const fast: Speed | undefined = speed ?? (phase?.k === "land" ? { kind: "cas", v: Math.round(approach(p, flap ?? 0, burned) * 2) / 2 } : phase ? { kind: "V", v: 1 } : own ? undefined : drawn ? { kind: "V", v: easySpeed(p.mass.m + p.tanks.reduce((a, q) => a + q.kg, 0) - (burned ?? 0), p.aero.S, h ?? 3000) } : { kind: "M", v: 0.8 });
  if (!fast) throw new FlightError(tr("chybí rychlost letu"), tr("napiš třeba: rychlost 60 m/s"));
  if (!speed && phase?.k === "land") notes.push(tr("rychlost přiblížení {0} m/s je 1,3násobek nejmenší rychlosti", String(fast.v)));
  // v zatáčce a při pevném plynu se sklon dráhy řídí jinak
  if (thr !== undefined && gamma !== undefined && !phase) throw new FlightError(tr("plyn i sklon dráhy najednou zadat nejde, jedno plyne z druhého"));
  const want = {
    h: h ?? (phase ? ground : own ? 0 : drawn ? 3000 : 11_000), speed: fast,
    ...(gamma === undefined ? {} : { gamma }), ...(thr === undefined || phase ? {} : { thr }), ...(bank ? { bank } : {}), ...(psi === undefined ? {} : { psi }),
    ...(flap === undefined ? {} : { flap }), ...(spoiler === undefined ? {} : { spoiler }), ...(gear === undefined ? {} : { gear }), ...(burned ? { burned } : {}),
  };
  if (h === undefined && !phase) notes.push(tr("výška {0} m", String(want.h)));
  if (drawn && !speed && !phase) notes.push(tr("rychlost {0} m/s je zvolená pro součinitel vztlaku 0,4", String(fast.v)));
  if (runway !== undefined && !phase) throw new FlightError(tr("délka dráhy patří ke vzletu nebo přistání"));
  const need = [...show, ...bounds.map((b) => b.key)].find((k) => RIG_KEYS.has(k));
  if (need && !rig.on) throw new FlightError(tr("veličina {0} patří k řízení", need), tr("napiš třeba: řízení signál"));
  const path = rig.path ?? "signal";
  for (let i = 0; i < rig.circuits.length; i++) rig.circuits[i] ??= {};
  const wired = rig.on ? rigFor(p, { ...rig, path, drive: rig.drive ?? (path === "cable" ? "hand" : "ram") }) : undefined;
  if (wired) {
    if (phase && (wired.pilot || wired.damper)) throw new FlightError(tr("vzlet a přistání řídí program sám, autopilot a tlumič patří k letu ve výšce"));
    if (Object.keys(rig.hinge).length < 3) notes.push(tr("velikost kormidel a jejich závěsové momenty jsou odhad z velikosti křídla"));
    if (wired.drive === "ram" && Object.values(rig.rams).filter((q) => q?.A).length < 3) notes.push(tr("válce jsou zvolené tak, aby okruhy společně udržely plnou výchylku při dynamickém tlaku {0} kPa", String(designQ(p) / 1000)));
    if (wired.drive === "ram") notes.push(tr("klapky a rušiče mají pohon mimo tyto okruhy"));
    for (const k of [...show, ...bounds.map((b) => b.key)]) {
      if (/^p[ABC]$/.test(k) && (wired.drive === "hand" || "ABC".indexOf(k[1]) >= wired.circuits.length)) throw new FlightError(tr("okruh {0} není zadaný", letter("ABC".indexOf(k[1]))));
    }
  }
  const lively = moves.length || wind.gusts.length || fail.length || wired;
  return {
    k: "run", ...(runway === undefined ? {} : { runway }), bounds, show: [...new Set(show)], chart, record, modes: !phase, sample: !own && !drawn, notes,
    job: { plane: p, want, wind, dT, ...(earth ? { earth } : {}), ground, time: time || (!phase && lively ? (wired?.pilot ? 90 : 30) : 0), moves, fail, ...(wired ? { rig: wired } : {}), ...(phase ? { phase } : {}) },
  };
}
const known = (): string => tr("známé jsou: {0}", "h V cas mach vz alpha beta phi theta psi gamma p q r nz CL CD thrust fuel N1 e a rud f thr pA Me Fe ec");
/** nohy nesou podíl hmotnosti podle polohy těžiště */
export function shares(p: Plane): Leg[] {
  const xs = p.gear.map((l) => l.at[0]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const all = p.mass.m + p.tanks.reduce((a, t) => a + t.kg, 0);
  const back = x1 > x0 ? Math.min(0.97, Math.max(0.03, (p.mass.cog[0] - x0) / (x1 - x0))) : 1;
  const mid = (x0 + x1) / 2;
  const [na, nb] = [p.gear.filter((l) => l.at[0] <= mid).length, p.gear.filter((l) => l.at[0] > mid).length];
  return p.gear.map((l) => leg(l.at, l.stroke, x1 > x0 ? (l.at[0] > mid ? (all * back) / nb : (all * (1 - back)) / na) : all / p.gear.length, l));
}
