/**
 * Vlna 28, SI28-04 – příkaz `tunel …` (EN `windtunnel`, DE `windkanal`): obtékání dílu nebo sestavy na jednom řádku.
 *
 *   tunel vzduch 20 rychlost 30 m/s směr +X nahoru +Z
 *   tunel voda 15 rychlost 2 m/s směr -Y dovoleno 40 N jemně obrázek
 */
import { tr } from "../i18n";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";
import type { Quality, V3 } from "./job";

export type TunnelFluid = { kind: "air" | "water"; t?: number } | { kind: "own"; rho: number; mu: number };
export type TunnelCmd = {
  fluid: TunnelFluid;
  /** m/s */
  speed: number;
  /** kam tekutina proudí a kde je nahoře (vztlak) */
  dir: V3;
  up?: V3;
  /** vztažná plocha m² a délka m */
  area?: number;
  length?: number;
  /** dovolený odpor N */
  limit?: number;
  quality: Quality;
  picture: boolean;
};
type Key = "air" | "water" | "own" | "rho" | "visc" | "speed" | "dir" | "up" | "area" | "length" | "limit" | "quick" | "normal" | "fine" | "picture";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("air", "vzduch", "air", "luft");
add("water", "voda", "water", "wasser");
add("own", "tekutina", "kapalina", "fluid", "liquid", "flüssigkeit");
add("rho", "hustota", "density", "dichte");
add("visc", "viskozita", "viscosity", "viskosität");
add("speed", "rychlost", "speed", "velocity", "geschwindigkeit", "tempo");
add("dir", "směr", "direction", "richtung");
add("up", "nahoru", "up", "oben");
add("area", "plocha", "area", "fläche");
add("length", "délka", "length", "länge");
add("limit", "dovoleno", "dovolený", "allowed", "zulässig");
add("quick", "rychle", "quick", "schnell");
add("normal", "běžně", "normal");
add("fine", "jemně", "fine", "fein");
add("picture", "obrázek", "picture", "bild");
const HEAD = new Set(["tunel", "windtunnel", "wind-tunnel", "windkanal"]);
const AXES: Record<string, V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

