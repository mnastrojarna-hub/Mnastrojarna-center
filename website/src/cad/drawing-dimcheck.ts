/**
 * Kontrola kót listu (vlna 22, bod 18) nad výsledkem výkresu: spojení čisté kontroly (cad/dim-complete.ts) s listem výkresu
 * (pohledy, poznámky listu, texty, tabulka děr, volby) a hlášení pro protokol:
 * ⚠ `drawing.dims-incomplete` (chybí velikost / poloha prvku), ⚠ `drawing.tolerance-missing` (funkční prvek bez tolerance),
 * ℹ `drawing.tol-nonfunctional` (přesná tolerance na rozměru, který není funkční). Stejné pro `výkres stav`, vyhodnocení
 * listu na konci bloku / běhu, export a okno výkresu.
 */
import { holeSides } from "./w28hlaseni/hole-sides";
import { tableDims } from "./w28vykresy2/profile-table";
import { withoutEndThreads } from "./w28trubky/table";
import { angSuggest } from "./dim-angles";
import { axSkipCovered, type AxSkip } from "./w25e/ax-skip";
import type { DrawingOptions, DrawingResult, PlacedView } from "./drawing";
import type { AuxViewOpt } from "./drawing-views";
import { nextViewLetter } from "./drawing-views-agent";
import { agentToView, makeManualDim, OutOfViewError, outsideFrame, patchAnn, viewToAgent } from "./drawing-marks";
import { DIM_CHAIN_KEY, DIMS_INCOMPLETE_KEY, type DrawingIssue } from "./drawing-issues";
import { isAuxDim } from "./dim-tol";
import { ballSuggestions } from "./w28audit/round-reqs";
import { checkSheet, cylSuggestions, dimsIncomplete, isMissing, itemText, missingItems, projQ, suggestDim, torusSuggestions, upOf, viewName, type DimCompleteResult, type DimReq, type DimSuggestion } from "./dim-complete";
import { annToSheet, dimLabel } from "./drawing";
import { arcEndDims, centerCheck, centerFixed } from "./drawing-centers";
import { dimRuleIssues } from "./drawing-dimrules";
import { clearDims, type ClearMove } from "./drawing-dims-clear";
import { clearAutoOverlaps } from "./w26koty/auto-clear"; // Q26-02
import { facesText } from "./dim-brep";
import { setbackText } from "./dim-freeform";
import { dimDupRank, dimDuplicates, dimSameMeaning } from "./drawing-dimdup";
import { holeCallout } from "./drawing-dims";
import { holeDrillD } from "./hole-spec";
import { tr } from "./i18n";
import { openChains } from "./w27vykres/open-chains";
import { rowsOutside } from "./w27vykres/rows-outside";
import { seenElsewhere } from "./w27vykres/seen-dims";
import { lengthSuggestions } from "./w27vykres/angle-or-length";
import { pcdSuggest } from "./w25drw6/pair-ring";
import { CodedError } from "./engine/codes";
import { uid, type CadDoc, type DrawingAnnotation, type DrawingDoc, type Vec2, type Vec3 } from "./types";
import { bindAnchors } from "./drawing-anchors";
import { noteBug } from "./w28hlaseni/quiet";

/** kontrola listu; sestava, 2D výkres a prázdný díl → null (kontrola zná jen díly z historie prvků) */
export function sheetDimCheck(doc: CadDoc, res: Pick<DrawingResult, "views" | "texts" | "holes" | "brep" | "profile">, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>): DimCompleteResult | null {
  if (doc.kind === "assembly" || doc.kind === "draft" || !doc.features.length) return null;
  // list záměrně bez kót (`kótovat nic`, žádná kóta ani popis díry) u dílu, jehož kóty nese jiný list (detaily, řezy na 2. listu):
  // tady se úplnost nekontroluje – řekne to „nezkontrolováno“ s listem, který kóty nese; úplnost hlásí ten list. Jediný list
  // dílu bez kót se kontroluje dál (⚠ kóty neúplné).
  // kóty a popisy v detailu (vazba na list – vlna 24, C1) nedělají z listu list s kótami dílu – ani u TOHOTO listu, ani u
  // listu, na který se odkazuje (kolo 6, REG4-2-1: jediný list s jedinou kótou v detailu ukazoval sám na sebe „rozměry nese
  // List 1“ a kontrola úplnosti se přeskočila – falešná zelená R8)
  const partDim = (a: DrawingAnnotation) => (a.type === "dim" || a.type === "callout") && a.view !== "sheet";
  const dimmed = (x: { options?: unknown; annotations?: readonly DrawingAnnotation[] }) => ((x.options as Partial<DrawingOptions> | undefined)?.dimensions ?? "auto") !== "none" || (x.annotations ?? []).some(partDim);
  if (o.dimensions === "none" && !anns.some(partDim)) {
    const other = (doc.drawings ?? []).find((x) => dimmed(x));
    if (other) return { items: [], size: { ok: 0, total: 0 }, pos: { ok: 0, total: 0 }, aux: [], unchecked: [tr("list bez kót – rozměry dílu nese list „{0}“", other.name || tr("list {0}", (doc.drawings ?? []).indexOf(other) + 1))], baked: false, brep: false, overridden: [], tol: { marked: 0, ok: 0, missing: [], over: [] } };
  }
  const r = checkSheet({
    doc: withoutEndThreads(doc, o.tubeTable !== false),
    views: res.views,
    // MO28-59: řádky tabulky bodů obrysu jsou kóty jako každé jiné
    annotations: res.profile ? [...anns, ...tableDims(res.profile)] : anns,
    dimensions: o.dimensions,
    texts: res.texts,
    holeRows: res.holes ?? [],
    dimFunctional: o.dimFunctional ?? [],
    ...(res.brep ? { brep: res.brep } : {}),
  });
  // KT28-10: osa odebraného válce / trubky mimo obrys dílu (oblouk R42 a R222,5 kolem společného středu vedle dílu): polohu
  // středu určuje kontrola středů oblouků (poloměr a poloha konců oblouku) – souřadnice osy se pak nekótuje znovu
  const free = r.items.filter((q) => isMissing(q) && q.id.startsWith("cylpos:") && q.point);
  if (free.length) {
    const cc = centerCheck(res.views, anns, o);
    // řada výřezů rovnoměrně na kružnici: samotné R neřekne, kde výřezy jsou – platí roztečná kružnice s počtem
    for (const q of free) if (q.pcd?.n === undefined && centerFixed(cc, res.views, q.point!)) {
      q.status = "ok";
      delete q.why;
      r.pos.ok++;
    }
  }
  // R4O1-16: kóty na skryté hraně, která je v protilehlém pohledu listu vidět
  const hid = hiddenDims(res.views, anns);
  if (hid.length) r.hidden = hid;
  return r;
}

/** Ověření jedné navržené pomocné kóty bez přepočtu geometrie listu. */
export function dimAuxGuard(doc: CadDoc, res: DrawingResult, anns: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, baseline?: DimCompleteResult | null): (a: DrawingAnnotation) => boolean {
  let required: Set<string> | undefined;
  let centers: number | undefined;
  return (a) => {
    const aux = patchAnn(a, { aux: true });
    const next = anns.map((item) => (item === a ? aux : item));
    required ??= new Set((baseline === undefined ? sheetDimCheck(doc, res, anns, o) : baseline)?.items.filter((q) => !isMissing(q)).map((q) => q.id));
    const candidate = sheetDimCheck(doc, res, next, o);
    if (candidate?.items.some((q) => isMissing(q) && required!.has(q.id))) return false;
    centers ??= centerCheck(res.views, anns, o).ok;
    return centerCheck(res.views, next, o).ok >= centers;
  };
}

/**
 * R4O1-16: kóta / popis na skryté (čárkované) hraně, když list má protilehlý pohled, kde je táž hrana viditelná (kapsa zespodu
 * kótovaná v pohledu shora s pohledem spodním na listu) – ⚠ (skryté hrany se nekótují). Bez protilehlého pohledu (díra
 * zespodu, list bez pohledu spodního) se nehlásí. Kóta, jejíž některý konec leží jen na skryté hraně a v protilehlém pohledu
 * jsou všechny konce na viditelných hranách; Ø / R na skryté kružnici, popis s hrotem na skryté hraně obdobně.
 */
