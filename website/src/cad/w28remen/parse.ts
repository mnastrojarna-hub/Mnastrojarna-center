/**
 * Vlna 28, RE28-04 – příkaz `řemenový pohon …` (EN `belt drive`, DE `riementrieb`): celé zadání na jednom řádku.
 *
 *   řemenový pohon 50 kW otáčky 2400 na 1500 profil XPB řemenice 140/224 osa 500 zátěž těžká c2 1.3
 *   řemenový pohon 30 kW otáčky 1440 na 685 profil 14M zuby 38/80 délka 1778 c2 1.9
 */
import { tr } from "../i18n";
import { fold, take, type Quantity } from "../w28potrubi/units";
import { LOADS, isTiming, type BeltIn, type Load } from "./belt";
import { T_NAMES, V_NAMES } from "./rating";

type Key = "power" | "speed" | "to" | "ratio" | "profile" | "pulleys" | "teeth" | "d1" | "d2" | "z1" | "z2" | "axis" | "length" | "load" | "hours" | "hard" | "normal" | "start" | "c2" | "count" | "width";
const KEYS: Record<string, Key> = {};
const add = (k: Key, ...w: string[]) => w.forEach((x) => (KEYS[fold(x)] = k));
add("power", "výkon", "power", "leistung");
add("speed", "otáčky", "speed", "drehzahl");
add("to", "na", "to", "auf");
add("ratio", "převod", "ratio", "übersetzung");
add("profile", "profil", "řemen", "profile", "belt", "riemen");
add("pulleys", "řemenice", "pulleys", "pulley", "scheiben", "riemenscheiben");
add("teeth", "zuby", "zubů", "teeth", "zähne");
add("d1", "d1");
add("d2", "d2");
add("z1", "z1");
add("z2", "z2");
add("axis", "osa", "osová", "centre", "center", "achsabstand");
add("length", "délka", "length", "länge");
add("load", "zátěž", "load", "belastung");
add("hours", "hodin", "hodiny", "hours", "stunden");
add("start", "rozběh", "start", "anlauf");
add("hard", "těžký", "heavy", "schwer");
add("normal", "běžný", "lehký", "normal");
add("c2", "c2", "součinitel", "service", "betriebsfaktor");
add("count", "řemenů", "kusů", "belts", "stück");
add("width", "šířka", "width", "breite");

const LOAD_WORD: Record<string, Load> = {};
const load = (k: Load, ...w: string[]) => w.forEach((x) => (LOAD_WORD[fold(x)] = k));
load("light", "lehká", "light", "leicht");
load("medium", "střední", "medium", "mittel");
load("heavy", "těžká", "heavy", "schwer");
load("extreme", "extrémní", "extreme", "extrem");

const PROFILES: readonly string[] = [...V_NAMES, ...T_NAMES];
const profileOf = (s: string | undefined): BeltIn["profile"] | undefined => PROFILES.find((p) => p.toLowerCase() === (s ?? "").toLowerCase()) as BeltIn["profile"] | undefined;

export const beltUsage = () => tr("řemenový pohon 5.5 kW otáčky 1450 na 720 profil SPA osa 500 [řemenice 125/250 | zuby 32/64] [délka 1600] [zátěž lehká|střední|těžká|extrémní] [hodin 16] [rozběh těžký] [c2 1.3] [řemenů 3 | šířka 50]");

