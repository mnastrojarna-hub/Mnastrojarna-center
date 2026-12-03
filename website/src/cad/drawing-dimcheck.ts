/**
 * Kontrola kót listu (vlna 22, bod 18) nad výsledkem výkresu: spojení čisté kontroly (cad/dim-complete.ts) s listem výkresu
 * (pohledy, poznámky listu, texty, tabulka děr, volby) a hlášení pro protokol:
 * ⚠ `drawing.dims-incomplete` (chybí velikost / poloha prvku), ⚠ `drawing.tolerance-missing` (funkční prvek bez tolerance),
 * ℹ `drawing.tol-nonfunctional` (přesná tolerance na rozměru, který není funkční). Stejné pro `výkres stav`, vyhodnocení
 * listu na konci bloku / běhu, export a okno výkresu.
 */
import type { DrawingOptions, DrawingResult } from "./drawing";
import { makeManualDim } from "./drawing-marks";
import { DIMS_INCOMPLETE_KEY, type DrawingIssue } from "./drawing-issues";
import { checkSheet, dimsIncomplete, itemText, missingItems, suggestDim, type DimCompleteResult, type DimReq, type DimSuggestion } from "./dim-complete";
import { tr } from "./i18n";
import { CodedError } from "./engine/codes";
import { uid, type CadDoc, type DrawingAnnotation, type DrawingDoc } from "./types";

/** kontrola listu; sestava, 2D výkres a prázdný díl → null (kontrola zná jen díly z historie prvků) */
export function sheetDimCheck(doc: CadDoc, res: Pick<DrawingResult, "views" | "texts" | "holes" | "brep">, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>): DimCompleteResult | null {
  if (doc.kind === "assembly" || doc.kind === "draft" || !doc.features.length) return null;
  // list záměrně bez kót (`kótovat nic`, žádná kóta ani popis díry) u dílu, jehož kóty nese jiný list (detaily, řezy na 2. listu):
  // tady se úplnost nekontroluje – řekne to „nezkontrolováno“ s listem, který kóty nese; úplnost hlásí ten list. Jediný list
  // dílu bez kót se kontroluje dál (⚠ kóty neúplné).
  const dimmed = (x: { options?: unknown; annotations?: readonly DrawingAnnotation[] }) => ((x.options as Partial<DrawingOptions> | undefined)?.dimensions ?? "auto") !== "none" || (x.annotations ?? []).some((a) => a.type === "dim" || a.type === "callout");
  if (o.dimensions === "none" && !anns.some((a) => a.type === "dim" || a.type === "callout")) {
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
  return withGroupCount(item, makeManualDim(res, o, dim, dim.kind === "diameter" ? 8 : 10 + 7 * n).ann);
}
