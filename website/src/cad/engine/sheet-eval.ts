/**
 * Vyhodnocení listů výkresu do protokolu (CAD-HEADLESS-NAVRH.md kap. 5.2 č. 32–33, 5.3; balík B4).
 *
 * Varování listu (rovina řezu neprotíná těleso, pohledy se v měřítku nevejdou na list, ztracený pohled, detail bez
 * geometrie, vynechané Chytré kóty…) dřív viděl jen `výkres stav` nebo okno výkresu. Teď:
 * * **přísný režim** list spočítá po bloku po sobě jdoucích příkazů `výkres …` (při přepnutí listu a na konci skriptu);
 * * **normální režim** spočítá každý list, který běh měnil, jednou na konci běhu (stejné kódy, jen bez zastavení);
 * varování se přiřadí řádku posledního příkazu bloku (seznam řádků bloku v `data.lines`). Mezistavy uvnitř bloku
 * (`výkres A1` před `výkres měřítko 1:5`, popisek, který další `výkres upravit … posun=` odsune) tak nevedou k falešnému
 * nálezu ani zastavení: překryv poznámky z příkazu se ověří znovu na konci bloku (`recheckIssue`).
 *
 * Kódy nezávisí na jazyce: hlášení jádra výkresu nesou kód a druh (cad/drawing-issues.ts, vlna 15), překryv a přesah
 * rámečku jsou strojové druhy nálezu (`DrawingIssue.kind`); text bez hlášení se porovná s přeloženým klíčem
 * (`sheetWarningCode`), ne regulárním výrazem přes překlad.
 *
 * `drawingMemo` pamatuje poslední výsledky jádra pro tentýž dokument, popis a volby listu: vyhodnocení bloku a pozdější
 * export PDF (CLI `--formats`) téhož listu se nepočítají dvakrát (projekce sestavy trvá desítky sekund).
 */
import { sheetPlaces, sheetPlacesText } from "../w28vazba/mista-listu";
import { breathe } from "../w28rychlost/breathe";
import type { DrawingCompute, DrawingExtras } from "../drawing-agent";
import { missingBlobs } from "../blobs";
import { DIM_AUX_KEY, DIM_CHAIN_CONFLICT_KEY, DIM_CHAIN_KEY, DIM_DETACHED_KEY, DIM_DUP_KEY, DIM_UNBOUND_KEY, DIMS_INCOMPLETE_KEY, SECTION_MISS_BADGE, isTextOfKey, issuesOf, type DrawingIssue } from "../drawing-issues";
import { getLang, tr } from "../i18n";
import type { CadDoc, DrawingAnnotation } from "../types";
import { packable, withinPolys } from "../w28rychlost/big-sheet";
import { warmDoc } from "../w28rychlost/warm-asm";
import { contentKey } from "../w28pamet/content-key";
import { codeDef, codeText, type Code, type CodeLevel } from "./codes";
import type { KernelApi } from "./kernel";

type MemoEntry = { key: string; kernel: Pick<KernelApi, "drawing">; res: Awaited<ReturnType<DrawingCompute>> };
let memo = { limit: 4, entries: [] as MemoEntry[] };

/** CLI znovu použije spočítané listy při výstupu stejného běhu, včetně listů součástí sestavy. */
export function drawingMemoScope(): () => void {
  const prev = memo;
  memo = { limit: 16, entries: [] };
  return () => void (memo = prev);
}

