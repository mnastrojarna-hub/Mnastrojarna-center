/**
 * Rozbor pro balík B4 (strict-silent, CAD-HEADLESS-NAVRH.md kap. 5): řádek `přísně`, kódované chyby rozboru, třída
 * materiálu z označení a sledování nevyužitých slov voleb (`parse.unused`).
 *
 * Modul nezávisí na agent.ts (ten ho importuje); kódy jsou řetězce z registru `engine/codes.ts`.
 */
import { tr } from "./i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** chyba rozboru s kódem protokolu (např. `parse.axis`) – parseAgentText ji zapíše jako ✗ s tímto kódem */
export class CodedParseError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/* ───────────────────────── přísně [vyp] [kromě kód,…] ───────────────────────── */

const STRICT_WORDS = new Set(["prisne", "prisny", "strict", "streng"]);
const OFF_WORDS = new Set(["vyp", "vypnout", "ne", "off", "no", "aus", "nein"]);
const ON_WORDS = new Set(["zap", "zapnout", "ano", "on", "yes", "ein", "an", "ja"]);
const EXCEPT_WORDS = new Set(["krome", "except", "ausser", "außer"]);

/**
 * `přísně` / `přísně vyp` / `přísně kromě hole.depth-default,select.ambiguous` (EN `strict [off] [except …]`, DE
 * `streng [aus] [außer …]`). null = jiný příkaz. Kód výjimky smí být předpona (`hole.` = všechny `hole.*`).
 */
export function parseStrictLine(line: string): { on: boolean; except?: string[] } | null {
  const t = line.trim().split(/\s+/);
  if (!t.length || !STRICT_WORDS.has(fold(t[0]))) return null;
  let on = true;
  const except: string[] = [];
  for (let i = 1; i < t.length; i++) {
    const w = fold(t[i]);
    if (OFF_WORDS.has(w)) on = false;
    else if (ON_WORDS.has(w)) on = true;
    else if (EXCEPT_WORDS.has(w)) {
      for (const c of t.slice(i + 1).join(",").split(/[,;\s]+/)) {
        const code = c.trim().toLowerCase();
        if (!code) continue;
        if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)*\.?$/.test(code)) throw new CodedParseError("parse.error", tr("přísně kromě: „{0}“ není kód protokolu (např. hole.depth-default, select.ambiguous, hole.)", c));
        except.push(code);
      }
      break;
    } else throw new CodedParseError("parse.error", tr("přísně: neznámé slovo „{0}“ – přísně [vyp] [kromě kód,kód]", t[i]));
  }
  if (!on && except.length) throw new CodedParseError("parse.error", tr("přísně vyp nemá výjimky – přísně kromě kód,kód zapne přísný režim s výjimkami"));
  return except.length ? { on, except } : { on };
}

/* ───────────────────────── třída materiálu z označení (5.2 č. 37) ───────────────────────── */

/**
 * Třída materiálu (id z `MATERIALS` – hustota) podle normalizovaného označení; null = neznámé (hustota zůstane, ⚠
 * `material.density-assumed`). EN AW-* / Al… → hliník; 1.4xxx, X…CrNi… → nerez; 1.0xxx–1.3xxx, 1.5xxx–1.8xxx, ČSN 1x xxx,
 * S235…, C45…, 42CrMo4… → ocel; CuZn…, 2.0[2-5]xx → mosaz; Cu-ETP, 2.00xx → měď; 3.7xxx, Ti… → titan;
 * EN-GJL / GJS / GJMW, GG-25, 0.6xxx / 0.7xxx, ČSN 42 24xx → litina; NBR, FKM, EPDM… → pryž.
 */
export function materialClass(designation: string): string | null {
  // sestava s tisíci výskyty se ptá při každém překreslení na pár stejných označení (95 ms na klik)
  let r = classes.get(designation);
  if (r === undefined) {
    if (classes.size > 500) classes.clear();
    classes.set(designation, (r = classOf(designation)));
  }
  return r;
}
const classes = new Map<string, string | null>();

