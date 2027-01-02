/**
 * Vlna 28, MO28-08 – příkaz `pevnost …` (EN `strength`, DE `festigkeit`): podpory, zatížení a volby na jednom řádku.
 *
 *   pevnost podpora F1 síla horní 0 0 -1000
 *   pevnost podpora -X posuvná F3;F5 tlak válcové 5 otáčky 3000 osa X cykly 1e6
 *   pevnost kmity 6 podpora F1
 */
import { tr } from "../i18n";
import { isAxis, isPart } from "./face-part";
import type { SurfaceKind } from "./fatigue";
import type { V3 } from "./mesh";
import type { MechGiven } from "./material";

export type Rule = string[];
export type StrengthCmd = {
  fixed: Rule[];
  slide: Rule[];
  /** N */
  force: { rule: Rule; f: V3 }[];
  /** MPa (kladný tlačí do tělesa) */
  pressure: { rule: Rule; p: number }[];
  /** N·m */
  moment: { rule: Rule; m: V3 }[];
  /** ot/min kolem osy procházející bodem */
  spin?: { rpm: number; d: V3; p: V3 };
  /** lopatky v drážkách: počet, hmotnost jedné v kg, poloměr těžiště v mm */
  blades?: { rule: Rule; count: number; kg: number; r: number }[];
  /** m/s² */
  accel?: V3;
  /** °C proti výchozí teplotě */
  dT?: number;
  /** velikost prvku mm */
  size?: number;
  /** počet vlastních kmitů */
  modes?: number;
  cycles?: number;
  load: "pulsating" | "reversed";
  surface: SurfaceKind;
  given: MechGiven;
  picture: boolean;
  /** místa, kde se má napětí vypsat (mm) – srovnání s ručním výpočtem mimo špičky u hran */
  probes?: V3[];
};

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const HEAD = new Set(["pevnost", "strength", "festigkeit", "fea", "mkp", "fem"]);
type Key = "fixed" | "slide" | "force" | "pressure" | "moment" | "spin" | "blades" | "gravity" | "accel" | "heat" | "size" | "modes" | "cycles" | "reversed" | "pulsating" | "surface" | "picture" | "probe";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("fixed", "podpora", "podpory", "vetknutí", "vetknout", "support", "fixed", "lager", "eingespannt", "fest");
add("slide", "posuvná", "posuvně", "kluzná", "slide", "sliding", "verschieblich", "gleitend");
add("force", "síla", "force", "kraft");
add("pressure", "tlak", "pressure", "druck");
add("moment", "moment", "torque", "drehmoment");
add("spin", "otáčky", "rpm", "speed", "drehzahl");
add("blades", "lopatky", "lopatka", "blades", "blade", "schaufeln", "schaufel");
add("gravity", "tíha", "gravitace", "gravity", "schwerkraft", "eigengewicht");
add("accel", "zrychlení", "acceleration", "beschleunigung");
add("heat", "ohřátí", "ohřev", "heating", "erwärmung");
add("size", "síť", "mesh", "netz");
add("modes", "kmity", "frekvence", "modes", "frequencies", "eigenfrequenzen", "schwingungen");
add("cycles", "cykly", "cycles", "lastwechsel", "zyklen");
add("reversed", "střídavé", "střídavě", "reversed", "wechselnd");
add("pulsating", "míjivé", "míjivě", "pulsating", "schwellend");
add("surface", "povrch", "surface", "oberfläche");
add("picture", "obrázek", "picture", "bild");
add("probe", "sonda", "probe", "messpunkt");
const SURFACES: Record<string, SurfaceKind> = {};
const surf = (k: SurfaceKind, ...w: string[]) => w.forEach((x) => (SURFACES[fold(x)] = k));
surf("polished", "leštěný", "polished", "poliert");
surf("ground", "broušený", "ground", "geschliffen");
surf("machined", "obráběný", "obrobený", "machined", "bearbeitet");
surf("rolled", "válcovaný", "rolled", "gewalzt");
surf("forged", "kovaný", "litý", "forged", "cast", "geschmiedet", "gegossen");
const GIVEN: Record<string, keyof MechGiven> = { e: "E", nu: "nu", re: "re", rp02: "re", rm: "rm", alfa: "alpha", alpha: "alpha" };
const AXIS = new Set(["osa", "axis", "achse"]);
const POINT = new Set(["bod", "v", "point", "at", "punkt"]);
const NUM = /^[+-]?(\d+([.,]\d+)?|[.,]\d+)([eE][+-]?\d+)?$/;
const num = (s: string) => Number(s.replace(",", "."));
const DIR = /^([+-]?)([xyz])$/i;
const dir = (s: string): V3 | null => {
  const m = DIR.exec(s);
  if (!m) return null;
  const v: V3 = [0, 0, 0];
  v["xyz".indexOf(m[2].toLowerCase())] = m[1] === "-" ? -1 : 1;
  return v;
};