export function hiddenDims(views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): { ann: string; view: string; alt: string }[] {
  const TOL = 0.05;
  const segD = (a: Vec2, b: Vec2, p: Vec2) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]);
  };
  const on = (v: PlacedView, p: Vec2, hidden: boolean) =>
    (v.ents ?? []).some((e) => !!e.hidden === hidden && (e.t === "line" ? segD(e.a, e.b, p) <= TOL : Math.abs(Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) - e.r) <= TOL));
  // hrana v souřadnici c osy k pohledu: úsečka kolmá na osu (obě souřadnice k = c) nebo krajní bod kružnice / oblouku
  const refAt = (v: PlacedView, k: 0 | 1, c: number, hidden: boolean) =>
    (v.ents ?? []).some((e) => !!e.hidden === hidden && (e.t === "line" ? Math.abs(e.a[k] - c) <= TOL && Math.abs(e.b[k] - c) <= TOL : Math.abs(Math.abs(e.c[k] - c) - e.r) <= TOL));
  const circ = (v: PlacedView, c: Vec2, r: number, hidden: boolean) => (v.ents ?? []).some((e) => e.t === "arc" && !!e.hidden === hidden && Math.abs(e.r - r) <= TOL && Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) <= TOL);
  // bod pohledu v → protilehlý pohled w (hloubka podél směru pohledu se v průmětu neuplatní)
  const map = (v: PlacedView, w: PlacedView, p: Vec2): Vec2 => {
    const x = v.cam!.x;
    const up = upOf(v.cam!);
    return projQ(w.cam!, [x[0] * p[0] - up[0] * p[1], x[1] * p[0] - up[1] * p[1], x[2] * p[0] - up[2] * p[1]]);
  };
  const out: { ann: string; view: string; alt: string }[] = [];
  for (const a of anns) {
    if (a.type !== "dim" && a.type !== "callout") continue;
    const v = views.find((x) => x.key === a.view);
    if (!v?.cam || !v.ents?.length || v.brk?.length) continue;
    const w = views.find((x) => x !== v && x.cam && x.ents?.length && !x.brk?.length && x.cam.d[0] * v.cam!.d[0] + x.cam.d[1] * v.cam!.d[1] + x.cam.d[2] * v.cam!.d[2] < -0.999);
    if (!w) continue;
    if (a.type === "dim" && (a.kind === "diameter" || a.kind === "radius")) {
      if (circ(v, a.c, a.r, true) && !circ(v, a.c, a.r, false) && circ(w, map(v, w, a.c), a.r, false)) out.push({ ann: a.id, view: v.key, alt: w.key });
      continue;
    }
    if (a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical")) {
      // vynášecí čáry vodorovné / svislé kóty: hrana v jejich souřadnici (úsečka kolmá na směr kóty, krajní bod oblouku) je
      // jen skrytá; v protilehlém pohledu (osa kóty tam vodorovně / svisle podle kamery) jsou obě viditelné
      const k = a.kind === "horizontal" ? 0 : 1;
      const xv = k === 0 ? v.cam.x : upOf(v.cam);
      const kw = Math.abs(xv[0] * w.cam!.x[0] + xv[1] * w.cam!.x[1] + xv[2] * w.cam!.x[2]) > 0.99 ? 0 : 1;
      const hid = [a.a, a.b].some((p) => refAt(v, k, p[k], true) && !refAt(v, k, p[k], false));
      if (hid && [a.a, a.b].every((p) => refAt(w, kw, map(v, w, p)[kw], false))) out.push({ ann: a.id, view: v.key, alt: w.key });
      continue;
    }
    if (a.type !== "callout" || !a.tip) continue;
    if (on(v, a.tip, true) && !on(v, a.tip, false) && on(w, map(v, w, a.tip), false)) out.push({ ann: a.id, view: v.key, alt: w.key });
  }
  return out;
}

/** R4O1-16: texty ⚠ kót na skryté hraně (stav, kontrola úplnosti, export) */
export function hiddenDimTexts(r: DimCompleteResult | null): string[] {
  return (r?.hidden ?? []).map((x) => tr("kóta {0} na skryté (čárkované) hraně v pohledu {1} – v pohledu {2} je hrana viditelná, kótujte tam (výkres smazat {0} a výkres dokótovat)", x.ann, viewName(x.view), viewName(x.alt)));
}

const itemShort = itemText;

/**
 * vlna 24, kolo 12 (INT3-SETBACK-LIST, R21): obecné plochy volného tvaru, které na listu nic neurčuje (kóty, tabulka ani
 * parametr) a list nemá poznámku „tvar dle 3D modelu“ – ⚠ otevřený bod výstupu (stav PRACOVNÍ, export, výkres stav)
 */
export function freeformTexts(r: DimCompleteResult | null): string[] {
  const f = r?.freeform;
  if (!f || f.noted || !f.faces.length) return [];
  return [tr("plochy volného tvaru {0} ({1} mm²) na listu nic neurčuje (kóty, tabulka ani parametr) – tvar okótujte, nebo doplňte poznámku „tvar dle 3D modelu“ (výkres poznámka \"Tvar dle 3D modelu\")", facesText(f.faces), Math.round(f.area).toString())];
}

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
  return [...(dimsIncomplete(r) ? [incompleteWarning(r)] : []), ...dimCheckIssues(r, { withTol: true }).filter((i) => i.kind === "tolerance-missing").map((i) => i.text), ...overdetTexts(r), ...hiddenDimTexts(r), ...freeformTexts(r)];
}

/**
 * R4O1-11: úhel šikmé plochy / kužele na listu kótou úhlu i délkami (rohy stopy, průměry a délka kužele) – předurčený rozměr
 * bez pomocné kóty v závorce (ISO 129-1) = ⚠ R18b (otevřený bod výstupu – stav PRACOVNÍ)
 */
export function overdetTexts(r: DimCompleteResult | null): string[] {
  return (r?.overdet ?? []).map((x) => tr(DIM_CHAIN_KEY, tr("{0} – úhel je určen i délkami na listu", x.label), tr("úhel nebo jednu z délek dejte do závorky: výkres upravit {0} pomocná=ano", x.ann)));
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
  for (const [i, t] of overdetTexts(r).entries()) out.push({ level: "warn", code: "drawing.dim-chain-closed", kind: "other", text: t, data: data({ ids: [r.overdet![i].ann], item: r.overdet![i].item }), ...base });
  for (const [i, t] of hiddenDimTexts(r).entries()) out.push({ level: "warn", code: "drawing.warning", kind: "other", text: t, data: data({ ids: [r.hidden![i].ann], view: r.hidden![i].view, alt: r.hidden![i].alt }), ...base });
  for (const t of freeformTexts(r)) out.push({ level: "warn", code: "drawing.warning", kind: "other", text: t, data: data({ faces: r.freeform!.faces, area: Math.round(r.freeform!.area), freeform: true }), ...base });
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
 * výkresu, který agent exportuje, je také jeho. Člověk (GUI, starší dokument) ne.
 */
// vlna 24, kolo 4 (OPP1-15): list ze souboru otevřeného textovou cestou (`otevřít`, CLI `--open`, HTTP open – původ „loaded“)
// nemá důvěryhodný podpis původu – agent si jinak mohl zapsat soubor bez kót a otevřít ho, aby obešel R8 / R16 / R9–R11 (jen ⚠
// a PDF PRACOVNÍ); pro pravidla listu je to list agenta. Texty listu (R1–R7) dál rozlišují „loaded“ (drawing-notes-rules.ts).
export const agentSheet = (s: Pick<DrawingDoc, "by"> | undefined): boolean => !s || s.by === "agent" || s.by === "loaded";

/**
 * Brána exportu (R8, všechny cesty agenta – `výkres export`, CLI `--formats`, HTTP, `window.mcad.exportDrawing`; GUI ne):
 * list agenta s neúplnými kótami se neexportuje – ✗ drawing.dims-incomplete s výpisem chybějících položek (plocha, pohled).
 * List člověka / ze souboru z disku projde (⚠ ohlásí export sám).
 */
export function dimsGate(s: Pick<DrawingDoc, "by" | "name"> | undefined, sheetName: string, r: DimCompleteResult | null): void {
  if (!r || !agentSheet(s) || !dimsIncomplete(r)) return;
  throw new CodedError("drawing.dims-incomplete", [sheetName, tr("export odmítnut – výkres agenta musí být dokótovaný celý (R8): {0}; doplňte kóty (výkres doplnit kóty, výkres kóta …), podrobně výkres kontrola kót", incompleteText(r))], undefined, "error");
}

/** osa šikmo k osám modelu (aspoň dvě nenulové složky) – díra v ose modelu pomocný pohled nepotřebuje */
const inclined = (d: Vec3) => d.filter((x) => Math.abs(x) > 1e-6).length >= 2;

/**
 * Pomocné pohledy pro Ø šikmých děr (M1-18): chybějící Ø díry, jejíž osa nemá na listu pohled ve svém směru, se kótuje jen
 * v pohledu podél osy. Vrátí seznam pomocných pohledů listu doplněný o pohled ve směru PROTI vrtání (pohled do díry) pro každý
 * takový směr a co přibylo – jedna cesta pro `výkres dokótovat` i GUI („Pomocný pohled“ / „Doplnit vše“). `only` = jen položky.
 */
export function obliqueHoleAux(dc: DimCompleteResult, views: readonly PlacedView[], o: Partial<DrawingOptions>, only?: (q: DimReq) => boolean): { aux: AuxViewOpt[]; made: { label: string; name: string; dir: Vec3; id: string }[] } {
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const along = (d: Vec3) => views.some((v) => v.cam && !v.brk && Math.abs(dot(v.cam.d, d)) > 0.999);
  let aux: AuxViewOpt[] = [...(o.aux ?? [])];
  // jen šikmá díra (osa mimo osy modelu): díře v ose modelu chybí na listu pohled hlavní (přední / horní / levý), ne pomocný
  const made: { label: string; name: string; dir: Vec3; id: string }[] = [];
  for (const q of missingItems(dc)) {
    const h = q.holes;
    if (!h || !inclined(h.dir) || q.kind !== "size" || q.dim === "lin" || (only && !only(q)) || (h.dirs ?? [h.dir]).some(along) || made.some((x) => Math.abs(dot(x.dir, h.dir)) > 0.999)) continue;
    const dir = h.dir.map((x) => Math.round(-x * 1e6) / 1e6 + 0) as Vec3;
    const label = nextViewLetter({ ...o, aux });
    aux = [...aux, { id: uid(), label, dir }];
    made.push({ label, name: q.source, dir, id: q.id });
  }
  return { aux, made };
}

/** položka „Ø šikmé díry“ bez pohledu ve směru osy – GUI místo „Doplnit“ nabídne „Pomocný pohled“ (M1-18) */
export const needsHoleAux = (q: DimReq, views: readonly PlacedView[]) =>
  !!q.holes && inclined(q.holes.dir) && q.kind === "size" && q.dim !== "lin" && isMissing(q) && !views.some((v) => v.cam && !v.brk && (q.holes!.dirs ?? [q.holes!.dir]).some((d) => Math.abs(v.cam!.d[0] * d[0] + v.cam!.d[1] * d[1] + v.cam!.d[2] * d[2]) > 0.999));

/**
 * Vynechané šikmé díry a kužely Chytrých kót, které list sám kryje (M1-18): díra – na listu je pohled podél její osy (pomocný
 * pohled, řez) a kontrola kót (R8) nepostrádá její Ø ani úhel osy; kužel – úhly kuželů (R8) jsou okótované a průměry konců
 * kuželů jsou na listu jako kóta Ø. Bez kontroly (sestava) nic. Texty hlášení „vynecháno“, které odpadnou.
 */
export function skipCovered(rep: { angSkipped?: ({ kind: "hole"; dir: Vec3; text: string } | { kind: "taper"; radii: number[]; text: string })[]; axSkipped?: AxSkip[]; featSkipped?: string[] } | undefined, views: readonly PlacedView[], anns: readonly DrawingAnnotation[], dc: DimCompleteResult | null): Set<string> {
  const out = axSkipCovered(rep?.axSkipped, dc);
  // prvek „kótujte ručně“ (rotační vybrání, výstupek bez pohledu, kvádr zčásti mimo materiál) a kontrola hotového tělesa nic
  // nepostrádá ani nenechává neověřené: jeho rozměry list má (nebo na tělese žádný nejsou) – jeden názor s kontrolou kót
  if (dc?.brep && !dc.baked && (!dc.freeform || dc.freeform.noted) && !missingItems(dc).length) for (const t of rep?.featSkipped ?? []) out.add(t);
  if (!dc || !rep?.angSkipped?.length) return out;
  const miss = missingItems(dc);
  for (const sk of rep.angSkipped) {
    if (sk.kind === "hole") {
      const d = sk.dir;
      const par = (a: Vec3) => Math.abs(a[0] * d[0] + a[1] * d[1] + a[2] * d[2]) > 0.999;
      // N21-02: díra skupiny s různými osami je krytá i popisem „16× Ø13“ u jiné díry téže skupiny
      const grp = dc.items.find((q) => q.holes?.dirs?.some(par) && q.kind === "size" && q.dim !== "lin");
      // KT28-10: vrtání šikmé trubky krytá popisem Ø s odkazem na její površku (skupina ploch, ne díra z historie)
      const bore = dc.items.some((q) => q.kind === "size" && q.dim === "dia" && !isMissing(q) && !!q.brepGeom?.cyls?.some((c) => !c.ext && par(c.dir)));
      const seen = views.some((v) => v.cam && !v.brk && par(v.cam.d)) || (!!grp && !isMissing(grp)) || bore;
      const open = miss.some((q) => (q.holes && (q.holes.dirs ?? [q.holes.dir]).some(par)) || (q.ang?.kind === "axis" && par(q.ang.dir)));
      if (seen && !open) out.add(sk.text);
      continue;
    }
    // kužel: úhly z tělesa splněné a každý průměr konce kužele je na listu jako Ø (kóta průměru / délková kóta „Ø“ / popis)
    // KT28-10: kontrola hotového tělesa zná i konce kuželů (průměr + poloha) – nepostrádá-li nic, kužel je určený
    if (dc.brep && !dc.baked && !miss.length) {
      out.add(sk.text);
      continue;
    }
    const cones = dc.items.filter((q) => q.ang?.kind === "cone");
    const dias = anns.flatMap((a) => (a.type === "dim" && a.kind === "diameter" ? [2 * a.r] : a.type === "dim" && "a" in a && a.kind !== "angle" && /^\s*(?:\d+×\s*)?[Ø⌀]/.test(a.prefix ?? "") ? [a.kind === "horizontal" ? Math.abs(a.b[0] - a.a[0]) : a.kind === "vertical" ? Math.abs(a.b[1] - a.a[1]) : Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1])] : []));
    const has = (r: number) => dias.some((x) => Math.abs(x - 2 * r) <= Math.max(0.01, 1e-4 * r));
    if (cones.length && cones.every((q) => !isMissing(q)) && sk.radii.every(has)) out.add(sk.text);
  }
  return out;
}

