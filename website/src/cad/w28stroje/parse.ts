/**
 * Vlna 28, SI28-08 – příkaz `stroj …` (EN `turbomachine`, DE `turbomaschine`): vrtule, ventilátor, kompresor, turbína, čerpadlo a dvouproudový motor.
 *
 *   stroj vrtule průměr 1800 lopatek 2 tětiva 0.25:150 0.6:160 1:80 úhel 0.25:45 0.75:20 1:15 otáčky 2400 rychlost 50 m/s výška 1000 m
 *   stroj ventilátor průměr 500 náboj 200 lopatek 8 tětiva 90 úhel 200:38 500:22 otáčky 1450 průtok 1.5 m3/s
 *   stroj kompresor osový průřez 300/450 na 330/450 otáčky 12000 průtok 15 kg/s; stupeň rotor 31 tětiva 40 úhly 55/40 stator 37 tětiva 40 úhly 38/5
 *   stroj kompresor odstředivý kolo 160 šířka 7 sání 50/95 lopatek 15 sklon 30 otáčky 38000 průtok 0.5 kg/s difuzor 180 lopatkový
 *   stroj turbína průřez 180/250 otáčky 12000 průtok 2 kg/s vstup 1100 K 4 bar; stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 30/62
 *   stroj čerpadlo kolo 250 šířka 20 sání 120 lopatek 7 úhly 18/25 otáčky 1450 průtok 60 l/s
 *   stroj motor průtok 120 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K; let výška 11000 m Mach 0.8 páka 90 %
 *
 * Středník jen odděluje části a smí chybět. Každá neznámá věc skončí chybou, nic se nepřeskočí.
 */
import { tr } from "../i18n";
import { fluidOf } from "../w28potrubi/fluid";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";
import type { AxIn, AxStage, Vanes } from "./axial";
import type { Along } from "./blade";
import { ENGINE0, type EngineIn } from "./engine";
import { FOILS, ownFoil, type Foil, type FoilId } from "./foil";
import { AIR, ARGON, BURNT, ownGas, RAD, SEA, TurboError, type Gas } from "./gas";
import type { PumpIn } from "./pump";
import type { RadIn } from "./radial";
import type { TuIn, TuStage } from "./turbine";

export type GoalId = "thrust" | "power" | "eta" | "ratio" | "dp" | "head" | "sfc";
export type Goal = { id: GoalId; min?: number; max?: number };
export type Axis = "x" | "y" | "z";
/** lopatky vrtule a ventilátoru; `from` = rozměry se změří z nakresleného dílu */
export type BladeSpec = { D?: number; hub?: number; n?: number; chord?: Along; twist?: Along; /** stoupání m */ pitch?: number; /** natočení celé lopatky rad */ set: number; foil?: Foil; from?: { axis?: Axis }; /** výhrady z měření dílu */ doubts?: string[] };
export type Where = { h: number; dT: number; water?: { t: number } };
export type PropCmd = { k: "prop"; blades: BladeSpec; om: number; V: number; at: Where };
export type FanCmd = { k: "fan"; blades: BladeSpec; om: number; q?: number; net?: { dp: number; q: number }; at: Where; recover: number };
export type PartWhat = "fan" | "lp" | "hp" | "hpt" | "lpt";
export type EnginePart = { what: PartWhat; cmd: Extract<TurboCmd, { k: "axial" | "radial" | "turbine" }> };
export type TurboCmd = { goals: Goal[]; chart: boolean } & (
  | PropCmd
  | FanCmd
  | { k: "axial"; in: AxIn }
  | { k: "radial"; in: RadIn }
  | { k: "turbine"; in: TuIn }
  | { k: "pump"; in: PumpIn; water: string; npsh?: number }
  | { k: "engine"; in: EngineIn; fly?: { h: number; M?: number; V?: number; dT: number; x: number }; parts: EnginePart[]; /** zadání motoru bez bodu letu a mezí, tak jak je napsané */ text?: string }
);

type Key =
  | "prop" | "fan" | "compressor" | "axial" | "radial" | "turbine" | "pump" | "engine" | "dia" | "hub" | "blades" | "split" | "chord" | "angle" | "pitch" | "set" | "foil" | "polar" | "at" | "turn" | "speed" | "alt" | "temp" | "flow" | "net"
  | "guide" | "water" | "liquid" | "density" | "visc" | "vapour" | "gas" | "inlet" | "ring" | "to" | "gap" | "stage" | "rotor" | "stator" | "angles" | "flowang" | "pre" | "work" | "wheel" | "width" | "suction" | "slope" | "diff" | "vaned" | "thick" | "stages"
  | "level" | "loss" | "press" | "npsh" | "bpr" | "fanr" | "low" | "ratio" | "design" | "mach" | "fly" | "lever" | "eta" | "fuel" | "limit" | "min" | "max" | "chart" | "part" | "axis" | "thrust" | "power" | "head" | "sfc" | "hot" | "turnmax" | "idle" | "piece" | "high" | "burner" | "shaft" | "nozzle" | "tpart" | "re" | "free";