function classOf(designation: string): string | null {
  const raw = designation.trim();
  const s = fold(raw).replace(/^(csn|čsn|din|en|iso)\s+(?=\d)/, "").replace(/\s+/g, " ");
  const c = s.replace(/[\s-]/g, "");
  if (/^(enaw|aw)\d{4}/.test(c) || /^enac\d/.test(c) || /^al(mg|si|cu|zn|mn)/.test(c) || /^3\.[0-4]\d{3}$/.test(c)) return "hlinik";
  if (/^1\.4\d{3}$/.test(c) || /^x\d+cr(ni|mo)?\w*ni/.test(c) || /^x\d+crni/.test(c)) return "nerez";
  if (/^cuzn/.test(c) || /^cw[5-7]\d{2}[a-z]?$/.test(c) || /^2\.0[2-5]\d{2}$/.test(c) || /^ms\d{2}$/.test(c)) return "mosaz";
  if (/^cw0\d{2}[a-z]?$/.test(c) || /^(cuetp|cuofe?|cuphc|secu|ecu)/.test(c) || /^2\.00\d{2}$/.test(c)) return "med";
  if (/^3\.7\d{3}$/.test(c) || /^ti(al|6al|gr|\d|$)/.test(c)) return "titan";
  // MO28-09: niklové slitiny jen podle přesného označení; ostatní (Hastelloy, Nimonic, Monel…) mají jinou hustotu → nepoznané
  if (/^(inconel|in|alloy)?718$|^2\.4668$|^nicr19fe19nb5mo3$|^(uns)?n07718$/.test(c) && c !== "718") return "in718";
  if (/^(inconel|in|alloy)?625$|^2\.4856$|^nicr22mo9nb$|^(uns)?n06625$/.test(c) && c !== "625") return "in625";
  // Q26-14d: rychlořezná ocel – HSS, HSS-E, HSS-E-PM, HSS-PM, HSS-Co5, HSSE, PM-HSS, HS6-5-2(-5), 1.32xx / 1.33xx (hustota 8,1)
  if (/^(pm)?hss(e|pm|g|r|co\d*|\d)*$/.test(c) || /^hs\d+(\d|c)*$/.test(c) || /^1\.3[23]\d{2}$/.test(c)) return "hss";
  // vlna 27 (UK27-05)
  if (/^(en)?gj[lsmvn][a-z]*\d*/.test(c) || /^ggg?\d{2}/.test(c) || /^0\.[67]\d{3}$/.test(c) || /^4224\d{2}$/.test(c)) return "litina";
  if (/^(nbr|hnbr|fkm|fpm|epdm|vmq|cr|nr|sbr)(\d{2}(sh(ore)?a?)?)?$/.test(c)) return "pryz";
  // LT28-19: těsnicí polyuretan (manžety, stírače) – plný, 1,2 g/cm³ jako pryž; pěnu („PUR pěna“) vylučuje třída pěn
  if (/^(pur?|tpu|hpu|polyurethan?e?|polyuretan|vulkollan)((sh(ore)?a?)?\d{2}(sh(ore)?[ad]?|[ad])?)?$/.test(c)) return "pryz";
  if (/^1\.[0-35-8]\d{3}$/.test(c)) return "ocel";
  // podvozek letadla (LT28-19): oceli AISI / SAE 41xx, 43xx, 300M; vytvrditelné nerezy 15-5PH, 17-4PH, PH13-8Mo; hliníkový bronz
  if (/^(aisi|sae)?(300m|4[13][3-5]0v?)$/.test(c)) return "ocel";
  if (/^(aisi|sae)?(155ph|174ph|ph138mo)$/.test(c)) return "nerez";
  if (/^cual\d/.test(c) || /^cw30\d[a-z]$/.test(c) || /^2\.09[2-7]\d$/.test(c)) return "bronz";
  // ČSN 41 xxxx / 1x xxx (11 523, 12 050, 19 312, 14 220.3) – oceli třídy 10–19
  if (/^(41)?1\d \d{3}(\.\d+)?$/.test(s) || /^(41)?1\d{4}(\.\d+)?$/.test(c)) return "ocel";
  // kolo 18 (pravda): plech DC01…DC06 / DD11 / DX51D, třída pevnosti šroubu 4.6…12.9, pružinový drát VDSiCr / FDSiCr / TDCrV, A2-70 / A4-80
  if (/^d[cdx]\d{2}[a-z]?(\+\w+)?$/.test(c) || /^(4\.6|4\.8|5\.6|5\.8|6\.8|8\.8|9\.8|10\.9|12\.9)$/.test(c) || /^(vd|fd|td)(si)?(cr|crv|simn|sicrv|sicr)\w*$/.test(c)) return "ocel";
  if (/^(sl|sm|sh|dm|dh)$/.test(c)) return "ocel"; // třídy patentovaného drátu EN 10270-1 (pružina … materiál DH)
  if (/^(en)?10270/.test(c)) return /^(en)?102703/.test(c) ? "nerez" : "ocel"; // pružinový drát EN 10270-1/-2 ocel, -3 korozivzdorný
  if (/^a[245](50|70|80)$/.test(c)) return "nerez";
  if (c === "c24") return "smrk"; // pevnostní třída řeziva EN 338 (ocel C24 není)
  if (/^(s|e|p)\d{3}[a-z0-9+]*$/.test(c) || /^c\d{2}[a-z]?\w*$/.test(c) || /^\d{2}(cr|mn|ni|mo|si|v|crmo|nicr|mncr)\w*$/.test(c) || /^x\d+cr\w*$/.test(c) || /^(11ssmn|9smn)/.test(c)) return "ocel";
  // označení začínající normou oceli („EN 10132-4-51CrV4“ talířové pružiny, „EN 10025-2 S355J2“); EN 10088 = korozivzdorná
  const std = /(?:^|\b(?:en|iso) ?)10(\d{3})(?:-(\d))?\b/.exec(fold(raw)); // i v závorce: „patentovaný drát SH (EN 10270-1)“
  if (std && (std[1] === "088" || (std[1] === "270" && std[2] === "3"))) return "nerez";
  if (std && /^(025|083|084|089|130|132|139|149|210|219|268|270|277|305|346)$/.test(std[1])) return "ocel";
  // vlna 27: běžné oceli a slova, která dřív prošla jen díky výchozí oceli (staré soubory musí dát stejnou hmotnost)
  if (/^(100cr6|11smn\w*|l\d{3}\w*|b\d{3}[abc]?|h[cx]?\d{3}[a-z]+|gs?\d{2}(mn|cr|ni|mo)\w*|\d{2}(cr|mn|ni|mo|si|v)\w*\+\w+|\d{2,3}(crmn|crv|crsi|sicr|simn|mnb)\w*)$/.test(c)) return "ocel";
  if (/^(cuzn|cw[56]\d{2}[a-z])/.test(c)) return "mosaz";
  if (/^(cw0\d{2}[a-z]|cu)$/.test(c)) return "med";
  return metalWord(s) ?? otherClass(s, c);
}