/** obal dílu z celkových rozměrů kontroly */
function overallBox(r: DimCompleteResult): [[number, number, number], [number, number, number]] | null {
  return r.items.find((q) => q.id === "overall:0")?.span && r.items.find((q) => q.id === "overall:1")?.span && r.items.find((q) => q.id === "overall:2")?.span
    ? ([[0, 1, 2].map((k) => r.items.find((q) => q.id === `overall:${k}`)!.span![0]), [0, 1, 2].map((k) => r.items.find((q) => q.id === `overall:${k}`)!.span![1])] as [[number, number, number], [number, number, number]])
    : null;
}

/** návrhy kót pro chybějící položky (GUI „Přidat kótu“, `výkres doplnit kóty`) */
export function suggestionsFor(r: DimCompleteResult, doc: CadDoc, views: DrawingResult["views"], which: "all" | "size" | "pos" = "all"): { item: DimReq; dim: DimSuggestion | null }[] {
  const bbox = overallBox(r);
  return missingItems(r)
    .filter((q) => which === "all" || q.kind === which)
    .map((item) => ({ item, dim: suggestDim(item, views, bbox, doc) }));
}

/** návrh kóty polohy šikmé plochy z jejího dalšího rohu (`oblPos`), i opřený o vrcholy pohledu */
export function obliqueCorner(item: DimReq, c: NonNullable<DimReq["oblPos"]>[number], views: DrawingResult["views"], bbox: ReturnType<typeof overallBox>): DimSuggestion[] {
  const point: [number, number, number] = [0, 0, 0];
  point[c.k] = c.c;
  point[c.o.k] = c.o.c;
  const k3 = 3 - c.k - c.o.k;
  point[k3] = item.point?.[k3] ?? 0;
  // jen pohled podél plochy: stopa je tam úsečka a roh její konec – shora vede roh do obrysu zaobleného konce trubky
  const along = views.filter((v) => v.cam && Math.abs(v.cam.d[k3]) > 0.999);
  const s = along.length ? suggestDim({ ...item, axis: c.k as DimReq["axis"], value: c.c, at: [c.c], point }, along, bbox) : null;
  const a = s ? anchorSuggestion(views, s) : null;
  return s ? (a ? [s, a] : [s]) : [];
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
  if (dim.kind === "callout") return { id: uid(), view: dim.view, type: "callout", tip: dim.tip, at: dim.at, lines: dim.lines, ...(dim.circle ? { circle: dim.circle } : {}) };
  if (dim.kind === "angle") {
    // úhel (M1-18): oblouk kóty v poloměru `r` od průsečíku ramen (vrchol kužele mimo díl), jinak 12 mm listu (+ řada)
    const s = res.views.find((v) => v.key === dim.view)?.s ?? 1;
    return makeManualDim(res, o, { kind: "angle", view: dim.view, l1: dim.l1, l2: dim.l2 }, (dim.r ? Math.max(12, dim.r * s) : 12) + 7 * n, undefined, !dim.r).ann;
  }
  // MO28-49: `raw` = body přesně podle návrhu. Řada a strana se vezmou z kóty přes celý pohled, protože krátkou vzdálenost
  // (kraj lopatky 6 mm od paty) by přichycení k jedné hraně zrušilo.
  let wide = dim;
  const box = "raw" in dim && dim.raw ? res.views.find((v) => v.key === dim.view) : undefined;
  if (box && (dim.kind === "horizontal" || dim.kind === "vertical")) {
    const k = dim.kind === "horizontal" ? 0 : 1;
    const mid = k ? -(box.y0 + box.h / 2) : box.x0 + box.w / 2;
    const p2: Vec2 = [dim.p2[0], dim.p2[1]];
    p2[k] = 2 * mid - dim.p1[k];
    wide = { ...dim, p2 };
  }
  // šikmý závit: v pomocném pohledu je jen kružnice vrtáku – jmenovitý poloměr by ji v měřítku 1:1 minul (a `výkres auto` by zvolil
  // list bez místa na pohled, který dokótovat vzápětí přidá)
  if (wide.kind === "diameter" && wide.view.startsWith("aux:") && item.dim === "thread" && item.holes?.spec) wide = { ...wide, r: holeDrillD(item.holes.spec) / 2 };
  let ann = withGroupCount(item, makeManualDim(res, o, wide, dim.kind === "diameter" ? 8 : 10 + 7 * n).ann);
  // vlna 26 (V26-07): bod polohy díry se nesmí přichytit k cizímu vrcholu vedle (ústí šikmé díry na válci dalo 11,82 místo 12)
  if ((item.hole || ("raw" in dim && dim.raw)) && item.kind === "pos" && (dim.kind === "horizontal" || dim.kind === "vertical") && ann.type === "dim" && ann.kind === dim.kind) {
    const k = dim.kind === "horizontal" ? 0 : 1;
    const [p1, p2]: Vec2[] = [[dim.p1[0], -dim.p1[1]], [dim.p2[0], -dim.p2[1]]];
    if (Math.abs(Math.abs(ann.b[k] - ann.a[k]) - Math.abs(p2[k] - p1[k])) > 0.005) ann = bindAnchors(res.views, { ...ann, a: p1, b: p2, snap: ["", ""] } as typeof ann); // i vazba na prvek podle nových bodů, ne podle přichycených
  }
  // Q26-01: slepá šikmá díra v pomocném pohledu – popis „Ø6 ↧15“ (hloubka se v pohledu podél osy jinak okótovat nedá)
  // šikmý závit má popis závitu: kružnice v pohledu je vrták, „Ø12,8 ↧19“ by závit zamlčelo a jeho popis pak odmítlo jako duplicitní
  if (dim.kind === "diameter" && dim.view.startsWith("aux:") && (item.holes?.depth || item.dim === "thread") && item.holes && ann.type === "dim" && ann.kind === "diameter") {
    const s = res.views.find((v) => v.key === dim.view)?.s ?? 1;
    const [cx, cy] = ann.c;
    const tip: Vec2 = [cx + ann.r * Math.SQRT1_2, cy - ann.r * Math.SQRT1_2];
    return { id: ann.id, view: dim.view, type: "callout", tip, at: [tip[0] + 8 / s, tip[1] - 8 / s], lines: item.holes.spec ? holeCallout(item.holes.spec, item.holes.n) : [`${dimLabel(ann, 2 * ann.r)} ↧${fmtR(item.holes.depth ?? 0)}`], circle: { c: ann.c, r: ann.r }, ...(ann.by ? { by: ann.by } : {}) } as DrawingAnnotation;
  }
  // C4: Ø válce z boku = délková kóta s předponou „Ø“ (počet kusů skupiny „2× Ø…“)
  if ("prefix" in dim && dim.prefix && ann.type === "dim") {
    const cnt = item.entity ? Number(/^(\d+)× /.exec(item.label)?.[1] ?? 1) : 1;
    return { ...ann, prefix: `${cnt > 1 ? `${cnt}× ` : ""}${dim.prefix}`, ...("suffix" in dim && dim.suffix ? { suffix: dim.suffix } : {}) };
  }
  return ann;
}

