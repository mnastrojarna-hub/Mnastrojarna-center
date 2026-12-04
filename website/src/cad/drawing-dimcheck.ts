/**
 * Kontrola kót listu (vlna 22, bod 18) nad výsledkem výkresu: spojení čisté kontroly (cad/dim-complete.ts) s listem výkresu
 * (pohledy, poznámky listu, texty, tabulka děr, volby) a hlášení pro protokol:
 * ⚠ `drawing.dims-incomplete` (chybí velikost / poloha prvku), ⚠ `drawing.tolerance-missing` (funkční prvek bez tolerance),
 * ℹ `drawing.tol-nonfunctional` (přesná tolerance na rozměru, který není funkční). Stejné pro `výkres stav`, vyhodnocení
 * listu na konci bloku / běhu, export a okno výkresu.
 */
import type { DrawingOptions, DrawingResult, PlacedView } from "./drawing";
import { makeManualDim } from "./drawing-marks";
import { DIMS_INCOMPLETE_KEY, type DrawingIssue } from "./drawing-issues";
import { checkSheet, dimsIncomplete, isMissing, itemText, missingItems, projQ, suggestDim, type DimCompleteResult, type DimReq, type DimSuggestion } from "./dim-complete";
import { annToSheet } from "./drawing";
import { centerCheck } from "./drawing-centers";
import { dimRuleIssues } from "./drawing-dimrules";
import { tr } from "./i18n";
import { CodedError } from "./engine/codes";
import { uid, type CadDoc, type DrawingAnnotation, type DrawingDoc, type Vec2, type Vec3 } from "./types";

/** kontrola listu; sestava, 2D výkres a prázdný díl → null (kontrola zná jen díly z historie prvků) */
export function sheetDimCheck(doc: CadDoc, res: Pick<DrawingResult, "views" | "texts" | "holes" | "brep">, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>): DimCompleteResult | null {
  if (doc.kind === "assembly" || doc.kind === "draft" || !doc.features.length) return null;
  // list záměrně bez kót (`kótovat nic`, žádná kóta ani popis díry) u dílu, jehož kóty nese jiný list (detaily, řezy na 2. listu):
  // tady se úplnost nekontroluje – řekne to „nezkontrolováno“ s listem, který kóty nese; úplnost hlásí ten list. Jediný list
  // dílu bez kót se kontroluje dál (⚠ kóty neúplné).
  const dimmed = (x: { options?: unknown; annotations?: readonly DrawingAnnotation[] }) => ((x.options as Partial<DrawingOptions> | undefined)?.dimensions ?? "auto") !== "none" || (x.annotations ?? []).some((a) => a.type === "dim" || a.type === "callout");
  // kóty a popisy v detailu (vazba na list – vlna 24, C1) nedělají z listu list s kótami dílu
  if (o.dimensions === "none" && !anns.some((a) => (a.type === "dim" || a.type === "callout") && a.view !== "sheet")) {
    const other = (doc.drawings ?? []).find((x) => dimmed(x));
    if (other) return { items: [], size: { ok: 0, total: 0 }, pos: { ok: 0, total: 0 }, aux: [], unchecked: [tr("list bez kót – rozměry dílu nese list „{0}“", other.name || tr("list {0}", (doc.drawings ?? []).indexOf(other) + 1))], baked: false, brep: false, overridden: [], tol: { marked: 0, ok: 0, missing: [], over: [] } };
  }
  return checkSheet({
    doc,
    views: res.views,
    annotations: anns,
    dimensions: o.dimensions,
    texts: res.texts,
    holeRows: res.holes ?? [],
    dimFunctional: o.dimFunctional ?? [],
    ...(res.brep ? { brep: res.brep } : {}),
  });
}

const itemShort = itemText;

/** text hlášení neúplných kót: počet a seznam (nejvýš 6) */
export function incompleteText(r: DimCompleteResult): string {
  const miss = missingItems(r);
  const list = miss.slice(0, 6).map(itemShort).join("; ") + (miss.length > 6 ? tr("; a dalších {0}", miss.length - 6) : "");
  const over = r.overridden?.length ? tr(" · ručně přepsaný text kóty se nepočítá (R13): {0}", r.overridden.map((o) => `„${o.text}“`).join(", ")) : "";
  // R13 (vlna 24, kolo 4): přepsaná hodnota je neshoda, i když položku pokrývá jiná kóta – opravte text / předponu / příponu
  if (!miss.length && r.overridden?.length) return tr("ručně přepsaná hodnota kóty (R13 – hodnota není z modelu): {0} – vraťte hodnotu z modelu (výkres upravit <kóta> text=\"\" přípona=\"\")", r.overridden.map((o) => `„${o.text}“`).join(", "));
  return tr("chybí {0} (velikosti {1}/{2}, polohy {3}/{4}): {5}", miss.length, r.size.ok, r.size.total, r.pos.ok, r.pos.total, list) + over;
}

