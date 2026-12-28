/**
 * Vlna 26, N21-01: párování pohledů předlohy s modelem po jednom – celý pohled proti průmětu modelu, řez proti ŘEZU modelu
 * (rovina středem nebo osou děr), detail proti výřezu pohledu. Co se nespáruje, je „nespárováno“ s nabídkou ručního
 * přiřazení (`předloha pohled 1.2 = řez A-A`), ne „chybí na výkresu“.
 */
import { tr } from "../i18n";
import { compareGeo, modelGeo, refGeo, type Geo, type ModelEnt } from "../reference/compare";
import { viewGeometry } from "../reference/extract";
import type { GeomItem } from "../reference/geom";
import { viewName, type ModelViewKey } from "../reference/parse";
import type { RefState } from "../reference/store";
import type { RefCompare, RefView } from "../reference/types";
import { sectionAt, sectionCoord } from "../drawing-section";
import type { SectionOpt } from "../drawing";
import type { CadDoc, PlaneName } from "../types";
import { quiet } from "../w28hlaseni/quiet";

/** cíl ručního přiřazení: pohled modelu, řez (rovina a souřadnice; bez souřadnice se hledá), detail pohledu / řezu, nebo nic */
export type PairTarget = { view?: ModelViewKey; section?: { plane?: PlaneName; coord?: number }; detail?: boolean; scale?: number; none?: boolean };
export type PairView = ModelViewKey | "section";
export type ViewPair = { view: PairView; section?: SectionOpt; rv: RefView; cmp: RefCompare; mod: Geo; partial?: boolean; manual?: boolean };
export type Unpaired = { rv: RefView; coverage: number };
type Draw = (doc: CadDoc, meta: { name: string; material: string }, opts: Record<string, unknown>) => Promise<{ views: { key: string; ents?: ModelEnt[] }[] }>;

/** pokrytí, od kterého je pohled spárovaný: celý pohled 50 % (menší shoda = jiný stav téhož dílu), výřez 80 % (jinak náhoda) */
const FULL = 50;
const PART = 80;
const GOOD = 80;
const PARENT: Record<PlaneName, ModelViewKey> = { XY: "top", XZ: "front", YZ: "left" };

export const isSectionLabel = (l?: string) => !!l && (/^([A-Z])-\1$/.test(l) || /^(ŘEZ|REZ|SECTION|SCHNITT)/i.test(l));
export const isDetailLabel = (l?: string) => !!l && (/^[A-Z]$/.test(l) || /^(DETAIL|EINZELHEIT)/i.test(l));

/** jméno protějšku v protokolu: „přední“, „řez XZ (Y = 30)“, „detail z přední“ */
export function pairName(p: Pick<ViewPair, "view" | "section" | "partial">): string {
  const base = p.section ? tr("řez {0} ({1} = {2})", p.section.plane, { XY: "Z", XZ: "Y", YZ: "X" }[p.section.plane], Math.round(sectionCoord(p.section) * 1000) / 1000) : viewName(p.view);
  return p.partial ? tr("detail z {0}", base) : base;
}

const size = (g: Geo) => [g.box.x1 - g.box.x0, g.box.y1 - g.box.y0];
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, 0.03 * Math.max(a, b));
const sameSize = (w: number, h: number, g: Geo) => {
  const [a, b] = size(g);
  return (near(w, a) && near(h, b)) || (near(w, b) && near(h, a));
};

/** geometrie detailu bez vlastního kroužku výřezu (kružnice / mnohoúhelník přes celou obálku pohledu) */
function withoutRim(items: GeomItem[], v: RefView): GeomItem[] {
  const r = Math.max(v.w, v.h) / 2;
  const c = [(v.box.x0 + v.box.x1) / 2, (v.box.y0 + v.box.y1) / 2];
  const onRim = (p: readonly number[]) => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - r) <= 0.02 * r;
  return items.filter((g) => {
    if (g.curve.k === "arc") return !(Math.abs(g.curve.r - r) <= 0.02 * r && Math.hypot(g.curve.c[0] - c[0], g.curve.c[1] - c[1]) <= 0.02 * r);
    if (g.curve.k === "line") return !(onRim(g.curve.a) && onRim(g.curve.b) && Math.hypot(g.curve.a[0] - g.curve.b[0], g.curve.a[1] - g.curve.b[1]) < 0.4 * r);
    return true;
  });
}