/** kov slovem (cs / en / de): „nerezová ocel“, „konstrukční ocel S235“, „hliník“, „mosaz Ms58“ */
function metalWord(s: string): string | null {
  const has = (re: RegExp) => re.test(s);
  if (has(/vlna|vata|wool|wolle|pena|foam|vlakn|fibre|fiber/)) return null;
  if (has(/^(nerez\w*|korozivzdorna|antikoro\w*|stainless\b|edelstahl\b|rostfrei\w*|vyztuz)/)) return has(/^vyztuz/) ? "ocel" : "nerez";
  if (has(/^(rychlorezna|high speed|schnellarbeits)/)) return "hss";
  if (has(/^(\w+ )?(ocel|steel|\w*stahl)\b/)) return has(/nerez|korozivzd|stainless|edelstahl/) ? "nerez" : "ocel";
  if (has(/^(hlinik\w*|dural\w*|alumini?um\w*)\b/)) return "hlinik";
  if (has(/^(mosaz\w*|brass|messing)\b/)) return "mosaz";
  if (has(/^(med|copper|kupfer)\b/)) return "med";
  if (has(/^(titan\w*)\b/)) return "titan";
  if (has(/^(pom|acetal|delrin)\b/)) return "pom";
  return null;
}

/**
 * Vlna 27 (MG27-04): litina, bronz, plasty, sklo, dřevo, desky, beton, pryž a izolace podle běžného označení (cs / en / de).
 * Plněný nebo pěnový materiál (PA6 GF30, pěnová pryž), dvojsklo a kompozit mají jinou hustotu → null (hustotu zadá člověk).
 */
