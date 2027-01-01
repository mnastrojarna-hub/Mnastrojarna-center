/**
 * Ruční kóty po změně modelu (vlna 22, bod 20 – výkres; kolo 3 fáze 2): kóta, kterou zadal uživatel (ne Chytré kóty), se
 * váže na geometrii pohledu (hrana, kružnice, úhel dvou hran, dva body přichycené k vrcholům). Po změně modelu:
 * - geometrie zmizela / nejde určit jednoznačně (`lost`) – kóta se kreslí podle uložených bodů a „visí“ mimo díl;
 * - kóta se přichytila ke změněné geometrii (`moved` – zkrácená hrana, jiný průměr v tomtéž středu): na listu je jiná
 *   hodnota, než uživatel zadal;
 * - pohled kóty na listu není (`noView`) – kóta se nekreslí.
 * Dřív to vidělo jen okno výkresu (oranžová značka u ztracené kóty); `výkres stav` psal uloženou hodnotu („60 *“ na dílu
 * délky 30) a vyhodnocení listu hlásilo „✓ bez nálezů“. Teď ⚠ `drawing.dim-detached` s id kóty, hodnotou a radou –
 * ve `výkres stav`, při vyhodnocení listu (konec bloku / běhu) i při exportu. Potvrzení přichycené kóty: `výkres upravit aN …`
 * (uloží nynější geometrii), jinak `výkres smazat aN`.
 */
import { resolveDim, pickViewEnt, type DimAnn, type DrawingOptions, type PlacedView } from "./drawing";
import { pointOn } from "./drawing-dim-points";
import type { DrawingIssue } from "./drawing-issues";
import { annLabel, annViewName, dimValue } from "./drawing-marks";
import { deadFeatureDim, isStaleAuto } from "./w25drw5/stale-feature"; // vlna 25 kolo 14 (drw5): prvek kóty smazán
import { annNos } from "./w25e/ann-ids"; // vlna 25 kolo 5: stálá id kót
import { dimLabel } from "./drawing";
import { reattachText } from "./w28hlaseni/reattach"; // AU28-09: nejpravděpodobnější nová geometrie s příkazem
import { tr } from "./i18n";
import type { DrawingAnnotation, Vec2 } from "./types";

// bod na geometrii pohledu a body délkové kóty, které model neurčuje (R13 / R15b) – cad/drawing-dim-points.ts (kolo 6: bez cyklu
// importů s cad/drawing-marks.ts, které je volá při vložení kóty)
export { pointOn, undeterminedPoints } from "./drawing-dim-points";

export type DimAttachState = "lost" | "moved" | "noView";
export type DimAttach = {
  /** index poznámky v seznamu listu (id `a<n+1>`) */
  index: number;
  /** id kóty `aN` (vlna 25 kolo 5: po smazání poznámky trvalé číslo – cad/w25e/ann-ids.ts) */
  ref?: string;
  ann: DimAnn;
  state: DimAttachState;
  /** hodnota, kterou kóta měla (uložené body) a kterou má teď na listu (přichycená geometrie) */
  was: number;
  now: number;
  /**
   * proč je kóta „lost“ (R4O1-19, kolo 6): `unbound` = rameno úhlové kóty neleželo na hraně ani ose pohledu už při vložení
   * (nejde o změnu modelu); chybí = geometrie, na které kóta ležela, po změně modelu zanikla
   */
  why?: "unbound" | "feature";
};

/** tolerance shody bodů [mm modelu] – jako dohledání kót v cad/drawing.ts */
const TOL = 0.01;
const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= TOL;

/** bod kóty dvou bodů leží na vrcholu pohledu (konec hrany, střed kružnice) */
export function onVertex(v: PlacedView, p: Vec2): boolean {
  const pk = pickViewEnt(v.ents ?? [], p, TOL, "point");
  return !!pk && pk.kind === "point" && near(pk.p, p);
}