export const strengthUsage = () => tr("pevnost podpora <plochy> [posuvná <plochy>] síla <plochy> X Y Z [N] | tlak <plochy> p [MPa] | moment <plochy> X Y Z [N·m] | otáčky n osa X [lopatky <plochy drážky> počet kg poloměr] | tíha -Z | ohřátí dT [cykly N] [kmity N] [síť h]");
const bad = (t: string): never => {
  throw new Error(`${t} – ${strengthUsage()}`);
};

/** null = jiný příkaz; chyba zápisu = výjimka; `heat` = zadání pro tepelné napětí (`teplo … pevnost …`), zatížením je teplo */
export function parseStrengthLine(line: string, heat = false): StrengthCmd | null {
  const w = line.trim().split(/\s+/);
  if (!HEAD.has(fold(w[0]).replace(/:$/, ""))) return null;
  const c: StrengthCmd = { fixed: [], slide: [], force: [], pressure: [], moment: [], load: "pulsating", surface: "machined", given: {}, picture: false };
  let i = 1;
  const isNum = () => i < w.length && NUM.test(w[i]);
  const rule = (what: string): Rule => {
    const r: string[] = [];
    while (i < w.length && !KEYS[fold(w[i])] && !NUM.test(w[i]) && !w[i].includes("=") && !isPart(w[i])) r.push(w[i++]);
    if (r.length && isPart(w[i])) {
      r.push(w[i++]);
      if (!isAxis(w[i])) bad(tr("pevnost: část plochy potřebuje osu a meze v mm, např. část Z 690 850"));
      while (isAxis(w[i])) {
        r.push(w[i++]);
        const [a, b] = [0, 1].map(() => (isNum() ? w[i++] : bad(tr("pevnost: část plochy potřebuje osu a meze v mm, např. část Z 690 850"))));
        if (num(a) === num(b)) bad(tr("pevnost: část plochy má nulovou délku ({0} až {1} mm)", a, b));
        r.push(a, b);
      }
    }
    if (!r.length) bad(tr("pevnost: za „{0}“ chybí plochy (např. horní, -X, F3;F5, válcové)", what));
    return r;
  };
  const three = (what: string, unit: string): V3 => {
    const v = [0, 1, 2].map(() => (isNum() ? num(w[i++]) : bad(tr("pevnost: „{0}“ potřebuje tři složky X Y Z ({1})", what, unit)))) as V3;
    if (!v.some(Boolean)) bad(tr("pevnost: „{0}“ je nulová", what));
    return v;
  };
  const one = (what: string, ok: (n: number) => boolean, range: string): number => {
    const v = isNum() ? num(w[i++]) : NaN;
    if (!Number.isFinite(v) || !ok(v)) bad(tr("pevnost: „{0}“ musí být číslo {1}", what, range));
    return v;
  };
  while (i < w.length) {
    const t = w[i++];
    const kv = /^([a-z0-9.]+)=(.+)$/i.exec(fold(t));
    if (kv) {
      const k = GIVEN[kv[1].replace(".", "")];
      const v = num(kv[2]);
      if (!k) bad(tr("pevnost: nerozumím „{0}“ – materiál se zadává E=, nu=, Re=, Rm=", t));
      if (!(v > 0) || (k === "nu" && v >= 0.5)) bad(tr("pevnost: neplatná hodnota „{0}“", t));
      // modul v GPa, jak se běžně píše (E=210)
      c.given[k] = k === "E" && v < 1000 && v >= 40 ? v * 1000 : v;
      continue;
    }
    switch (KEYS[fold(t)]) {
      case "fixed": {
        // „podpora posuvná F3“ = kluzná podpora
        const slide = i < w.length && KEYS[fold(w[i])] === "slide";
        if (slide) i++;
        (slide ? c.slide : c.fixed).push(rule(t));
        break;
      }
      case "slide":
        c.slide.push(rule(t));
        break;
      case "force":
        c.force.push({ rule: rule(t), f: three(t, "N") });
        break;
      case "moment":
        c.moment.push({ rule: rule(t), m: three(t, tr("N·m")) });
        break;
      case "pressure":
        c.pressure.push({ rule: rule(t), p: one(t, (n) => n !== 0, tr("v MPa (kladný tlačí na plochu)")) });
        break;
      case "spin": {
        const rpm = one(t, (n) => n > 0 && n <= 1e6, tr("v ot/min"));
        if (i < w.length && AXIS.has(fold(w[i]))) i++;
        const d = (i < w.length && dir(w[i])) || bad(tr("pevnost: otáčky potřebují osu X, Y nebo Z (např. otáčky 3000 osa X)"));
        i++;
        let p: V3 = [0, 0, 0];
        if (i < w.length && POINT.has(fold(w[i]))) {
          i++;
          p = [0, 1, 2].map(() => (isNum() ? num(w[i++]) : bad(tr("pevnost: bod osy potřebuje X Y Z")))) as V3;
        }
        c.spin = { rpm, d, p };
        break;
      }
      case "blades": {
        const r = rule(t);
        const skip = (...x: string[]) => {
          while (i < w.length && x.includes(fold(w[i]))) i++;
        };
        const count = one(t, (n) => Number.isInteger(n) && n >= 2 && n <= 1000, tr("(počet lopatek 2–1000)"));
        skip("ks", "x", "pcs", "stk", "st");
        const kg = one(t, (n) => n > 0, tr("v kg (hmotnost jedné lopatky)"));
        skip("kg", "polomer", "radius", "r");
        const at = one(t, (n) => n > 0, tr("v mm (poloměr těžiště lopatky od osy)"));
        skip("mm");
        (c.blades ??= []).push({ rule: r, count, kg, r: at });
        break;
      }
      case "gravity": {
        const d = i < w.length ? dir(w[i]) : null;
        if (d) i++;
        c.accel = (d ?? [0, 0, -1]).map((v) => v * 9.81) as V3;
        break;
      }
      case "accel":
        c.accel = three(t, "m/s²");
        break;
      case "heat":
        c.dT = one(t, (n) => n !== 0 && Math.abs(n) <= 2000, tr("ve °C"));
        break;
      case "size":
        c.size = one(t, (n) => n > 0, tr("v mm"));
        break;
      case "modes":
        c.modes = isNum() ? one(t, (n) => Number.isInteger(n) && n >= 1 && n <= 20, "1–20") : 6;
        break;
      case "cycles":
        c.cycles = one(t, (n) => n >= 1, tr("(počet cyklů)"));
        break;
      case "reversed":
        c.load = "reversed";
        break;
      case "pulsating":
        c.load = "pulsating";
        break;
      case "surface": {
        const k = SURFACES[fold(w[i] ?? "")];
        if (!k) bad(tr("pevnost: povrch je leštěný, broušený, obráběný, válcovaný nebo kovaný"));
        c.surface = k;
        i++;
        break;
      }
      case "probe": {
        const p = [0, 1, 2].map(() => (isNum() ? num(w[i++]) : bad(tr("pevnost: sonda potřebuje místo X Y Z v mm, např. sonda 0 50 120")))) as V3;
        (c.probes ??= []).push(p);
        break;
      }
      case "picture":
        c.picture = true;
        break;
      default:
        bad(tr("pevnost: nerozumím „{0}“", t));
    }
  }
  if (c.blades && !c.spin) bad(tr("pevnost: lopatky táhnou jen za otáčení – přidejte otáčky n osa X"));
  const loads = c.force.length + c.pressure.length + c.moment.length + (c.spin ? 1 : 0) + (c.accel ? 1 : 0) + (c.dT ? 1 : 0);
  if (c.probes && !loads && !heat) bad(tr("pevnost: sonda vypisuje napětí – chybí zatížení"));
  if (!loads && !c.modes && !heat) bad(tr("pevnost: chybí zatížení"));
  // jen otáčky: volný díl drží odstředivé síly samy v rovnováze (MO28-06)
  if ((heat || (loads && !freeSpin(c))) && !c.fixed.length && !c.slide.length) bad(tr("pevnost: chybí podpora – čím je díl držený"));
  return c;
}
/** rotující díl bez podpory: jediné zatížení jsou otáčky (a tlak kolem dokola, který se ruší) */
export const freeSpin = (c: StrengthCmd): boolean => !!c.spin && !c.fixed.length && !c.slide.length && !c.force.length && !c.moment.length && !c.accel;
/** je zadané zatížení (jinak se počítají jen kmity) */
export const hasLoads = (c: StrengthCmd): boolean => !!(c.force.length || c.pressure.length || c.moment.length || c.spin || c.accel || c.dT);