const KEYS: Record<string, Key> = Object.create(null);
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("prop", "vrtule", "propeller");
add("fan", "ventilátor", "ventilator", "lüfter", "fan");
add("compressor", "kompresor", "compressor", "kompressor", "verdichter");
add("axial", "osový", "osová", "axial");
add("radial", "odstředivý", "odstředivé", "centrifugal", "radial");
add("turbine", "turbína", "turbine");
add("pump", "čerpadlo", "pump", "pumpe");
add("engine", "motor", "engine", "triebwerk");
add("dia", "průměr", "diameter", "durchmesser");
add("hub", "náboj", "hub", "nabe");
add("blades", "lopatek", "lopatky", "listů", "blades", "schaufeln", "blätter");
add("split", "mezilopatek", "splitters", "zwischenschaufeln");
add("chord", "tětiva", "chord", "sehne");
add("angle", "úhel", "angle", "winkel");
add("pitch", "stoupání", "pitch", "steigung");
add("set", "natočení", "setting", "verdrehung");
add("foil", "profil", "airfoil", "section");
add("polar", "polára", "polar", "polare");
add("re", "re", "reynolds");
add("at", "při", "at", "bei");
add("turn", "otáčky", "speed", "drehzahl");
add("speed", "rychlost", "velocity", "geschwindigkeit");
add("alt", "výška", "altitude", "flughöhe");
add("head", "dopravní", "head", "förderhöhe");
add("temp", "teplota", "temperature", "temperatur");
add("flow", "průtok", "flow", "durchfluss", "massenstrom");
add("net", "síť", "odpor", "network", "netz");
add("guide", "rozváděč", "guide", "leitrad");
add("water", "voda", "water", "wasser");
add("liquid", "kapalina", "liquid", "flüssigkeit");
add("density", "hustota", "density", "dichte");
add("visc", "viskozita", "viscosity", "viskosität");
add("vapour", "páry", "vapour", "dampfdruck");
add("gas", "plyn", "gas");
add("inlet", "vstup", "inlet", "eintritt");
add("ring", "průřez", "annulus", "querschnitt");
add("to", "na", "to", "auf");
add("gap", "spára", "clearance", "spalt");
add("stage", "stupeň", "stage", "stufe");
add("stages", "stupňů", "stages", "stufen");
add("rotor", "rotor", "laufrad");
add("stator", "stator");
add("angles", "úhly", "angles", "winkeln");
add("flowang", "proudu", "flow-angles", "strömungswinkel");
add("pre", "předrotace", "preswirl", "vordrall");
add("work", "práce", "work", "arbeit");
add("wheel", "kolo", "impeller", "rad");
add("width", "šířka", "width", "breite");
add("suction", "sání", "eye", "saugmund");
add("slope", "sklon", "backsweep", "rückwärtsneigung");
add("diff", "difuzor", "diffuser", "diffusor");
add("vaned", "lopatkový", "vaned", "beschaufelt");
add("thick", "tloušťka", "thickness", "dicke");
add("level", "hladina", "level", "pegel");
add("loss", "ztráta", "loss", "verlust");
add("press", "tlak", "pressure", "druck");
add("npsh", "npsh");
add("bpr", "obtok", "bypass", "nebenstrom");
add("fanr", "dmychadlo", "fan-ratio", "gebläse");
add("low", "nízkotlaký", "low-pressure", "niederdruck");
add("high", "vysokotlaký", "high-pressure", "hochdruck");
add("ratio", "stlačení", "ratio", "verdichtung");
add("design", "návrh", "design", "auslegung");
add("mach", "mach");
add("fly", "let", "flight", "flug");
add("lever", "páka", "throttle", "schubhebel");
add("eta", "účinnost", "efficiency", "wirkungsgrad");
add("fuel", "výhřevnost", "heating", "heizwert");
add("limit", "mez", "bound", "grenze");
add("min", "nejméně", "least", "mindestens");
add("max", "nejvýš", "most", "höchstens");
add("chart", "graf", "chart", "diagramm");
add("part", "díl", "part", "teil");
add("axis", "osa", "axis", "achse");
add("thrust", "tah", "thrust", "schub");
add("power", "příkon", "výkon", "power", "leistung");
add("sfc", "spotřeba", "consumption", "verbrauch");
add("hot", "nejvyšší", "highest", "höchste");
add("idle", "volnoběh", "idle", "leerlauf");
add("piece", "část", "module", "baugruppe");
add("burner", "komora", "burner", "brennkammer");
add("shaft", "ložiska", "bearings", "lager");
add("nozzle", "tryska", "nozzle", "düse");

export const isTurbo = (s: string | undefined): boolean => !!s && ["stroj", "turbomachine", "turbomaschine"].includes(fold(s));
const key = (s: string | undefined): Key | undefined => (s === undefined ? undefined : KEYS[fold(s)]);

class Cursor {
  i = 0;
  constructor(readonly w: readonly string[], readonly what: string) {}
  get more(): boolean {
    return this.i < this.w.length;
  }
  get here(): string {
    return this.w[this.i] ?? "";
  }
  is(...k: Key[]): boolean {
    const at = key(this.here);
    return !!at && k.includes(at);
  }
  opt(...k: Key[]): boolean {
    if (!this.is(...k)) return false;
    this.i++;
    return true;
  }
  bad(t: string, fix?: string): never {
    throw new TurboError(`${this.what}: ${t}`, fix);
  }
  unknown(): never {
    return this.bad(tr("nerozumím „{0}“", this.here || tr("konec řádku")), tr("vzor je v seznamu příkazů u slova stroj"));
  }
  has(): boolean {
    return isNumber(this.here);
  }
  num(q: Quantity, name: string, lo: number, hi: number): number {
    const t = take(this.w, this.i, q);
    if (!t) return this.bad(tr("čekám číslo: {0}", name));
    if (t.unit) this.bad(tr("neznámá jednotka „{0}“: {1}", t.unit, name));
    if (!(t.v >= lo && t.v <= hi)) this.bad(tr("{0} je mimo dovolený rozsah", name), tr("zkontroluj číslo a jednotku"));
    this.i = t.next;
    return t.v;
  }
  /** teplota v K; °C i bez jednotky, K s jednotkou */
  temp(name: string, lo: number, hi: number): number {
    const m = /^([+-]?[\d.,]+)k$/i.exec(this.here);
    const plain = Number(this.here.replace(",", "."));
    let v: number;
    if (m) [v, this.i] = [Number(m[1].replace(",", ".")), this.i + 1];
    else if (Number.isFinite(plain) && this.here && this.w[this.i + 1]?.toLowerCase() === "k") [v, this.i] = [plain, this.i + 2];
    else v = this.num("temp", name, -273, 3000) + 273.15;
    return v >= lo && v <= hi ? v : this.bad(tr("{0} je mimo dovolený rozsah", name), tr("zkontroluj číslo a jednotku"));
  }
  count(name: string, lo: number, hi: number): number {
    const v = this.num("none", name, lo, hi);
    return v % 1 ? this.bad(tr("{0}: čekám celé číslo", name)) : v;
  }
  /** dvojice 300/450 */
  pair(name: string): [number, number] {
    const m = /^([+-]?[\d.,]+)\/([+-]?[\d.,]+)$/.exec(this.here);
    if (!m) return this.bad(tr("čekám dvojici čísel s lomítkem: {0}", name));
    this.i++;
    const v = [m[1], m[2]].map((s) => Number(s.replace(",", "."))) as [number, number];
    return v.every(Number.isFinite) ? v : this.bad(tr("čekám dvojici čísel s lomítkem: {0}", name));
  }
  /** hodnota po poloměru: jedno číslo, nebo body x:hodnota; x do 1 je podíl poloměru, jinak průměr v mm */
  along(name: string, unit: number): { x: number; v: number }[] {
    const out: { x: number; v: number }[] = [];
    while (this.more && /^[\d.,]+:[+-]?[\d.,]+(mm|°)?$/.test(this.here)) {
      const [x, v] = this.here.replace(/mm|°/, "").split(":").map((s) => Number(s.replace(",", ".")));
      if (!Number.isFinite(x) || !Number.isFinite(v)) this.unknown();
      if (out.length && x <= out[out.length - 1].x) this.bad(tr("{0}: body musí jít od náboje ke špičce", name));
      out.push({ x, v: v * unit });
      this.i++;
    }
    if (out.length === 1) this.bad(tr("{0}: po poloměru jsou potřeba aspoň dva body", name));
    return out;
  }
}
/** zadané body se převedou na poloměr v m, až je znám průměr */
type Raw = { x: number; v: number }[];
const place = (raw: Raw, D: number): Along => raw.map((p) => [p.x <= 1 ? (p.x * D) / 2 : p.x / 2000, p.v] as const);

