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
import type { DrawingIssue } from "./drawing-issues";
import { annViewName, dimValue, shortId } from "./drawing-marks";
import { dimLabel } from "./drawing";
import { tr } from "./i18n";
import type { DrawingAnnotation, Vec2 } from "./types";

export type DimAttachState = "lost" | "moved" | "noView";
export type DimAttach = {
  /** index poznámky v seznamu listu (id `a<n+1>`) */
  index: number;
  ann: DimAnn;
  state: DimAttachState;
  /** hodnota, kterou kóta měla (uložené body) a kterou má teď na listu (přichycená geometrie) */
  was: number;
  now: number;
};

/** tolerance shody bodů [mm modelu] – jako dohledání kót v cad/drawing.ts */
const TOL = 0.01;
const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= TOL;

/** bod kóty dvou bodů leží na vrcholu pohledu (konec hrany, střed kružnice) */
function onVertex(v: PlacedView, p: Vec2): boolean {
  const pk = pickViewEnt(v.ents ?? [], p, TOL, "point");
  return !!pk && pk.kind === "point" && near(pk.p, p);
}

/**
 * Kde bod leží na geometrii pohledu (vlna 24 kolo 4, R15b / R13): `v` = vrchol / střed kružnice, `e` = na hraně nebo
 * kružnici (s tečným směrem v bodě), null = mimo geometrii (volný bod).
 */
export function pointOn(v: Pick<PlacedView, "ents">, p: Vec2, tol = 2 * TOL): { k: "v" } | { k: "e"; dir: Vec2 } | null {
  const ents = v.ents ?? [];
  const pk = pickViewEnt(ents, p, tol, "point");
  if (pk?.kind === "point") return { k: "v" };
  const e = pickViewEnt(ents, p, tol, "any");
  if (e?.kind === "line") {
    const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1;
    return { k: "e", dir: [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l] };
  }
  if (e?.kind === "circle") {
    const l = Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) || 1;
    return { k: "e", dir: [-(p[1] - e.c[1]) / l, (p[0] - e.c[0]) / l] };
  }
  return null;
}

/** směr měření délkové kóty (jednotkový vektor v souřadnicích pohledu) */
const measureDir = (a: Extract<DimAnn, { a: Vec2 }>): Vec2 => {
  if (a.kind === "horizontal") return [1, 0];
  if (a.kind === "vertical") return [0, 1];
  const l = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) || 1;
  return [(a.b[0] - a.a[0]) / l, (a.b[1] - a.a[1]) / l];
};

/**
 * Body délkové kóty (ne kóty hrany), jejichž poloha ve směru měření není dána modelem (R13, kolo 4 – OPP2-6): bod mimo
 * geometrii, nebo bod na hraně / kružnici, po které se dá posouvat ve směru měření (bod „někde na horní hraně“ u vodorovné
 * kóty). Vrchol, střed, bod na hraně kolmé ke směru měření a krajní bod kružnice určené jsou. Prázdné = hodnota je z modelu.
 */
