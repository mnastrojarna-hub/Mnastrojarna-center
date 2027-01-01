/**
 * Vlna 28, SI28-05 – příkaz `proudění …` (EN `flow`, DE `strömung`): tekutina uvnitř dílu od vstupů k výstupům.
 *
 *   proudění otvory
 *   proudění olej 46 40 vstup 1 průtok 20 l/min výstup 2 tlak 2 bar dovoleno 0,5 bar
 *   proudění voda vstup F5 průtok 6 l/min výstup 3 výstup 4 jemně obrázek
 */
import { tr } from "../i18n";
import type { FluidSpec } from "../w28potrubi/fluid";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";
import type { Quality } from "../w28tunel/job";

/** otvor: pořadové číslo ze seznamu, plocha F nebo hrana E */
export type Pick = { by: "n" | "F" | "E"; n: number };
export type ChannelCmd =
  | { k: "list" }
  | {
      k: "run";
      fluid: FluidSpec;
      /** m³/s, nebo střední rychlost m/s v otvoru */
      inlets: { at: Pick; flow?: number; speed?: number }[];
      /** přetlak Pa */
      outlets: { at: Pick; p?: number }[];
      /** dovolená ztráta Pa */
      limit?: number;
      quality: Quality;
      picture: boolean;
    };
export type ChannelRunCmd = Extract<ChannelCmd, { k: "run" }>;
type Key = "list" | "water" | "air" | "oil" | "own" | "rho" | "visc" | "in" | "out" | "flow" | "speed" | "press" | "limit" | Quality | "picture";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("list", "otvory", "ústí", "openings", "öffnungen");
add("water", "voda", "water", "wasser");
add("air", "vzduch", "air", "luft");
add("oil", "olej", "oil", "öl");
add("own", "tekutina", "kapalina", "fluid", "liquid", "flüssigkeit");
add("rho", "hustota", "density", "dichte");
add("visc", "viskozita", "viscosity", "viskosität");
add("in", "vstup", "inlet", "einlass");
add("out", "výstup", "outlet", "auslass");
add("flow", "průtok", "flow", "durchfluss", "volumenstrom");
add("speed", "rychlost", "speed", "velocity", "geschwindigkeit");
add("press", "tlak", "pressure", "druck");
add("limit", "dovoleno", "dovolená", "allowed", "zulässig");
add("quick", "rychle", "quick", "schnell");
add("normal", "běžně", "normal");
add("fine", "jemně", "fine", "fein");
add("picture", "obrázek", "picture", "bild");
const HEAD = new Set(["proudeni", "flow", "stromung"]);