/**
 * vazba ramen úhlové kóty (R4O1-19, kolo 6): "e" = hrana pohledu, "x" = osa díry / válce, "h" = vodorovně / svisle z rohu druhého ramene, "" = rameno neleží na hraně ani
 * ose (zapíše vložení kóty – cad/drawing-marks.ts); null = starší kóta bez záznamu
 */
export const armsOf = (a: DimAnn): ("e" | "x" | "h" | "")[] | null => {
  const r = (a as DimAnn & { arms?: unknown }).arms;
  return a.kind === "angle" && Array.isArray(r) && r.length === 2 ? (r as ("e" | "x" | "h" | "")[]) : null;
};

/** vazba bodů kóty dvou bodů: uložená (`snap`), u starší kóty `geo` = oba vrcholy; null = bez vazby (starší kóta) */
function snapOf(a: DimAnn): ("v" | "e" | "")[] | null {
  if ("snap" in a && Array.isArray(a.snap) && a.snap.length === 2) return a.snap;
  return "geo" in a && a.geo ? ["v", "v"] : null;
}

/** změnila se poloha kóty po dohledání geometrie (jiný průměr, jiné konce hrany) */
function moved(a: DimAnn, b: DimAnn): boolean {
  if (a === b) return false;
  if ("r" in a && "r" in b) return Math.abs(a.r - b.r) > TOL || !near(a.c, b.c);
  if (a.kind === "angle" && b.kind === "angle") return !near(a.a, b.a) || !near(a.b, b.b) || !near(a.a2, b.a2) || !near(a.b2, b.b2);
  if ("a" in a && "a" in b) return !near(a.a, b.a) || !near(a.b, b.b);
  return false;
}

/**
 * Ruční kóty listu, které po změně modelu neodpovídají geometrii (Chytré kóty se přegenerují samy, kóty listu „sheet“
 * nemají geometrii). `anns` = poznámky listu v pořadí `výkres stav` (id a1, a2…).
 */
export function userDimAttach(views: PlacedView[], anns: readonly DrawingAnnotation[]): DimAttach[] {
  const out0: DimAttach[] = [];
  const nos = annNos(anns);
  const out = { push: (x: DimAttach) => out0.push({ ...x, ref: `a${nos[x.index] ?? x.index + 1}` }) };
  anns.forEach((a, index) => {
    if (a.type !== "dim" || a.auto || a.view === "sheet") return;
    const rs = resolveDim(views, a);
    const was = dimValue(views, a);
    if (rs.status === "noView") return void out.push({ index, ann: a, state: "noView", was, now: was });
    // vlna 25 kolo 14 (drw5): prvek, ke kterému se kóta váže (fref), zmizel – osiřelá i tehdy, když na stejném místě leží jiný
    // (nový) prvek; kóta se na něj tiše nepřepojí
    if (deadFeatureDim(views.find((x) => x.key === a.view), a)) return void out.push({ index, ann: a, state: "lost", was, now: was, why: "feature" });
    if (rs.status === "lost") return void out.push({ index, ann: a, state: "lost", was, now: was, ...(armsOf(a)?.includes("") ? { why: "unbound" as const } : {}) });
    const v = views.find((x) => x.key === a.view);
    // kóta dvou bodů přichycených ke geometrii (`snap` / starší `geo`): bod na vrcholu / středu musí být pořád vrchol, bod na
    // hraně pořád na hraně nebo kružnici – jinak je kóta osiřelá (R15b, kolo 4 – REG-2-1, OPP2-10: smazaná / posunutá díra)
    const snap = snapOf(a);
    if (v?.ents && snap && "a" in a && !("edge" in a && a.edge)) {
      // body po dohledání (bod na středu díry jde s dírou – R15b kolo 6, cad/drawing-anchors.ts)
      const pts = "a" in rs.a ? [rs.a.a, rs.a.b] : [a.a, a.b];
      const gone = pts.some((p, i) => (snap[i] === "v" ? !onVertex(v, p) : snap[i] === "e" ? !pointOn(v, p) : false));
      if (gone) return void out.push({ index, ann: a, state: "lost", was, now: was });
    }
    if (moved(a, rs.a)) out.push({ index, ann: a, state: "moved", was, now: dimValue(views, rs.a) });
  });
  return out0;
}