export const tunnelUsage = () => tr("tunel vzduch|voda [20 °C] rychlost 30 m/s [směr +X | směr 1 0 0,2] [nahoru +Z] [rychle|běžně|jemně] [plocha 0,01 m2] [délka 100 mm] [dovoleno 5 N] [obrázek]");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseTunnelLine(line: string): TunnelCmd | null {
  const w = line.trim().split(/\s+/);
  if (!HEAD.has(fold(w[0]).replace(/:$/, ""))) return null;
  const bad = (t: string): never => {
    throw new Error(`${tr("tunel")}: ${t} – ${tunnelUsage()}`);
  };
  let i = 1;
  const num = (what: string, q: Quantity, ok: (n: number) => boolean = (n) => n > 0): number => {
    const t = take(w, i, q);
    if (!t) return bad(tr("za „{0}“ chybí číslo", what));
    if (t.unit) return bad(tr("„{0}“: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return bad(tr("„{0}“ má neplatnou hodnotu {1}", what, w[i]));
    i = t.next;
    return t.v;
  };
  const way = (what: string): V3 => {
    const m = /^([+-]?)([xyz])$/i.exec(w[i] ?? "");
    if (m) {
      i++;
      return AXES[m[2].toLowerCase()].map((v) => (m[1] === "-" && v ? -v : v)) as V3;
    }
    if (!isNumber(w[i])) return bad(tr("za „{0}“ čekám osu (+X, -Z) nebo tři čísla", what));
    const v = [0, 1, 2].map(() => num(what, "none", () => true)) as V3;
    return Math.hypot(...v) > 0 ? v : bad(tr("„{0}“ nesmí být nulový", what));
  };
  const c: Partial<TunnelCmd> = { quality: "normal", picture: false, dir: [1, 0, 0] };
  let own: { rho?: number; mu?: number; nu?: number } | null = null;
  const fluid = (f: TunnelFluid) => (c.fluid || own ? bad(tr("tekutina je zadaná dvakrát")) : (c.fluid = f));
  while (i < w.length) {
    const t = w[i++];
    switch (KEYS[fold(t)]) {
      case "air":
      case "water":
        fluid({ kind: KEYS[fold(t)] as "air" | "water", ...(isNumber(w[i]) ? { t: num(t, "temp", () => true) } : {}) });
        break;
      case "own": if (c.fluid) bad(tr("tekutina je zadaná dvakrát")); own ??= {}; break;
      case "rho": (own ??= {}).rho = num(t, "density"); break;
      case "visc": {
        own ??= {};
        // jednotka rozhodne, jestli jde o dynamickou, nebo kinematickou viskozitu
        const nu = take(w, i, "nu");
        if (nu && !nu.unit && !nu.bare) own.nu = num(t, "nu");
        else own.mu = num(t, "mu");
        break;
      }
      case "speed": c.speed = num(t, "speed"); break;
      case "dir": c.dir = way(t); break;
      case "up": c.up = way(t); break;
      case "area": c.area = num(t, "area"); break;
      case "length": c.length = num(t, "size"); break;
      case "limit": c.limit = num(t, "force"); break;
      case "quick": case "normal": case "fine": c.quality = KEYS[fold(t)] as Quality; break;
      case "picture": c.picture = true; break;
      default: bad(tr("nerozumím „{0}“", t));
    }
  }
  if (own) {
    if (c.fluid) bad(tr("hustotu a viskozitu zadávejte jen u vlastní tekutiny (slovo tekutina), vzduch a voda je mají z tabulky"));
    const o = own as { rho?: number; mu?: number; nu?: number };
    const mu = o.mu ?? (o.nu !== undefined && o.rho ? o.nu * o.rho : undefined);
    if (!o.rho || !mu) return bad(tr("vlastní tekutina potřebuje hustotu i viskozitu (tekutina hustota 1100 viskozita 5 cP)"));
    c.fluid = { kind: "own", rho: o.rho, mu };
  }
  if (!c.fluid) bad(tr("chybí tekutina – vzduch, nebo voda"));
  if (!c.speed) bad(tr("chybí rychlost proudu (rychlost 30 m/s)"));
  if (c.up) {
    const [a, b] = [c.dir!, c.up];
    if (Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) < 1e-3 * Math.hypot(...a) * Math.hypot(...b)) bad(tr("směr nahoru nesmí být rovnoběžný s proudem"));
  }
  return c as TunnelCmd;
}
const n = (v: number) => String(Number(v.toPrecision(6)));
const axis = (v: V3): string => {
  const k = v.findIndex((x) => x);
  return v.filter((x) => x).length === 1 ? `${v[k] < 0 ? "-" : "+"}${"XYZ"[k]}` : v.map(n).join(" ");
};
/** totéž zadání zpátky jako příkaz (protokol) */
export function tunnelLine(c: TunnelCmd): string {
  const f = c.fluid;
  return [
    "tunel",
    f.kind === "own" ? `tekutina hustota ${n(f.rho)} viskozita ${n(f.mu * 1000)} cP` : `${f.kind === "air" ? "vzduch" : "voda"}${f.t !== undefined ? ` ${n(f.t)}` : ""}`,
    `rychlost ${n(c.speed)} m/s`,
    `směr ${axis(c.dir)}`,
    c.up ? `nahoru ${axis(c.up)}` : "",
    { quick: "rychle", normal: "", fine: "jemně" }[c.quality],
    c.area ? `plocha ${n(c.area)} m2` : "",
    c.length ? `délka ${n(c.length * 1000)} mm` : "",
    c.limit ? `dovoleno ${n(c.limit)} N` : "",
    c.picture ? "obrázek" : "",
  ].filter(Boolean).join(" ");
}

export const TUNNEL_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "tunel vzduch 20 | voda 15 | tekutina hustota 1100 viskozita 5 cP rychlost 30 m/s [směr +X] [nahoru +Z] [rychle | jemně] [plocha 0.01 m2] [délka 100 mm] [dovoleno 5 N] [obrázek]",
    en: "windtunnel air 20 | water 15 | fluid density 1100 viscosity 5 cP speed 30 m/s [direction +X] [up +Z] [quick | fine] [area 0.01 m2] [length 100 mm] [allowed 5 N] [picture]",
    de: "windkanal luft 20 | wasser 15 | fluid dichte 1100 viskosität 5 cP geschwindigkeit 30 m/s [richtung +X] [oben +Z] [schnell | fein] [fläche 0.01 m2] [länge 100 mm] [zulässig 5 N] [bild]",
    desc: tr("aerodynamický tunel: obtékání dílu nebo sestavy vzduchem či vodou do 0,3 rychlosti zvuku; dá odpor, vztlak, součinitele se vztažnou plochou, tlak na povrchu a nejistotu ze dvou sítí; směr = kam tekutina proudí, nahoru = směr vztlaku; nad mezí Reynoldsova čísla sítě je odpor jen orientační a příkaz to řekne"),
  },
];