/** text varování neúplných kót (stav, vyhodnocení listu, export – stejný text = táž hláška se v protokolu neopakuje) */
export const incompleteWarning = (r: DimCompleteResult) => tr(DIMS_INCOMPLETE_KEY, incompleteText(r));

/** varování listu pro export (cad/drawing-export.ts `renderSheet`): neúplné kóty a funkční prvky bez tolerance */
export function dimExportWarnings(r: DimCompleteResult | null): string[] {
  if (!r) return [];
  return [...(dimsIncomplete(r) ? [incompleteWarning(r)] : []), ...dimCheckIssues(r, { withTol: true }).filter((i) => i.kind === "tolerance-missing").map((i) => i.text)];
}

/**
 * Hlášení kontroly kót listu: ⚠ neúplné kóty, ⚠ funkční prvek bez tolerance (jen `withTol` – `výkres stav` / export, kde text
 * hlášení nese přesný důvod), ℹ přetolerování. `sheetId` / `sheetName` pro protokol.
 */
export function dimCheckIssues(r: DimCompleteResult | null, o: { sheetId?: string; sheetName?: string; withTol?: boolean; /** list agenta (R8): neúplné kóty = ✗ (člověk ⚠) */ agent?: boolean } = {}): DrawingIssue[] {
  if (!r) return [];
  const out: DrawingIssue[] = [];
  const base = { ...(o.sheetId ? { sheetId: o.sheetId } : {}) };
  const data = (x: Record<string, unknown>) => ({ ...x, ...(o.sheetName ? { sheetName: o.sheetName } : {}) });
  if (dimsIncomplete(r)) out.push({ level: o.agent ? "error" : "warn", code: "drawing.dims-incomplete", kind: "dims-incomplete", text: incompleteWarning(r), data: data({ size: r.size, pos: r.pos, missing: missingItems(r).map((q) => q.id), items: missingData(r), ...(r.overridden?.length ? { overridden: r.overridden.map((x) => x.ann) } : {}), agent: !!o.agent }), ...base });
  if (o.withTol)
    for (const q of r.tol.missing)
      out.push({
        level: "warn",
        code: "drawing.tolerance-missing",
        kind: "tolerance-missing",
        text: q.status === "missing" ? tr("funkční {0}: kóta na listu chybí – doplňte ji s tolerancí", itemShort(q)) : q.tolState === "differs" ? tr("funkční {0}: tolerance {1} se liší od předepsané {2}", itemShort(q), (q.tols ?? []).find((t) => t.trim()) ?? "", q.tol ?? "") : tr("funkční {0}: kóta bez tolerance – výkres tolerance <kóta> <tolerance>", itemShort(q)),
        data: data({ item: q.id, functional: true }),
        ...base,
      });
  // označené plochy / základny ze starší revize modelu: požadavek uživatele se neověřil – ⚠, ne „bez nálezů“ (bod 18, kolo 3)
  if (o.withTol && r.tol.stale)
    out.push({ level: "warn", code: "drawing.tolerance-missing", kind: "tolerance-missing", text: tr("funkční prvky a základny označené na starší revizi modelu ({0}) se nekontrolují – označte je znovu (funkční F… / základna A F…)", r.tol.stale), data: data({ functional: true, stale: r.tol.stale }), ...base });
  if (r.tol.over.length) out.push({ level: "note", code: "drawing.tol-nonfunctional", kind: "tol-nonfunctional", text: r.tol.over.map((x) => `${x.label} ${x.tol}`).join(", "), data: data({ anns: r.tol.over.map((x) => x.ann) }), ...base });
  return out;
}

/**
 * Chybějící položky strojově (data hlášení ⚠/✗ drawing.dims-incomplete – GUI panel „Co chybí“, další stopy): id položky,
 * velikost / poloha, popisek, plochy tělesa (F = index + 1), pohled, osa a hodnota, stav.
 */
export function missingData(r: DimCompleteResult): { id: string; kind: "size" | "pos"; label: string; faces?: number[]; entity?: string; view?: string; axis?: number; value: number; status: string; feature?: string }[] {
  return missingItems(r).map((q) => ({ id: q.id, kind: q.kind, label: q.label, value: q.value, status: q.status, ...(q.entity ? { faces: q.entity.faces, entity: q.entity.t } : {}), ...(q.view ? { view: q.view } : {}), ...(q.axis !== undefined ? { axis: q.axis } : {}), ...(q.featureId ? { feature: q.featureId } : {}) }));
}