/** výsledek jádra pro list s pamětí posledních výsledků (stejný vstup = stejný list) */
export function drawingMemo(kernel: Pick<KernelApi, "drawing">): DrawingCompute {
  const scope = memo;
  return async (doc, meta, opts) => {
    // klíč jako mezipaměť tělesa výkresu v jádře (kernel-ops „drawing“) + popis a volby listu: poznámky a kóty listu
    // (annotations) výsledek jádra nemění – vyhodnocení bloku po `kótovat …` tak použije list spočítaný tím příkazem
    if (missingBlobs(doc).length) return kernel.drawing(doc, meta, opts);
    // součásti velké sestavy se v okně otisknou po kouscích (VE28-02)
    const big = packable(doc);
    const parts = big ? await (await import("../w28rychlost/doc-parts")).partKeys(big, () => breathe(12)) : doc.components;
    const key = contentKey([getLang(), doc.features, doc.variables, doc.bindings, doc.configs, doc.activeConfig, doc.bodies, doc.kind ?? "part", parts, doc.mates, doc.material, meta, opts]);
    const matches = (m: MemoEntry) => m.kernel === kernel && m.key === key;
    const hit = scope.entries.find(matches);
    if (hit) {
      if (scope.entries[0] !== hit) scope.entries = [hit, ...scope.entries.filter((m) => m !== hit)]; // naposledy použitý list vypadne poslední
      return hit.res;
    }
    await breathe();
    const res = await kernel.drawing(doc, meta, opts);
    scope.entries = withinPolys([{ key, kernel, res }, ...scope.entries.filter((m) => !matches(m))], (m) => m.res.polys?.length ?? 0, scope.limit);
    return res;
  };
}
/** zapomene výsledky (testy, uvolnění paměti) */
export const clearDrawingMemo = (): void => void (memo.entries = []);

/** kód varování listu podle textu jádra (drawing.ts) – porovnáním s přeloženým klíčem, stejně v cs/en/de */
export function sheetWarningCode(text: string): Code {
  if (isTextOfKey(text, SECTION_MISS_BADGE)) return "drawing.section-miss";
  if (isTextOfKey(text, DIMS_INCOMPLETE_KEY)) return "drawing.dims-incomplete"; // kontrola kót (bod 18)
  if (isTextOfKey(text, DIM_DETACHED_KEY)) return "drawing.dim-detached"; // ruční kóta po změně modelu (bod 20)
  if (isTextOfKey(text, DIM_UNBOUND_KEY)) return "drawing.dim-detached"; // rameno úhlové kóty mimo hranu / osu od vložení (R4O1-19)
  // závorky a řetězce kót (vlna 24, R18 – cad/drawing-dimrules.ts)
  if (isTextOfKey(text, DIM_AUX_KEY)) return "drawing.dim-aux-functional";
  if (isTextOfKey(text, DIM_CHAIN_KEY)) return "drawing.dim-chain-closed";
  if (isTextOfKey(text, DIM_CHAIN_CONFLICT_KEY)) return "drawing.dim-chain-conflict";
  if (isTextOfKey(text, DIM_DUP_KEY)) return "drawing.dim-duplicate"; // vlna 24, kolo 6 (vd1)
  return "drawing.warning";
}

/** kód nálezu příkazu výkresu (kód hlášení z cad/drawing-issues.ts; překryv i přesah rámečku = drawing.overlap) */
export const issueCode = (i: Pick<DrawingIssue, "kind" | "code" | "text">): Code => (i.kind === "overlap" || i.kind === "frame" ? "drawing.overlap" : i.kind === "section-miss" ? "drawing.section-miss" : i.code === "drawing.warning" ? sheetWarningCode(i.text) : i.code);

/** argumenty textu kódu: řez mimo těleso = jen název listu, ostatní název listu a text */
export const issueArgs = (code: Code, sheet: string, text: string): (string | number)[] => (code === "drawing.section-miss" ? [sheet] : [sheet, text]);

/** nález listu do protokolu: kód, úroveň (řez mimo těleso = ✗), text a strojová data hlášení (rozsah odsazení řezu …) */
export type SheetIssue = { code: Code; sheet: string; text: string; level?: CodeLevel; data?: Record<string, unknown> };

/** název listu do protokolu (název, jinak „list N“) */
export const sheetLabel = (doc: CadDoc, idx: number) => doc.drawings?.[idx]?.name || tr("list {0}", idx + 1);

const TOL_RULE_CODES = new Set<string>(["drawing.title-tolerances-missing", "drawing.dim-tol-unstructured", "drawing.dim-untoleranced-functional", "drawing.fit-nonstandard", "drawing.thread-class-missing"]);

