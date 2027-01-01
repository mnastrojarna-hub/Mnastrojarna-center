/**
 * LT28-08 – zápis `součinitele …` (en `aerocoef`, de `beiwerte`): podmínky letu, za středníkem případně drak jako v příkazu `drak`.
 * Bez draku platí otevřená sestava draku.
 */
import { fold } from "../agent-asm";
import { tr } from "../i18n";
import { defaults, type AeroSet } from "./aero";
import { nameOf, type Craft, type V3 } from "./craft";
import { parseCraft } from "./parse";

const HEAD = ["soucinitele", "aerocoef", "aerocoefficients", "beiwerte"];
export const AERO_COMMANDS = [
  { cmd: 'součinitele [náběh 2 | vztlak 0,5] [od -4 do 12 po 2] [mach 0,5 | rychlost 150 m/s] [výška 6000 m] [výchylka "K" 10] [tabulka] [obrázek] [; části draku]', en: 'aerocoef [alpha 2 | lift 0.5] [from -4 to 12 by 2] [mach 0.5 | speed 150 m/s] [altitude 6000 m] [deflection "K" 10] [table] [picture] [; airframe parts]', de: 'beiwerte [anstellwinkel 2 | auftrieb 0,5] [von -4 bis 12 schritt 2] [mach 0,5 | geschwindigkeit 150 m/s] [höhe 6000 m] [ausschlag "K" 10] [tabelle] [bild] [; teile des flugwerks]', desc: tr("Aerodynamické součinitele celého letounu vírovou mříží: vztlak, odpor, momenty, derivace podle úhlů a otáčení, účinnost kormidel a klapek, neutrální bod; tabulka pro let a zatížení.") },
];
const WORDS: Record<string, string[]> = {
  alpha: ["nabeh", "alpha", "anstellwinkel"], cl: ["vztlak", "lift", "auftrieb"], from: ["od", "from", "von"], to: ["do", "to", "bis"], by: ["po", "by", "schritt"], mach: ["mach"],
  speed: ["rychlost", "speed", "geschwindigkeit"], h: ["vyska", "altitude", "hohe"], beta: ["vyboceni", "sideslip", "schiebewinkel"], defl: ["vychylka", "deflection", "ausschlag"],
  ref: ["teziste", "cg", "schwerpunkt"], grid: ["sit", "grid", "netz"], clmax: ["mez", "limit", "grenze"], table: ["tabulka", "table", "tabelle"], pic: ["obrazek", "picture", "bild"],
};
export type AeroCmd = { set: AeroSet; /** rychlost m/s místo Machova čísla */ speed?: number; /** drak zapsaný přímo v příkazu */ craft?: Craft; table: boolean; picture: boolean };

/** null = jiný příkaz */
export function parseAeroLine(line: string): AeroCmd | null {
  const m = line.trim().match(/^([^\s;]+)([\s\S]*)$/);
  if (!m || !HEAD.includes(fold(m[1]))) return null;
  const [first, ...rest] = m[2].split(";");
  const t = [...first.matchAll(/"([^"]*)"|„([^“]*)“|([^\s"]+)/g)].map((x) => x[3] ?? x[1] ?? x[2]);
  const cmd: AeroCmd = { set: defaults(), table: false, picture: false };
  let [lo, hi, by] = [-4, 12, 2];
  let i = 0;
  const num = (what: string, a: number, b: number, units: Record<string, number> = {}): number => {
    const q = t[i++]?.replace("−", "-").match(/^([+-]?\d+(?:[.,]\d+)?)(.*)$/);
    if (!q) throw new Error(tr("součinitele: za slovem „{0}“ čekám číslo", what));
    let u = q[2];
    if (!u && t[i] && t[i] in units) u = t[i++];
    if (u && !(u in units)) throw new Error(tr("součinitele: jednotka „{0}“ sem nepatří", u));
    const v = Number(q[1].replace(",", ".")) * (u ? units[u] : 1);
    if (v < a || v > b) throw new Error(tr("součinitele: {0} {1} je mimo rozsah {2} až {3}", what, q[1], a, b));
    return v;
  };
  const DEG = { "°": 1 };
  while (i < t.length) {
    const word = t[i++];
    const k = Object.entries(WORDS).find(([, w]) => w.includes(fold(word)))?.[0];
    if (k === "alpha") cmd.set.alpha = num(word, -20, 20, DEG);
    else if (k === "cl") cmd.set.cl = num(word, -3, 3);
    else if (k === "from") lo = num(word, -20, 20, DEG);
    else if (k === "to") hi = num(word, -20, 20, DEG);
    else if (k === "by") by = num(word, 0.25, 10, DEG);
    else if (k === "mach") cmd.set.mach = num(word, 0.01, 0.94);
    else if (k === "speed") cmd.speed = num(word, 1, 400, { "m/s": 1, "km/h": 1 / 3.6 });
    else if (k === "h") cmd.set.h = num(word, 0, 20_000, { m: 1, km: 1000 });
    else if (k === "beta") cmd.set.beta = num(word, -20, 20, DEG);
    else if (k === "defl") cmd.set.defl[t[i++] ?? ""] = num(word, -45, 45, DEG);
    else if (k === "ref") cmd.set.ref = [0, 1, 2].map(() => num(word, -200_000, 200_000, { mm: 1, m: 1000 })) as V3;
    else if (k === "grid") [cmd.set.half, cmd.set.nc] = (() => {
      const g = t[i++]?.match(/^(\d+)[x×](\d+)$/);
      if (!g || +g[1] < 8 || +g[1] > 60 || +g[2] < 3 || +g[2] > 16) throw new Error(tr("součinitele: síť se píše 20x8 (pásů na půl křídla 8 až 60, panelů po hloubce 3 až 16)"));
      return [+g[1], +g[2]];
    })();
    else if (k === "clmax") cmd.set.clMax = num(word, 0.3, 3);
    else if (k === "table") cmd.table = true;
    else if (k === "pic") cmd.picture = true;
    else throw new Error(tr("součinitele: slovu „{0}“ nerozumím; drak se píše až za středník", word));
  }
  const n = Math.round((hi - lo) / by);
  if (!(n >= 1 && n <= 40)) throw new Error(tr("součinitele: rozsah úhlů {0} až {1} po {2} nedává 2 až 41 řádků", lo, hi, by));
  cmd.set.alphas = Array.from({ length: n + 1 }, (_, k) => +(lo + k * by).toFixed(4));
  const own = rest.join(";").trim();
  if (own) cmd.craft = parseCraft(own);
  return cmd;
}

/** výchylky podle zapsaného i přeloženého názvu */
export function settle(c: Craft, set: AeroSet): AeroSet {
  const defl: Record<string, number> = {};
  for (const [k, v] of Object.entries(set.defl)) {
    const x = c.ctrls.find((o) => fold(o.id) === fold(k) || fold(nameOf(o.id)) === fold(k));
    if (x && (v < x.min || v > x.max)) throw new Error(tr("součinitele: výchylka {0}° části „{1}“ je mimo meze {2} až {3}°", v, nameOf(x.id), x.min, x.max));
    defl[x?.id ?? k] = v;
  }
  return { ...set, defl };
}