export const channelUsage = () => tr("proudění otvory | proudění voda|olej 46|vzduch [20 °C] vstup 1 průtok 20 l/min [vstup …] výstup 2 [tlak 2 bar] [výstup …] [dovoleno 0,5 bar] [rychle|běžně|jemně] [obrázek]; otvor = číslo ze seznamu, plocha F5 nebo hrana E7");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseChannelLine(line: string): ChannelCmd | null {
  const w = line.trim().split(/\s+/);
  if (!HEAD.has(fold(w[0]).replace(/:$/, ""))) return null;
  const bad = (t: string): never => {
    throw new Error(`${tr("proudění")}: ${t} – ${channelUsage()}`);
  };
  const key = (i: number): Key | undefined => (w[i] === undefined ? undefined : KEYS[fold(w[i])]);
  if (key(1) === "list") return w.length > 2 ? bad(tr("nerozumím „{0}“", w[2])) : { k: "list" };
  let i = 1;
  const num = (what: string, q: Quantity, ok: (n: number) => boolean = (n) => n > 0): number => {
    const t = take(w, i, q);
    if (!t) return bad(tr("za „{0}“ chybí číslo", what));
    if (t.unit) return bad(tr("„{0}“: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return bad(tr("„{0}“ má neplatnou hodnotu {1}", what, w[i]));
    i = t.next;
    return t.v;
  };
  const pick = (what: string): Pick => {
    const m = /^([fe]?)(\d+)$/i.exec(w[i] ?? "");
    if (!m || !Number(m[2])) return bad(tr("za „{0}“ čekám číslo otvoru (1), plochu (F5) nebo hranu (E7)", what));
    i++;
    return { by: (m[1].toUpperCase() || "n") as Pick["by"], n: Number(m[2]) };
  };
  const c: ChannelRunCmd = { k: "run", fluid: { kind: "water" }, inlets: [], outlets: [], quality: "normal", picture: false };
  let given = false;
  let own: { t?: number; rho?: number; mu?: number; nu?: number } | null = null;
  let last: { at: Pick; flow?: number; speed?: number; p?: number } | null = null;
  let inlet = false;
  const fluid = (f: FluidSpec) => {
    if (given) bad(tr("tekutina je zadaná dvakrát"));
    given = true;
    c.fluid = f;
  };
  while (i < w.length) {
    const t = w[i++];
    const k = KEYS[fold(t)];
    switch (k) {
      case "water":
      case "air":
        fluid({ kind: k, ...(isNumber(w[i]) ? { t: num(t, "temp", () => true) } : {}) });
        break;
      case "oil": {
        const vg = /^(?:vg)?(\d+)$/i.exec(w[i] ?? "");
        if (vg) i++;
        fluid({ kind: "oil", ...(vg ? { vg: Number(vg[1]) } : {}), ...(isNumber(w[i]) ? { t: num(t, "temp", () => true) } : {}) });
        break;
      }
      case "own":
        own = {};
        fluid({ kind: "liquid" });
        break;
      case "rho": (own ??= {}).rho = num(t, "density"); break;
      case "visc": {
        own ??= {};
        // jednotka rozhodne, jestli jde o dynamickou, nebo kinematickou viskozitu
        const nu = take(w, i, "nu");
        if (nu && !nu.unit && !nu.bare) own.nu = num(t, "nu");
        else own.mu = num(t, "mu");
        break;
      }
      case "in":
        inlet = true;
        c.inlets.push((last = { at: pick(t) }));
        break;
      case "out":
        inlet = false;
        c.outlets.push((last = { at: pick(t) }));
        break;
      case "flow":
      case "speed":
        if (!last || !inlet) return bad(tr("„{0}“ patří za vstup (vstup 1 průtok 20 l/min)", t));
        if (last.flow !== undefined || last.speed !== undefined) return bad(tr("zadejte jen průtok, nebo jen rychlost"));
        last[k] = num(t, k);
        break;
      case "press":
        if (!last || inlet) return bad(tr("„{0}“ patří za výstup (výstup 2 tlak 2 bar); tlak na vstupu výpočet dopočítá", t));
        last.p = num(t, "press", () => true);
        break;
      case "limit": c.limit = num(t, "press"); break;
      case "quick": case "normal": case "fine": c.quality = k; break;
      case "picture": c.picture = true; break;
      default: bad(tr("nerozumím „{0}“", t));
    }
  }
  if (!given && !own) bad(tr("chybí tekutina – voda, olej, nebo vzduch"));
  if (own) {
    if (given && c.fluid.kind !== "liquid") bad(tr("hustotu a viskozitu zadávejte jen u vlastní tekutiny (slovo tekutina), vzduch a voda je mají z tabulky"));
    const o = own as { rho?: number; mu?: number; nu?: number };
    if (!o.rho || (!o.mu && !o.nu)) bad(tr("vlastní tekutina potřebuje hustotu i viskozitu (tekutina hustota 1100 viskozita 5 cP)"));
    c.fluid = { kind: "liquid", t: 20, ...o };
  }
  if (!c.inlets.length) bad(tr("chybí vstup s průtokem (vstup 1 průtok 20 l/min); čísla otvorů vypíše proudění otvory"));
  for (const q of c.inlets) if (q.flow === undefined && q.speed === undefined) bad(tr("vstup {0} nemá průtok ani rychlost", pickText(q.at)));
  return c;
}
export const pickText = (p: Pick): string => (p.by === "n" ? String(p.n) : `${p.by}${p.n}`);
const n = (v: number) => String(Number(v.toPrecision(6)));
/** totéž zadání zpátky jako příkaz (protokol) */
export function channelLine(c: ChannelRunCmd): string {
  const f = c.fluid;
  const t = f.t !== undefined ? ` ${n(f.t)}` : "";
  const own = f.kind === "liquid" ? `tekutina hustota ${n(f.rho!)} viskozita ${f.mu ? `${n(f.mu * 1000)} cP` : `${n(f.nu! * 1e6)} mm2/s`}` : "";
  return [
    "proudění",
    own || (f.kind === "oil" ? `olej ${f.vg ?? 46}${t}` : `${f.kind === "air" ? "vzduch" : "voda"}${t}`),
    ...c.inlets.map((q) => `vstup ${pickText(q.at)} ${q.flow !== undefined ? `průtok ${n(q.flow * 60_000)} l/min` : `rychlost ${n(q.speed!)} m/s`}`),
    ...c.outlets.map((q) => `výstup ${pickText(q.at)}${q.p ? ` tlak ${n(q.p / 1e5)} bar` : ""}`),
    c.limit ? `dovoleno ${n(c.limit / 1e5)} bar` : "",
    { quick: "rychle", normal: "", fine: "jemně" }[c.quality],
    c.picture ? "obrázek" : "",
  ].filter(Boolean).join(" ");
}

export const CHANNEL_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "proudění otvory",
    en: "flow openings",
    de: "strömung öffnungen",
    desc: tr("seznam otvorů dílu, kterými může téct tekutina: číslo, plocha F, hrana E, průměr a poloha – pro příkaz proudění"),
  },
  {
    cmd: "proudění voda 20 | olej 46 40 | vzduch 20 | tekutina hustota 1100 viskozita 5 cP vstup 1 průtok 20 l/min [vstup F5 rychlost 2 m/s] výstup 2 [tlak 2 bar] [výstup E7] [dovoleno 0.5 bar] [rychle | jemně] [obrázek]",
    en: "flow water 20 | oil 46 40 | air 20 | fluid density 1100 viscosity 5 cP inlet 1 flow 20 l/min [inlet F5 speed 2 m/s] outlet 2 [pressure 2 bar] [outlet E7] [allowed 0.5 bar] [quick | fine] [picture]",
    de: "strömung wasser 20 | öl 46 40 | luft 20 | fluid dichte 1100 viskosität 5 cP einlass 1 durchfluss 20 l/min [einlass F5 geschwindigkeit 2 m/s] auslass 2 [druck 2 bar] [auslass E7] [zulässig 0.5 bar] [schnell | fein] [bild]",
    desc: tr("proudění uvnitř dílu (kanály, rozvaděč, blok): tlaková ztráta, tlak na vstupu, rozdělení průtoku mezi výstupy, nejvyšší rychlost, nejnižší tlak a nejistota ze dvou sítí; otvor = číslo ze seznamu, plocha F nebo hrana E, ostatní otvory se zazátkují; při turbulentním proudění je výsledek orientační a příkaz to řekne"),
  },
];