/** hlášení výkresu (cad/drawing-issues.ts) jako nález listu `sheet` */
export function sheetIssue(i: DrawingIssue, sheet: string): SheetIssue {
  const code = issueCode(i);
  // kód s výchozí úrovní ✗ (chyba příkazu agenta – vlna 23) jako nález listu: úroveň hlášení (⚠ / ℹ)
  // pravidla R9–R11 (drawing-tolrules): ℹ (soubor z disku, odhad z geometrie) zůstává ℹ – nesmí se z něj stát ⚠
  // R12 (kolo 4, OPP2-17): rozpracovaný výkres podle předlohy agenta je ℹ (✗ až export) – ℹ musí zůstat ℹ
  const own = (i.level !== "error" && codeDef(code)?.level === "error") || (i.level === "note" && (TOL_RULE_CODES.has(code) || code === "drawing.ref-unverified")) ? { level: i.level } : {};
  return { code, sheet, text: i.text, ...(code === "drawing.section-miss" || i.level === "error" ? { level: "error" as const } : own), ...(i.data ? { data: i.data } : {}) };
}

/**
 * Text záznamu nálezu listu: text kódu (název listu, u varování i text jádra); u řezu mimo těleso navíc přesný důvod
 * s rozsahem odsazení z hlášení jádra (vlna 15, B5), když se liší od stručného odznaku.
 */
export function sheetIssueText(x: Pick<SheetIssue, "code" | "sheet" | "text">): string {
  const base = codeText(x.code, ...issueArgs(x.code, x.sheet, x.text));
  return x.code === "drawing.section-miss" && x.text && !isTextOfKey(x.text, SECTION_MISS_BADGE) ? `${base} – ${x.text}` : base;
}

/** týž nález listu (kód, dokument a text bez upřesnění důvodu) – protokol ho neopakuje */
export const sameSheetFinding = (a: { code?: string; doc?: string; text: string }, b: { code?: string; doc?: string; text: string }): boolean =>
  a.code === b.code && a.doc === b.doc && (a.text === b.text || a.text.startsWith(`${b.text} – `) || b.text.startsWith(`${a.text} – `));

/** od kolika komponent se ✗ pravidel textu listu sestavy hlásí před výpočtem geometrie (Q26-13) – malé sestavy beze změny */
export const EARLY_TEXT_CHECK_COMPONENTS = 30;

/**
 * Spočítá list `idx` dokumentu (s kusovníkem a pozicemi sestavy – `extras`) a vrátí jeho hlášení jako záznamy s kódem:
 * strukturovaná hlášení jádra (cad/drawing-issues.ts: řez mimo těleso, pohledy se nevejdou, ztracený pohled, tabulka děr
 * přes pohled, ostatní varování) a vynechané Chytré kóty (jeden záznam za list). Bez listů / 2D výkres → prázdný seznam.
 */