/**
 * Q26-03: navržená kóta průměru vnitřního válce (díra, vybrání – plocha tělesa s materiálem vně), která by v pohledu sdílela
 * střed s jinou kótou průměru, se zapíše jako popis s odkazem na kružnici (šipka pod 45°, text „Ø21“ / „2× Ø21“). Průměr
 * vnější rotační plochy (čep, hřídel) zůstává kótou – ten patří do podélného pohledu a kontrola listu ho hlásí právem.
 */
function concentricAsCallout(res: DrawingResult, anns: readonly DrawingAnnotation[], item: DimReq, ann: DrawingAnnotation): DrawingAnnotation {
  if (ann.type !== "dim" || ann.kind !== "diameter" || ann.text) return ann;
  const cyls = item.brepGeom?.cyls ?? [];
  if (!item.holes && !(cyls.length && cyls.every((c) => !c.ext))) return ann;
  const { c, r, view } = ann;
  const twin = anns.some((b) => b.type === "dim" && b.kind === "diameter" && b.view === view && Math.hypot(b.c[0] - c[0], b.c[1] - c[1]) < 0.01 && Math.abs(b.r - r) > 1e-3);
  if (!twin) return ann;
  const s = res.views.find((v) => v.key === view)?.s ?? 1;
  const k = Math.SQRT1_2;
  const tip: Vec2 = [c[0] + r * k, c[1] - r * k];
  const off = 8 / s;
  return { id: ann.id, view, type: "callout", tip, at: [tip[0] + off, tip[1] - off], lines: [dimLabel(ann, 2 * r)], ...(ann.by ? { by: ann.by } : {}) } as DrawingAnnotation;
}

/**
 * Q26-01: navržený Ø skupiny aspoň tří děr rozmístěných rovnoměrně po kružnici souosé s kruhovým obrysem dílu v pohledu
 * (vývrty příruby modelované vysunutím v kruhovém poli, díry z importu) se zapíše popisem „5× Ø4 rovnoměrně“ jako u prvku
 * díra v Chytrých kótách. S roztečnou kružnicí pak polohy všech děr určuje popis (ISO 129-1) – dřív dokótovat přidával
 * souřadnice od krajů kruhového obrysu a u natočených děr skončil „navržená kóta položku nesplnila“.
 */
function eqsAsCallout(res: DrawingResult, item: DimReq, ann: DrawingAnnotation): DrawingAnnotation {
  if (ann.type !== "dim" || ann.kind !== "diameter" || ann.text) return ann;
  const n = Number(/^\s*(\d+)×/.exec(ann.prefix ?? "")?.[1] ?? 1);
  if (n < 3) return ann;
  const v = res.views.find((x) => x.key === ann.view);
  if (!v?.cam || !v.ents?.length) return ann;
  const cam = v.cam;
  const P: Vec2[] = [];
  for (const p of item.holes?.centers ?? (item.brepGeom?.cyls ?? []).map((c) => c.p)) {
    const q = projQ(cam, p);
    if (!P.some((x) => Math.hypot(x[0] - q[0], x[1] - q[1]) < 0.01)) P.push(q);
  }
  if (P.length !== n) return ann;
  const C: Vec2 = [P.reduce((sum, q) => sum + q[0], 0) / n, P.reduce((sum, q) => sum + q[1], 0) / n];
  const R = Math.hypot(P[0][0] - C[0], P[0][1] - C[1]);
  const tol = Math.max(0.02, 1e-4 * R);
  if (R < 1e-3 || P.some((q) => Math.abs(Math.hypot(q[0] - C[0], q[1] - C[1]) - R) > tol)) return ann;
  const angs = P.map((q) => Math.atan2(q[1] - C[1], q[0] - C[0])).sort((a, b) => a - b);
  const step = (2 * Math.PI) / n;
  if (angs.some((a, i) => Math.abs((i + 1 < n ? angs[i + 1] - a : angs[0] + 2 * Math.PI - a) - step) > 1e-3)) return ann;
  // kruhový obrys dílu souosý s polem (příruba, kotouč) – jinak zůstává kóta průměru a polohy souřadnicemi
  const env = v.ents.some((e) => e.t === "arc" && !e.hidden && Math.abs(e.da) >= 2 * Math.PI - 1e-6 && Math.hypot(e.c[0] - C[0], e.c[1] - C[1]) <= tol && e.r > R + ann.r);
  if (!env) return ann;
  const k = Math.SQRT1_2;
  const tip: Vec2 = [ann.c[0] + ann.r * k, ann.c[1] - ann.r * k];
  const off = 8 / (v.s || 1);
  return { id: ann.id, view: ann.view, type: "callout", tip, at: [tip[0] + off, tip[1] - off], lines: [`${dimLabel(ann, 2 * ann.r)} ${tr("rovnoměrně")}`], ...(ann.by ? { by: ann.by } : {}) } as DrawingAnnotation;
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
  /** doplněné kóty přesunuté mimo překryv (OPP1-23 – jen s `base`) */
  moved?: ClearMove[];
  /**
   * vlna 24, kolo 6 (vd1): kóty odebrané jako duplicitní (týž rozměr list kótuje jinak – „52“ vedle „Ø52“, „165“ vedle „Ø165“)
   * a klíče vygenerovaných kót (Chytré kóty), které se už nemají generovat – volající je přidá do `smartOff` listu
   */
  removed?: DrawingAnnotation[];
  off?: string[];
  /** kóty dané do závorky, protože rozměr určují i jiné kóty (R18b) */
  aux?: DrawingAnnotation[];
};

const LIN = new Set(["horizontal", "vertical"]);
const fmtR = (x: number) => String(Math.round(x * 1000) / 1000).replace(".", ",");
/**
 * `cand` je táž kóta kružnice jako `b`, jen s počtem kusů navíc („Ø8“ → „2× Ø8“, vd1): stejný pohled, druh (Ø / R),
 * kružnice a předpona bez počtu; `b` bez přepsaného textu a bez počtu
 */
function countUpgrade(b: DrawingAnnotation, cand: DrawingAnnotation): boolean {
  // sražení (popis „2× 1×45°“ z jednoho pohledu a skupina čtyř shodných na tělese): týž popis, jen vyšší počet kusů
  if (b.type === "callout" && cand.type === "callout") {
    const m = (l: string[]) => /^\s*(?:(\d+)× )?(\d+(?:[.,]\d+)?\s*×\s*\d+(?:[.,]\d+)?°.*)$/.exec(l[0] ?? "");
    const x = m(b.lines);
    const y = m(cand.lines);
    return !!x && !!y && x[2].trim() === y[2].trim() && Number(y[1] ?? 1) > Number(x[1] ?? 1);
  }
  if (b.type !== "dim" || cand.type !== "dim" || b.text || b.view !== cand.view) return false;
  if ((b.kind !== "diameter" && b.kind !== "radius") || (cand.kind !== "diameter" && cand.kind !== "radius") || cand.kind !== b.kind) return false;
  if (Math.abs(b.r - cand.r) > 0.01 || Math.hypot(b.c[0] - cand.c[0], b.c[1] - cand.c[1]) > 0.01) return false;
  const cnt = /^\s*\d+×\s*/;
  const bare = (p: string) => p.replace(cnt, "").replace(/[Ø⌀R]/g, "").trim();
  return !cnt.test(b.prefix ?? "") && cnt.test(cand.prefix ?? "") && bare(b.prefix ?? "") === bare(cand.prefix ?? "");
}

/** popisek kóty pro důvod „duplicitní“ (hodnota z geometrie jako na listu, pohled) */
function dupLabel(b: DrawingAnnotation): string {
  if (b.type === "callout") return `${b.lines.join(" ")} (${b.view})`;
  if (b.type !== "dim") return b.type;
  const p = b as unknown as { a: Vec2; b: Vec2 };
  const v = b.kind === "diameter" ? 2 * b.r : b.kind === "radius" ? b.r : b.kind === "angle" ? 0 : b.kind === "horizontal" ? Math.abs(p.b[0] - p.a[0]) : b.kind === "vertical" ? Math.abs(p.b[1] - p.a[1]) : Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
  return `${dimLabel(b, v)} (${b.view})`;
}
/** dvě délkové kóty téhož pohledu a směru mezi stejnými body (na ose kóty) – duplicita */
function sameLinDim(a: DrawingAnnotation, b: DrawingAnnotation): boolean {
  if (a.type !== "dim" || b.type !== "dim" || a.view !== b.view || a.kind !== b.kind || !LIN.has(a.kind)) return false;
  const i = a.kind === "horizontal" ? 0 : 1;
  const pa = a as unknown as { a: Vec2; b: Vec2 };
  const pb = b as unknown as { a: Vec2; b: Vec2 };
  const sa = [pa.a[i], pa.b[i]].sort((x, y) => x - y);
  const sb = [pb.a[i], pb.b[i]].sort((x, y) => x - y);
  return Math.abs(sa[0] - sb[0]) < 1e-3 && Math.abs(sa[1] - sb[1]) < 1e-3;
}
/**
 * Pomocná kóta Chytrých kót (auto, „(…)“) převedená na funkční, splní-li tím chybějící položku a celkově ubude chybějících
 * (dokótovat – R8 × R18a, OPP1-13): poloha a odsazení zůstanou, zmizí jen závorka; null = žádná taková kóta
 */