function foil(s: Cursor): Foil {
  const id = fold(s.here);
  s.i++;
  if (id === "naca") return foil(s);
  const hit = (Object.keys(FOILS) as FoilId[]).find((f) => f === id || f.replace("-", "") === id);
  if (hit) return FOILS[hit]();
  if (id === "clark") {
    if (fold(s.here) === "y") s.i++;
    return FOILS["clark-y"]();
  }
  return s.bad(tr("profil „{0}“ program nemá", s.w[s.i - 1] ?? ""), tr("má 0012, 4412 a clark-y; pro jiný napiš změřenou poláru: polára -4:0:0.01 0:0.4:0.008 …"));
}
function polar(s: Cursor): Foil {
  const rows: [number, number, number][] = [];
  while (s.more && s.here.split(":").length === 3) {
    const r = s.here.split(":").map((x) => Number(x.replace(",", ".")));
    if (!r.every(Number.isFinite)) s.unknown();
    rows.push(r as [number, number, number]);
    s.i++;
  }
  const re = s.opt("re") ? s.num("none", "Re", 1e4, 1e8) : s.bad(tr("u vlastní poláry chybí Reynoldsovo číslo měření"), tr("napiš třeba: Re 500000"));
  return ownFoil(rows, re);
}
function goal(s: Cursor): Goal {
  const ids: Partial<Record<Key, [GoalId, Quantity, number]>> = { thrust: ["thrust", "force", 1], power: ["power", "power", 1], eta: ["eta", "percent", 0.01], ratio: ["ratio", "none", 1], press: ["dp", "press", 1], head: ["head", "length", 1], sfc: ["sfc", "none", 1e-6] };
  const hit = ids[key(s.here) ?? "chart"];
  if (!hit) return s.bad(tr("mez patří k tahu, příkonu, účinnosti, stlačení, tlaku, dopravní výšce nebo spotřebě"), tr("napiš třeba: mez tah nejméně 900 N"));
  s.i++;
  // „dopravní výška“ jsou dvě slova
  if (hit[0] === "head") s.opt("alt");
  const g: Goal = { id: hit[0] };
  const read = () => s.num(hit[1], tr("mez"), 0, 1e9) * hit[2];
  while (s.more) {
    if (s.opt("min")) g.min = read();
    else if (s.opt("max")) g.max = read();
    else break;
  }
  return g.min === undefined && g.max === undefined ? s.bad(tr("chybí mez"), tr("napiš třeba: mez tah nejméně 900 N")) : g;
}
type Tail = { goals: Goal[]; chart: boolean };
const tail = (s: Cursor, t: Tail): boolean => {
  if (s.opt("limit")) t.goals.push(goal(s));
  else if (s.opt("chart")) t.chart = true;
  else return false;
  return true;
};
function where(s: Cursor, a: Where): boolean {
  if (s.opt("alt")) a.h = s.num("length", tr("výška"), -1000, 20_000);
  else if (s.opt("temp")) a.dT = s.temp(tr("teplota vzduchu"), 190, 340);
  else return false;
  return true;
}
/** teplota vzduchu se v zadání píše přímo, počítá se s odchylkou od standardní */
const settle = (a: Where, given: boolean): Where => (given ? { ...a, dT: a.dT - (a.h < 11_000 ? 288.15 - 0.0065 * a.h : 216.65) } : a);