/** null = jiný příkaz; chyba zápisu = výjimka */
export function parseBeltLine(line: string): BeltIn | null {
  const w = line.trim().split(/\s+/);
  const [h, h2] = [fold(w[0]), fold(w[1] ?? "").replace(/:$/, "")];
  let i = h.replace(/:$/, "") === "riementrieb" ? 1 : (h === "remenovy" && h2 === "pohon") || (h === "belt" && h2 === "drive") ? 2 : 0;
  if (!i) {
    // nedopsaný nebo jinak pojmenovaný příkaz: ukázat zápis, ne „neznámý příkaz“
    if ((h === "remenovy" && (!h2 || h2 === "prevod")) || (h === "belt" && !h2)) throw new Error(beltUsage());
    return null;
  }
  const bad = (t: string): never => {
    throw new Error(`${tr("řemenový pohon")}: ${t} – ${beltUsage()}`);
  };
  const raw = (what: string, q: Quantity, ok: (n: number) => boolean = (n) => n > 0) => {
    const t = take(w, i, q);
    if (!t) return bad(tr("za „{0}“ chybí číslo", what));
    if (t.unit) return bad(tr("„{0}“: jednotku „{1}“ neznám", what, t.unit));
    if (!Number.isFinite(t.v) || !ok(t.v)) return bad(tr("„{0}“ má neplatnou hodnotu {1}", what, w[i]));
    i = t.next;
    return t;
  };
  const num = (what: string, q: Quantity = "none", ok?: (n: number) => boolean) => raw(what, q, ok).v;
  const whole = (what: string) => num(what, "none", (n) => Number.isInteger(n) && n > 0);
  const mm = (what: string) => num(what, "size") * 1000;
  /** výkon bez jednotky = kW; otáčky v ot/min */
  const kw = (what: string) => { const t = raw(what, "power"); return t.bare ? t.v : t.v / 1000; };
  const rpm = (what: string) => num(what, "turn") * (30 / Math.PI);
  /** `125/250` i `125 250` */
  const two = (what: string, one: (w: string) => number): [number, number] => {
    const m = /^([\d.,]+)[/x×:]([\d.,]+)$/.exec(w[i] ?? "");
    if (m) w.splice(i, 1, m[1], m[2]);
    return [one(what), one(what)];
  };
  const c: Partial<BeltIn> & { teeth?: boolean; dia?: boolean } = {};
  const set = <K extends keyof BeltIn>(k: K, v: BeltIn[K], what: string) => {
    if (c[k] !== undefined) bad(tr("„{0}“ je zadáno dvakrát", what));
    (c as BeltIn)[k] = v;
  };
  while (i < w.length) {
    const t = w[i++];
    const k = KEYS[fold(t)];
    switch (k) {
      case "power": set("p", kw(t), t); break;
      case "speed":
        set("n1", rpm(t), t);
        if (KEYS[fold(w[i] ?? "")] === "to") i++, set("n2", rpm(t), t);
        break;
      case "to": set("n2", rpm(t), t); break;
      case "ratio": {
        // „2:1“, „1:2“ i „2“
        const m = /^([\d.,]+):([\d.,]+)$/.exec(w[i] ?? "");
        if (m) i++;
        const v = m ? Number(m[1].replace(",", ".")) / Number(m[2].replace(",", ".")) : num(t);
        if (!(v > 0) || !Number.isFinite(v)) bad(tr("„{0}“ má neplatnou hodnotu {1}", t, w[i - 1]));
        set("i", v, t);
        break;
      }
      case "profile": {
        const p = profileOf(w[i]);
        if (!p) bad(tr("profil „{0}“ neznám, umím {1}", w[i] ?? "", PROFILES.join(", ")));
        i++;
        set("profile", p!, t);
        break;
      }
      case "pulleys": { const [a, b] = two(t, mm); set("w1", a, t); set("w2", b, t); c.dia = true; break; }
      case "teeth": { const [a, b] = two(t, whole); set("w1", a, t); set("w2", b, t); c.teeth = true; break; }
      case "d1": set("w1", mm(t), t); c.dia = true; break;
      case "d2": set("w2", mm(t), t); c.dia = true; break;
      case "z1": set("w1", whole(t), t); c.teeth = true; break;
      case "z2": set("w2", whole(t), t); c.teeth = true; break;
      case "axis": if (/^(vzdalenost|distance)$/.test(fold(w[i] ?? ""))) i++; set("a", mm(t), t); break;
      case "length": set("L", mm(t), t); break;
      case "load": {
        const very = /^(velmi|very|sehr)$/.test(fold(w[i] ?? "")) && !!++i;
        const l = LOAD_WORD[fold(w[i] ?? "")];
        if (!l || (very && l !== "heavy" && l !== "extreme")) bad(tr("zátěž je lehká, střední, těžká nebo extrémní, ne „{0}“", w[i] ?? ""));
        i++;
        set("load", very ? "extreme" : l, t);
        break;
      }
      case "hours": set("hours", num(t, "none", (n) => n > 0 && n <= 24), t); break;
      case "start": {
        const s = KEYS[fold(w[i] ?? "")];
        if (s !== "hard" && s !== "normal") bad(tr("rozběh je běžný, nebo těžký"));
        i++;
        set("hard", s === "hard", t);
        break;
      }
      case "c2": set("c2", num(t, "none", (n) => n >= 0.5 && n <= 10), t); break;
      case "count": set("count", whole(t), t); break;
      case "width": set("width", mm(t), t); break;
      default: {
        const p = profileOf(t);
        if (p) set("profile", p, t);
        else if (/^[\d.,]+(k?w)?$/i.test(t) && (/w$/i.test(t) || /^k?w$/i.test(w[i] ?? ""))) i--, set("p", kw(tr("výkon")), t);
        else bad(tr("nerozumím „{0}“", t));
      }
    }
  }
  if (c.p === undefined) bad(tr("chybí výkon (5.5 kW)"));
  if (c.n1 === undefined) bad(tr("chybí otáčky hnací řemenice (otáčky 1450)"));
  if (!c.profile) bad(tr("chybí profil řemene: klínové {0}, ozubené {1}", V_NAMES.join(", "), T_NAMES.join(", ")));
  if (c.n2 !== undefined && c.i !== undefined) bad(tr("zadejte jen otáčky hnané řemenice, nebo jen převod"));
  if (c.a !== undefined && c.L !== undefined) bad(tr("zadejte jen osu, nebo jen délku řemene – jedno plyne z druhého"));
  if (c.a === undefined && c.L === undefined) bad(tr("chybí osová vzdálenost (osa 500) nebo délka řemene (délka 1600)"));
  const timing = isTiming(c.profile!);
  if (timing && c.dia) bad(tr("u ozubeného řemene zadejte zuby (zuby 32/64), ne průměry"));
  if (!timing && c.teeth) bad(tr("u klínového řemene zadejte průměry (řemenice 125/250), ne zuby"));
  if (timing && c.count !== undefined) bad(tr("u ozubeného řemene zadejte šířku (šířka 50), ne počet"));
  if (!timing && c.width !== undefined) bad(tr("u klínového řemene zadejte počet (řemenů 3), ne šířku"));
  if (c.n2 === undefined && c.i === undefined && !(c.w1 && c.w2)) bad(tr("chybí otáčky hnané řemenice (na 720), převod, nebo obě řemenice"));
  if (c.w1 && c.w2 && c.i !== undefined) bad(tr("převod plyne z řemenic – zadejte jen jedno"));
  delete c.teeth;
  delete c.dia;
  return c as BeltIn;
}

