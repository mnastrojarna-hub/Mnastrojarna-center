/**
 * Vlna 28, SI28-02 – příkazy `potrubí …` (EN `pipe`, DE `rohrleitung`) a `hydraulika válec …` (EN `hydraulics cylinder`,
 * DE `hydraulik zylinder`): celé zadání na jednom řádku, jednotky za čísly.
 *
 *   potrubí voda 20 °C průtok 50 l/min průměr 25 délka 12 koleno 3 ventil kulový 2 převýšení 4 dovoleno 0,8 bar
 *   potrubí olej 46 průtok 40 l/min sání průměr 40 délka 1,5 výtlak průměr 20 délka 8 čerpadlo účinnost 85 NPSH 2
 *   hydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400 síla 40 kN
 */
import { tr } from "../i18n";
import type { CylIn } from "./cylinder";
import { ROUGH, type Fitting, type LocalId, type PipeIn, type RoughId, type Section } from "./flow";
import type { FluidSpec } from "./fluid";
import { fold, isNumber, take, type Quantity } from "./units";

export type FlowCmd = { k: "pipe"; in: PipeIn; chart: boolean } | { k: "cylinder"; in: CylIn };

type Key =
  | "water" | "oil" | "air" | "liquid" | "gas" | "temp" | "rho" | "visc" | "molar"
  | "flow" | "speed" | "pin" | "pout" | "drop" | "allow"
  | "d" | "l" | "rough" | "rise" | "section" | "suction" | "discharge"
  | "elbow" | "elbow45" | "teeRun" | "teeBranch" | "valve" | "ball" | "globe" | "angle" | "gate" | "check" | "inlet" | "exit" | "K" | "Kv" | "thread" | "round"
  | "tube" | "pump" | "eta" | "npsh" | "chart" | "max"
  | "cylinder" | "piston" | "rod" | "stroke" | "force" | "back" | "pull";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("water", "voda", "water", "wasser");
add("oil", "olej", "oil", "öl", "oel");
add("air", "vzduch", "air", "luft");
add("liquid", "kapalina", "liquid", "flüssigkeit");
add("gas", "plyn", "gas");
add("temp", "teplota", "temperature", "temperatur");
add("rho", "hustota", "density", "dichte");
add("visc", "viskozita", "viscosity", "viskosität");
add("molar", "molární", "molar");
add("flow", "průtok", "flow", "durchfluss", "volumenstrom");
add("speed", "rychlost", "velocity", "speed", "geschwindigkeit");
add("pin", "tlak", "tlaku", "pressure", "druck");
add("pout", "konec", "end", "ende");
add("drop", "rozdíl", "spád", "difference", "differenz", "druckdifferenz");
add("allow", "dovoleno", "dovolená", "allowed", "zulässig");
add("d", "D", "průměr", "vnitřní", "diameter", "durchmesser", "ø");
add("l", "L", "délka", "length", "länge");
add("rough", "drsnost", "roughness", "rauheit");
add("rise", "převýšení", "rise", "steigung", "höhe");
add("section", "úsek", "section", "abschnitt");
add("suction", "sání", "suction", "saugseite");
add("discharge", "výtlak", "discharge", "druckseite");
add("elbow", "koleno", "kolena", "koleno90", "elbow", "elbow90", "bogen", "bogen90");
add("elbow45", "koleno45", "elbow45", "bogen45");
add("teeRun", "t-přímo", "tee-run", "t-gerade");
add("teeBranch", "t-odbočka", "tee-branch", "t-abzweig");
add("valve", "ventil", "ventily", "valve");
add("ball", "kulový", "ball", "kugelhahn", "kugelventil");
add("globe", "sedlový", "globe", "sitzventil");
add("angle", "rohový", "angle", "eckventil");
add("gate", "šoupátko", "gate", "schieber");
add("check", "zpětný", "zpětná", "check", "rückschlagventil");
add("inlet", "vtok", "entrance", "einlauf");
add("exit", "výtok", "exit", "auslauf");
add("K", "k");
add("Kv", "kv");
add("thread", "závit", "závitové", "threaded", "gewinde");
add("round", "zaoblený", "rounded", "gerundet");
add("tube", "trubka", "tube", "rohr");
add("pump", "čerpadlo", "pump", "pumpe");
add("eta", "účinnost", "efficiency", "wirkungsgrad");
add("npsh", "npsh");
add("chart", "graf", "chart", "diagramm");
add("max", "max", "nejvýš");
add("cylinder", "válec", "cylinder", "zylinder");
add("piston", "píst", "piston", "kolben");
add("rod", "pístnice", "tyč", "rod", "stange");
add("stroke", "zdvih", "stroke", "hub");
add("force", "síla", "force", "kraft");
add("back", "protitlak", "back-pressure", "gegendruck");
add("pull", "tahem", "pull", "ziehend");