/**
 * List agenta (R8): vytvořil / naposledy změnil ho agent textovou cestou (`DrawingDoc.by`); výchozí list dokumentu bez
 * výkresu, který agent exportuje, je také jeho. Člověk (GUI, starší dokument) a soubor z disku, který běh nezměnil, ne.
 */
export const agentSheet = (s: Pick<DrawingDoc, "by"> | undefined): boolean => !s || s.by === "agent";

/**
 * Brána exportu (R8, všechny cesty agenta – `výkres export`, CLI `--formats`, HTTP, `window.mncad.exportDrawing`; GUI ne):
 * list agenta s neúplnými kótami se neexportuje – ✗ drawing.dims-incomplete s výpisem chybějících položek (plocha, pohled).
 * List člověka / ze souboru z disku projde (⚠ ohlásí export sám).
 */
export function dimsGate(s: Pick<DrawingDoc, "by" | "name"> | undefined, sheetName: string, r: DimCompleteResult | null): void {
  if (!r || !agentSheet(s) || !dimsIncomplete(r)) return;
  throw new CodedError("drawing.dims-incomplete", [sheetName, tr("export odmítnut – výkres agenta musí být dokótovaný celý (R8): {0}; doplňte kóty (výkres doplnit kóty, výkres kóta …), podrobně výkres kontrola kót", incompleteText(r))], undefined, "error");
}

/** návrhy kót pro chybějící položky (GUI „Přidat kótu“, `výkres doplnit kóty`) */
export function suggestionsFor(r: DimCompleteResult, doc: CadDoc, views: DrawingResult["views"], which: "all" | "size" | "pos" = "all"): { item: DimReq; dim: DimSuggestion | null }[] {
  const bbox = r.items.find((q) => q.id === "overall:0")?.span && r.items.find((q) => q.id === "overall:1")?.span && r.items.find((q) => q.id === "overall:2")?.span
    ? ([[0, 1, 2].map((k) => r.items.find((q) => q.id === `overall:${k}`)!.span![0]), [0, 1, 2].map((k) => r.items.find((q) => q.id === `overall:${k}`)!.span![1])] as [[number, number, number], [number, number, number]])
    : null;
  return missingItems(r)
    .filter((q) => which === "all" || q.kind === which)
    .map((item) => ({ item, dim: suggestDim(item, views, bbox, doc) }));
}

/** navržená kóta skupiny děr nese počet („2× Ø8“) – jedna kóta pak pokryje všechny díry skupiny */
export function withGroupCount(item: DimReq, ann: DrawingAnnotation): DrawingAnnotation {
  if (ann.type !== "dim" || (ann.kind !== "diameter" && ann.kind !== "radius")) return ann;
  // skupina děr / zaoblení / válců z tělesa: počet kusů z položky („4× R5“)
  const n = item.holes?.n ?? (item.entity ? Number(/^(\d+)× /.exec(item.label)?.[1] ?? 1) : 1);
  return n > 1 ? { ...ann, prefix: `${n}× ` } : ann;
}

/**
 * Značka listu z návrhu kóty (GUI „Přidat kótu“ i `výkres doplnit kóty` – jedna cesta): kóta přes makeManualDim, sražení
 * z tělesa jako popis s odkazem; `n` = pořadí návrhu téhož druhu v pohledu (odsazení řady). Chybu hlásí výjimkou.
 */
export function suggestionAnn(res: DrawingResult, o: Partial<DrawingOptions>, item: DimReq, dim: DimSuggestion, n: number): DrawingAnnotation {
  if (dim.kind === "callout") return { id: uid(), view: dim.view, type: "callout", tip: dim.tip, at: dim.at, lines: dim.lines };
  const ann = withGroupCount(item, makeManualDim(res, o, dim, dim.kind === "diameter" ? 8 : 10 + 7 * n).ann);
  // C4: Ø válce z boku = délková kóta s předponou „Ø“ (počet kusů skupiny „2× Ø…“)
  if ("prefix" in dim && dim.prefix && ann.type === "dim") {
    const cnt = item.entity ? Number(/^(\d+)× /.exec(item.label)?.[1] ?? 1) : 1;
    return { ...ann, prefix: `${cnt > 1 ? `${cnt}× ` : ""}${dim.prefix}` };
  }
  return ann;
}