export async function evaluateSheet(doc: CadDoc, idx: number, compute: DrawingCompute, extras: () => Promise<DrawingExtras>, o2: { knownTexts?: Iterable<string>; ref?: boolean } = {}): Promise<SheetIssue[]> {
  if (doc.kind === "draft" || !doc.drawings?.length) return [];
  const s = doc.drawings[idx];
  if (!s) return [];
  const { sheetMeta, sheetOptions, notesSheetIssues: textIssues } = await import("../drawing-agent");
  const o = sheetOptions(s);
  const name = sheetLabel(doc, idx);
  // Q26-13: pravidla textu (názvy, razítko, buňky kusovníku, poznámky) geometrii nepotřebují – u velké sestavy se jejich ✗
  // ohlásí PŘED stavbou kusovníku a výpočtem pohledů (dřív STOP až po desítkách minut výpočtu listu, který se pak zahodil)
  const comps = doc.kind === "assembly" ? (doc.components?.length ?? 0) : 0;
  if (comps >= EARLY_TEXT_CHECK_COMPONENTS) {
    const pre = textIssues(doc, idx).filter((i) => i.level === "error");
    if (pre.length) {
      const out = pre.map((i) => sheetIssue(i, name));
      out[0] = { ...out[0], text: tr("{0} – geometrie listu sestavy ({1} komponent) se kvůli tomu nepočítala; po opravě textu se list vyhodnotí celý", out[0].text, comps) };
      return out;
    }
  }
  const ex = await extras();
  await warmDoc(doc); // razítko nese revizi modelu: u velké sestavy po kouscích (VE28-02)
  await breathe();
  const meta = sheetMeta(doc, s, idx, ex);
  await breathe();
  const res = await compute(doc, meta, o);
  const out: SheetIssue[] = issuesOf(res).map((i) => sheetIssue(i, name));
  // celkový rozměr, který Chytré kóty neumístily, ale list ho má jako vlastní kótu (výkres doplnit kóty / ruční): ne „vynecháno“
  // (týž text jde do otevřených bodů výstupu – cad/drawing-openpoints.ts)
  const { smartSkippedText } = await import("../drawing-openpoints");
  // šikmá díra / kužel, které Chytré kóty vynechaly, ale list je kryje (pomocný pohled podél osy, kontrola kót R8 bez chybějící
  // položky – M1-18): ne „vynecháno“ (jinak by list zůstal PRACOVNÍ i po úplném okótování)
  let covered: Set<string> | undefined;
  if (o.dimensions === "smart" && (res.smart?.report.angSkipped?.length || res.smart?.report.axSkipped?.length || res.smart?.report.featSkipped?.length)) {
    const [{ mergeSmart }, { sheetDimCheck, skipCovered }, { withAnnotations }] = await Promise.all([import("../drawing-agent"), import("../drawing-dimcheck"), import("../drawing")]);
    const anns = mergeSmart(s.annotations, o, res.smart, false, res.views)?.annotations ?? s.annotations;
    covered = skipCovered(res.smart.report, res.views, anns, sheetDimCheck(doc, withAnnotations(res, anns), anns, o));
  }
  const skipped = smartSkippedText(s.annotations, res, o, covered);
  if (skipped) out.push({ code: "drawing.warning", sheet: name, text: skipped });
  // kontrolní výkres (R12, příloha protokolu 1 : 1): úplnost kót R8 a pravidla výrobního výkresu se na něj nevztahují –
  // kóty předlohy porovná protokol (kolo 4, OPP2-18)
  const { isControlSheet } = await import("../reference/print");
  const ctl = isControlSheet(doc, s);
  await breathe();
  // kontrola kót pro výrobu: úplnost, tolerance a řetězce kót
  if (!ctl) out.push(...(await dimSheetIssues(doc, s, res, o)).map((i) => sheetIssue(i, name)));
  await breathe();
  // ruční kóty, které po změně modelu neodpovídají geometrii (vlna 22, bod 20): ⚠ drawing.dim-detached – jinak „✓ bez nálezů“ nad visící kótou
  const det = await dimAttachSheetIssue(s, res, o);
  if (det) out.push(sheetIssue(det, name));
  // výkres podle předlohy bez platného úplného protokolu 1 : 1 (vlna 24, R12): ✗ list agenta, ⚠ člověk
  const [{ refIssue, refStateQuick }, { agentSheet }] = await Promise.all([import("../reference/gate"), import("../drawing-dimcheck")]);
  const ri = o2.ref === false ? null : refIssue(doc, s, agentSheet(s), await refStateQuick(doc, compute as never, extras));
  if (ri) out.push(sheetIssue(ri, name));
  // list nepřepočítaný po změně modelu, jehož ruční kóty změna zasáhla (vlna 24, R15): ⚠ drawing.outdated – „výkres přepočítat“
  // (export listu agenta ✗); osiřelé kóty hlásí drawing.dim-detached výše
  const { outdatedIssue, pendingOf, sheetOutdated } = await import("../drawing-recompute");
  const od = sheetOutdated(doc, s);
  const moved = od ? pendingOf(res.views, s.annotations).moved : [];
  if (od && moved.length) out.push(sheetIssue(outdatedIssue(s, od, moved), name));
  await breathe();
  // překryvy celého listu (vlna 22, bod 17): balónky, odkazy, texty, kóty, geometrie, tabulky, rám → ⚠ drawing.overlap s počtem a radou
  const ov = await sheetOverlapIssue(doc, s, res, o, o2.knownTexts, { idx, compute, extras: await extras() });
  if (ov) out.push(sheetIssue(ov, name));
  await breathe();
  // odkazová čára poznámky přes jiný pohled / izometrii / přes půl listu (C2, vlna 24 kolo 3) → ⚠ drawing.overlap
  const { leaderIssue } = await import("../drawing-notes-place");
  const li = leaderIssue(res, s.annotations, s.id);
  if (li) out.push(sheetIssue(li, name));
  await breathe();
  // pravidla poznámek výkresu (vlna 23, R1/R4/R5/R7): ⚠ za text agenta, ℹ za ruční text – žádné „✓ bez nálezů“ nad
  // výkresem s 10 poznámkami, s tvrdostí v poznámce nebo s listem jen s poznámkami
  const { notesSheetIssues } = await import("../drawing-agent");
  for (const i of notesSheetIssues(doc, idx, res)) out.push(sheetIssue(i, name));
  return out;
}