/** id kóty z výsledku `userDimAttach` */
export const attachRef = (x: Pick<DimAttach, "index" | "ref">): string => x.ref ?? `a${x.index + 1}`;

/** kóta s uloženou geometrií, kterou kóta teď na listu má (potvrzení přichycené kóty – `výkres upravit aN …`) */
export function settleDim(views: PlacedView[], a: DimAnn): DimAnn {
  const rs = resolveDim(views, a);
  return rs.status === "ok" ? rs.a : a;
}

/**
 * Znovu vybraná geometrie ztracené kóty (GUI „Vybrat znovu“ u ⚠, kolo 4 / 6): nová kóta z nového výběru převezme id
 * a údaje uživatele původní kóty (text, přípona / tolerance, předpona s počtem „n× “, revize, zobrazení uložení), aby
 * odkazy `aN`, tolerance a revize zůstaly – mění se jen geometrie, ke které se kóta váže.
 */
export function rebindDim(old: DimAnn, fresh: DimAnn): DimAnn {
  const keepPrefix = !!old.prefix && /^\d+× $/.test(old.prefix) && "r" in old === "r" in fresh;
  return {
    ...fresh,
    id: old.id,
    ...(old.text ? { text: old.text } : {}),
    ...(old.suffix ? { suffix: old.suffix } : {}),
    // R13 / R15b (vlna 24): strukturovaná tolerance kóty (uložení, úchylky) zůstává i u kóty připojené jinam
    ...(old.tolerance ? { tolerance: old.tolerance } : {}),
    ...(keepPrefix ? { prefix: old.prefix } : {}),
    ...(old.rev ? { rev: old.rev } : {}),
    ...(old.tolShow ? { tolShow: old.tolShow } : {}),
    ...(old.role ? { role: old.role } : {}),
    ...(old.places !== undefined ? { places: old.places } : {}),
  } as DimAnn;
}

/** popisek kóty pro výpis: hodnota na listu, u přichycené i zadaná hodnota */
export function attachLabel(x: DimAttach): string {
  const now = dimLabel(x.ann, x.now);
  return x.state === "moved" ? tr("{0} (zadáno {1})", now, dimLabel(x.ann, x.was)) : now;
}

/** text jedné kóty do hlášení: „a4 60 (přední) – hrana ani body už v pohledu nejsou“ */
function itemText(x: DimAttach, o?: Partial<DrawingOptions>): string {
  const head = `${attachRef(x)} ${dimLabel(x.ann, x.was)} (${annViewName(x.ann.view, o)})`;
  if (x.state === "noView") return tr("{0} – pohled kóty na listu není, kóta se nekreslí", head);
  if (x.state === "lost" && x.why === "unbound") return tr("{0} – rameno kóty neleží na hraně ani ose v pohledu (od vložení, model se neměnil) – úhel nepochází z modelu", head);
  if (x.state === "lost" && x.why === "feature") return tr("{0} – prvek modelu, ke kterému se kóta váže, byl smazán; kóta se na jiný prvek nepřepojuje (ani na nový na stejném místě)", head);
  if (x.state === "lost") return tr("{0} – geometrie, ke které se kóta váže, v pohledu není; kóta se kreslí podle uložených bodů", head);
  // R15b (kolo 6): kóta jde s posunutým prvkem (díra, válec) a hodnota se nezměnila
  if (dimLabel(x.ann, x.now) === dimLabel(x.ann, x.was)) return tr("{0} – jde s posunutým prvkem (hodnota beze změny)", head);
  return tr("{0} – přichycena ke změněné geometrii, na listu teď {1}", head, dimLabel(x.ann, x.now));
}

