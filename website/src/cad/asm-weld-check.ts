/**
 * Pravidla značky svaru – JEDNO místo pro všechny cesty (vlna 24, kolo 6, stopa tc1: R4O2-4, R4O2-5, R4O2-6).
 *
 *  - **zápis textem** (`svar …` v dílu, `sestava svar …` v sestavě): metoda = číslo ISO 4063, velikost > 0, úhel úkosu
 *    0 až < 180°, počet celé číslo ≥ 1 – jinak ✗ se stejným textem v obou cestách;
 *  - **uložená data** (JSON řádek dokumentu, `otevřít`, CLI `--open`, soubor z okna): `asmWeldIssues` přepočte pravidla nad daty
 *    značek sestavy (typ, písmeno velikosti k typu, velikost, úhel, počet, délky, metoda, komponenty, duplicitní spoj / id) –
 *    data se tiše nenormalizují (symbolData by z −4 udělal výchozí hodnotu), nález jde do protokolu ⚠ `asm.weld-invalid`,
 *    do výpisu `sestava svary`, do `kontrola sestava` a do otevřených bodů výstupu výkresu (R21 – žádné „HOTOVO“);
 *  - **dotyk komponent spoje** (`asmWeldTouchIssues`): vzdálenost těles v jádře (`clearance`) nejvýš `WELD_GAP_MAX` – hlídá se
 *    i po změně polohy komponenty (vazba, `sestava komponenta … v`, tažení v okně), ne jen při vzniku značky.
 *
 * Čisté funkce bez jádra; dotyk dostane funkci `clearance` hostitele (engine: jádro CLI / prohlížeče, GUI: `cad.clearance`).
 */
import { GROOVE_ALPHA_MAX, GROOVE_BETA_MAX } from "./ext/weld-calc";
import { SYMBOL_TYPES, type SymbolKind } from "./ext/weld-symbol";
import { tr } from "./i18n";
import type { ClrReq, ClrRes } from "./clearance-types";
import type { AsmWeld, CadDoc } from "./types";
import { quiet } from "./w28hlaseni/quiet";

/** největší mezera mezi komponentami spoje [mm] (tupý svar s mezerou b; větší vzdálenost = díly se nedotýkají) */
export const WELD_GAP_MAX = 3;
/** metoda svařování: číslo ISO 4063 (111, 131, 135, 136, 141, 21 …) */
export const WELD_PROCESS_RE = /^\d{2,3}$/;
/**
 * Úhel úpravy svaru [°] – VER6-SVAR-UHEL (vlna 24, kolo 10): JEDNA mez s jádrem (ext/weld-calc.ts grooveAngleMax) pro `svar` v dílu,
 * `sestava svar … úhel`, formulář prvku, dialog Značka svaru i kontrolu načtených značek. Úkos β (½V, ½Y, K, U, 2U, J, 2J) nejvýš
 * 75°, rozevření α (V, Y, X) i značky bez úkosu (koutový, I, lemový, děrový, bodový) nejvýš 150°; v dílu větší než 0, ve značce
 * sestavy 0 = bez údaje. Dřív „0 až méně než 180°“ – text pustil 179°, stavba pak ✗ „Úhel úpravy musí být v rozsahu 0–150°“.
 */
const BEVEL = new Set(["HV", "halfV", "HY", "K", "U", "UU", "J", "JJ"]);
export const weldAngleMax = (kind: unknown): number => (typeof kind === "string" && BEVEL.has(kind) ? GROOVE_BETA_MAX : GROOVE_ALPHA_MAX);
/** `none` = 0 smí (značka sestavy bez údaje o úhlu) */
export const weldAngleOk = (v: unknown, kind: unknown, none = false): boolean => isNum(v) && (v > 0 || (none && v === 0)) && v <= weldAngleMax(kind) + 1e-9;
const KIND_WORD: Record<string, () => string> = { HV: () => "½V", halfV: () => "½V", HY: () => "½Y", UU: () => "2U", JJ: () => "2J", fillet: () => tr("koutový"), square: () => tr("lemový"), plug: () => tr("děrový"), spot: () => tr("bodový") };
/** pravidlo úhlu pro typ svaru (text hlášky zápisu i kontroly načtené značky) */
export function weldAngleRule(kind: unknown, none = false): string {
  // typ neznámý (úprava `sestava svar 1 úhel …` – typ má uložená značka): obecná mez a výjimka úkosu
  if (typeof kind !== "string" || !kind) return tr("úhel úpravy je 0 (bez údaje) až {0}° (úkos β u ½V, ½Y, K, U, 2U, J, 2J nejvýš {1}°)", GROOVE_ALPHA_MAX, GROOVE_BETA_MAX);
  const k = kind;
  const word = KIND_WORD[k]?.() ?? k;
  const what = BEVEL.has(k) ? tr("úkos β") : tr("rozevření α");
  return none ? tr("úhel úpravy {0} ({1}) je 0 (bez údaje) až {2}°", word, what, weldAngleMax(k)) : tr("úhel úpravy {0} ({1}) je větší než 0 a nejvýš {2}°", word, what, weldAngleMax(k));
}

