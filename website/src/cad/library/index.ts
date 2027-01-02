/**
 * Knihovna normálií – registr rodin a textové vyhledávání („M8x30“, „IPE 200 L=1500“, „ložisko 6205 2RS“,
 * „šikmé kolo m2 z30 β15“, „kuželíkové ložisko 30206“, „HGR20 L500“, „příruba PN16 DN80“, „vodicí sloupek Z00 24x150“).
 *
 * Rodiny jsou rozděleny do souborů podle oblasti; každá má tabulku rozměrů, citované normy a parser (česky i anglicky,
 * bez diakritiky). Nové rodiny stačí přidat do pole LIBRARY – dialog si skupiny i tabulky sestaví sám.
 *
 * Známá zjednodušení geometrie (všechny díly se staví < ~2 s):
 *  - šikmé / šneková kola: loft natočených evolventních profilů (bez twistExtrude), šnekové kolo bez globoidního hrdla
 *  - šnek: závit jako kruhový profil (prvek spring), ne lichoběžník ZA/ZN; kuželové kolo: přímé zuby, loft hlava→pata
 *  - kuželíková a axiální ložiska: skutečné rozměry d/D/T, valivá tělesa zjednodušená; UPN bez úkosu pásnic
 *  - hliníkové profily: T-drážky jako lomená čára (bez zaoblení a vnitřních žeber), středová díra pro závit čela
 *  - pneumatika: připojovací rozměry podle norem (pneu-tables.ts), vnitřek a tvar těles jen obrys; co je zjednodušené, říká `simple`
 *
 * TODO (navazující práce, nic z toho neblokuje použití):
 *  - válečková ložiska NU/N, dvouřadá naklápěcí 22xx, ložiskové domky UCF/UCFL, samomazná pouzdra s límcem
 *  - řetěz jako sestava článků; hřídelové spojky (pružné, vlnovcové), svěrné pouzdra
 *  - normálie forem: tahače jader, zámky desek, horké trysky; Meusburger E 1300 šikmé vedení
 *  - lineární technika: vozíky MGN (miniaturní), lineární moduly, podpěrné lišty SK/SBR
 *  - hydraulické válce ISO 6020; elektro: motory IEC (B5/B14)
 *  - profily HEM, IPN, T; nerovnoramenné L v obou orientacích
 *  - import vlastních tabulek (CSV/JSON) a oblíbené sestavy („šroub + podložka + matice“ jedním klikem)
 */
import { tr } from "../i18n";
import type { CadDoc, SupplyKind } from "../types";
import { isStandardDesignation } from "../bom-model";
import { ALU_PROFILES } from "./alu-profiles";
import { BEARING_FAMILIES } from "./bearings";
import { BEARINGS2 } from "./bearings2";
import { V_BELTS } from "./belts";
import { BELTS2 } from "./belts2";
import { TIMING_BELTS } from "./belts-timing";
import { LOCKNUTS } from "./locknuts";
import { FASTENERS } from "./fasteners";
import { FASTENERS2 } from "./fasteners2";
import { GEARS } from "./gears";
import { GEARS2 } from "./gears2";
import { LINEAR } from "./linear";
import { MOLD_PARTS } from "./mold-parts";
import { MOLD2 } from "./mold2";
import { metric, norm, nums } from "./parse-util";
import { PINS } from "./pins";
import { PINS2 } from "./pins2";
import { PIPING } from "./piping";
import { PNEUMATICS } from "./pneumatics";
import { PNEU_AIR } from "./pneu-air";
import { PNEU_VALVES } from "./pneu-valves";
import { PROFILES } from "./profiles";
import { PULLEYS } from "./pulleys";
import { SPRINGS2 } from "./springs2";
import { GROUPS, defaults, withDefaults, type Family, type Group, type SearchResult, type Values } from "./types";

export type { Family, Group, ParamSchema, SearchResult, Values } from "./types";
export { GROUPS, defaults, withDefaults } from "./types";
export { norm } from "./parse-util";
import { stdAdjust, stdTokens } from "../w25fronta18/std-match";
import { noteBug } from "../w28hlaseni/quiet";

export const LIBRARY: Family[] = [...FASTENERS, ...FASTENERS2, ...PINS, ...PINS2, ...SPRINGS2, ...BEARING_FAMILIES, ...BEARINGS2, ...LOCKNUTS, ...GEARS, ...GEARS2, ...V_BELTS, ...TIMING_BELTS, ...BELTS2, ...PULLEYS, ...PROFILES, ...ALU_PROFILES, ...LINEAR, ...PNEUMATICS, ...PNEU_VALVES, ...PNEU_AIR, ...PIPING, ...MOLD_PARTS, ...MOLD2];

export const familyById = (id: string) => LIBRARY.find((f) => f.id === id);

export const byGroup = (): { group: Group; families: Family[] }[] => GROUPS.map((group) => ({ group, families: LIBRARY.filter((f) => f.group === group) })).filter((g) => g.families.length);