/** výsledky kontroly překryvů listů v tomto běhu: id listu → otisk stavu listu a počet překryvů (řádek D `overlaps=`) */
const overlapMemo = new Map<string, { key: string; total: number }>();
/** otisk listu pro kontrolu překryvů (revize modelu + volby, údaje a poznámky listu) */
function sheetKey(doc: CadDoc, s: NonNullable<CadDoc["drawings"]>[number]): string {
  const txt = JSON.stringify([doc.features, doc.components, doc.mates, s.options, s.meta, s.annotations]);
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 0x01000193) >>> 0;
  return `${txt.length}:${h.toString(16)}`;
}
/** součet překryvů na listech dokumentu, když byly v tomto běhu zkontrolované všechny (jinak null – „nezkontrolováno“) */
export function sheetOverlapsOf(doc: CadDoc): number | null {
  if (!doc.drawings?.length) return null;
  let n = 0;
  for (const s of doc.drawings) {
    const m = overlapMemo.get(s.id);
    if (!m || m.key !== sheetKey(doc, s)) return null;
    n += m.total;
  }
  return n;
}
/** zapomene výsledky kontroly překryvů (nový běh CLI, testy) */
export const clearOverlapMemo = (): void => overlapMemo.clear();

/** kontrola překryvů hotového listu (poznámky listu se sloučenými Chytrými kótami jako ve `výkres stav`) → hlášení nebo null */
export async function sheetOverlapIssue(doc: CadDoc, s: NonNullable<CadDoc["drawings"]>[number], res: Awaited<ReturnType<DrawingCompute>>, o: ReturnType<typeof import("../drawing-agent").sheetOptions>, knownTexts: Iterable<string> = [], fix?: { idx: number; compute: DrawingCompute; extras: DrawingExtras }): Promise<DrawingIssue | null> {
  const [{ mergeSmart }, { fullOverlaps }, { withoutKnownTexts }, { withAnnotations }] = await Promise.all([import("../drawing-agent"), import("../w26vykres/frame-gap"), import("../drawing-overlaps"), import("../drawing")]);
  let anns = s.annotations;
  if (o.dimensions === "smart" && res.smart) anns = mergeSmart(anns, o, res.smart, false, res.views)?.annotations ?? anns;
  const all = fullOverlaps(withAnnotations(res, anns)); // MO28-63: stejný počet jako hodnocení listu
  await breathe();
  overlapMemo.set(s.id, { key: sheetKey(doc, s), total: all.total }); // řádek D `overlaps=` = všechny překryvy listu
  // poznámky, jejichž překryv / přesah už ohlásil příkaz výkresu (s id poznámky), se v hlášení listu neopakují
  const ov = withoutKnownTexts(all, knownTexts);
  const text0 = await (await import("../w25drw6/overlap-fix")).overlapIssueWithFix(ov, res, anns, s.annotations); // kolo 15 (drw6): id listu aN + ověřená oprava
  // kolo 17a (w25k17z/overlap-layout-fix.ts): formát / měřítko listu jen jako příkaz ověřený zkouškou (překryvů ubude)
  const text = fix ? await (await import("../w25k17z/overlap-layout-fix")).withLayoutFix(text0, doc, fix.idx, fix.compute, fix.extras, all.total) : text0;
  const places = sheetPlaces((await (await import("../w25drw6/overlap-fix")).withSheetIds(ov, s.annotations)).hits, res, s); // ZV28-07: list, pohled a poloha každého místa
  return text ? { level: "warn", code: "drawing.overlap", kind: "sheet-overlap", text: `${text}; ${sheetPlacesText(places)}`, sheetId: s.id, data: { places, total: ov.total, byKind: ov.byKind, crossings: ov.crossings, balloons: ov.balloons } } : null;
}