function otherClass(s: string, c: string): string | null {
  if (/(gf|cf|gk|mos)\d{1,2}\b|pen(a|ov)|foam|schaum|mikropor|dvojskl|trojskl|igu|izolacni sklo|insulat\w* glass|isolierglas|laminat|sendvic|sandwich|kompozit|composite/.test(s) && !/polystyren|\beps\b|styropor/.test(s)) return null;
  const has = (re: RegExp) => re.test(s);
  if (/^en-?gj[slmv]/.test(s) || /^gj[slmv]\d/.test(c) || has(/^(seda |tvarna )?litina\b|^(grey |gray |ductile )?cast iron\b|^gusseisen\b|^gg-?\d{2}\b|^ggg-?\d{2}\b/)) return "litina";
  if (/^cusn\d/.test(c) || has(/^(cinov\w* )?bronz\w*\b|^bronze\b/)) return "bronz";
  if (/^(pa66?|polyamid\w*|nylon)$/.test(c) || has(/^(pa ?6|polyamid|nylon)\b/)) return "pa6";
  if (has(/^(pe-?hd|hdpe|pe ?(300|500|1000)|polyet\w*|polyat\w*)\b/)) return "pe-hd";
  if (has(/^(pp(-[hc])?|polypropyl\w*)\b/)) return "pp";
  if (has(/^(pvc(-u)?|upvc)\b/)) return "pvc";
  if (has(/^(pmma|plexi\w*|acryl\w*|akryl\w*)\b/)) return "pmma";
  if (has(/^(pc|polykarbon\w*|polycarbon\w*|lexan|makrolon)\b/)) return "pc";
  if (has(/^(ptfe|teflon)\b/)) return "ptfe";
  if (has(/^abs\b/)) return "abs";
  if (has(/^(pet|pet-p|pet-g|petg)\b/)) return "pet";
  if (has(/^osb\b|^osb\d/)) return "osb";
  if (has(/preklizk|plywood|sperrholz|multiplex/)) return has(/smrk|jehlic|borov|spruce|conifer|softwood|pine|fichte|kiefer|nadel/) ? "preklizka-smrk" : "preklizka";
  if (has(/^(mdf)\b/)) return "mdf";
  if (has(/^(drevotrisk|dtd\b|dtdl\b|chipboard|particle ?board|spanplatte|laminodeska)/)) return "drevotriska";
  if (has(/^(sadrokarton|gypsum board|plasterboard|drywall|gipskarton)/)) return "sadrokarton";
  if (has(/\b(float|tabulove|kalene|tvrzene|cire)? ?sklo\b|^esg\b|^vsg\b|^(float |tempered |toughened |flat )?glass\b|\w*glas\b/) && !has(/skeln|vlakn|glasfaser|fibre|fiber|plexi/)) return "sklo";
  if (has(/\b(smrk\w*|jehlicnat\w*|spruce|softwood|fichte\w*|kvh|bsh)\b/)) return "smrk";
  if (has(/\b(dub(ov\w*)?|oak|eiche\w*)\b/)) return "dub";
  if (has(/^(zelezobeton|reinforced concrete|stahlbeton)/)) return "zelezobeton";
  if (has(/^(beton|concrete)\b/)) return "beton";
  if (has(/^(eps\b|penovy polystyren|polystyren penovy|styropor|expanded polystyrene)/)) return "eps";
  if (has(/^(epdm|nbr|sbr|pryz\w*|guma|rubber|gummi)\b/)) return "pryz";
  if (has(/^(mineralni vata|kamenna vata|skelna vata|mineral wool|mineralwolle|steinwolle)/)) return "vata";
  return null;
}

/* ───────────────────────── nevyužitá slova voleb (5.2 č. 1) ───────────────────────── */

type OptsShape = { flags: Set<string>; nums: Record<string, number[]>; words: Record<string, string[]>; free: number[]; strings: string[]; groups?: Record<string, number[][]> };