export const weldProcessError = () => tr("svar: metoda je číslo ISO 4063 (111, 131, 135, 136, 141, 21)");
export const weldAngleError = (v: number | string, kind?: unknown, none = false) => tr("svar: {0}, ne {1}", weldAngleRule(kind, none), String(v));
export const weldSizeError = (v: number | string) => tr("svar: velikost musí být větší než 0, ne {0} – koutový a5, tupý s10, děrový / bodový Ø6", String(v));
export const weldCountError = (v: number | string) => tr("svar: počet musí být celé číslo ≥ 1, ne {0}", String(v));

/** písmena velikosti, která k typu patří (a / z koutový, Ø / c děrový a bodový, s tupé a lemový) */
export const weldPrefixesOf = (k: SymbolKind) => (k === "fillet" ? ["a", "z"] : k === "plug" || k === "spot" ? ["Ø", "c"] : ["s"]);
const kindOf = (v: unknown): SymbolKind | null => (SYMBOL_TYPES.some((t) => t.v === v) ? (v as SymbolKind) : v === "HV" ? "halfV" : null);
const kindLabel = (k: SymbolKind) => SYMBOL_TYPES.find((t) => t.v === k)?.l ?? k;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Porušení pravidel v datech jedné značky (bez normalizace – co by `symbolData` tiše nahradilo výchozí hodnotou, je nález).
 * Prázdné pole = značka platí.
 */
export function weldSymProblems(sym: Record<string, unknown> | null | undefined): string[] {
  const out: string[] = [];
  if (!sym || typeof sym !== "object") return [tr("značka bez dat svaru")];
  const kind = sym.kind === undefined ? "fillet" : kindOf(sym.kind);
  if (!kind) out.push(tr("typ „{0}“ není typ svaru (koutový, I, V, Y, X, ½V, ½Y, K, U, 2U, J, 2J, lemový, děrový, bodový)", String(sym.kind)));
  if (sym.size !== undefined && !(isNum(sym.size) && sym.size > 0)) out.push(tr("velikost {0} – musí být větší než 0", String(sym.size)));
  if (kind && typeof sym.prefix === "string" && sym.prefix && !weldPrefixesOf(kind).includes(sym.prefix)) out.push(tr("velikost {0}{1} nepatří k typu {2} ({3})", sym.prefix, isNum(sym.size) ? String(sym.size) : "", kindLabel(kind), weldPrefixesOf(kind).map((x) => `${x}…`).join(" / ")));
  if (sym.angle !== undefined && !weldAngleOk(sym.angle, kind ?? "fillet", true)) out.push(tr("úhel {0} – {1}", String(sym.angle), weldAngleRule(kind ?? "fillet", true)));
  if (sym.count !== undefined && !(isNum(sym.count) && Number.isInteger(sym.count) && sym.count >= 1)) out.push(tr("počet {0} – celé číslo ≥ 1", String(sym.count)));
  for (const [k, what] of [
    ["length", tr("délka")],
    ["pitch", tr("rozteč")],
    ["gap", tr("mezera")],
    ["rootFace", tr("otupení")],
  ] as const)
    if (sym[k] !== undefined && !(isNum(sym[k]) && (sym[k] as number) >= 0)) out.push(tr("{0} {1} – nesmí být záporná", what, String(sym[k])));
  const proc = typeof sym.process === "number" ? String(sym.process) : sym.process;
  if (proc !== undefined && proc !== "" && !(typeof proc === "string" && WELD_PROCESS_RE.test(proc.trim()))) out.push(tr("metoda „{0}“ – metoda je číslo ISO 4063 (111, 131, 135, 136, 141, 21)", String(proc)));
  return out;
}

export type AsmWeldIssue = { /** pořadí značky (0…) */ i: number; id: string; /** „svar 1 „Svar 1““ */ label: string; problems: string[] };

const labelOf = (w: AsmWeld, i: number) => tr("{0} „{1}“", i + 1, w.name ?? tr("Svar {0}", i + 1));