/** souřadnice kandidátů roviny řezu: střed obálky a osy kružnic v pohledu kolmém na rovinu (nejčastější napřed) */
export function sectionCoords(views: Map<ModelViewKey, Geo>, plane: PlaneName, max = 5): number[] {
  // XZ: Y z půdorysu; YZ: X z půdorysu; XY: Z z nárysu
  const g = views.get(plane === "XY" ? "front" : "top");
  if (!g) return [];
  const i = plane === "YZ" ? 0 : 1;
  const mid = i ? (g.box.y0 + g.box.y1) / 2 : (g.box.x0 + g.box.x1) / 2;
  const n = new Map<number, number>();
  for (const c of g.circles) {
    const v = Math.round(c.c[i] * 1000) / 1000;
    n.set(v, (n.get(v) ?? 0) + 1);
  }
  const lo = i ? g.box.y0 : g.box.x0;
  const hi = i ? g.box.y1 : g.box.x1;
  const axes = [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  return [mid, ...axes].filter((v, k, all) => v > lo + 1e-6 && v < hi - 1e-6 && all.findIndex((x) => Math.abs(x - v) < 1e-3) === k).slice(0, max);
}

/** párovač jednoho běhu: průměty modelu má hotové, řezy počítá na vyžádání a drží je */
export class ViewPairer {
  private sections = new Map<string, { sec: SectionOpt; geo: Geo } | null>();
  constructor(
    private st: RefState,
    private doc: CadDoc,
    private draw: Draw,
    private views: Map<ModelViewKey, Geo>,
    private tol: number,
  ) {}

  private async section(plane: PlaneName, coord: number): Promise<{ sec: SectionOpt; geo: Geo } | null> {
    const key = `${plane}|${coord.toFixed(4)}`;
    if (!this.sections.has(key)) {
      const sec = sectionAt(plane, coord);
      const vs = { front: false, top: false, left: false, right: false, back: false, bottom: false, iso: false, [PARENT[plane]]: true };
      const r = await this.draw(this.doc, { name: this.doc.name, material: this.doc.materialName ?? this.doc.material }, { views: vs, hidden: false, dimensions: "none", section: sec, centerLines: false, balloons: false, holeTable: false, scale: 1, sheet: "auto" }).catch((bug0) => quiet(bug0, "view-pairs.r", null));
      const ents = r?.views.find((v) => v.key === "section")?.ents;
      this.sections.set(key, ents?.length ? { sec, geo: modelGeo(ents, { hidden: false, tol: this.tol }) } : null);
    }
    return this.sections.get(key)!;
  }

  private cmp(rv: RefView, mod: Geo, name: string, o: { partial?: boolean; anySize?: boolean }): RefCompare | null {
    let items = viewGeometry(this.st.model, this.st.extract, rv.id);
    if (o.partial) items = withoutRim(items, rv);
    const geo = refGeo(items, rv, { hidden: true, tol: this.tol });
    if (!geo.segs.length) return null;
    const m = !geo.segs.some((x) => x.hidden) ? { ...mod, segs: mod.segs.filter((x) => !x.hidden) } : mod;
    return m.segs.length ? compareGeo(geo, m, { tol: this.tol, view: name, refView: rv.id + (rv.label ? ` ${rv.label}` : ""), ...o }) : null;
  }

  /** nejlepší protějšek pohledu předlohy; `start` = shoda s celým průmětem, kterou už našla kontrola kót */
  async pair(rv0: RefView, start: ViewPair | null, target?: PairTarget): Promise<{ pair: ViewPair | null; coverage: number }> {
    const u = this.st.extract.sheets.find((s) => s.n === rv0.sheet)?.unitPerMm ?? 1;
    const rv: RefView = target?.scale ? { ...rv0, geomScale: target.scale * u } : rv0;
    if (target?.none) return { pair: null, coverage: 0 };
    let best = target ? null : start;
    let seen = best?.cmp.coverage ?? 0;
    const w = rv.w / (rv.geomScale || 1);
    const h = rv.h / (rv.geomScale || 1);
    const score = (c: RefCompare) => Math.min(c.coverage, c.modelCoverage) + 0.01 * c.coverage;
    const take = (c: RefCompare | null, p: Omit<ViewPair, "cmp" | "rv">, min: number) => {
      if (!c) return;
      seen = Math.max(seen, c.coverage);
      if (!target && c.coverage < min) return;
      if (!best || score(c) > score(best.cmp) + 0.5) best = { ...p, rv, cmp: c, ...(target ? { manual: true } : {}) };
    };
    if (target?.view && !target.detail) {
      const g = this.views.get(target.view);
      if (g) take(this.cmp(rv, g, viewName(target.view), { anySize: true }), { view: target.view, mod: g }, FULL);
      return { pair: best, coverage: seen };
    }
    const wantSec = target ? !!target.section : isSectionLabel(rv.label) || !best || best.cmp.coverage < GOOD;
    const tried: { sec: SectionOpt; geo: Geo }[] = [];
    if (wantSec)
      for (const plane of target?.section?.plane ? [target.section.plane] : (["XZ", "YZ", "XY"] as PlaneName[])) {
        const pg = this.views.get(PARENT[plane]);
        const detail = target?.detail || isDetailLabel(rv.label);
        // řez má obálku pohledu, do kterého se kreslí – jiná velikost = jiná rovina (detail řezu se zkusí vždy)
        if (!target && !detail && pg && !sameSize(w, h, pg)) continue;
        for (const c of target?.section?.coord !== undefined ? [target.section.coord] : sectionCoords(this.views, plane)) {
          const s = await this.section(plane, c);
          if (!s) continue;
          tried.push(s);
          if (!target?.detail) take(this.cmp(rv, s.geo, tr("řez {0}", plane), { anySize: !!target }), { view: "section", section: s.sec, mod: s.geo }, FULL);
          if (best?.section && best.cmp.coverage >= 99 && best.cmp.modelCoverage >= 99) break;
        }
      }
    // detail: výřez průmětu nebo řezu
    if (target?.detail || (!target && (isDetailLabel(rv.label) || !best || best.cmp.coverage < FULL)))
      for (const p of [...(target?.section ? [] : [...this.views].filter(([k]) => !target?.view || k === target.view).map(([view, geo]) => ({ view: view as PairView, geo, sec: undefined as SectionOpt | undefined }))), ...tried.map((s) => ({ view: "section" as PairView, geo: s.geo, sec: s.sec as SectionOpt | undefined }))]) {
        const [mw, mh] = size(p.geo);
        if (Math.min(w, h) > 1.02 * Math.max(mw, mh)) continue;
        // celý pohled s popisy uvnitř (obálka o odkazy větší) není detail
        const whole = !target?.detail && !isDetailLabel(rv.label) && Math.max(w, h) >= 0.95 * Math.max(mw, mh) && Math.min(w, h) >= 0.95 * Math.min(mw, mh);
        take(this.cmp(rv, p.geo, p.sec ? tr("řez {0}", p.sec.plane) : viewName(p.view), { partial: true }), { view: p.view, ...(p.sec ? { section: p.sec } : {}), mod: p.geo, ...(whole ? {} : { partial: true }) }, PART);
      }
    return { pair: best, coverage: seen };
  }
}

/** nabídka ručního přiřazení nespárovaných pohledů */
export function unpairedLine(un: Unpaired[]): string {
  return tr("⚠ nespárované pohledy předlohy: {0} – jejich kóty se s modelem neporovnaly (ne „chybí“); přiřaďte ručně: předloha pohled {1} = přední | řez XZ [Y=…] | řez A-A | detail přední [2:1] | nic", un.map((x) => `${x.rv.id}${x.rv.label ? ` ${x.rv.label}` : ""} (${tr("nejlepší pokrytí {0} %", Math.round(x.coverage * 10) / 10)})`).join(", "), un[0].rv.id);
}

/** `řez A-A` = řez výkresu modelu (list, který ho má) – rovina a souřadnice; null = na výkresech řez není */
export function docSection(doc: CadDoc): { plane: PlaneName; coord: number } | null {
  for (const s of doc.drawings ?? []) {
    const sec = (s.options as { section?: SectionOpt | null }).section;
    if (sec) return { plane: sec.plane, coord: sectionCoord(sec) };
  }
  return null;
}