/** hlášení kontroly kót listu (poznámky listu se sloučenými Chytrými kótami jako ve `výkres stav`) */
async function dimSheetIssues(doc: CadDoc, s: NonNullable<CadDoc["drawings"]>[number], res: Awaited<ReturnType<DrawingCompute>>, o: ReturnType<typeof import("../drawing-agent").sheetOptions>): Promise<DrawingIssue[]> {
  const [{ mergeSmart }, { sheetDimCheck, dimCheckIssues, agentSheet, dimAuxGuard }, { withAnnotations }, { tolRuleIssues }, { dimRuleSheetIssues }] = await Promise.all([import("../drawing-agent"), import("../drawing-dimcheck"), import("../drawing"), import("../drawing-tolrules"), import("../drawing-dimrules")]);
  let anns = s.annotations;
  if (o.dimensions === "smart" && res.smart) anns = mergeSmart(anns, o, res.smart, false, res.views)?.annotations ?? anns;
  // R8 (vlna 24): list agenta s neúplnými kótami = ✗ (člověk ⚠); R9–R11: hlavička, tolerance, uložení, závity (drawing-tolrules.ts);
  // R16 (kolo 3): střed oblouku neurčen – stejně
  const { centerCheck, centerIssues } = await import("../drawing-centers");
  const wr = withAnnotations(res, anns);
  const dc = sheetDimCheck(doc, wr, anns, o);
  // vlna 24 (stopa d): detail bez kót (C1), Ø na soustředných kružnicích (C4), list sestavy (B08) – cad/drawing-sheetcheck.ts
  const { sheetExtraIssues } = await import("../drawing-sheetcheck");
  return [
    ...dimCheckIssues(dc, { sheetId: s.id, agent: agentSheet(s) }),
    ...centerIssues(dc ? centerCheck(wr.views, anns, o) : null, { sheetId: s.id, agent: agentSheet(s) }),
    ...tolRuleIssues(doc, s, res, anns, dc, { agent: agentSheet(s) }),
    ...sheetExtraIssues(doc, s, wr, anns, o, { agent: agentSheet(s), parts: false }),
    ...dimRuleSheetIssues(res.views, anns, o, s, dimAuxGuard(doc, wr, anns, o, dc)),
  ];
}

/** ruční kóty listu po změně modelu (poznámky se sloučenými Chytrými kótami – id jako ve `výkres stav`) → hlášení nebo null */
async function dimAttachSheetIssue(s: NonNullable<CadDoc["drawings"]>[number], res: Awaited<ReturnType<DrawingCompute>>, o: ReturnType<typeof import("../drawing-agent").sheetOptions>): Promise<DrawingIssue | null> {
  const [{ mergeSmart }, { dimAttachIssue }] = await Promise.all([import("../drawing-agent"), import("../drawing-dim-attach")]);
  let anns = s.annotations;
  if (o.dimensions === "smart" && res.smart) anns = mergeSmart(anns, o, res.smart, false, res.views)?.annotations ?? anns;
  return dimAttachIssue(res.views, anns, o, s.id);
}

/**
 * Překryv / přesah rámečku poznámky z příkazu výkresu na konci bloku znovu: poznámka (táž, neupravená) na listu `sheetId`
 * pořád přesahuje nebo se překrývá → true. Poznámka upravená dalším příkazem (nový objekt) nebo smazaná → false (nález
 * upraveného stavu ohlásil ten příkaz sám).
 */
export async function recheckIssue(doc: CadDoc, issue: DrawingIssue, compute: DrawingCompute, extras: () => Promise<DrawingExtras>): Promise<{ present: boolean; sheet: string }> {
  const idx = doc.drawings?.findIndex((s) => s.id === issue.sheetId) ?? -1;
  const s = idx >= 0 ? doc.drawings![idx] : undefined;
  const ann = issue.ann;
  if (!s || !ann || !s.annotations.includes(ann)) return { present: false, sheet: "" };
  const [{ sheetMeta, sheetOptions }, { outsideFrame, overlappingTexts }] = await Promise.all([import("../drawing-agent"), import("../drawing-marks")]);
  const res = await compute(doc, sheetMeta(doc, s, idx, await extras()), sheetOptions(s));
  const others: DrawingAnnotation[] = s.annotations.filter((a) => a !== ann);
  const present = issue.kind === "frame" ? outsideFrame(res, ann) : overlappingTexts(res, others, ann).length > 0;
  return { present, sheet: sheetLabel(doc, idx) };
}