/**
 * Sledované volby příkazu: obsluha čte volby jako dřív, každé čtení hodnoty se zaznamená. `unused()` vrátí, co obsluha
 * nepřečetla: volná čísla a slova, příznaky, na které se nikdy nezeptala, a volby (klíč + hodnoty), které nečetla.
 * Čtení celého pole (find, map, join, spread) označí všechny jeho hodnoty – výsledkem jsou jen jistá nevyužitá slova.
 */
export function trackOpts<T extends OptsShape>(o: T, said: (canonical: string) => string): { opts: T; unused: () => string[] } {
  const freeSeen = new Set<number>();
  const strSeen = new Set<number>();
  const flagSeen = new Set<string>();
  const keySeen = new Set<string>();
  const valSeen = new Map<string, Set<number>>();
  const arr = <V>(a: V[], seen: Set<number>): V[] =>
    new Proxy(a, {
      get(t, p, r) {
        if (typeof p === "string" && /^\d+$/.test(p)) seen.add(Number(p));
        return Reflect.get(t, p, r);
      },
    });
  const rec = <V>(m: Record<string, V[]>): Record<string, V[]> =>
    new Proxy(m, {
      get(t, p, r) {
        if (typeof p !== "string") return Reflect.get(t, p, r);
        keySeen.add(p);
        const v = Reflect.get(t, p, r) as V[] | undefined;
        if (!Array.isArray(v)) return v;
        let s = valSeen.get(p);
        if (!s) valSeen.set(p, (s = new Set()));
        return arr(v, s);
      },
      has(t, p) {
        if (typeof p === "string") keySeen.add(p);
        return Reflect.has(t, p);
      },
      ownKeys(t) {
        for (const k of Object.keys(t)) keySeen.add(k);
        return Reflect.ownKeys(t);
      },
    });
  const flags = new Proxy(o.flags, {
    get(t, p) {
      if (p === "has") return (k: string) => (flagSeen.add(k), t.has(k));
      if (p === Symbol.iterator || p === "forEach" || p === "values" || p === "keys" || p === "entries") for (const k of t) flagSeen.add(k);
      const v = Reflect.get(t, p, t) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
  // čísla číselné volby po výskytech (`v 1 2 v 3 4 5` → groups.at, díra s více polohami – vlna 15): přečtení skupin = přečtená
  // všechna čísla volby (kontrolu počtu čísel ve skupině dělá obsluha – holePositions)
  const groups = o.groups
    ? new Proxy(o.groups, {
        get(t, p, r) {
          if (typeof p === "string") {
            keySeen.add(p);
            const v = o.nums[p];
            if (Array.isArray(v)) {
              let s = valSeen.get(p);
              if (!s) valSeen.set(p, (s = new Set()));
              for (let i = 0; i < v.length; i++) s.add(i);
            }
          }
          return Reflect.get(t, p, r);
        },
      })
    : undefined;
  const opts = { ...o, flags, nums: rec(o.nums), words: rec(o.words), free: arr(o.free, freeSeen), strings: arr(o.strings, strSeen), ...(groups ? { groups } : {}) } as T;
  const unused = (): string[] => {
    const out: string[] = [];
    o.free.forEach((n, i) => !freeSeen.has(i) && out.push(String(n)));
    o.strings.forEach((s, i) => !strSeen.has(i) && out.push(s));
    for (const f of o.flags) if (!flagSeen.has(f)) out.push(said(f));
    for (const [k, v] of Object.entries(o.nums)) {
      if (!keySeen.has(k)) out.push([said(k), ...v.map(String)].join(" "));
      else {
        const seen = valSeen.get(k);
        // čtení `length` a pak indexů: hodnoty za posledním přečteným indexem jsou čísla navíc
        if (seen && seen.size && v.length > Math.max(...seen) + 1) out.push(...v.slice(Math.max(...seen) + 1).map(String));
      }
    }
    for (const [k, v] of Object.entries(o.words)) if (!keySeen.has(k)) out.push([said(k), ...v].join(" "));
    return out;
  };
  return { opts, unused };
}