export const STRENGTH_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "pevnost podpora F1 [část Z 0 40] [posuvná F3;F5] síla horní 0 0 -1000 | tlak válcové 5 | moment F2 0 0 20 | otáčky 3000 osa X [bod x y z] [lopatky F12;F13 118 0.35 kg poloměr 480] | tíha -Z | zrychlení x y z | ohřátí 80 [cykly 1e6 [střídavě] [povrch broušený]] [Re=355 Rm=510 E=210] [síť 5] [sonda x y z] [obrázek]",
    en: "strength support F1 [within Z 0 40] [sliding F3;F5] force top 0 0 -1000 | pressure cylindrical 5 | torque F2 0 0 20 | rpm 3000 axis X [point x y z] [blades F12;F13 118 0.35 kg radius 480] | gravity -Z | acceleration x y z | heating 80 [cycles 1e6 [reversed] [surface ground]] [Re=355 Rm=510 E=210] [mesh 5] [probe x y z] [picture]",
    de: "festigkeit lager F1 [teil Z 0 40] [verschieblich F3;F5] kraft oben 0 0 -1000 | druck zylindrisch 5 | drehmoment F2 0 0 20 | drehzahl 3000 achse X [punkt x y z] [schaufeln F12;F13 118 0.35 kg radius 480] | schwerkraft -Z | beschleunigung x y z | erwärmung 80 [zyklen 1e6 [wechselnd] [oberfläche geschliffen]] [Re=355 Rm=510 E=210] [netz 5] [messpunkt x y z] [bild]",
    desc: tr("výpočet pevnosti dílu (metoda konečných prvků): největší napětí a posunutí, bezpečnost k mezi kluzu, síly v podporách, únava pro zadaný počet cyklů; síla v N, tlak v MPa, moment v N·m; plochy pravidlem nebo číslem (měřit plocha vše); počítá se dvěma sítěmi, aby bylo vidět, jestli je napětí ustálené; samotné otáčky počítají volně rotující díl bez podpory, souměrný disk na výseku"),
  },
  {
    cmd: "pevnost kmity 6 [podpora F1]",
    en: "strength modes 6 [support F1]",
    de: "festigkeit schwingungen 6 [lager F1]",
    desc: tr("vlastní kmity dílu v Hz (bez podpory volný díl); bez vlivu otáček na tuhost"),
  },
];