function convertAux(anns: DrawingAnnotation[], item: DimReq | DimCompleteResult["items"][number], check: (next: DrawingAnnotation[]) => DimCompleteResult | null, r: DimCompleteResult | null): { anns: DrawingAnnotation[]; r: DimCompleteResult; ann: DrawingAnnotation } | null {
  if (!r) return null;
  const before = missingItems(r).length;
  for (const a of anns) {
    if (a.type !== "dim" || !a.auto || a.text || !isAuxDim(a)) continue;
    const { auto: _auto, placed: _placed, ...keep } = a;
    void _auto;
    void _placed;
    const prefix = (keep.prefix ?? "").replace(/^\s*\(/, "") || undefined;
    const suffix = (keep.suffix ?? "").replace(/\)\s*$/, "") || undefined;
    const c = { ...keep, id: uid(), prefix, suffix } as DrawingAnnotation;
    const next = anns.map((b) => (b === a ? c : b));
    const r2 = check(next);
    const it2 = r2?.items.find((q) => q.id === item.id);
    if (r2 && (!it2 || !isMissing(it2)) && missingItems(r2).length < before) return { anns: next, r: r2, ann: c };
  }
  return null;
}
const sugLen = (d: DimSuggestion) => ("p1" in d ? Math.hypot(d.p2[0] - d.p1[0], d.p2[1] - d.p1[1]) : 0);

/**
 * TG2-VYK-48 (kolo 4): navržená délková kóta s koncem ve volném místě pohledu (roh obálky, střed plochy uvnitř náboje) se
 * opře o skutečné vrcholy pohledu se STEJNOU měřenou souřadnicí – hodnota kóty se nemění, konce leží na geometrii (kóta
 * sleduje model). Volí se dvojice vrcholů s nejkratší pomocnou čárou (nejmenší rozdíl v příčném směru), přednost mají viditelné
 * hrany. Konec, který už leží u vrcholu se stejnou souřadnicí, zůstává. null = není kam (navržená kóta zůstane, jak je).
 */
export function anchorSuggestion(views: DrawingResult["views"], dim: DimSuggestion): DimSuggestion | null {
  if (!("p1" in dim) || !LIN.has(dim.kind)) return null;
  const v = views.find((x) => x.key === dim.view);
  if (!v?.ents?.length) return null;
  const m = dim.kind === "horizontal" ? 0 : 1;
  const o = 1 - m;
  const tol = 1.5 / v.s;
  const q1 = agentToView(dim.p1);
  const q2 = agentToView(dim.p2);
  const pts: { q: Vec2; hidden: boolean }[] = [];
  for (const e of v.ents) if (e.t === "line") pts.push({ q: e.a, hidden: !!e.hidden }, { q: e.b, hidden: !!e.hidden });
  const at = (q: Vec2) => {
    const all = pts.filter((p) => Math.abs(p.q[m] - q[m]) < 1e-6);
    const vis = all.filter((p) => !p.hidden);
    return (vis.length ? vis : all).map((p) => p.q);
  };
  const d = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const c1 = at(q1);
  const c2 = at(q2);
  if (!c1.length || !c2.length) return null;
  const fix = (q: Vec2, c: Vec2[]) => c.filter((p) => d(p, q) <= tol).sort((a, b) => d(a, q) - d(b, q))[0];
  const f1 = fix(q1, c1);
  const f2 = fix(q2, c2);
  if (f1 && f2) return null;
  let best: [Vec2, Vec2] | null = null;
  let bs = Infinity;
  for (const a of f1 ? [f1] : c1)
    for (const b of f2 ? [f2] : c2) {
      const sc = Math.abs(a[o] - b[o]) + 1e-3 * (d(a, q1) + d(b, q2));
      if (sc < bs) {
        bs = sc;
        best = [a, b];
      }
    }
  return best ? { ...dim, p1: viewToAgent(best[0]), p2: viewToAgent(best[1]) } : null;
}

/**
 * Doplnění chybějících kót (K1-6, Q-X6) – jedna cesta pro agenta (`výkres doplnit kóty`, `výkres dokótovat`) i GUI (panel
 * „Co chybí“: „Doplnit“ u řádku, „Doplnit vše“). Každá navržená kóta se OVĚŘÍ kontrolou: kóta, po které položka dál chybí,
 * se nepřidá a položka dostane důvod (žádné „přidáno 5“, když kontrola dál hlásí totéž). Rozmístění: v řadě téhož pohledu a
 * směru nejkratší kóta nejblíž obrysu (C6), řada pokračuje za kótami, které na listu už jsou. `passes` > 1 = opakovat, dokud
 * něco přibývá (dokótovat: kóta polohy může odkrýt další položku řetězu).
 */