/** výsledek doplnění kót (`výkres doplnit kóty`, `výkres dokótovat`, GUI „Doplnit“ / „Doplnit vše“) */
export type FillResult = {
  /** poznámky listu po doplnění */
  anns: DrawingAnnotation[];
  /** přidané kóty s položkou, kterou splnily */
  added: { item: DimReq; ann: DrawingAnnotation }[];
  /** položky, které doplnit nešly – u každé důvod (Q-X6: nikdy tiché „přidáno“ bez výsledku) */
  failed: { item: DimReq; why: string }[];
  /** kontrola po doplnění */
  after: DimCompleteResult | null;
};

const LIN = new Set(["horizontal", "vertical"]);
const sugLen = (d: DimSuggestion) => ("p1" in d ? Math.hypot(d.p2[0] - d.p1[0], d.p2[1] - d.p1[1]) : 0);

/**
 * Doplnění chybějících kót (K1-6, Q-X6) – jedna cesta pro agenta (`výkres doplnit kóty`, `výkres dokótovat`) i GUI (panel
 * „Co chybí“: „Doplnit“ u řádku, „Doplnit vše“). Každá navržená kóta se OVĚŘÍ kontrolou: kóta, po které položka dál chybí,
 * se nepřidá a položka dostane důvod (žádné „přidáno 5“, když kontrola dál hlásí totéž). Rozmístění: v řadě téhož pohledu a
 * směru nejkratší kóta nejblíž obrysu (C6), řada pokračuje za kótami, které na listu už jsou. `passes` > 1 = opakovat, dokud
 * něco přibývá (dokótovat: kóta polohy může odkrýt další položku řetězu).
 */
export function fillDims(doc: CadDoc, res: DrawingResult, anns0: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, opt: { which?: "all" | "size" | "pos"; only?: (q: DimReq, i: number) => boolean; passes?: number } = {}): FillResult {
  let anns = [...anns0];
  const added: FillResult["added"] = [];
  const failedM = new Map<string, { item: DimReq; why: string }>();
  let r = sheetDimCheck(doc, res, anns, o);
  if (!r) return { anns, added, failed: [], after: null };
  const passes = Math.max(1, opt.passes ?? 1);
  for (let pass = 0; pass < passes; pass++) {
    const cur = r!;
    const sug = suggestionsFor(cur, doc, res.views, opt.which ?? "all").filter((x) => !failedM.has(x.item.id) && (!opt.only || opt.only(x.item, cur.items.indexOf(x.item) + 1)));
    if (!sug.length) break;
    // C6: v řadě (pohled + směr) nejkratší kóta nejblíž obrysu – pořadí řady podle délky (pořadí výpisu zůstává)
    const rank = new Map<DimSuggestion, number>();
    for (const x of sug) if (x.dim && LIN.has(x.dim.kind)) rank.set(x.dim, sug.filter((y) => y.dim && y.dim.view === x.dim!.view && y.dim.kind === x.dim!.kind && (sugLen(y.dim) < sugLen(x.dim!) || (sugLen(y.dim) === sugLen(x.dim!) && sug.indexOf(y) < sug.indexOf(x)))).length);
    const per = new Map<string, number>();
    let progress = false;
    for (const { item, dim } of sug) {
      if (!dim) {
        failedM.set(item.id, { item, why: noSuggestionWhy(item) });
        continue;
      }
      const key = `${dim.view}:${dim.kind}`;
      // řada pokračuje za kótami téhož pohledu a směru, které na listu už jsou (nepřekrývat je)
      const base = per.get(key) ?? (LIN.has(dim.kind) ? anns.filter((a) => a.type === "dim" && a.view === dim.view && a.kind === dim.kind && !a.auto).length : 0);
      if (!per.has(key)) per.set(key, base);
      const n = base + (rank.get(dim) ?? 0);
      let ann: DrawingAnnotation;
      try {
        ann = suggestionAnn(res, o, item, dim, n);
      } catch (e) {
        failedM.set(item.id, { item, why: e instanceof Error ? e.message : String(e) });
        continue;
      }
      const next = [...anns, ann];
      const r2 = sheetDimCheck(doc, res, next, o);
      const it2 = r2?.items.find((q) => q.id === item.id);
      const better = !!r2 && (!it2 || !isMissing(it2) || (it2.status === "partial" && item.status === "missing") || missingItems(r2).length < missingItems(r!).length);
      if (!better) {
        failedM.set(item.id, { item, why: tr("navržená kóta položku nesplnila (kontrola ji k ploše nepřiřadila) – zadejte ji nástrojem Kóta / výkres kóta …") });
        continue;
      }
      anns = next;
      r = r2;
      added.push({ item, ann });
      progress = true;
    }
    if (!progress) break;
  }
  // R18b (souhra s výstupní bránou R21): doplněná délková kóta, bez které kontrola nic nepostrádá (položku mezitím splnil
  // řetěz jiných kót – poloha 35 vedle polohy 65 a šířky 30), by jen uzavřela řetězec kót → odebere se (od poslední doplněné)
  // Odebírá se jen kóta, která je členem uzavřeného řetězce (R18b) a jejíž odebrání nezhorší úplnost kót ani určení středů oblouků (R16).
  for (let i = added.length - 1; i >= 0 && r; i--) {
    const x = added[i];
    if (x.ann.type !== "dim" || !LIN.has(x.ann.kind)) continue;
    const xi = x.ann.id;
    const chain = dimRuleIssues(res.views, anns, { agent: true, ...(o.dimFunctional ? { functional: o.dimFunctional } : {}) }).some((q) => q.code === "drawing.dim-chain-closed" && q.ids.includes(xi));
    if (!chain) continue;
    const without = anns.filter((a) => a !== x.ann);
    const r2 = sheetDimCheck(doc, res, without, o);
    if (!r2 || missingItems(r2).length > missingItems(r).length || r2.size.ok < r.size.ok || r2.pos.ok < r.pos.ok) continue;
    if (centerCheck(res.views, without, o).ok < centerCheck(res.views, anns, o).ok) continue;
    anns = without;
    r = r2;
    added.splice(i, 1);
  }
  // položka, kterou později splnila jiná kóta (řetěz), už nechybí
  const still = new Set(r ? missingItems(r).map((q) => q.id) : []);
  const failed = [...failedM.values()].filter((f) => still.has(f.item.id));
  return { anns, added, failed, after: r };
}