/** Porušení pravidel ve všech značkách svarů sestavy (data, komponenty spoje, duplicitní spoj a id) – bez jádra. */
export function asmWeldIssues(doc: CadDoc): AsmWeldIssue[] {
  if (doc.kind !== "assembly" || !doc.asmWelds?.length) return [];
  const comps = new Map((doc.components ?? []).map((c) => [c.id, c.name]));
  const out: AsmWeldIssue[] = [];
  const pairKey = (w: AsmWeld) => `${[w.a, w.b].sort().join("|")}|${w.ref ?? ""}`;
  const seenPair = new Map<string, number>();
  const seenId = new Map<string, number>();
  doc.asmWelds.forEach((w, i) => {
    const p = weldSymProblems(w?.sym);
    if (!comps.has(w.a)) p.push(tr("komponenta A „{0}“ v sestavě není", String(w.a)));
    if (!comps.has(w.b)) p.push(tr("komponenta B „{0}“ v sestavě není", String(w.b)));
    if (w.a === w.b) p.push(tr("obě strany spoje jsou komponenta „{0}“ – svar spojuje dvě různé komponenty", comps.get(w.a) ?? String(w.a)));
    const pk = pairKey(w);
    const j = seenPair.get(pk);
    if (j !== undefined) p.push(tr("týž spoj „{0}“ × „{1}“{2} jako značka {3}", comps.get(w.a) ?? String(w.a), comps.get(w.b) ?? String(w.b), w.ref ? ` ${w.ref}` : "", j + 1));
    else seenPair.set(pk, i);
    const k = seenId.get(String(w.id));
    if (k !== undefined) p.push(tr("id „{0}“ má i značka {1}", String(w.id), k + 1));
    else seenId.set(String(w.id), i);
    if (p.length) out.push({ i, id: String(w.id), label: labelOf(w, i), problems: p });
  });
  return out;
}

export type WeldClearance = (req: ClrReq) => Promise<ClrRes>;

/**
 * Dotyk komponent každé značky v poloze dokumentu: vzdálenost těles (jádro) větší než `WELD_GAP_MAX` = nález (svar spojuje díly,
 * které se nedotýkají – komponenta se po vzniku značky posunula). Značky s chybějící komponentou řeší `asmWeldIssues`.
 * Jádro bez odpovědi = žádný nález (nic se nevymýšlí; vznik značky dotyk ověřil).
 */
export async function asmWeldTouchIssues(doc: CadDoc, clearance: WeldClearance | undefined): Promise<AsmWeldIssue[]> {
  if (!clearance || doc.kind !== "assembly" || !doc.asmWelds?.length) return [];
  const comps = new Map((doc.components ?? []).map((c) => [c.id, c.name]));
  const welds = doc.asmWelds.map((w, i) => ({ w, i })).filter(({ w }) => comps.has(w.a) && comps.has(w.b) && w.a !== w.b);
  if (!welds.length) return [];
  const res = await clearance({ doc, dist: welds.map(({ w }) => ({ a: w.a, b: w.b, pose: 0, cutoff: WELD_GAP_MAX * 4 })) }).catch((bug0) => quiet(bug0, "asm-weld-check.res", null));
  const out: AsmWeldIssue[] = [];
  welds.forEach(({ w, i }, k) => {
    const r = res?.dist?.[k];
    if (!r || !(r.d > WELD_GAP_MAX)) return;
    const d = String(Math.round(r.d * 100) / 100).replace(".", ",");
    out.push({ i, id: String(w.id), label: labelOf(w, i), problems: [tr("komponenty „{0}“ a „{1}“ se nedotýkají – vzdálenost {2}{3} mm (nejvýš {4} mm); přisuňte je, nebo značku smažte (sestava svar {5} smazat)", comps.get(w.a)!, comps.get(w.b)!, r.exact ? "" : "≥ ", d, WELD_GAP_MAX, i + 1)] });
  });
  return out;
}

/** Text nálezu: „značka svaru 1 „Svar 1“: velikost -4 – …; metoda „abc“ – …“ */
export const asmWeldIssueText = (x: AsmWeldIssue) => tr("značka svaru {0}: {1}", x.label, x.problems.join("; "));

/** Všechny nálezy značek (data + dotyk), seřazené podle značky; nálezy téže značky v jednom řádku. */
export async function asmWeldAllIssues(doc: CadDoc, clearance?: WeldClearance): Promise<AsmWeldIssue[]> {
  const by = new Map<number, AsmWeldIssue>();
  for (const x of [...asmWeldIssues(doc), ...(await asmWeldTouchIssues(doc, clearance))]) {
    const hit = by.get(x.i);
    if (hit) hit.problems.push(...x.problems);
    else by.set(x.i, { ...x, problems: [...x.problems] });
  }
  return [...by.values()].sort((a, b) => a.i - b.i);
}