/** Fuzzy skóre klíčových slov rodiny (0–0.6) – pro dotazy bez rozpoznaných parametrů. */
function keywordScore(q: string, f: Family): number {
  const hay = [f.name, ...f.standards, ...f.keywords].map((s) => norm(s));
  const words = q.split(" ").filter((w) => w.length >= 2 && !/^\d/.test(w));
  if (!words.length) return 0;
  let hits = 0;
  for (const w of words) if (hay.some((h) => h.includes(w))) hits++;
  return (0.6 * hits) / words.length;
}

/** MO28-02: závit, který rodina nemá („matice m17“) – dřív se potichu použil výchozí M8 */
function missingThread(q: string, f: Family): string | undefined {
  const m = metric(q);
  const p = f.params.find((x) => x.kind === "enum" && x.options.some((o) => /^M\d/.test(o.v)));
  if (!m || p?.kind !== "enum") return undefined;
  return p.options.some((o) => o.v === m || o.v.startsWith(m + "x")) ? undefined : m;
}

/** Textové vyhledávání: vrací rodiny seřazené podle skóre s doplněnými hodnotami parametrů. */
export function search(query: string, limit = 12): SearchResult[] {
  const q = norm(query);
  if (!q) return LIBRARY.slice(0, limit).map((family) => ({ family, values: defaults(family), score: 0, designation: family.describe(defaults(family)) }));
  const out: SearchResult[] = [];
  const toks = stdTokens(q);
  for (const family of LIBRARY) {
    let score = 0;
    let values: Values = defaults(family);
    let missing: string | undefined;
    const hit = family.parse?.(q) ?? null;
    if (hit) {
      score = hit.score;
      values = withDefaults(family, hit.values);
      missing = hit.missing ?? missingThread(q, family);
    }
    const named = namedSize(q, family);
    if (named && !(family.sizes!.key in (hit?.values ?? {}))) values = withDefaults(family, { ...(family.parse?.(norm(`${family.name} ${named}`))?.values ?? {}), ...(hit?.values ?? {}), [family.sizes!.key]: named });
    const kw = keywordScore(q, family);
    score = stdAdjust(q, family.standards, Math.max(score, kw * 0.9), toks); // kolo 18 NS18-06: číslo normy rozhoduje
    if (score <= 0.05) continue;
    let designation = family.describe(values);
    try {
      designation = family.describe(values);
    } catch (bug0) {
      noteBug(bug0, "index.search");
      /* neúplné hodnoty */
    }
    out.push({ family, values, score, designation, ...(missing ? { missing } : {}) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Druh položky kusovníku podle skupiny knihovny (vlna 22, bod 19): spojovací materiál, kolíky, kroužky, pružiny, ložiska
 * a normálie forem = normálie; lineární technika, pneumatika a potrubí = nakupované (katalog); ozubení, řemenice a profily
 * (polotovar dělený na míru) = vyráběné. Rodina může mít druh vlastní (`supply`) – řemeny jsou ve skupině s řemenicemi, ale kupují se.
 */
export function librarySupply(f: Family): SupplyKind {
  if (f.supply) return f.supply;
  if (f.group === "Lineární technika" || f.group === "Pneumatika a hydraulika" || f.group === "Potrubí a příruby") return "buy";
  if (f.group === "Ozubení a řetězy" || f.group === "Řemeny a řemenice" || f.group === "Ocelové profily a trubky" || f.group === "Hliníkové profily") return "make";
  return "standard";
}

/**
 * Díl z knihovny s druhem do kusovníku: normálie a nakupované položky dostanou číslo = celé označení z knihovny
 * (`ISO 8734 – 8×30 – m6` – tolerance kolíku se neztratí) a druh; nakupované i katalogové číslo. Vyráběné díly jen druh.
 */
export function makeStandard(f: Family, v: Values): CadDoc {
  const doc = withNote(f.make(v), f);
  const kind = librarySupply(f);
  if (kind === "make") return { ...doc, supply: { kind } }; // výslovně – skupina „Normálie“ při vložení z ní normálii neudělá
  let designation = "";
  try {
    designation = f.describe(v).trim();
  } catch (bug0) {
    noteBug(bug0, "index.makeStandard");
    /* neúplné hodnoty – číslo z generátoru */
  }
  // celé označení podle normy (kolík ISO 8734 – 8×30 – m6) nahradí zkrácené číslo generátoru; jiný popis (ložisko
  // „Ložisko 6204-2RS (20×47×14)“) ne – číslo generátoru zůstane, označení jde jen tam, kde generátor číslo nemá
  const number = designation && (isStandardDesignation(designation) || !doc.props?.number?.trim()) ? designation : doc.props?.number;
  return { ...doc, ...(number ? { props: { ...(doc.props ?? {}), number } } : {}), supply: { kind, ...(kind === "buy" && number ? { catalog: number } : {}) } };
}

/** text poznámky o zjednodušení */
export const libraryNote = (simple: string): string => tr("Model z knihovny: {0}. Do výroby ho nahraďte modelem skutečného dílu.", tr(simple));
/** poznámka dílu řekne, co je na něm zjednodušené – je vidět ve vlastnostech i na výkresu */
function withNote(doc: CadDoc, f: Family): CadDoc {
  return f.simple ? { ...doc, props: { ...(doc.props ?? {}), note: libraryNote(f.simple) } } : doc;
}

const numbers = (s: string) => (s.replace(/(\d),(?=\d)/g, "$1.").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
/**
 * LT28-19: číslo z dotazu, které vybraný kus nikde nemá („KM 28“ → matice M8, „kuželíkové ložisko 140“ → 30206).
 * Srovnává se s označením, hodnotami, normami a klíčem řádku tabulky (jiný rozměr řádku – Ø16 u podložky 8 – hledanou velikost nepotvrzuje); null = všechna čísla sedí.
 */
export function strayNumber(query: string, r: SearchResult): number | null {
  const size = r.family.sizes;
  const row = size?.rows.find((x) => String(x[size.key]) === String(r.values[size.key]));
  const known = new Set(numbers([r.designation, r.family.name, ...r.family.standards.map((x) => x.replace(/-\d+/g, "")), ...Object.values(r.values).map(String), row ? String(row[size!.key]) : ""].join(" ")));
  // pevnostní třída a druh oceli rozměr nejsou (M8x30 8.8, A2-70)
  const sizes = query.replace(/(?:^|\s)(?:4\.6|4\.8|5\.6|5\.8|6\.8|8\.8|9\.8|10\.9|12\.9|[aA][245]-?(?:50|70|80)?)(?=\s|$)/g, " ");
  // „d1=125“, „z2 = 40“: číslice ve jménu parametru rozměr není
  return numbers(sizes.replace(/(^|\s)[a-zA-Z]\d(?=\s*=)/g, "$1")).find((n) => !known.has(n)) ?? null;
}

/** velikost označená písmeny na konci dotazu („DIN 2215 Z“, „ozubený řemen XL“) – bez ní by se vložil výchozí profil */
function namedSize(q: string, f: Family): string | null {
  const last = q.split(" ").pop() ?? "";
  if (!f.sizes || !/[a-z]/.test(last)) return null;
  const row = f.sizes.rows.find((r) => norm(String(r[f.sizes!.key])) === last);
  return row ? String(row[f.sizes.key]) : null;
}

/** Nejlepší shoda → hotový díl (nebo null). */
export function makeFromText(query: string): { doc: CadDoc; result: SearchResult } | null {
  const r = search(query, 1)[0];
  if (!r || r.score < 0.3 || r.missing || strayNumber(query, r) !== null) return null; // jiný rozměr místo hledaného se potichu nevloží
  // číslo v dotazu, ze kterého rodina žádný rozměr nepřečetla („EN 10255 2“) – hodnoty by byly jen výchozí
  const q = norm(query);
  if (nums(q).length && !Object.keys(r.family.parse?.(q)?.values ?? {}).length) return null;
  return { doc: makeStandard(r.family, r.values), result: r };
}

// ---------------- oblíbené a nedávné ----------------

export type LibRecent = { familyId: string; values: Values; designation: string; at: number };
const FAV = "mn-cad-lib-fav";
const REC = "mn-cad-lib-recent";

/** a2 (kolo 4): bez úložiště prohlížeče (CLI, testy) drží oblíbené a nedávné paměť po dobu běhu – `katalog …` textem */
const mem = new Map<string, string>();
const hasLs = () => typeof localStorage !== "undefined";
function read<T>(k: string, d: T): T {
  try {
    return (JSON.parse((hasLs() ? localStorage.getItem(k) : mem.get(k)) ?? "null") as T) ?? d;
  } catch {
    return d;
  }
}
function write(k: string, v: unknown) {
  try {
    if (hasLs()) localStorage.setItem(k, JSON.stringify(v));
    else mem.set(k, JSON.stringify(v));
  } catch (bug0) {
    noteBug(bug0, "index.write");
    /* ignore */
  }
}
export const loadFavorites = () => read<string[]>(FAV, []);
export function toggleFavorite(id: string): string[] {
  const f = loadFavorites();
  const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
  write(FAV, next);
  return next;
}
/** výslovné přidání / odebrání (text `katalog oblíbené přidat|odebrat`) – bez přepínání */
export function setFavorite(id: string, on: boolean): string[] {
  const f = loadFavorites().filter((x) => x !== id);
  const next = on ? [...f, id] : f;
  write(FAV, next);
  return next;
}
export const loadLibRecent = () => read<LibRecent[]>(REC, []);
export function pushLibRecent(r: Omit<LibRecent, "at">) {
  const list = loadLibRecent().filter((x) => x.designation !== r.designation);
  list.unshift({ ...r, at: Date.now() });
  write(REC, list.slice(0, 20));
}