function bladed(s: Cursor, k: "prop" | "fan", t: Tail): PropCmd | FanCmd {
  const b: BladeSpec = { set: 0 };
  let at: Where = { h: 0, dT: 0 };
  let warm = false;
  const raw: { chord?: Raw; twist?: Raw } = {};
  let [om, V, q, net, recover] = [NaN, 0, undefined as number | undefined, undefined as FanCmd["net"], 0];
  while (s.more) {
    if (tail(s, t)) continue;
    const isT = s.is("temp");
    if (where(s, at)) {
      warm ||= isT;
      continue;
    }
    if (s.opt("dia")) b.D = s.num("size", tr("průměr"), 0.01, 20);
    else if (s.opt("hub")) b.hub = s.num("size", tr("průměr náboje"), 0.001, 19);
    else if (s.opt("blades")) b.n = s.count(tr("počet lopatek"), 1, 60);
    else if (s.opt("chord")) {
      const a = s.along(tr("tětiva"), 1e-3);
      raw.chord = a.length ? a : [{ x: 0, v: s.num("size", tr("tětiva"), 1e-4, 5) }];
    } else if (s.opt("angle")) {
      const a = s.along(tr("úhel"), RAD);
      raw.twist = a.length ? a : [{ x: 0, v: s.num("angle", tr("úhel"), -30, 90) * RAD }];
    } else if (s.opt("pitch")) b.pitch = s.num("size", tr("stoupání"), 0.001, 50);
    else if (s.opt("set")) b.set = s.num("angle", tr("natočení"), -60, 60) * RAD;
    else if (s.opt("foil")) b.foil = foil(s);
    else if (s.opt("polar")) b.foil = polar(s);
    else if (s.opt("turn")) om = s.num("turn", tr("otáčky"), 0.01, 1e5);
    else if (s.opt("part")) b.from = { axis: b.from?.axis };
    else if (s.opt("axis")) {
      const a = fold(s.here);
      if (a !== "x" && a !== "y" && a !== "z") s.bad(tr("osa je x, y nebo z"));
      b.from = { axis: a as Axis };
      s.i++;
    } else if (k === "prop" && s.opt("speed")) V = s.num("speed", tr("postupná rychlost"), 0, 340);
    else if (k === "fan" && s.opt("flow")) q = s.num("flow", tr("průtok"), 1e-6, 1e4);
    else if (k === "fan" && s.opt("net")) {
      const dp = s.num("press", tr("tlaková ztráta sítě"), 0.1, 1e7);
      if (!s.opt("at")) s.bad(tr("u sítě chybí průtok, pro který ztráta platí"), tr("napiš třeba: síť 200 Pa při 1 m3/s"));
      net = { dp, q: s.num("flow", tr("průtok"), 1e-6, 1e4) };
    } else if (k === "fan" && s.opt("guide")) recover = s.has() ? s.num("percent", tr("podíl vrácené rotace"), 0, 100) / 100 : 0.8;
    else if (s.opt("water")) at.water = { t: s.has() ? s.num("temp", tr("teplota vody"), 0, 100) : 20 };
    else s.unknown();
  }
  if (!(om > 0)) s.bad(tr("chybí otáčky"), tr("napiš třeba: otáčky 2400 ot/min"));
  if (!b.from) {
    const need = (ok: unknown, t1: string, f: string) => (ok ? undefined : s.bad(t1, f));
    need(b.D, tr("chybí průměr"), tr("napiš třeba: průměr 1800"));
    need(b.n, tr("chybí počet lopatek"), tr("napiš třeba: lopatek 3"));
    need(raw.chord, tr("chybí tětiva lopatky"), tr("napiš třeba: tětiva 0.3:120 0.6:140 1:80, nebo slovem díl se změří z nakresleného dílu"));
    need(raw.twist || b.pitch, tr("chybí úhel nastavení lopatky"), tr("napiš třeba: úhel 0.3:35 0.75:18 1:13 (od roviny otáčení), nebo stoupání 1200"));
  }
  if (raw.twist && b.pitch) s.bad(tr("úhel i stoupání najednou"), tr("nech jen jedno"));
  const D = b.D ?? 0;
  if ((raw.chord || raw.twist) && !D) s.bad(tr("chybí průměr"), tr("napiš třeba: průměr 1800"));
  if (raw.chord) b.chord = place(raw.chord, D);
  if (raw.twist) b.twist = place(raw.twist, D);
  at = settle(at, warm);
  if (k === "prop") {
    if (at.water) s.bad(tr("volný lodní šroub ve vodě program nepočítá, chybí v něm kavitace na listu"), tr("vodu v plášti počítá ventilátor, čerpání čerpadlo"));
    return { k, blades: b, om, V, at };
  }
  if (q === undefined && !net) s.bad(tr("chybí průtok nebo odpor sítě"), tr("napiš třeba: průtok 1.5 m3/s, nebo síť 200 Pa při 1.5 m3/s"));
  if (q !== undefined && net) s.bad(tr("průtok i síť najednou"), tr("nech jen jedno; ze sítě se průtok spočítá"));
  return { k, blades: b, om, q, net, at, recover };
}
function gasOf(s: Cursor): Gas {
  const id = fold(s.here);
  if (["vzduch", "air", "luft"].includes(id)) return s.i++, AIR();
  if (["spaliny", "exhaust", "abgas"].includes(id)) return s.i++, BURNT();
  if (id === "argon") return s.i++, ARGON();
  if (!s.has()) return s.bad(tr("plyn „{0}“ program nezná", s.here), tr("má vzduch, spaliny a argon; jiný napiš jako plyn κ R, třeba plyn 1.4 287"));
  return ownGas(s.num("none", tr("poměr měrných tepel"), 1.05, 1.7), s.num("none", tr("plynová konstanta"), 50, 5000));
}
const MM = 1e-3;
function vanes(s: Cursor): Vanes {
  const v: Vanes = { n: s.count(tr("počet lopatek"), 3, 300), c: NaN, in: NaN, out: NaN };
  for (;;) {
    if (s.opt("chord")) v.c = s.num("size", tr("tětiva"), 1e-3, 1);
    else if (s.opt("angles")) {
      const [a, b] = s.pair(tr("úhly lopatky na vstupu a výstupu"));
      if (Math.abs(a) > 80 || Math.abs(b) > 80) s.bad(tr("úhly lopatek se píšou od osy stroje, nejvýš 80°"));
      [v.in, v.out] = [a * RAD, b * RAD];
    } else break;
  }
  if (!(v.c > 0)) s.bad(tr("u mříže chybí tětiva"), tr("napiš třeba: rotor 31 tětiva 40 úhly 55/35"));
  if (!Number.isFinite(v.in)) s.bad(tr("u mříže chybí úhly lopatky"), tr("napiš třeba: rotor 31 tětiva 40 úhly 55/35"));
  return v;
}
function stage(s: Cursor): { times: number; rotor: Vanes; stator: Vanes } {
  const m = /^(\d+)[x×]$/i.exec(s.here);
  if (m) s.i++;
  const st: { rotor?: Vanes; stator?: Vanes } = {};
  for (;;) {
    if (s.opt("rotor")) st.rotor = vanes(s);
    else if (s.opt("stator")) st.stator = vanes(s);
    else break;
  }
  if (!st.rotor || !st.stator) s.bad(tr("stupeň potřebuje rotor i stator"), tr("napiš třeba: stupeň rotor 31 tětiva 40 úhly 55/35 stator 37 tětiva 40 úhly 40/10"));
  return { times: m ? Math.min(30, Number(m[1])) : 1, rotor: st.rotor!, stator: st.stator! };
}
/** vlastnosti společné kompresorům a turbíně */
type Flow = { gas: Gas; T0: number; p0: number; m: number; om: number };
function flowing(s: Cursor, f: Flow): boolean {
  if (s.opt("gas")) f.gas = gasOf(s);
  else if (s.opt("inlet")) {
    f.T0 = s.temp(tr("celková teplota na vstupu"), 150, 2200);
    f.p0 = s.num("press", tr("celkový tlak na vstupu"), 100, 1e8);
  } else if (s.opt("flow")) f.m = s.num("massflow", tr("hmotnostní průtok"), 1e-5, 1e4);
  else if (s.opt("turn")) f.om = s.num("turn", tr("otáčky"), 0.01, 3e4);
  else return false;
  return true;
}
function needFlow(s: Cursor, f: Flow): void {
  if (!(f.om > 0)) s.bad(tr("chybí otáčky"), tr("napiš třeba: otáčky 12000 ot/min"));
  if (!(f.m > 0)) s.bad(tr("chybí průtok"), tr("napiš třeba: průtok 15 kg/s"));
}
type Row = { from?: [number, number]; to?: [number, number]; gap: number; pre: number; flow: boolean; work?: number; st: ReturnType<typeof stage>[] };
function rows(s: Cursor, f: Flow, t: Tail, axialOnly: boolean): Row {
  const r: Row = { gap: 0, pre: 0, flow: false, st: [] };
  while (s.more) {
    if (tail(s, t) || flowing(s, f)) continue;
    if (s.opt("ring")) {
      r.from = s.pair(tr("průměr patky a špičky")).map((v) => v * MM) as [number, number];
      if (s.opt("to")) r.to = s.pair(tr("průměr patky a špičky na výstupu")).map((v) => v * MM) as [number, number];
    } else if (s.opt("gap")) r.gap = s.num("size", tr("spára nad lopatkami"), 0, 0.02);
    else if (s.opt("stage")) r.st.push(stage(s));
    else if (axialOnly && s.opt("pre")) r.pre = s.num("angle", tr("předrotace"), -60, 60) * RAD;
    else if (axialOnly && s.opt("work")) r.work = s.num("none", tr("součinitel práce"), 0.5, 1);
    else if (axialOnly && s.opt("flowang")) r.flow = true;
    else s.unknown();
  }
  needFlow(s, f);
  if (!r.from) s.bad(tr("chybí průřez kanálu"), tr("napiš průměr patky a špičky: průřez 300/450 na 330/450"));
  return r;
}
const unroll = (r: Row): (AxStage & TuStage)[] => r.st.flatMap((q) => Array.from({ length: q.times }, () => ({ rotor: q.rotor, stator: q.stator })));

