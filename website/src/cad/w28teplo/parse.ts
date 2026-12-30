/**
 * Vlna 28, SI28-03 – příkaz `teplo …` (EN `heat`, DE `wärme`): co díl ohřívá a chladí, čas a tepelné napětí na jednom řádku.
 *
 *   teplo teplota F1 100 proudění ostatní 10 20
 *   teplo výkon F2 200 W proudění horní 25 20 čas 10 min dovoleno 120 graf
 *   teplo teplota -X 200 teplota +X 20 pevnost podpora -X
 */
import { tr } from "../i18n";
import { parseStrengthLine, type Rule, type StrengthCmd } from "../w28pevnost/parse";
import { fold, isNumber, take, type Quantity } from "../w28potrubi/units";

export type HeatBound = { kind: "temp"; rule: Rule; t: number } | { kind: "flux"; rule: Rule; /** W/m² */ q: number } | { kind: "power"; rule: Rule; /** W */ p: number } | { kind: "conv"; rule: Rule; /** W/(m²·K) */ h: number; t: number };
export type HeatCmd = {
  bounds: HeatBound[];
  /** W v celém dílu */
  source?: number;
  /** s */
  time?: number;
  start?: number;
  limit?: number;
  given: { lambda?: number; c?: number };
  /** mm */
  size?: number;
  picture: boolean;
  chart: boolean;
  /** tepelné napětí: volný díl, nebo podpory a zatížení jako u příkazu pevnost */
  stress?: { free: true } | { free: false; cmd: StrengthCmd; text: string };
};
const HEAD = new Set(["teplo", "heat", "thermal", "warme", "waerme"]);
type Key = "temp" | "flux" | "power" | "conv" | "source" | "time" | "start" | "limit" | "size" | "picture" | "chart" | "stress" | "free";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("temp", "teplota", "temperature", "temperatur");
add("flux", "tok", "flux", "wärmestrom");
add("power", "výkon", "power", "leistung");
add("conv", "proudění", "přestup", "convection", "konvektion", "wärmeübergang");
add("source", "zdroj", "source", "quelle", "wärmequelle");
add("time", "čas", "time", "zeit");
add("start", "výchozí", "počáteční", "initial", "anfang");
add("limit", "dovoleno", "dovolená", "allowed", "zulässig");
add("size", "síť", "mesh", "netz");
add("picture", "obrázek", "picture", "bild");
add("chart", "graf", "chart", "diagramm");
add("stress", "pevnost", "napětí", "strength", "stress", "festigkeit", "spannung");
add("free", "volný", "free", "frei");
const REST = new Set(["ostatni", "rest", "others", "ubrige"]);
/** „ostatní“ = plochy bez jiné podmínky */
export const isRest = (r: Rule): boolean => r.length === 1 && REST.has(fold(r[0]));