/** text hlášení ⚠ drawing.dim-detached (null = všechny ruční kóty odpovídají geometrii) */
export function dimAttachText(list: readonly DimAttach[], o?: Partial<DrawingOptions>, views: readonly PlacedView[] = []): string | null {
  if (!list.length) return null;
  const items = list.slice(0, 6).map((x) => itemText(x, o)).join("; ") + (list.length > 6 ? tr("; a dalších {0}", list.length - 6) : "");
  const mv = list.find((x) => x.state === "moved");
  const gone = list.find((x) => x.state !== "moved" && x.why !== "unbound");
  const free = list.find((x) => x.why === "unbound");
  const fix = [
    mv ? tr("nové hodnoty zkontrolujte a zapište (výkres přepočítat)") : "",
    reattachText(views, list.filter((x) => x.state === "lost").map((x) => ({ ann: x.ann, ref: attachRef(x) }))),
    gone ? tr("kótu bez geometrie vložte znovu nebo smažte (výkres smazat {0})", attachRef(gone)) : "",
    free ? tr("úhlovou kótu vložte mezi dvě hrany nebo osy pohledu (výkres kóta úhel … místo {0}) nebo smažte (výkres smazat {0})", attachRef(free)) : "",
  ].filter(Boolean).join("; ");
  // R4O1-19: jen kóty bez vazby od vložení – hlášení neříká „po změně modelu“ (model se neměnil)
  if (list.every((x) => x.why === "unbound")) return tr("ruční kóty neleží na geometrii pohledu ({0}): {1} – {2}", list.length, items, fix); // = DIM_UNBOUND_KEY
  return tr("ruční kóty po změně modelu neodpovídají geometrii ({0}): {1} – {2}", list.length, items, fix);
}

/** hlášení listu ⚠ drawing.dim-detached (vyhodnocení listu, `výkres stav`, export) */
export function dimAttachIssue(views: PlacedView[], anns: readonly DrawingAnnotation[], o?: Partial<DrawingOptions>, sheetId?: string): DrawingIssue | null {
  const list = userDimAttach(views, anns);
  const stale = staleAutoAttach(views, anns, o);
  const text = [dimAttachText(list, o, views), stale.text].filter(Boolean).join("; ");
  if (!text) return null;
  return { level: "warn", code: "drawing.dim-detached", kind: "dim-detached", text, ...(sheetId ? { sheetId } : {}), data: { dims: [...list.map((x) => ({ id: attachRef(x), state: x.state, was: x.was, now: x.now })), ...stale.items.map((x) => ({ id: x.ref, state: "stale" }))] } };
}

/**
 * vlna 25 kolo 14 (drw5): vygenerované popisy smazaných prvků s úpravou uživatele (H7, „?“), které zůstaly na listu jako
 * zastaralé (mergeSmart – cad/w25drw5/stale-feature.ts): id, popisek a text hlášení (prázdný = žádné)
 */
export function staleAutoAttach(views: PlacedView[], anns: readonly DrawingAnnotation[], o?: Partial<DrawingOptions>): { items: { ref: string; label: string }[]; text: string } {
  const nos = annNos(anns);
  const items = anns.flatMap((a, i) => (isStaleAuto(a) ? [{ ref: `a${nos[i] ?? i + 1}`, label: `${annLabel(views, a)} (${annViewName(a.view, o)})` }] : []));
  if (!items.length) return { items, text: "" };
  const list = items.slice(0, 6).map((x) => `${x.ref} ${x.label}`).join(", ") + (items.length > 6 ? tr("; a dalších {0}", items.length - 6) : "");
  return { items, text: tr("zastaralé popisy smazaných prvků ({0}): {1} – prvek zmizel, úprava (tolerance, „?“) zůstala jen u starého popisu a na nový prvek se nepřenáší; smažte ho (výkres smazat {2}) a úpravu zadejte u nového prvku", items.length, list, items[0].ref) };
}