function machine(s: Cursor, t: Tail): TurboCmd {
  if (s.opt("compressor")) {
    const f: Flow = { gas: AIR(), ...SEA, T0: SEA.T, p0: SEA.p, m: NaN, om: NaN };
    const kind = s.opt("axial") ? "axial" : s.opt("radial") ? "radial" : s.bad(tr("kompresor je osový, nebo odstředivý"), tr("napiš třeba: stroj kompresor osový …"));
    if (kind === "axial") {
      const r = rows(s, f, t, true);
      return { ...t, k: "axial", in: { gas: f.gas, T0: f.T0, p0: f.p0, m: f.m, om: f.om, pre: r.pre, from: r.from!, to: r.to ?? r.from!, stages: unroll(r), gap: r.gap, ...(r.flow ? { flow: true } : {}), ...(r.work ? { work: r.work } : {}) } };
    }
    const q: RadIn = { gas: f.gas, T0: 0, p0: 0, m: 0, om: 0, hub: NaN, tip: NaN, D2: NaN, b2: NaN, n: NaN, split: 0, back: 0, gap: 0, D3: 0, vaned: false, pre: 0 };
    while (s.more) {
      if (tail(s, t) || flowing(s, f)) continue;
      if (s.opt("wheel")) q.D2 = s.num("size", tr("průměr kola"), 0.01, 5);
      else if (s.opt("width")) q.b2 = s.num("size", tr("šířka kola na výstupu"), 1e-4, 1);
      else if (s.opt("suction")) [q.hub, q.tip] = s.pair(tr("průměr náboje a špičky v sání")).map((v) => v * MM) as [number, number];
      else if (s.opt("blades")) q.n = s.count(tr("počet lopatek"), 5, 60);
      else if (s.opt("split")) q.split = s.count(tr("počet mezilopatek"), 0, 60);
      else if (s.opt("slope")) q.back = s.num("angle", tr("sklon lopatky na výstupu"), 0, 70) * RAD;
      else if (s.opt("angle")) q.b1 = s.num("angle", tr("úhel lopatky na vstupu"), 0, 80) * RAD;
      else if (s.opt("gap")) q.gap = s.num("size", tr("spára nad lopatkami"), 0, 0.02);
      else if (s.opt("pre")) q.pre = s.num("angle", tr("předrotace"), -60, 60) * RAD;
      else if (s.opt("diff")) {
        q.D3 = s.num("size", tr("průměr konce difuzoru"), 0.01, 10);
        q.vaned = s.opt("vaned");
      } else s.unknown();
    }
    needFlow(s, f);
    const miss: [boolean, string, string][] = [[q.D2 > 0, tr("chybí průměr kola"), "kolo 160"], [q.b2 > 0, tr("chybí šířka kola na výstupu"), "šířka 7"], [q.tip > 0, tr("chybí průměry v sání"), "sání 50/95"], [q.n > 0, tr("chybí počet lopatek"), "lopatek 15"]];
    for (const [ok, what, fix] of miss) if (!ok) s.bad(what, tr("napiš třeba: {0}", fix));
    return { ...t, k: "radial", in: { ...q, ...f, D3: q.D3 || 1.5 * q.D2 } };
  }
  if (s.opt("turbine")) {
    const f: Flow = { gas: BURNT(), T0: NaN, p0: NaN, m: NaN, om: NaN };
    const r = rows(s, f, t, false);
    if (!(f.T0 > 0)) s.bad(tr("chybí stav na vstupu turbíny"), tr("napiš celkovou teplotu a tlak: vstup 1100 K 4 bar"));
    return { ...t, k: "turbine", in: { ...f, from: r.from!, to: r.to ?? r.from!, stages: unroll(r), gap: r.gap } };
  }
  if (s.opt("pump")) return pumpOf(s, t);
  if (s.opt("engine")) return engineOf(s, t);
  const k = s.opt("prop") ? "prop" : s.opt("fan") ? "fan" : s.bad(tr("neznám stroj „{0}“", s.here), tr("umí vrtule, ventilátor, kompresor osový nebo odstředivý, turbína, čerpadlo a motor"));
  return { ...t, ...bladed(s, k, t), goals: t.goals, chart: t.chart };
}
function pumpOf(s: Cursor, t: Tail): TurboCmd {
  const p: PumpIn = { rho: 0, mu: 0, pv: 0, om: NaN, q: NaN, hub: 0, eye: NaN, D2: NaN, b2: NaN, n: NaN, b1: NaN, out: NaN, t: 0.004, stages: 1, level: 0, lossS: 0 };
  let [tw, rho, mu, pv, own, npsh] = [20, NaN, NaN, 0, false, undefined as number | undefined];
  let suction = false;
  s.opt("radial");
  while (s.more) {
    if (tail(s, t)) continue;
    if (s.opt("wheel")) p.D2 = s.num("size", tr("průměr kola"), 0.01, 5);
    else if (s.opt("width")) p.b2 = s.num("size", tr("šířka kola na výstupu"), 1e-4, 1);
    else if (s.opt("suction")) {
      if (s.here.includes("/")) [p.hub, p.eye] = s.pair(tr("průměr náboje a sání")).map((v) => v * MM) as [number, number];
      else p.eye = s.num("size", tr("průměr sání kola"), 0.005, 5);
    } else if (s.opt("blades")) p.n = s.count(tr("počet lopatek"), 3, 40);
    else if (s.opt("angles")) [p.b1, p.out] = s.pair(tr("úhly lopatky od obvodu na vstupu a výstupu")).map((v) => v * RAD) as [number, number];
    else if (s.opt("thick")) p.t = s.num("size", tr("tloušťka lopatky"), 0, 0.1);
    else if (s.opt("stages")) p.stages = s.count(tr("počet stupňů"), 1, 50);
    else if (s.opt("turn")) p.om = s.num("turn", tr("otáčky"), 0.01, 1e4);
    else if (s.opt("flow")) p.q = s.num("flow", tr("průtok"), 1e-6, 100);
    else if (s.opt("water")) tw = s.has() ? s.num("temp", tr("teplota vody"), 0, 100) : 20;
    else if (s.opt("liquid")) own = true;
    else if (s.opt("density")) rho = s.num("density", tr("hustota"), 300, 20_000);
    else if (s.opt("visc")) mu = s.num("mu", tr("viskozita"), 1e-5, 10);
    else if (s.opt("vapour")) pv = s.num("press", tr("tlak nasycených par"), 0, 1e7);
    else if (s.opt("npsh")) npsh = s.num("length", "NPSH", 0, 200);
    else if (s.opt("level")) (p.level = s.num("length", tr("hladina nad čerpadlem"), -20, 200)), (suction = true);
    else if (s.opt("loss")) (p.lossS = s.num("press", tr("ztráta v sání"), 0, 1e7)), (suction = true);
    else if (s.opt("press")) (p.ps = s.num("press", tr("absolutní tlak na hladině"), 0, 1e8)), (suction = true);
    else s.unknown();
  }
  const miss: [boolean, string, string][] = [
    [p.D2 > 0, tr("chybí průměr kola"), "kolo 250"], [p.b2 > 0, tr("chybí šířka kola na výstupu"), "šířka 20"], [p.eye > 0, tr("chybí průměr sání kola"), "sání 120"], [p.n > 0, tr("chybí počet lopatek"), "lopatek 7"],
    [p.b1 > 0, tr("chybí úhly lopatky"), "úhly 18/25"], [p.om > 0, tr("chybí otáčky"), "otáčky 1450"], [p.q > 0, tr("chybí průtok"), "průtok 60 l/s"],
  ];
  for (const [ok, what, fix] of miss) if (!ok) s.bad(what, tr("napiš třeba: {0}", fix));
  if (own && !(rho > 0 && mu > 0)) s.bad(tr("vlastní kapalina potřebuje hustotu a viskozitu"), tr("napiš třeba: kapalina hustota 870 viskozita 30 cP"));
  const w = fluidOf({ kind: "water", t: tw });
  if (npsh !== undefined && suction) s.bad(tr("NPSH i poměry v sání najednou"), tr("nech jen jedno"));
  if (suction && p.ps === undefined) p.ps = SEA.p;
  return { ...t, k: "pump", in: { ...p, rho: own ? rho : w.rho, mu: own ? mu : w.mu, pv: own ? pv : w.pv! }, water: own ? tr("vlastní kapalina") : tr("voda {0} °C", tw), ...(npsh === undefined ? {} : { npsh }) };
}
function engineOf(s: Cursor, t: Tail): TurboCmd {
  const e: EngineIn = { ...ENGINE0, m: NaN, bpr: NaN, fpr: NaN, opr: NaN, T4: NaN };
  let fly: Extract<TurboCmd, { k: "engine" }>["fly"];
  const parts: EnginePart[] = [];
  const pct = (name: string, lo = 50) => s.num("percent", name, lo, 100) / 100;
  /** kde jsme: návrhový bod, nebo let */
  let place: "design" | "fly" = "design";
  const said: string[] = [];
  let from = s.i;
  const keep = () => {
    if (place === "design" && s.w[from] !== undefined) said.push(...s.w.slice(from, s.i));
    from = s.i;
  };
  while (s.more) {
    keep();
    if (tail(s, t)) {
      from = s.i;
      continue;
    }
    if (s.opt("fly")) (place = "fly"), (fly = { h: 0, dT: 0, x: 1 });
    else if (s.opt("design")) place = "design";
    else if (s.opt("alt")) {
      const h = s.num("length", tr("výška"), -1000, 20_000);
      if (place === "fly") fly!.h = h;
      else e.h = h;
    } else if (s.opt("mach")) {
      const M = s.num("none", "Mach", 0, 5);
      if (M >= 1) s.bad(tr("program počítá jen podzvukový let, Mach pod 1"));
      if (place === "fly") fly!.M = M;
      else e.M = M;
    } else if (place === "fly" && s.opt("speed")) fly!.V = s.num("speed", tr("rychlost letu"), 0, 340);
    else if (place === "fly" && s.opt("lever")) fly!.x = s.num("percent", tr("páka motoru"), 0, 100) / 100;
    else if (s.opt("flow")) e.m = s.num("massflow", tr("průtok vzduchu"), 0.05, 3000);
    else if (s.opt("bpr")) e.bpr = s.num("none", tr("obtokový poměr"), 0, 15);
    else if (s.opt("fanr")) e.fpr = s.num("none", tr("stlačení dmychadla"), 1.01, 4);
    else if (s.opt("low")) e.lpr = s.num("none", tr("nízkotlaké stlačení"), 1.01, 10);
    else if (s.opt("ratio")) e.opr = s.num("none", tr("celkové stlačení"), 2, 60);
    else if (s.opt("hot")) {
      if (s.opt("turn")) e.Nmax = s.num("percent", tr("nejvyšší otáčky dmychadla"), 50, 130);
      else s.opt("temp"), (e.T4max = s.temp(tr("nejvyšší teplota před turbínou"), 800, 2300));
    } else if (s.opt("temp")) {
      if (place === "fly") fly!.dT = s.num("temp", tr("odchylka teploty"), -60, 60);
      else e.T4 = s.temp(tr("teplota před turbínou"), 800, 2300);
    } else if (s.opt("idle")) e.idle = s.num("percent", tr("otáčky volnoběhu"), 10, 90);
    else if (s.opt("fuel")) e.fuel = s.num("none", tr("výhřevnost v MJ/kg"), 10, 150) * 1e6;
    else if (s.opt("eta")) {
      if (s.opt("fanr")) e.eF = pct(tr("účinnost dmychadla"));
      else if (s.opt("burner")) e.etaB = pct(tr("účinnost hoření"));
      else if (s.opt("shaft")) e.etaM = pct(tr("účinnost ložisek"));
      else if (s.opt("compressor")) e.eL = e.eH = pct(tr("účinnost kompresoru"));
      else if (s.opt("turbine")) e.eTH = e.eTL = pct(tr("účinnost turbíny"));
      else s.bad(tr("účinnost čeho?"), tr("napiš třeba: účinnost kompresor 89 %, turbína, dmychadlo, komora nebo ložiska"));
    } else if (s.opt("loss")) {
      const left = () => 1 - s.num("percent", tr("ztráta tlaku"), 0, 30) / 100;
      if (s.opt("inlet")) e.pd = left();
      else if (s.opt("burner")) e.pb = left();
      else if (s.opt("nozzle")) e.pn = e.pnf = left();
      else s.bad(tr("ztráta tlaku kde?"), tr("napiš třeba: ztráta komora 5 %, vstup nebo tryska"));
    } else if (s.opt("piece")) parts.push(piece(s));
    else s.unknown();
  }
  keep();
  const miss: [boolean, string, string][] = [[e.m > 0, tr("chybí průtok vzduchu motorem"), "průtok 120 kg/s"], [e.bpr >= 0, tr("chybí obtokový poměr"), "obtok 5"], [e.fpr > 0 || parts.some((p) => p.what === "fan"), tr("chybí stlačení dmychadla"), "dmychadlo 1.6"], [e.opr > 0 || parts.some((p) => p.what === "hp"), tr("chybí celkové stlačení"), "stlačení 25"], [e.T4 > 0, tr("chybí teplota před turbínou"), "teplota 1500 K"]];
  for (const [ok, what, fix] of miss) if (!ok) s.bad(what, tr("napiš třeba: {0}", fix));
  return { ...t, k: "engine", in: e, parts, text: said.join(" "), ...(fly ? { fly } : {}) };
}
/** část motoru z rozměrů: část vysokotlaký [kompresor osový … | stupeň …]; hranaté závorky ohraničí zadání stroje */
function piece(s: Cursor): EnginePart {
  const turb = s.opt("turbine");
  const what: PartWhat = s.opt("fanr") ? "fan" : s.opt("high") ? (turb || s.opt("turbine") ? "hpt" : "hp") : s.opt("low") ? (turb || s.opt("turbine") ? "lpt" : "lp") : s.bad(tr("část motoru je dmychadlo, nízkotlaký nebo vysokotlaký kompresor, nebo turbína"), tr("napiš třeba: část vysokotlaký [kompresor osový …]"));
  const from = s.i;
  if (s.here !== "[") s.bad(tr("rozměry části patří do hranatých závorek"), tr("napiš třeba: část vysokotlaký [kompresor osový …]"));
  const end = s.w.indexOf("]", from);
  if (end < 0) s.bad(tr("chybí uzavírací hranatá závorka"));
  const inner = new Cursor([...s.w.slice(from + 1, end), ...(s.w.slice(from + 1, end).some((x) => key(x) === "inlet") ? [] : ["vstup", "1000", "K", "1", "bar"]), ...(s.w.slice(from + 1, end).some((x) => key(x) === "flow") ? [] : ["průtok", "1", "kg/s"])], s.what);
  const c = machine(inner, { goals: [], chart: false });
  const turbine = what === "hpt" || what === "lpt";
  if ((c.k !== "axial" && c.k !== "radial" && c.k !== "turbine") || (c.k === "turbine") !== turbine) return s.bad(turbine ? tr("do této části patří turbína") : tr("do této části patří kompresor"));
  s.i = end + 1;
  return { what, cmd: c };
}