/** proč kontrola pro položku kótu nenavrhla (Q-X6 – u každé položky důvod) */
function noSuggestionWhy(q: DimReq): string {
  if (q.byValue) return tr("rozměr je známý jen hodnotou z historie modelu (bez geometrie na listu)");
  if (q.entity?.t === "round" || q.entity?.t === "cyl") return tr("na listu není pohled podél osy plochy – přidejte pohled, nebo kótujte Ø / R ručně");
  if (q.entity?.t === "chamfer") return tr("sražení není v žádném pohledu vidět jako úsečka – popis zadejte ručně");
  if (q.holes && q.kind === "size") return tr("na listu není pohled podél osy díry – přidejte pohled, nebo kótujte Ø ručně");
  if (q.axis === undefined || !q.point) return tr("položka nemá bod v modelu – kótujte ji ručně");
  return tr("na listu není pohled, kde je osa {0} vodorovně nebo svisle", "XYZ"[q.axis]);
}

/**
 * Kde je položka na listu (panel „Co chybí“: klik na řádek zvýrazní entitu v pohledu): obdélník v mm listu kolem ploch tělesa,
 * děr nebo bodu položky v pohledu položky (jinak prvním pohledu, kde je vidět). null = nejde určit.
 */
export function itemMarker(q: DimReq, views: readonly PlacedView[]): { view: string; box: [Vec2, Vec2] } | null {
  const pts: Vec3[] = [];
  const g = q.brepGeom;
  for (const x of [...(g?.cyls ?? []), ...(g?.planes ?? []), ...(g?.tori ?? []), ...(g?.cones ?? [])]) {
    const b = (x as { box?: [Vec3, Vec3] }).box;
    if (b) for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) pts.push([b[i][0], b[j][1], b[k][2]]);
  }
  if (q.holes) for (const c of q.holes.centers) for (const s of [-1, 1]) pts.push(c.map((v, i) => v + s * q.holes!.r * (1 - Math.abs(q.holes!.dir[i]))) as Vec3);
  if (!pts.length && q.point) pts.push(q.point);
  if (!pts.length && q.span && q.axis !== undefined) {
    const a: Vec3 = [0, 0, 0];
    const b: Vec3 = [0, 0, 0];
    a[q.axis] = q.span[0];
    b[q.axis] = q.span[1];
    pts.push(a, b);
  }
  if (!pts.length) return null;
  const live = views.filter((v) => v.cam && !v.brk);
  const v = live.find((x) => x.key === q.view) ?? live[0];
  if (!v?.cam) return null;
  const sh = pts.map((p) => annToSheet(views as PlacedView[], v.key, projQ(v.cam!, p)));
  const xs = sh.map((p) => p[0]);
  const ys = sh.map((p) => p[1]);
  const pad = 1.5;
  return { view: v.key, box: [[Math.min(...xs) - pad, Math.min(...ys) - pad], [Math.max(...xs) + pad, Math.max(...ys) + pad]] };
}