export function undeterminedPoints(views: readonly PlacedView[], a: DimAnn): { p: Vec2; why: "free" | "slide" }[] {
  if (a.view === "sheet" || !("a" in a) || a.kind === "angle" || ("edge" in a && a.edge)) return [];
  const v = views.find((x) => x.key === a.view);
  if (!v?.ents) return [];
  const d = measureDir(a as Extract<DimAnn, { a: Vec2 }>);
  const out: { p: Vec2; why: "free" | "slide" }[] = [];
  for (const p of [a.a, a.b]) {
    const on = pointOn(v, p);
    if (!on) out.push({ p, why: "free" });
    else if (on.k === "e" && Math.abs(on.dir[0] * d[0] + on.dir[1] * d[1]) > 1e-3) out.push({ p, why: "slide" });
  }
  return out;
}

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
  const out: DimAttach[] = [];
  anns.forEach((a, index) => {
    if (a.type !== "dim" || a.auto || a.view === "sheet") return;
    const rs = resolveDim(views, a);
    const was = dimValue(views, a);
    if (rs.status === "noView") return void out.push({ index, ann: a, state: "noView", was, now: was });
    if (rs.status === "lost") return void out.push({ index, ann: a, state: "lost", was, now: was });
    const v = views.find((x) => x.key === a.view);
    // kóta dvou bodů přichycených ke geometrii (`snap` / starší `geo`): bod na vrcholu / středu musí být pořád vrchol, bod na
    // hraně pořád na hraně nebo kružnici – jinak je kóta osiřelá (R15b, kolo 4 – REG-2-1, OPP2-10: smazaná / posunutá díra)
    const snap = snapOf(a);
    if (v?.ents && snap && "a" in a && !("edge" in a && a.edge)) {
      const gone = [a.a, a.b].some((p, i) => (snap[i] === "v" ? !onVertex(v, p) : snap[i] === "e" ? !pointOn(v, p) : false));
      if (gone) return void out.push({ index, ann: a, state: "lost", was, now: was });
    }
    if (moved(a, rs.a)) out.push({ index, ann: a, state: "moved", was, now: dimValue(views, rs.a) });
  });
  return out;
}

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
  } as DimAnn;
}

/** popisek kóty pro výpis: hodnota na listu, u přichycené i zadaná hodnota */
export function attachLabel(x: DimAttach): string {
  const now = dimLabel(x.ann, x.now);
  return x.state === "moved" ? tr("{0} (zadáno {1})", now, dimLabel(x.ann, x.was)) : now;
}

/** text jedné kóty do hlášení: „a4 60 (přední) – hrana ani body už v pohledu nejsou“ */
function itemText(x: DimAttach, o?: Partial<DrawingOptions>): string {
  const head = `${shortId(x.index)} ${dimLabel(x.ann, x.was)} (${annViewName(x.ann.view, o)})`;
  if (x.state === "noView") return tr("{0} – pohled kóty na listu není, kóta se nekreslí", head);
  if (x.state === "lost") return tr("{0} – geometrie, ke které se kóta váže, v pohledu není; kóta se kreslí podle uložených bodů", head);
  return tr("{0} – přichycena ke změněné geometrii, na listu teď {1}", head, dimLabel(x.ann, x.now));
}

/** text hlášení ⚠ drawing.dim-detached (null = všechny ruční kóty odpovídají geometrii) */
export function dimAttachText(list: readonly DimAttach[], o?: Partial<DrawingOptions>): string | null {
  if (!list.length) return null;
  const items = list.slice(0, 6).map((x) => itemText(x, o)).join("; ") + (list.length > 6 ? tr("; a dalších {0}", list.length - 6) : "");
  const mv = list.find((x) => x.state === "moved");
  const gone = list.find((x) => x.state !== "moved");
  const fix = [mv ? tr("přichycenou kótu zkontrolujte a potvrďte (výkres upravit {0} odsazení=…)", shortId(mv.index)) : "", gone ? tr("kótu bez geometrie vložte znovu nebo smažte (výkres smazat {0})", shortId(gone.index)) : ""].filter(Boolean).join("; ");
  return tr("ruční kóty po změně modelu neodpovídají geometrii ({0}): {1} – {2}", list.length, items, fix);
}

/** hlášení listu ⚠ drawing.dim-detached (vyhodnocení listu, `výkres stav`, export) */
export function dimAttachIssue(views: PlacedView[], anns: readonly DrawingAnnotation[], o?: Partial<DrawingOptions>, sheetId?: string): DrawingIssue | null {
  const list = userDimAttach(views, anns);
  const text = dimAttachText(list, o);
  if (!text) return null;
  return { level: "warn", code: "drawing.dim-detached", kind: "dim-detached", text, ...(sheetId ? { sheetId } : {}), data: { dims: list.map((x) => ({ id: shortId(x.index), state: x.state, was: x.was, now: x.now })) } };
}