export function parseTurboLine(line: string): TurboCmd | null {
  const w = line.trim().replace(/;/g, " ").replace(/\[/g, " [ ").replace(/\]/g, " ] ").trim().split(/\s+/);
  if (!isTurbo(w[0])) return null;
  if (w.length < 2) throw new TurboError(tr("chybí druh stroje"), tr("umí vrtule, ventilátor, kompresor osový nebo odstředivý, turbína, čerpadlo a motor"));
  return machine(new Cursor(w.slice(1), w[1]), { goals: [], chart: false });
}

/** řádky příručky; každá věta jde sama spustit */
export const TURBO_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "stroj vrtule průměr 1800 náboj 260 lopatek 2 tětiva 0.2:130 0.6:150 1:70 úhel 0.2:48 0.5:27 0.75:19 1:14 profil 4412 otáčky 2400 rychlost 50 m/s výška 1000 m [; mez tah nejméně 900 N] [; graf]",
    en: "turbomachine propeller diameter 1800 hub 260 blades 2 chord 0.2:130 0.6:150 1:70 angle 0.2:48 0.5:27 0.75:19 1:14 airfoil 4412 speed 2400 velocity 50 m/s altitude 1000 m [; bound thrust least 900 N] [; chart]",
    de: "turbomaschine propeller durchmesser 1800 nabe 260 blätter 2 sehne 0.2:130 0.6:150 1:70 winkel 0.2:48 0.5:27 0.75:19 1:14 profil 4412 drehzahl 2400 geschwindigkeit 50 m/s flughöhe 1000 m [; grenze schub mindestens 900 N] [; diagramm]",
    desc: tr("vrtule podle lopatkových elementů: tah, příkon, účinnost podle postupné rychlosti, průběh po listu, odtržení a Mach na špičce. Tětiva a úhel se píšou po poloměru (podíl poloměru : hodnota) nebo jedním číslem, místo úhlů smí být stoupání. Profily 0012, 4412, clark-y nebo vlastní polára"),
  },
  {
    cmd: "stroj vrtule díl profil clark-y otáčky 2400 rychlost 30 m/s",
    en: "turbomachine propeller part airfoil clark-y speed 2400 velocity 30 m/s",
    de: "turbomaschine propeller teil profil clark-y drehzahl 2400 geschwindigkeit 30 m/s",
    desc: tr("rozměry vrtule nebo ventilátoru z otevřeného dílu: průměr, náboj, počet, tětivy a úhly se změří na řezech souosými válci. Když řezy nejsou uzavřené, stejné a rovnoměrné, program to řekne a nic neodhaduje"),
  },
  {
    cmd: "stroj ventilátor průměr 500 náboj 250 lopatek 8 tětiva 80 úhel 250:38 500:20 otáčky 1450 síť 120 Pa při 1.5 m3/s [; rozváděč] [; graf]",
    en: "turbomachine fan diameter 500 hub 250 blades 8 chord 80 angle 250:38 500:20 speed 1450 network 120 Pa at 1.5 m3/s [; guide] [; chart]",
    de: "turbomaschine lüfter durchmesser 500 nabe 250 schaufeln 8 sehne 80 winkel 250:38 500:20 drehzahl 1450 netz 120 Pa bei 1.5 m3/s [; leitrad] [; diagramm]",
    desc: tr("ventilátor v plášti: tlak, průtok, příkon a účinnost; pracovní bod se najde na průsečíku se sítí, nebo se zadá průtok 1.5 m3/s. Slovo voda počítá osové čerpadlo i s kavitací"),
  },
  {
    cmd: "stroj kompresor osový průřez 300/450 na 320/450 otáčky 10500 průtok 15 kg/s spára 0.5; stupeň rotor 31 tětiva 40 úhly 52/40 stator 37 tětiva 40 úhly 30/5 [; graf]",
    en: "turbomachine compressor axial annulus 300/450 to 320/450 speed 10500 flow 15 kg/s clearance 0.5; stage rotor 31 chord 40 angles 52/40 stator 37 chord 40 angles 30/5 [; chart]",
    de: "turbomaschine kompressor axial querschnitt 300/450 auf 320/450 drehzahl 10500 durchfluss 15 kg/s spalt 0.5; stufe rotor 31 sehne 40 winkeln 52/40 stator 37 sehne 40 winkeln 30/5 [; diagramm]",
    desc: tr("osový kompresor po stupních: rychlostní trojúhelníky, stlačení, příkon, účinnost a odtržení. Průřez je průměr patky / špičky, úhly lopatek od osy stroje na vstupu / výstupu; více stejných stupňů: stupeň 4x rotor …"),
  },
  {
    cmd: "stroj kompresor odstředivý kolo 160 šířka 7 sání 50/95 lopatek 15 úhel 62 sklon 30 spára 0.3 otáčky 38000 průtok 0.5 kg/s difuzor 180 lopatkový [; graf]",
    en: "turbomachine compressor centrifugal impeller 160 width 7 eye 50/95 blades 15 angle 62 backsweep 30 clearance 0.3 speed 38000 flow 0.5 kg/s diffuser 180 vaned [; chart]",
    de: "turbomaschine kompressor radial rad 160 breite 7 saugmund 50/95 schaufeln 15 winkel 62 rückwärtsneigung 30 spalt 0.3 drehzahl 38000 durchfluss 0.5 kg/s diffusor 180 beschaufelt [; diagramm]",
    desc: tr("odstředivý kompresor: stlačení, příkon, účinnost, rozpis ztrát a odtržení. Sklon je zahnutí lopatek dozadu na výstupu, úhel je lopatka na špičce vstupu od osy; jiný plyn: plyn argon, nebo plyn 1.4 287"),
  },
  {
    cmd: "stroj turbína průřez 180/250 na 176/254 otáčky 14000 průtok 3.5 kg/s vstup 1100 K 4 bar; stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 30/62 [; graf]",
    en: "turbomachine turbine annulus 180/250 to 176/254 speed 14000 flow 3.5 kg/s inlet 1100 K 4 bar; stage stator 44 chord 30 angles 0/65 rotor 50 chord 25 angles 30/62 [; chart]",
    de: "turbomaschine turbine querschnitt 180/250 auf 176/254 drehzahl 14000 durchfluss 3.5 kg/s eintritt 1100 K 4 bar; stufe stator 44 sehne 30 winkeln 0/65 rotor 50 sehne 25 winkeln 30/62 [; diagramm]",
    desc: tr("osová turbína po stupních: výkon, tlakový spád, účinnost, reakce a zatížení lopatek; úhly na výstupu mříží jsou úhly proudu"),
  },
  {
    cmd: "stroj čerpadlo kolo 250 šířka 20 sání 130 lopatek 7 úhly 18/25 otáčky 1450 průtok 30 l/s; hladina -2 m ztráta 0.1 bar [; mez dopravní výška nejméně 18 m] [; graf]",
    en: "turbomachine pump impeller 250 width 20 eye 130 blades 7 angles 18/25 speed 1450 flow 30 l/s; level -2 m loss 0.1 bar [; bound head least 18 m] [; chart]",
    de: "turbomaschine pumpe rad 250 breite 20 saugmund 130 schaufeln 7 winkeln 18/25 drehzahl 1450 durchfluss 30 l/s; pegel -2 m verlust 0.1 bar [; grenze förderhöhe mindestens 18 m] [; diagramm]",
    desc: tr("odstředivé čerpadlo: dopravní výška, příkon, účinnost, charakteristika a kavitace (NPSH). Úhly lopatek jsou od obvodu na vstupu / výstupu; sání se zadá hladinou, tlakem a ztrátou, nebo rovnou npsh 5 m"),
  },
  {
    cmd: "stroj motor průtok 120 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K; let výška 11000 m Mach 0.8 páka 90 % [; mez tah nejméně 8 kN] [; graf]",
    en: "turbomachine engine flow 120 kg/s bypass 5 fan-ratio 1.6 ratio 25 temperature 1500 K; flight altitude 11000 m mach 0.8 throttle 90 % [; bound thrust least 8 kN] [; chart]",
    de: "turbomaschine triebwerk massenstrom 120 kg/s nebenstrom 5 gebläse 1.6 verdichtung 25 temperatur 1500 K; flug flughöhe 11000 m mach 0.8 schubhebel 90 % [; grenze schub mindestens 8 kN] [; diagramm]",
    desc: tr("dvouproudový motor jako oběh: tah a spotřeba podle výšky, podzvukové rychlosti a páky, teploty ve stanicích a hotový řádek motoru pro příkaz let. Kompresory a turbíny lze zadat rozměry: část vysokotlaký [kompresor osový …]"),
  },
];