export const heatUsage = () => tr("teplo teplota <plochy> 100 | tok <plochy> 5000 [W/m2] | výkon <plochy> 200 [W] | proudění <plochy|ostatní> součinitel teplota_okolí | zdroj 50 [W] [čas 600 [s|min|h]] [výchozí 20] [dovoleno 120] [pevnost volný|podpora …]");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseHeatLine(line: string): HeatCmd | null {
  const w = line.trim().split(/\s+/);
  if (!HEAD.has(fold(w[0]).replace(/:$/, ""))) return null;
  const bad = (t: string): never => {
    throw new Error(`${tr("teplo")}: ${t} – ${heatUsage()}`);
  };
  const c: HeatCmd = { bounds: [], given: {}, picture: false, chart: false };
  let i = 1;
  const num = (what: string, q: Quantity, ok: (n: number) => boolean): number => {
    const t = take(w, i, q);
    if (!t) return bad(tr("za „{0}“ chybí číslo", what));
    if (t.unit) return bad(tr("„{0}“: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return bad(tr("„{0}“ má neplatnou hodnotu {1}", what, w[i]));
    i = t.next;
    return t.v;
  };
  const deg = (what: string) => num(what, "temp", (n) => n > -273.15 && n < 4000);
  const rule = (what: string): Rule => {
    const r: string[] = [];
    while (i < w.length && !KEYS[fold(w[i])] && !isNumber(w[i]) && !w[i].includes("=")) r.push(w[i++]);
    if (!r.length) bad(tr("za „{0}“ chybí plochy (např. horní, -X, F3;F5, válcové, ostatní)", what));
    return r;
  };
  while (i < w.length) {
    const t = w[i++];
    const kv = /^(lambda|λ|c)=(.+)$/i.exec(t);
    if (kv) {
      const v = Number(kv[2].replace(",", "."));
      if (!(v > 0)) bad(tr("„{0}“ má neplatnou hodnotu {1}", kv[1], kv[2]));
      c.given[fold(kv[1]) === "c" ? "c" : "lambda"] = v;
      continue;
    }
    switch (KEYS[fold(t)]) {
      case "temp": c.bounds.push({ kind: "temp", rule: rule(t), t: deg(t) }); break;
      case "flux": c.bounds.push({ kind: "flux", rule: rule(t), q: num(t, "flux", (n) => n !== 0) }); break;
      case "power": c.bounds.push({ kind: "power", rule: rule(t), p: num(t, "power", (n) => n !== 0) }); break;
      case "conv": {
        const r = rule(t);
        const h = num(t, "htc", (n) => n > 0);
        // „proudění +X 10“ bez teploty okolí: nedoplňuje se potichu
        if (!isNumber(w[i])) bad(tr("proudění potřebuje součinitel přestupu i teplotu okolí (proudění +X 10 20 = 10 W/m2K, 20 °C)"));
        c.bounds.push({ kind: "conv", rule: r, h, t: deg(t) });
        break;
      }
      case "source": c.source = (c.source ?? 0) + num(t, "power", (n) => n !== 0); break;
      case "time": c.time = num(t, "time", (n) => n > 0); break;
      case "start": if (KEYS[fold(w[i] ?? "")] === "temp") i++; c.start = deg(t); break;
      case "limit": if (KEYS[fold(w[i] ?? "")] === "temp") i++; c.limit = deg(t); break;
      case "size": c.size = num(t, "size", (n) => n > 0) * 1000; break;
      case "picture": c.picture = true; break;
      case "chart": c.chart = true; break;
      case "stress": {
        if (KEYS[fold(w[i] ?? "")] === "free") {
          i++;
          c.stress = { free: true };
          break;
        }
        // zbytek řádku je zadání pevnosti; obrázek a graf smějí stát i na konci
        const tail = w.slice(i).filter((x) => {
          const k = KEYS[fold(x)];
          if (k === "picture") c.picture = true;
          else if (k === "chart") c.chart = true;
          else return true;
          return false;
        });
        const cmd = parseStrengthLine(`pevnost ${tail.join(" ")}`, true)!;
        if (cmd.dT) bad(tr("ohřátí se bere z výpočtu tepla, za slovem pevnost se nezadává"));
        if (cmd.modes) bad(tr("vlastní kmity se s teplem nepočítají – zadejte je samostatně (pevnost kmity)"));
        if (cmd.size) c.size = cmd.size;
        c.stress = { free: false, cmd, text: tail.join(" ") };
        i = w.length;
        break;
      }
      default: bad(tr("nerozumím „{0}“", t));
    }
  }
  if (!c.bounds.length && !c.source) bad(tr("chybí, co díl ohřívá nebo chladí"));
  if (c.chart && !c.time) bad(tr("graf ukazuje průběh v čase – doplňte čas (čas 10 min)"));
  return c;
}

const N = (v: number) => String(Number(v.toPrecision(8)));
/** zadání zpět jako řádek příkazu (okno → protokol) */
export function heatLine(c: HeatCmd): string {
  const r = (q: Rule) => (q.every((x) => /^\d+$/.test(x)) ? q.map((x) => `F${Number(x) + 1}`).join(";") : q.join(" "));
  const w = ["teplo"];
  for (const b of c.bounds)
    w.push(b.kind === "temp" ? `teplota ${r(b.rule)} ${N(b.t)}` : b.kind === "flux" ? `tok ${r(b.rule)} ${N(b.q)}` : b.kind === "power" ? `výkon ${r(b.rule)} ${N(b.p)}` : `proudění ${r(b.rule)} ${N(b.h)} ${N(b.t)}`);
  if (c.source) w.push(`zdroj ${N(c.source)}`);
  if (c.time) w.push(`čas ${N(c.time)}`);
  if (c.start !== undefined) w.push(`výchozí ${N(c.start)}`);
  if (c.limit !== undefined) w.push(`dovoleno ${N(c.limit)}`);
  if (c.given.lambda) w.push(`lambda=${N(c.given.lambda)}`);
  if (c.given.c) w.push(`c=${N(c.given.c)}`);
  if (c.size) w.push(`síť ${N(c.size)}`);
  if (c.picture) w.push("obrázek");
  if (c.chart) w.push("graf");
  if (c.stress) w.push(c.stress.free ? "pevnost volný" : `pevnost ${[...c.stress.cmd.fixed.map((q) => `podpora ${r(q)}`), ...c.stress.cmd.slide.map((q) => `posuvná ${r(q)}`)].join(" ") || c.stress.text}`);
  return w.join(" ");
}

export const HEAT_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "teplo teplota F1 100 | tok F3 5000 | výkon F2 200 | proudění ostatní 10 20 | zdroj 50 [čas 10 min] [výchozí 20] [dovoleno 120] [lambda=50 c=470] [síť 5] [obrázek] [graf] [pevnost volný | pevnost podpora F1 …]",
    en: "heat temperature F1 100 | flux F3 5000 | power F2 200 | convection rest 10 20 | source 50 [time 10 min] [initial 20] [allowed 120] [lambda=50 c=470] [mesh 5] [picture] [chart] [strength free | strength support F1 …]",
    de: "wärme temperatur F1 100 | wärmestrom F3 5000 | leistung F2 200 | konvektion rest 10 20 | quelle 50 [zeit 10 min] [anfang 20] [zulässig 120] [lambda=50 c=470] [netz 5] [bild] [diagramm] [festigkeit frei | festigkeit lager F1 …]",
    desc: tr("teplo v dílu (metoda konečných prvků): ustálená teplota, nebo ohřev a chladnutí v čase; daná teplota ve °C, tok ve W/m2, výkon ve W, proudění = součinitel přestupu ve W/m2K a teplota okolí (klidný vzduch 5–10, ventilátor 20–100); ostatní = plochy bez jiné podmínky; pevnost volný dá roztažení, pevnost podpora … i tepelné napětí a bezpečnost"),
  },
];