export function fillDims(doc: CadDoc, res: DrawingResult, anns0: readonly DrawingAnnotation[], o: Partial<DrawingOptions>, opt: { which?: "all" | "size" | "pos"; only?: (q: DimReq, i: number) => boolean; passes?: number; /** výsledek listu BEZ poznámek – doplněné kóty se rozmístí bez překryvů (OPP1-23) */ base?: DrawingResult } = {}): FillResult {
  let anns = [...anns0];
  const added: FillResult["added"] = [];
  const failedM = new Map<string, { item: DimReq; why: string }>();
  // vd1: odebrané duplicitní kóty a klíče vygenerovaných kót, které se nemají znovu generovat (smartOff)
  const removed: DrawingAnnotation[] = [];
  const off: string[] = [];
  const changedAux: DrawingAnnotation[] = [];
  const drop = (b: DrawingAnnotation) => {
    const k = added.findIndex((x) => x.ann === b);
    if (k >= 0) added.splice(k, 1);
    else removed.push(b);
    if (b.auto) off.push(b.auto);
  };
  let r = sheetDimCheck(doc, res, anns, o);
  if (!r) return { anns, added, failed: [], after: null };
  const passes = Math.max(1, opt.passes ?? 1);
  for (let pass = 0; pass < passes; pass++) {
    const cur: DimCompleteResult = r!;
    const sug: { item: DimReq; dim: DimSuggestion | null }[] = suggestionsFor(cur, doc, res.views, opt.which ?? "all").filter((x) => !failedM.has(x.item.id) && (!opt.only || opt.only(x.item, cur.items.indexOf(x.item) + 1)));
    if (!sug.length) break;
    // rozměr dutiny patří do řezu, kde jsou jeho hrany vidět; původní návrh zůstává v záloze
    const plain = new Map<DimSuggestion, DimSuggestion>();
    for (const x of sug) {
      const w = x.dim && seenElsewhere(res.views, x.dim);
      if (w) {
        plain.set(w, x.dim!);
        x.dim = w;
      }
    }
    // poloha díry (pomocná čára musí vést přes kružnici díry) před polohou jiného prvku: kóta díry na osové čáře Y 0 splní
    // i polohu otvoru Ø61 na téže souřadnici – jinak dvě stejné kóty 82,5 („Duplicity (1)“, TG2-VYK-48)
    // celkový rozměr napříč osou obalového Ø (`coax`, vd1) až po velikostech prvků: Ø165 příruby / dₐ kola splní i celkový
    // rozměr – jinak by dokótovat dal 165 × 165 i Ø165 (REG4-2-3)
    // R4O1-11 (vd2): úhel šikmé plochy / kužele, který jde určit i délkami, až po délkách – průměry a polohy konců kužele (rohy
    // stopy) ho často už určí; úhlová kóta navíc by byla předurčená (bez závorky R18b ⚠)
    const ord = (q: DimReq) => (q.kind === "pos" && !q.hole ? 2 : q.kind === "size" && q.coax ? 1 : 0) + (q.angAlt?.length ? 3 : 0);
    sug.sort((a, b) => ord(a.item) - ord(b.item));
    // C6: v řadě (pohled + směr) nejkratší kóta nejblíž obrysu – pořadí řady podle délky (pořadí výpisu zůstává)
    const rank = new Map<DimSuggestion, number>();
    for (const x of sug) if (x.dim && LIN.has(x.dim.kind)) rank.set(x.dim, sug.filter((y) => y.dim && y.dim.view === x.dim!.view && y.dim.kind === x.dim!.kind && (sugLen(y.dim) < sugLen(x.dim!) || (sugLen(y.dim) === sugLen(x.dim!) && sug.indexOf(y) < sug.indexOf(x)))).length);
    const per = new Map<string, number>();
    let progress = false;
    for (const { item, dim: dim00 } of sug) {
      const cyls = item.kind === "size" && (item.entity?.t === "cyl" || item.entity?.t === "round") ? cylSuggestions(item, res.views) : [];
      // KT28-10: šikmý válec (trubka rámu) nemá pohled podél osy – první návrh je popis s odkazem
      const dim0 = dim00 ?? cyls.find((x) => x.kind === "callout") ?? null;
      // REG-1-3 / K1-6a: položku mezitím splnila kóta přidaná v tomto kole (poloha plochy X 30 = konec velikosti 30 od kraje;
      // poloha Y 0 středu i díry na téže osové čáře, TG2-VYK-48) – další kóta by byla duplicitní
      const now = r?.items.find((q) => q.id === item.id);
      if (now && !isMissing(now)) continue;
      // pomocná kóta Chytrých kót „(100)“ / „(10)“, která je jedinou kótou rozměru, polohu neurčuje (R18a, OPP1-13): nejdřív
      // zkusit ji převést na funkční (bez závorky, na jejím místě, v kterémkoli pohledu) – jinak by dokótovat přidal tentýž
      // rozměr podruhé (tupý svar: tloušťka desky, délka desky; `výkres stav` „Duplicity“)
      const conv = convertAux(anns, item, (next) => sheetDimCheck(doc, res, next, o), r);
      if (conv) {
        anns = conv.anns;
        r = conv.r;
        added.push({ item, ann: conv.ann });
        progress = true;
        continue;
      }
      if (!dim0) {
        failedM.set(item.id, { item, why: noSuggestionWhy(item) });
        continue;
      }
      // celkový rozměr: konce na vrcholech pohledu (ne ve volném rohu obálky); ostatní: opora o vrcholy, když návrh sám neprojde
      const anchored = anchorSuggestion(res.views, dim0);
      const tries0 = anchored ? (item.id.startsWith("overall:") ? [anchored, dim0] : [dim0, anchored]) : [dim0];
      // vlna 25 kolo 15 (drw6 bod 6): poloha díry kruhového pole – nejdřív Ø roztečné kružnice (uzná-li ji kontrola), pak délková
      const pcdT = item.kind === "pos" ? pcdSuggest(item.pcd, res.views, projQ) : null;
      // odvozený úhel (30,96°) s okrouhlými délkami: nejdřív délka, která ho určí, úhel až když nestačí
      const lens = item.byLen?.length ? lengthSuggestions(item, res.views) : [];
      const sides = holeSides(item, res.views, anns, o);
      const tries: DimSuggestion[] = pcdT ? [pcdT, ...tries0] : [...sides.tries, ...lens, ...tries0];
      const spare = plain.get(dim0);
      if (spare) tries.push(spare);
      // úhel: když v prvním pohledu rameno padne na cizí hranu (hustý věnec zubů), další pohled nebo řez
      if (item.ang && dim0.kind === "angle") for (const v of res.views) {
        const s = v.key === dim0.view ? null : angSuggest(item.ang, [v]);
        if (s) tries.push(s);
      }
      const dim = tries0[0]; // řada a odsazení podle délkového návrhu (beze změny proti dřívějšku)
      const key = `${dim.view}:${dim.kind}`;
      // řada pokračuje za kótami téhož pohledu a směru, které na listu už jsou (nepřekrývat je)
      const base = per.get(key) ?? (LIN.has(dim.kind) ? anns.filter((a) => a.type === "dim" && a.view === dim.view && a.kind === dim.kind && !a.auto).length : 0);
      if (!per.has(key)) per.set(key, base);
      const n = base + (rank.get(dim) ?? 0);
      let err = "";
      let why = "";
      let ok: { ann: DrawingAnnotation; next: DrawingAnnotation[]; r2: DimCompleteResult; ours: boolean; dup?: DrawingAnnotation; xd?: DrawingAnnotation[] } | null = null;
      // R anuloidu (OPP1-20, OPP1-21): více kandidátů (anuloidy skupiny, pohledy, strany obrysu); kóta opřená o vrcholy pohledu
      // (TG2-VYK-48) – první, který jde nakreslit a kontrola ho přijme
      // šikmá plocha: roh stopy na jejím druhém konci nebo v druhé ose ji určí stejně – zkusí se, když první roh kóta nechytí
      if (item.oblPos) for (const c of item.oblPos) tries.push(...obliqueCorner(item, c, res.views, overallBox(r!)));
      // MO28-49: krajní bod na obrysu volné plochy (lopatka) se přichytí k celé hraně vedle – nakonec body přesně podle návrhu
      const raw = item.kind === "pos" && !item.hole && (dim0.kind === "horizontal" || dim0.kind === "vertical") ? [{ ...dim0, raw: true as const }] : [];
      for (const t of [...tries, ...(item.ball ? ballSuggestions(item, res.views).slice(1) : item.entity?.t === "round" && item.brepGeom?.tori?.length ? torusSuggestions(item, res.views).slice(1) : []), ...(item.entity?.t === "cyl" ? cyls : cyls.filter((x) => x.kind === "callout")), ...raw]) {
        let ann: DrawingAnnotation;
        try {
          ann = suggestionAnn(res, o, item, t, n);
        } catch (e) {
          // Q26-01: bod polohy prvku leží mimo pohled = prvek (kružnice skici, díra) je mimo obrys dílu a těleso tam nemění –
          // řekne se to přímo (dřív jen „bod … je mimo pohled“, ze kterého nebylo poznat, že chyba je v poloze prvku v modelu)
          const msg = e instanceof Error ? e.message : String(e);
          err ||= e instanceof OutOfViewError && item.kind === "pos" ? tr("prvek leží mimo obrys dílu (těleso tam nemění, poloha nemá kam vést) – zkontrolujte polohu a znaménka souřadnic prvku v modelu ({0}); {1}", item.source, msg) : msg;
          continue;
        }
        // Q26-03: Ø vnitřního válce (osazený vývrt vysoustružený / odebraný jinak než prvkem díra) na kružnici souosé s jiným
        // Ø téhož pohledu → popis s odkazem jako u děr z Chytrých kót („Ø21“), ne druhá kóta průměru přes tutéž osu – tu
        // kontrola listu vzápětí hlásí jako „průměry na soustředných kružnicích“ (drawing.dia-concentric)
        ann = concentricAsCallout(res, anns, item, ann);
        ann = eqsAsCallout(res, item, ann);
        // týž rozměr v témže pohledu a směru už na listu je (duplicita – `výkres stav` „Duplicity“): nepřidá se; vygenerovaná
        // celková kóta bez „Ø“ na místě navrženého Ø (hlavová kružnice kola „52“ → „Ø52“, OPP1-23) se nahradí – rozměr jednou
        const cand = ann;
        const dup = cand.type === "dim" && LIN.has(cand.kind) ? anns.find((b) => sameLinDim(b, cand)) : undefined;
        // totéž u celkové kóty, kterou doplnilo toto dokótování dřív (hřídel: „30 (šířka Y)“ → „Ø30“, C4) – jen když se tím
        // úplnost celkově zlepší (celková položka zůstane splněná Ø kótou, nebo ji nahradí položka Ø)
        const ours = !!dup && added.some((x) => x.ann === dup);
        const newPre = (ann as { prefix?: string }).prefix ?? "";
        // pomocná kóta „(10)“ z Chytrých kót, která je jedinou kótou rozměru, polohu neurčuje (R18a, OPP1-13) – dokótovat ji
        // převede na funkční (bez závorky, na jejím místě), místo aby hlásil duplicitu (tupý svar: tloušťka desky „(10)“)
        const auxSwap = !!dup && dup.type === "dim" && (!!dup.auto || ours) && !dup.text && isAuxDim(dup) && !/^\s*\(/.test(newPre);
        const swap: boolean = auxSwap || (!!dup && dup.type === "dim" && (!!dup.auto || ours) && !dup.text && !/^\s*[ØM⌀(]/.test(dup.prefix ?? "") && /^\s*(?:\d+×\s*)?[Ø⌀]/.test(newPre)) || (item.shaft !== undefined && !!dup && dup.type === "dim" && (!!dup.auto || ours) && !dup.text && !/^\s*[M(]/.test(dup.prefix ?? ""));
        if (dup && !swap) {
          why ||= tr("navržená kóta by byla duplicitní (stejný rozměr v pohledu už je) – kontrola ji k položce nepřiřadila; zadejte kótu ručně");
          continue;
        }
        // vd1 (R4O1-13, REG4-2-3): týž rozměr jinde na listu (jiný pohled, jiný druh kóty – „52“ v půdorysu vedle navrženého
        // „Ø52“, „165 × 165“ vedle „Ø165“, R3 drážky na druhé straně osy; cad/drawing-dimdup.ts). Vygenerovanou / tímto
        // dokótováním přidanou prostou kótu nahradí navržená informativnější (Ø, R, popis); jinak se navržená nepřidá.
        let xd = dimSameMeaning(res.views, anns, cand).filter((b) => b !== dup && !isAuxDim(b));
        // týž Ø / R na téže kružnici bez počtu kusů („Ø8“ u první díry skupiny) a navržené „2× Ø8“: doplní se počet do té kóty
        // (poloha, odsazení, id i tolerance zůstanou) – ne druhá kóta téže kružnice
        const cntUp = !swap && xd.length === 1 && countUpgrade(xd[0], cand) ? xd[0] : undefined;
        if (cntUp && cntUp.type === "dim") {
          ann = { ...cntUp, prefix: newPre || undefined } as DrawingAnnotation;
          xd = [];
        } else if (cntUp?.type === "callout" && cand.type === "callout") {
          ann = { ...cntUp, lines: [cand.lines[0], ...cntUp.lines.slice(1)] };
          xd = [];
        }
        const xRemovable = xd.every((b) => b.type === "dim" && (!!b.auto || added.some((x) => x.ann === b)) && !b.text && dimDupRank(b) >= dimDupRank(cand) && dimDupRank(b) > 1);
        if (xd.length && !xRemovable) {
          why ||= tr("navržená kóta by byla duplicitní – týž rozměr už list kótuje ({0}); zadejte kótu ručně, nebo tu na listu upravte", xd.map(dupLabel).join(", "));
          continue;
        }
        if (swap && dup && dup.type === "dim") {
          // poloha a odsazení vygenerované kóty zůstanou (rozmístila je Chytré kóty), mění se jen význam (Ø) a původ
          const { auto: _auto, placed: _placed, ...keep } = dup;
          void _auto;
          void _placed;
          const suffix = item.shaft ? item.shaft.suffix : auxSwap ? (keep.suffix ?? "").replace(/\)\s*$/, "") || undefined : keep.suffix;
          ann = { ...keep, id: ann.id, prefix: newPre || undefined, suffix, ...(ann.by ? { by: ann.by } : {}) } as DrawingAnnotation;
        }
        const next = cntUp ? anns.map((b) => (b === cntUp ? ann : b)) : [...anns.filter((b) => (!swap || b !== dup) && !xd.includes(b)), ann];
        const r2 = sheetDimCheck(doc, res, next, o);
        const it2 = r2?.items.find((q) => q.id === item.id);
        let better = !!r2 && (ours || auxSwap ? missingItems(r2).length < missingItems(r!).length : !it2 || !isMissing(it2) || (it2.status === "partial" && item.status === "missing") || missingItems(r2).length < missingItems(r!).length);
        // odebraná duplicitní kóta nesmí nic jiného rozbít (úplnost kót, určení středů oblouků)
        if (better && xd.length) better = missingItems(r2!).length < missingItems(r!).length && r2!.size.ok >= r!.size.ok && r2!.pos.ok >= r!.pos.ok && centerCheck(res.views, next, o).ok >= centerCheck(res.views, anns, o).ok;
        if (better) {
          ok = { ann, next, r2: r2!, ours, dup, xd };
          break;
        }
        why = tr("navržená kóta položku nesplnila (kontrola ji k ploše nepřiřadila) – zadejte ji nástrojem Kóta / výkres kóta …");
      }
      if (!ok) {
        failedM.set(item.id, { item, why: sides.why || why || err || tr("navržená kóta položku nesplnila (kontrola ji k ploše nepřiřadila) – zadejte ji nástrojem Kóta / výkres kóta …") });
        continue;
      }
      anns = ok.next;
      r = ok.r2;
      if (ok.ours) added.splice(added.findIndex((x) => x.ann === ok!.dup), 1); // nahrazená kóta tohoto dokótování se nevypisuje
      // nahrazená vygenerovaná kóta se už negeneruje (jinak ji Chytré kóty po změně modelu vrátí – duplicita znovu)
      else if (ok.dup?.auto && !anns.includes(ok.dup)) off.push(ok.dup.auto);
      for (const b of ok.xd ?? []) drop(b);
      added.push({ item, ann: ok.ann });
      progress = true;
    }
    if (!progress) break;
  }
  // vd1 (R4O1-13, REG4-2-3, VER4-vr-OPP1-23): duplicitní kóty, které zůstaly (vygenerovaná „52“ v půdorysu vedle doplněného
  // „Ø52“, „50,629“ vedle „Ø51“ kola z15) – odebere se vygenerovaná / doplněná kóta, kterou jiný člen skupiny nahradí
  // stejně nebo víc informativní (Ø / R / popis zůstává), jen když tím úplnost kót ani určení středů oblouků neklesne
  for (let guard = 0; guard < 16 && r; guard++) {
    let done = false;
    for (const g of dimDuplicates(res.views, anns)) {
      const real = g.filter((a) => !isAuxDim(a));
      if (real.length < 2) continue;
      const cands = real.filter((b) => b.type === "dim" && (!!b.auto || added.some((x) => x.ann === b)) && !b.text && dimDupRank(b) > 1 && real.some((c) => c !== b && dimDupRank(c) <= dimDupRank(b))).sort((a, b) => dimDupRank(b) - dimDupRank(a));
      for (const b of cands) {
        const without = anns.filter((a) => a !== b);
        const r2 = sheetDimCheck(doc, res, without, o);
        if (!r2 || missingItems(r2).length > missingItems(r).length || r2.size.ok < r.size.ok || r2.pos.ok < r.pos.ok) continue;
        if (centerCheck(res.views, without, o).ok < centerCheck(res.views, anns, o).ok) continue;
        anns = without;
        r = r2;
        drop(b);
        done = true;
        break;
      }
      if (done) break;
    }
    if (!done) break;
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
  // R18b (REG-1-3): řetěz, který uzavírají jen nutné kóty (velikosti prvků + celková), dostane jednu doplněnou kótu do
  // závorky (pomocná, ISO 129-1) – nejdelší doplněnou bez tolerance, jen když tím úplnost kót ani určení středů neklesne
  for (let guard = 0; guard < 8 && r; guard++) {
    const closed = dimRuleIssues(res.views, anns, { agent: true, ...(o.dimFunctional ? { functional: o.dimFunctional } : {}) }).filter((q) => q.code === "drawing.dim-chain-closed");
    let done = false;
    for (const q of closed) {
      const mine = added.filter((x) => x.ann.type === "dim" && LIN.has(x.ann.kind) && q.ids.includes(x.ann.id) && !(x.ann as { tolerance?: unknown }).tolerance);
      const val = (a: DrawingAnnotation) => (a.type === "dim" && "b" in a ? Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) : 0);
      mine.sort((a, b) => val(b.ann) - val(a.ann));
      for (const x of mine) {
        const aux = { ...x.ann, prefix: `(${(x.ann as { prefix?: string }).prefix ?? ""}`, suffix: `${(x.ann as { suffix?: string }).suffix ?? ""})` } as DrawingAnnotation;
        const next = anns.map((a) => (a === x.ann ? aux : a));
        const r2 = sheetDimCheck(doc, res, next, o);
        if (!r2 || missingItems(r2).length > missingItems(r).length || r2.size.ok < r.size.ok || r2.pos.ok < r.pos.ok) continue;
        if (centerCheck(res.views, next, o).ok < centerCheck(res.views, anns, o).ok) continue;
        anns = next;
        r = r2;
        x.ann = aux;
        done = true;
        break;
      }
      if (done) break;
    }
    if (!done) break;
  }
  // Q26-03 (R16): střed oříznutého / koncového oblouku bez polohy v ose pohledu („střed oblouku neurčen – chybí poloha středu
  // svisle“) – kontrola úplnosti ho po dokótování hlásila ✗ drawing.arc-center, ačkoli kótu do středu jde doplnit stejně jako
  // polohu díry: délková kóta od kraje obrysu pohledu do středu oblouku. Přijme se jen kóta, po které středů přibude a která
  // nezhorší úplnost kót, nezdvojí rozměr a neuzavře řetězec.
  if (r && (opt.which ?? "all") !== "size" && !opt.only) {
    const chainN = (l: readonly DrawingAnnotation[]) => dimRuleIssues(res.views, l, { agent: true, ...(o.dimFunctional ? { functional: o.dimFunctional } : {}) }).filter((q) => q.code === "drawing.dim-chain-closed").length;
    const tried = new Set<string>();
    for (let guard = 0, most = 12; guard < most && r; guard++) {
      const cc = centerCheck(res.views, anns, o);
      // lišta s řadou výřezů: každý střed smí chybět ve dvou osách
      if (!guard) most = Math.min(80, Math.max(12, 2 * cc.items.length));
      const it = cc.items.find((x) => x.missing.some((m) => m !== "mark" && !tried.has(`${x.view}:${x.c[0].toFixed(3)}:${x.c[1].toFixed(3)}:${x.r.toFixed(3)}:${m}`)));
      if (!it) break;
      const m = it.missing.find((q) => q !== "mark" && !tried.has(`${it.view}:${it.c[0].toFixed(3)}:${it.c[1].toFixed(3)}:${it.r.toFixed(3)}:${q}`)) as "x" | "y";
      tried.add(`${it.view}:${it.c[0].toFixed(3)}:${it.c[1].toFixed(3)}:${it.r.toFixed(3)}:${m}`);
      const v = res.views.find((x) => x.key === it.view);
      if (!v) continue;
      const k = m === "x" ? 0 : 1;
      // kraje obrysu pohledu v souřadnicích agenta (y nahoru); bližší kraj napřed
      const edges = (k === 0 ? [v.x0, v.x0 + v.w] : [-(v.y0 + v.h), -v.y0]).filter((e) => Math.abs(e - it.c[k]) > 1e-3).sort((a, b) => Math.abs(a - it.c[k]) - Math.abs(b - it.c[k]));
      const kind = k === 0 ? "horizontal" : "vertical";
      const n = anns.filter((a) => a.type === "dim" && a.view === it.view && a.kind === kind && !a.auto).length;
      const c0 = chainN(anns);
      const inside = it.c[0] >= v.x0 - 1e-6 && it.c[0] <= v.x0 + v.w + 1e-6 && it.c[1] >= -(v.y0 + v.h) - 1e-6 && it.c[1] <= -v.y0 + 1e-6;
      /** kóty najednou: přijme se jen úbytek neurčených středů bez zhoršení úplnosti, duplicity, uzavřeného řetězce a kóty mimo papír */
      const accept = (list: { ann: DrawingAnnotation; label: string; value: number }[], key: string): boolean => {
        if (!list.length) return false;
        const next = [...anns];
        for (const { ann } of list) {
          if (next.some((b) => sameLinDim(b, ann)) || dimSameMeaning(res.views, next, ann).some((b) => !isAuxDim(b)) || (!inside && outsideFrame(res, ann))) return false;
          next.push(ann);
        }
        let r2 = sheetDimCheck(doc, res, next, o);
        if (!r2 || missingItems(r2).length > missingItems(r!).length || r2.size.ok < r!.size.ok || r2.pos.ok < r!.pos.ok) return false;
        const ok2 = centerCheck(res.views, next, o).ok;
        if (ok2 <= cc.ok) return false;
        if (chainN(next) > c0) {
          // kóta středu uzavře řetězec (38 od kraje + 6 do kraje + celková 44): jedna z kót do závorky, střed zůstane určený
          const ids = (l: readonly DrawingAnnotation[]) => dimRuleIssues(res.views, l, { agent: true, ...(o.dimFunctional ? { functional: o.dimFunctional } : {}) }).filter((q) => q.code === "drawing.dim-chain-closed").map((q) => q.ids);
          const fr = openChains(res.views, next, { ...r2, overdet: [] }, (l) => (centerCheck(res.views, l, o).ok < ok2 ? null : sheetDimCheck(doc, res, l, o)), ids, new Set([...added, ...list].map((x) => x.ann.id)), (x) => missingItems(x).length);
          if (chainN(fr.anns) > c0) return false;
          const at = (id: string) => fr.made.find((b) => b.id === id);
          for (const x of [...added, ...list]) x.ann = at(x.ann.id) ?? x.ann;
          changedAux.push(...fr.made);
          next.splice(0, next.length, ...fr.anns);
          r2 = fr.r;
        }
        anns = next;
        r = r2;
        list.forEach((x, q) => added.push({ item: { id: `center:${it.view}:${it.c[0].toFixed(3)}:${it.c[1].toFixed(3)}:${key}${q || ""}`, kind: "pos", status: "ok", label: x.label, source: tr("středy oblouků"), dim: "lin", value: x.value }, ann: x.ann }));
        return true;
      };
      const manual = (sug: DimSuggestion, off: number): DrawingAnnotation | null => {
        try {
          return makeManualDim(res, o, sug as Parameters<typeof makeManualDim>[2], off).ann;
        } catch (bug0) {
          noteBug(bug0, "drawing-dimcheck.manual");
          return null;
        }
      };
      const byCenter = () =>
        edges.some((e) => {
          const ann = manual({ kind, view: it.view, p1: k === 0 ? [e, it.c[1]] : [it.c[0], e], p2: it.c }, 10 + 7 * n);
          return !!ann && accept([{ ann, label: tr("střed oblouku R{0} – poloha {1}", fmtR(it.r), k === 0 ? tr("vodorovně") : tr("svisle")), value: Math.abs(e - it.c[k]) }], m);
        });
      // vlna 27: střed mimo obrys dílu – kótují se krajní body oblouku (s R dávají střed), ne vzdálenost do bodu mimo papír
      const byEnds = () => {
        const list: { ann: DrawingAnnotation; label: string; value: number }[] = [];
        for (const [q, d] of arcEndDims(v, anns, it).entries()) {
          const P = viewToAgent(d.p);
          const own = (d.k === 0 ? [v.x0, v.x0 + v.w] : [-(v.y0 + v.h), -v.y0]).sort((a, b) => Math.abs(a - P[d.k]) - Math.abs(b - P[d.k]));
          const kd = d.k === 0 ? "horizontal" : "vertical";
          const n0 = anns.filter((a) => a.type === "dim" && a.view === it.view && a.kind === kd && !a.auto).length + q;
          const ann = own.map((e) => manual({ kind: kd, view: it.view, p1: d.k === 0 ? [e, P[1]] : [P[0], e], p2: P }, 10 + 7 * n0)).find((a) => !!a && !anns.some((b) => sameLinDim(b, a)));
          if (!ann) return false;
          list.push({ ann, label: tr("konec oblouku R{0} – poloha {1}", fmtR(it.r), d.k === 0 ? tr("vodorovně") : tr("svisle")), value: Math.min(...own.map((e) => Math.abs(e - P[d.k]))) });
        }
        return accept(list, "e");
      };
      // MT28-15: středu chybí obě polohy – jedna kóta sama nic nesplní, zkusí se obě najednou (od každého kraje)
      const byBoth = () => {
        if (!(["x", "y"] as const).every((q) => it.missing.includes(q))) return false;
        const ends = ([0, 1] as const).map((j) => (j === 0 ? [v.x0, v.x0 + v.w] : [-(v.y0 + v.h), -v.y0]).filter((e) => Math.abs(e - it.c[j]) > 1e-3).sort((a, b) => Math.abs(a - it.c[j]) - Math.abs(b - it.c[j])));
        const one = (j: 0 | 1, e: number) => {
          const kd = j === 0 ? ("horizontal" as const) : ("vertical" as const);
          const n0 = anns.filter((a) => a.type === "dim" && a.view === it.view && a.kind === kd && !a.auto).length;
          const ann = manual({ kind: kd, view: it.view, p1: j === 0 ? [e, it.c[1]] : [it.c[0], e], p2: it.c }, 10 + 7 * n0);
          return ann && { ann, label: tr("střed oblouku R{0} – poloha {1}", fmtR(it.r), j === 0 ? tr("vodorovně") : tr("svisle")), value: Math.abs(e - it.c[j]) };
        };
        return ends[0].some((ex) => ends[1].some((ey) => {
          const list = [one(0, ex), one(1, ey)];
          return list.every((x) => !!x) && accept(list as NonNullable<(typeof list)[number]>[], "xy");
        }));
      };
      if (inside) void (byCenter() || byBoth() || byEnds());
      else void (byEnds() || byCenter());
    }
  }
  // přeurčení, které zbylo (úhel i délky šikmé plochy, řetězec s vygenerovanou kótou): jedna z kót do závorky
  if (r && !opt.only && passes > 1) {
    const chains = (l: readonly DrawingAnnotation[]) => dimRuleIssues(res.views, l, { agent: true, ...(o.dimFunctional ? { functional: o.dimFunctional } : {}) }).filter((q) => q.code === "drawing.dim-chain-closed").map((q) => q.ids);
    if (r.overdet?.length || chains(anns).length) {
      const c0 = centerCheck(res.views, anns, o).ok;
      const fr = openChains(res.views, anns, r, (l) => (centerCheck(res.views, l, o).ok < c0 ? null : sheetDimCheck(doc, res, l, o)), chains, new Set(added.map((x) => x.ann.id)), (x) => missingItems(x).length);
      if (fr.made.length) {
        anns = fr.anns;
        r = fr.r;
        for (const x of added) x.ann = fr.made.find((a) => a.id === x.ann.id) ?? x.ann;
        changedAux.push(...fr.made);
      }
    }
  }
  // OPP1-23: doplněná kóta, jejíž text překrývá obrys / jiný text / tabulku, se odsune do volné řady mimo obrys (Ø / R odkazem
  // ven z obrysu) – měřené body zůstanou; přesun nesmí zhoršit úplnost kót ani určení středů oblouků
  let moved: ClearMove[] = [];
  if (added.length) {
    anns = rowsOutside(res.views, anns, new Set(added.map((x) => x.ann.id)));
    const byId = new Map(anns.map((a) => [a.id, a]));
    for (const x of added) x.ann = byId.get(x.ann.id) ?? x.ann;
  }
  if (opt.base && r && added.length) {
    const r0 = r;
    const c0 = centerCheck(res.views, anns, o).ok;
    const guard = (next: DrawingAnnotation[]) => {
      const r2 = sheetDimCheck(doc, res, next, o);
      return !!r2 && missingItems(r2).length <= missingItems(r0).length && r2.size.ok >= r0.size.ok && r2.pos.ok >= r0.pos.ok && centerCheck(res.views, next, o).ok >= c0;
    };
    const cl = clearDims(opt.base, anns, added.map((x) => x.ann.id), guard);
    if (cl.moved.length) {
      const byId = new Map(cl.anns.map((a) => [a.id, a]));
      for (const x of added) x.ann = byId.get(x.ann.id) ?? x.ann;
      anns = cl.anns;
      r = sheetDimCheck(doc, res, anns, o);
      moved = cl.moved;
    }
    // Q26-02 (w26koty/auto-clear.ts): co po rozmístění dál hlásí kontrola listu (text doplněné kóty přes čáru jiné kóty, přes
    // jiný text, přes vlastní vynášecí čáru) – ještě jednou podle skutečné kontroly listu; přijme se jen úbytek překryvů
    const ac = clearAutoOverlaps(opt.base, anns, o, [...added.map((x) => x.ann.id), ...changedAux.map((x) => x.id)], guard); // i kóta, kterou závorka rozšířila (MO28-32)
    if (ac.moved.length) {
      const byId = new Map(ac.anns.map((a) => [a.id, a]));
      for (const x of added) x.ann = byId.get(x.ann.id) ?? x.ann;
      anns = ac.anns;
      r = sheetDimCheck(doc, res, anns, o);
      moved = [...moved.filter((m) => !ac.moved.some((x) => x.id === m.id)), ...ac.moved];
    }
  }
  // položka, kterou později splnila jiná kóta (řetěz), už nechybí
  const still = new Set(r ? missingItems(r).map((q) => q.id) : []);
  const failed = [...failedM.values()].filter((f) => still.has(f.item.id));
  return { anns, added, failed, after: r, ...(moved.length ? { moved } : {}), ...(removed.length ? { removed } : {}), ...(off.length ? { off: [...new Set(off)] } : {}), ...(changedAux.length ? { aux: changedAux } : {}) };
}

/** proč kontrola pro položku kótu nenavrhla (Q-X6 – u každé položky důvod) */
function noSuggestionWhy(q: DimReq): string {
  if (q.setback) return tr("oblouk zaoblení {0} není v žádném pohledu vidět – hodnotu setbacku doplňte poznámkou: výkres poznámka \"Rohové přechody {1}\"", q.setback.radii.map((r) => `R${String(r).replace(".", ",")}`).join(", "), setbackText(q.setback));
  // KT28-10: šikmá plocha uvnitř dutiny není zvenku vidět – poradit řez, který ji ukáže, ne souřadnice ručně
  if (q.ang?.kind === "plane" && !q.why) {
    const { n, p } = q.ang;
    const k = n.findIndex((x) => Math.abs(x) < 1e-6);
    if (k >= 0) return tr("šikmá plocha je uvnitř dílu a zvenku není vidět – přidejte řez a list znovu rozvrhněte: výkres řez {0}, pak výkres auto a výkres dokótovat", `${["YZ", "XZ", "XY"][k]} ${"XYZ"[k]}=${String(Math.round(p[k] * 1000) / 1000)}`);
  }
  if (q.ang) return q.why ?? tr("úhel nejde okótovat automaticky – v pohledu, kde je vidět skutečně, chybí hrana nebo osa pro rameno kóty; zadejte ho ručně: výkres kóta úhel pohled <pohled> x1 y1 x2 y2 x3 y3 x4 y4");
  if (q.byValue) return tr("rozměr je známý jen hodnotou z historie modelu (bez geometrie na listu)");
  if (q.entity?.t === "round" && q.brepGeom?.tori?.length && !q.brepGeom.cyls?.length) return tr("poloměr anuloidu (toroidní drážka, zaoblení rotační hrany) se kótuje v pohledu kolmém na osu, kde je obrys průřezu oblouk – na listu takový pohled není; přidejte ho, nebo kótujte ručně: výkres kóta poloměr pohled <pohled> střed x y r R");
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