const HEAD_PIPE = new Set(["potrubi", "pipe", "rohrleitung"]);
const HEAD_HYD = new Set(["hydraulika", "hydraulics", "hydraulik"]);
const ROUGHS: Record<string, RoughId> = {};
const rough = (k: RoughId, ...w: string[]) => w.forEach((x) => (ROUGHS[fold(x)] = k));
rough("steel", "ocel", "ocelová", "steel", "stahl");
rough("stainless", "nerez", "nerezová", "stainless", "edelstahl");
rough("drawn", "tažená", "měď", "měděná", "drawn", "copper", "gezogen", "kupfer");
rough("plastic", "plast", "plastová", "plastic", "kunststoff");
rough("hose", "hadice", "hose", "schlauch");
rough("zinc", "pozink", "pozinkovaná", "galvanized", "verzinkt");
rough("iron", "litina", "litinová", "cast-iron", "gusseisen");
rough("rust", "zrezivělá", "rezavá", "rusty", "verrostet");

export const pipeUsage = () => tr("potrubí voda|olej 46|vzduch [20 °C] průtok 50 l/min [tlak 6 bar] průměr 25 délka 12 [koleno 3] [ventil kulový 2] [převýšení 4] [úsek průměr … délka …] [čerpadlo] [dovoleno 0,5 bar] [graf]");
export const cylUsage = () => tr("hydraulika válec 63/36 tlak 160 bar [průtok 40 l/min | rychlost 0,1 m/s] [zdvih 400] [síla 40 kN [tahem]] [protitlak 5 bar] [účinnost 95]");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseFlowLine(line: string): FlowCmd | null {
  const w = line.trim().split(/\s+/);
  const head = fold(w[0]).replace(/:$/, "");
  const hyd = HEAD_HYD.has(head);
  if (!hyd && !HEAD_PIPE.has(head)) return null;
  const key = (i: number): Key | undefined => (w[i] === undefined ? undefined : KEYS[fold(w[i])]);
  const cyl = key(1) === "cylinder";
  const usage = () => (cyl || hyd ? cylUsage() : pipeUsage());
  const bad = (t: string): never => {
    throw new Error(`${cyl || hyd ? tr("hydraulika") : tr("potrubí")}: ${t} – ${usage()}`);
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
  if (cyl) {
    const c: Partial<CylIn> = {};
    i = 2;
    const pair = /^([\d.,]+)[/x×]([\d.,]+)$/.exec(w[i] ?? "");
    if (pair) {
      [c.D, c.d] = [pair[1], pair[2]].map((s) => Number(s.replace(",", ".")) / 1000);
      i++;
    }
    while (i < w.length) {
      const t = w[i++];
      switch (KEYS[fold(t)]) {
        case "piston": c.D = num(t, "size"); break;
        // D = píst, d = pístnice
        case "d": if (t === "d") c.d = num(t, "size", (n) => n >= 0); else c.D = num(t, "size"); break;
        case "rod": c.d = num(t, "size", (n) => n >= 0); break;
        case "pin": c.p = num(t, "press"); break;
        case "back": c.back = num(t, "press", (n) => n >= 0); break;
        case "flow": c.q = num(t, "flow"); break;
        case "speed": c.v = num(t, "speed"); break;
        case "stroke": c.stroke = num(t, "size"); break;
        case "eta": c.eta = num(t, "percent", (n) => n > 0 && n <= 100) / 100; break;
        case "force": {
          c.need = { f: num(t, "force"), pull: key(i) === "pull" };
          if (c.need.pull) i++;
          break;
        }
        default: bad(tr("nerozumím „{0}“", t));
      }
    }
    if (!(c.D! > 0)) bad(tr("chybí průměr pístu a pístnice (63/36)"));
    if (c.d === undefined) bad(tr("chybí průměr pístnice (63/36)"));
    if (c.p === undefined) bad(tr("chybí tlak (tlak 160 bar)"));
    if (c.q !== undefined && c.v !== undefined) bad(tr("zadejte jen průtok, nebo jen rychlost"));
    return { k: "cylinder", in: c as CylIn };
  }
  if (hyd && (w.length === 1 || !key(1))) bad(tr("za slovem „{0}“ čekám válec, servo, akumulátor, ráz, kroky nebo kapalinu", w[0]));

  let fluid: FluidSpec | null = null;
  const c: PipeIn = { fluid: { kind: "water" }, sections: [] };
  const own: { t?: number; rho?: number; mu?: number; nu?: number; M?: number } = {};
  let chart = false;
  type Draft = Partial<Section> & { rise: number; fittings: Fitting[] };
  const secs: Draft[] = [];
  const blank = (d: Draft) => !d.tube && d.d === undefined && d.l === undefined && !d.fittings.length && !d.rise && d.eps === undefined;
  const cur = (): Draft => secs[secs.length - 1] ?? open(false);
  const open = (suction: boolean): Draft => {
    const last = secs[secs.length - 1];
    if (last && blank(last)) {
      last.suction = suction;
      return last;
    }
    secs.push({ rise: 0, fittings: [], ...(suction ? { suction } : {}) });
    return secs[secs.length - 1];
  };
  const count = (): number => (isNumber(w[i]) ? num(w[i - 1], "none", (n) => Number.isInteger(n) && n >= 1 && n <= 10_000) : 1);
  const fit = (id: LocalId, v?: number) => void cur().fittings.push({ id, n: count(), ...(v !== undefined ? { v } : {}) });
  while (i < w.length) {
    const t = w[i++];
    const k = KEYS[fold(t)];
    switch (k) {
      case "water": case "air": case "oil": case "liquid": case "gas": {
        if (fluid) bad(tr("kapalina je zadaná dvakrát"));
        fluid = { kind: k } as FluidSpec;
        if (fluid.kind === "oil") {
          if (/^(vg|iso)$/i.test(w[i] ?? "")) i++;
          if (/^vg$/i.test(w[i] ?? "")) i++;
          const m = /^(?:vg|hlp|hm|hv|hvlp)?-?(\d+)$/i.exec(w[i] ?? "");
          if (!m) bad(tr("za „{0}“ chybí třída viskozity (olej 46)", t));
          fluid.vg = Number(m![1]);
          i++;
        }
        // číslo hned za kapalinou = teplota
        if (isNumber(w[i]) && k !== "liquid" && k !== "gas") own.t = num(t, "temp", (n) => n > -273);
        break;
      }
      case "temp": own.t = num(t, "temp", (n) => n > -273); break;
      case "rho": own.rho = num(t, "density"); break;
      case "molar": own.M = num(t, "none"); break;
      case "visc": {
        const kin = take(w, i, "nu");
        if (kin && !kin.unit && !kin.bare) own.nu = num(t, "nu");
        else if (take(w, i, "mu")?.bare) bad(tr("u viskozity napište jednotku: 5 cP (dynamická) nebo 5 mm2/s (kinematická)"));
        else own.mu = num(t, "mu");
        break;
      }
      case "flow": {
        // „Nl/min“, „Nm3/h“ = normální objem plynu
        const m = /^([+-]?[\d.,]+)?n(l\/|m3\/)/i.exec((w[i] ?? "").normalize("NFKD")) ? { a: w[i].replace(/n(?=l\/|m)/i, ""), at: i } : isNumber(w[i]) && /^n(l|m3)\//.test(fold(w[i + 1] ?? "")) ? { a: w[i + 1].slice(1), at: i + 1 } : null;
        if (m) w[m.at] = m.a;
        c.q = { v: num(t, "flow"), ...(m ? { normal: true } : {}) };
        break;
      }
      case "speed":
        if (key(i) === "max") {
          i++;
          c.vmax = num(t, "speed");
        } else c.v = num(t, "speed");
        break;
      case "pin": c.pin = num(t, "press", () => true); break;
      case "pout": c.pout = num(t, "press", () => true); break;
      case "drop": if (key(i) === "pin") i++; c.drop = num(t, "press"); break;
      case "allow": c.allow = num(t, "press"); break;
      case "section": open(false); break;
      case "suction": open(true); break;
      case "discharge": open(false); break;
      case "d": {
        // druhý průměr bez slova úsek = další úsek
        const s = cur().d === undefined ? cur() : open(false);
        s.d = num(t, "size");
        break;
      }
      case "l": cur().l = (cur().l ?? 0) + num(t, "length", (n) => n >= 0); break;
      case "rise": cur().rise += num(t, "length", () => true); break;
      case "rough": {
        const r = ROUGHS[fold(w[i] ?? "")];
        if (r) i++;
        cur().eps = r ? ROUGH[r] / 1000 : num(t, "size", (n) => n >= 0);
        break;
      }
      case "elbow": {
        // „koleno 45“ je ošidné: 45 kusů, nebo 45°? Ptá se zápisem.
        if (/^45(°)?$/.test(w[i] ?? "") || /^90°$/.test(w[i] ?? "")) {
          if (w[i].startsWith("90")) i++;
          else if (w[i].endsWith("°")) {
            i++;
            fit("elbow45");
            break;
          } else bad(tr("„{0} 45“: napište koleno45 (úhel 45°), nebo jiný počet kusů", t));
        }
        const th = key(i) === "thread" && !!++i;
        fit(th ? "elbowThread" : "elbow");
        break;
      }
      case "elbow45": case "teeRun": case "teeBranch": case "exit": fit(k); break;
      case "gate": if (key(i) === "valve") i++; fit(k); break;
      case "check": if (key(i) === "valve" || /^(klapka|klappe)$/i.test(w[i] ?? "")) i++; fit("check"); break;
      case "ball": case "globe": case "angle": if (key(i) === "valve") i++; fit(k); break;
      case "valve": {
        const v = key(i);
        if (v !== "ball" && v !== "globe" && v !== "angle" && v !== "check") bad(tr("u ventilu napište druh: kulový, sedlový, rohový, zpětný – nebo Kv z katalogu"));
        i++;
        fit(v as LocalId);
        break;
      }
      case "inlet": {
        const r = key(i) === "round" && !!++i;
        fit(r ? "inletRound" : "inlet");
        break;
      }
      case "K": case "Kv": {
        const v = num(t, "none");
        fit(k, v);
        break;
      }
      case "tube": {
        const s = blank(cur()) || (cur().d === undefined && !cur().tube) ? cur() : open(false);
        s.tube = true;
        break;
      }
      case "pump": c.pump = { ...c.pump }; break;
      case "eta": c.pump = { ...c.pump, eta: num(t, "percent", (n) => n > 0 && n <= 100) / 100 }; break;
      case "npsh": c.pump = { ...c.pump, npsh: num(t, "length") }; break;
      case "chart": chart = true; break;
      default: {
        const r = ROUGHS[fold(t)];
        if (!r) bad(tr("nerozumím „{0}“", t));
        cur().eps = ROUGH[r] / 1000;
      }
    }
  }
  if (!fluid) bad(tr("chybí kapalina nebo plyn (voda, olej 46, vzduch)"));
  c.fluid = { ...fluid!, ...own } as FluidSpec;
  if (!secs.length) bad(tr("chybí průměr a délka potrubí"));
  secs.forEach((s, n) => {
    if (s.tube) return;
    if (s.d === undefined) bad(secs.length > 1 ? tr("úsek {0} nemá průměr", n + 1) : tr("chybí vnitřní průměr potrubí (průměr 25)"));
    if (s.l === undefined && !s.fittings.length) bad(secs.length > 1 ? tr("úsek {0} nemá délku", n + 1) : tr("chybí délka potrubí (délka 12 v metrech)"));
  });
  if ([c.q, c.v, c.drop].filter((x) => x !== undefined).length > 1) bad(tr("zadejte jen jedno: průtok, rychlost, nebo rozdíl tlaku"));
  if (c.q === undefined && c.v === undefined && c.drop === undefined) bad(tr("chybí průtok (průtok 50 l/min), rychlost, nebo rozdíl tlaku"));
  c.sections = secs.map((s) => ({ ...s, d: s.d ?? 0, l: s.l ?? 0 }));
  return { k: "pipe", in: c, chart };
}

export const FLOW_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "potrubí voda 20 °C průtok 50 l/min průměr 25 délka 12 [drsnost nerez] [koleno 3 | koleno45 2 | ventil kulový 1 | šoupátko | vtok | výtok | Kv 12 | K 2.5] [převýšení 4] [úsek průměr 40 délka 5] [trubka] [sání průměr 50 délka 2 výtlak …] [čerpadlo účinnost 70 NPSH 3] [tlak 6 bar] [konec 2 bar] [dovoleno 0.5 bar] [rychlost max 2] [graf]",
    en: "pipe water 20 °C flow 50 l/min diameter 25 length 12 [roughness stainless] [elbow 3 | elbow45 2 | ball valve 1 | gate | entrance | exit | Kv 12 | K 2.5] [rise 4] [section diameter 40 length 5] [tube] [suction diameter 50 length 2 discharge …] [pump efficiency 70 NPSH 3] [pressure 6 bar] [end 2 bar] [allowed 0.5 bar] [velocity max 2] [chart]",
    de: "rohrleitung wasser 20 °C durchfluss 50 l/min durchmesser 25 länge 12 [rauheit edelstahl] [bogen 3 | bogen45 2 | kugelhahn 1 | schieber | einlauf | auslauf | Kv 12 | K 2.5] [steigung 4] [abschnitt durchmesser 40 länge 5] [rohr] [saugseite durchmesser 50 länge 2 druckseite …] [pumpe wirkungsgrad 70 NPSH 3] [druck 6 bar] [ende 2 bar] [zulässig 0.5 bar] [geschwindigkeit max 2] [diagramm]",
    desc: tr("tlaková ztráta potrubí s vodou, hydraulickým olejem (olej 46 = ISO VG 46), vzduchem nebo vlastní kapalinou: rychlost, Reynolds, tření, místní ztráty, zúžení mezi úseky, čerpadlo a sání (NPSH); místo průtoku jde zadat rozdíl tlaku (rozdíl 2 bar) a průtok se dopočítá. Průměr je vnitřní v mm, délka a převýšení v m, tlaky jsou přetlaky; slovo trubka vezme průměr, délku a ohyby z ohýbané trubky v otevřeném dílu; závěr řekne, co nevyhovuje a kde"),
  },
  {
    cmd: "hydraulika válec 63/36 tlak 160 bar průtok 40 l/min [rychlost 0.1 m/s] [zdvih 400] [síla 40 kN [tahem]] [protitlak 5 bar] [účinnost 95]",
    en: "hydraulics cylinder 63/36 pressure 160 bar flow 40 l/min [velocity 0.1 m/s] [stroke 400] [force 40 kN [pull]] [back-pressure 5 bar] [efficiency 95]",
    de: "hydraulik zylinder 63/36 druck 160 bar durchfluss 40 l/min [geschwindigkeit 0.1 m/s] [hub 400] [kraft 40 kN [ziehend]] [gegendruck 5 bar] [wirkungsgrad 95]",
    desc: tr("hydraulický válec píst/pístnice v mm: síla, rychlost, čas zdvihu, průtok z druhé strany a výkon při vysouvání i zasouvání; se zadanou silou řekne, jestli tlak stačí"),
  },
];