/** zadání z okna jako řádek příkazu – tentýž výpočet textem */
export function beltLine(c: BeltIn): string {
  const N = (v: number) => String(Number(v.toPrecision(8)));
  const LOAD_CS: Record<Load, string> = { light: "lehká", medium: "střední", heavy: "těžká", extreme: "extrémní" };
  const t = isTiming(c.profile);
  const out = [`řemenový pohon ${N(c.p)} kW otáčky ${N(c.n1)}`];
  const put = (k: string, v: number | undefined) => void (v !== undefined && out.push(`${k} ${N(v)}`));
  put("na", c.n2);
  put("převod", c.i);
  out.push(`profil ${c.profile}`);
  if (c.w1 && c.w2) out.push(`${t ? "zuby" : "řemenice"} ${N(c.w1)}/${N(c.w2)}`);
  else {
    put(t ? "z1" : "d1", c.w1);
    put(t ? "z2" : "d2", c.w2);
  }
  put("osa", c.a);
  put("délka", c.L);
  if (c.load) out.push(`zátěž ${LOAD_CS[c.load]}`);
  put("hodin", c.hours);
  if (c.hard) out.push("rozběh těžký");
  put("c2", c.c2);
  put("řemenů", c.count);
  put("šířka", c.width);
  return out.join(" ");
}
export { LOADS };

export const BELT_COMMANDS: { cmd: string; en: string; de: string; desc: string }[] = [
  {
    cmd: "řemenový pohon 5.5 kW otáčky 1450 na 720 profil SPA osa 500 [řemenice 125/250 | d1 125 | zuby 32/64] [délka 1600] [zátěž lehká|střední|těžká|extrémní] [hodin 16] [rozběh těžký] [c2 1.3] [řemenů 3 | šířka 50]",
    en: "belt drive 5.5 kW speed 1450 to 720 profile SPA centre 500 [pulleys 125/250 | d1 125 | teeth 32/64] [length 1600] [load light|medium|heavy|extreme] [hours 16] [start heavy] [c2 1.3] [belts 3 | width 50]",
    de: "riementrieb 5.5 kW drehzahl 1450 auf 720 profil SPA achsabstand 500 [scheiben 125/250 | d1 125 | zähne 32/64] [länge 1600] [belastung leicht|mittel|schwer|extrem] [stunden 16] [anlauf schwer] [c2 1.3] [stück 3 | breite 50]",
    desc: tr("výpočet řemenového pohonu: počet klínových řemenů (SPZ, SPA, SPB, SPC, XPZ, XPA, XPB, XPC, Z, A, B, C, D) nebo šířka ozubeného HTD (5M, 8M, 14M), délka řemene, opásání, předpětí a síla na hřídel; chybějící řemenice zvolí program. Průměry jsou výpočtové v mm. Se zadaným počtem nebo šířkou řekne, jestli stačí a o kolik"),
  },
];
