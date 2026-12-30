/**
 * BD28-15: údaj plochy v modelu proti údaji na listu. Společný základ (`basis.tols`) říká, na které straně se hodnota změnila:
 * změnil-li se jen model, patří na list; změnil-li ji člověk jen na listu, nabídne se do modelu; změnily-li se obě, nebo
 * základ chybí, rozhodne člověk. Tenhle modul nic nemění.
 */
import { dimValue } from "../drawing-marks";
import type { DrawingResult } from "../drawing";
import { annTolerance, type DimCompleteResult, type DimReq } from "../dim-complete";
import { tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc, FunctionalMark, GdtSymbol } from "../types";
import { mixedGroup } from "../w28bezvykresu/dias";
import type { MbdTarget } from "../w28bezvykresu/parse";
import { tolSig } from "../w28bezvykresu/sig";
import { GDT_NAME } from "../w28bezvykresu/table";

/** údaje, které má list převzít z modelu i přes vlastní hodnotu (rozhodl člověk) */
export type SheetTake = readonly string[];
/** sheet = na list · model = do modelu · ask = rozpor */
export type TolDir = "sheet" | "model" | "ask";
export type TolDiff = {
  key: string;
  what: "tol" | "ra" | "gdt" | "datum";
  /** plocha nebo prvek a rozměr: „Díra 1, Díra 2 · Ø10“ */
  label: string;
  /** hodnota v modelu a na listu ("" = není) */
  model: string;
  sheet: string;
  dir: TolDir;
  /** poznámka listu, která hodnotu nese (nebo má nést) */
  ann?: string;
  /** údaj v modelu, který se změní; bez něj vznikne nový na `targets` */
  marks: string[];
  targets: MbdTarget[];
  gdt?: GdtSymbol;
};
export type SheetTols = { diffs: TolDiff[]; same: Record<string, string> };

const norm = (s: string) => s.replace(/\s+/g, "").replace(/,/g, ".").replace(/−/g, "-");
/** uložení z popisu „H7 (+0,015/0)“ nebo „Ø10 H7“, jinak celý zápis úchylek */
export const cleanTol = (s: string): string => /(?:^|[\s\d])([A-Za-z]{1,2}\d{1,2}(?:\/[A-Za-z]{1,2}\d{1,2})?)(?=$|[\s(])/.exec(s.trim())?.[1] ?? s.trim();
const sameVal = (a: string, b: string) => norm(a) === norm(b);

export function direction(model: string, sheet: string, base: string | undefined): TolDir {
  if (base === undefined) return !sheet ? "sheet" : !model ? "model" : "ask";
  if (sameVal(sheet, base)) return "sheet";
  return sameVal(model, base) && sheet ? "model" : "ask";
}

const num = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const markOf = (a: DrawingAnnotation): string => (a.type === "roughness" ? a.ra : a.type === "datum" ? a.label : a.type === "gdt" ? `${a.value}${a.datum ? ` ${a.datum}` : ""}` : "");
export const placeOf = (doc: Pick<CadDoc, "features">, m: FunctionalMark): string => doc.features.find((f) => f.id === (m.feature ?? m.profile))?.name ?? (m.face ? `F${m.face.index + 1}` : m.id);
const targetOf = (doc: CadDoc, m: FunctionalMark): MbdTarget[] => {
  const f = m.feature ? doc.features.find((x) => x.id === m.feature) : undefined;
  return f ? [{ feature: f.name }] : m.face ? [{ face: m.face.index }] : [];
};

/** průměr díry nebo čepu, který kóta popisuje, a kdo ho v modelu nese */
function subject(doc: CadDoc, q: DimReq): { key: string; label: string; model: string; marks: FunctionalMark[]; targets: MbdTarget[]; mixed: boolean } | null {
  const fun = (doc.functional ?? []).filter((m) => m.kind === "functional");
  const names = q.source.split(", ");
  const holes = q.holes ? doc.features.filter((f) => f.type === "hole" && names.includes(f.name)) : [];
  if (holes.length) {
    const marks = fun.filter((m) => holes.some((h) => h.id === m.feature));
    const model = q.tol ?? marks.find((m) => m.tol)?.tol ?? "";
    return { key: `h:${holes[0].id}`, label: `${names.join(", ")} · Ø${num(q.value)}`, model, marks, targets: holes.map((h) => ({ feature: h.name })), mixed: !!model && mixedGroup(doc, { source: q.source, tol: model }).length > 0 };
  }
  const m = fun.find((x) => q.id === `mark:${x.id}`) ?? fun.find((x) => x.geom?.t === "cyl" && Math.abs(2 * x.geom.r - q.value) < 1e-3 && x.tol === q.tol && !!q.tol);
  const face = q.entity?.t === "cyl" ? q.entity.faces[0] : undefined;
  if (!m && face === undefined) return null;
  return { key: `c:${num(q.value)}`, label: `${m ? placeOf(doc, m) : `F${face! + 1}`} · Ø${num(q.value)}`, model: m?.tol ?? "", marks: m ? [m] : [], targets: m ? targetOf(doc, m) : [{ face: face! }], mixed: false };
}

/** porovná list s modelem; `res` = spočítaný list, `dc` = kontrola kót téhož stavu */
export function sheetTols(doc: CadDoc, s: Pick<DrawingDoc, "annotations" | "basis">, res: Pick<DrawingResult, "views">, dc: DimCompleteResult | null): SheetTols {
  const base = s.basis?.tols;
  const out: SheetTols = { diffs: [], same: {} };
  const put = (d: Omit<TolDiff, "dir">, forced?: TolDir) => {
    if (d.key in out.same || out.diffs.some((x) => x.key === d.key)) return;
    if (sameVal(d.model, d.sheet) || (d.what === "tol" && !!d.model && norm(d.sheet).includes(norm(d.model)))) {
      if (d.model) out.same[d.key] = d.model;
      return;
    }
    out.diffs.push({ ...d, dir: forced ?? direction(d.model, d.sheet, base?.[d.key]) });
  };
  const items = (dc?.items ?? []).filter((q) => q.kind === "size" && q.dim === "dia" && q.status === "ok");
  // označené plochy dřív než táž plocha poznaná jen z tělesa
  for (const q of [...items].sort((a, b) => Number(!a.functional) - Number(!b.functional))) {
    const x = subject(doc, q);
    if (!x || x.mixed) continue;
    const isDia = (a: DrawingAnnotation) => (a.type === "dim" ? (a.kind === "diameter" || /Ø/.test(a.prefix ?? "")) && Math.abs(dimValue(res.views, a) - q.value) < 1e-3 : a.type === "callout" && a.lines.some((l) => new RegExp(`Ø\\s*${num(q.value).replace(",", "[.,]")}(?![\\d.,]*\\d)`).test(l)));
    const own = s.annotations.filter((a) => q.anns?.includes(a.id));
    const anns = own.length ? own : s.annotations.filter(isDia).slice(0, 1);
    const a = anns.find((y) => annTolerance(y)) ?? anns[0];
    if (!a) continue;
    put({ key: x.key, what: "tol", label: x.label, model: x.model, sheet: cleanTol(annTolerance(a)), ann: a.id, marks: x.marks.map((m) => m.id), targets: x.targets });
  }
  // drsnost, geometrické tolerance a základny: značky, které na list dal model (`src`)
  const seen = new Set<string>();
  const mark = (m: FunctionalMark, key: string, what: TolDiff["what"], name: string, model: string, gdt?: GdtSymbol) => {
    seen.add(key);
    const a = s.annotations.find((y) => y.src === key) ?? s.annotations.find((y) => !y.src && y.type === (what === "ra" ? "roughness" : what) && (y.type !== "gdt" || y.symbol === gdt) && sameVal(markOf(y), model));
    const d = { key, what, label: `${placeOf(doc, m)} · ${name}`, model, sheet: a ? markOf(a) : "", ...(a ? { ann: a.id } : {}), marks: [m.id], targets: targetOf(doc, m), ...(gdt ? { gdt } : {}) };
    put(d, what === "datum" ? "sheet" : undefined);
  };
  for (const m of doc.functional ?? []) {
    if (m.kind === "datum" && m.label) mark(m, `${m.id}:datum`, "datum", tr("základna"), m.label);
    if (m.kind !== "spec") continue;
    if (m.ra) mark(m, `${m.id}:ra`, "ra", tr("drsnost"), m.ra);
    for (const g of m.gtol ?? []) mark(m, `${m.id}:${g.symbol}`, "gdt", GDT_NAME[g.symbol](), `${g.value}${g.datum ? ` ${g.datum}` : ""}`, g.symbol);
  }
  // údaj v modelu zrušený, značka na listu zůstala
  for (const a of s.annotations) {
    if (!a.src || seen.has(a.src)) continue;
    const m = doc.functional?.find((x) => x.id === a.src!.split(":")[0]);
    const what = a.type === "roughness" ? "ra" : a.type === "datum" ? "datum" : a.type === "gdt" ? "gdt" : null;
    if (!what) continue;
    const sheet = markOf(a);
    const kept = base?.[a.src] === undefined || sameVal(base[a.src], sheet) || what === "datum" || !m;
    const label = `${m ? `${placeOf(doc, m)} · ` : ""}${what === "ra" ? tr("drsnost") : what === "datum" ? tr("základna") : GDT_NAME[(a as { symbol: GdtSymbol }).symbol]()}`;
    put({ key: a.src, what, label, model: "", sheet, ann: a.id, marks: m ? [m.id] : [], targets: m ? targetOf(doc, m) : [], ...(what === "gdt" ? { gdt: (a as { symbol: GdtSymbol }).symbol } : {}) }, kept ? "sheet" : "ask");
  }
  return out;
}

/**
 * Razítko listu: shodné hodnoty jsou nový společný základ. Otisk tolerancí modelu dostane list jen tehdy, když nezbyl údaj,
 * o kterém má rozhodnout člověk (`open` = údaj, který list nést nemůže; `take` = přenesla se jen část).
 */
export function stampTols<S extends Pick<DrawingDoc, "basis">>(doc: CadDoc, s: S & { basis?: DrawingDoc["basis"] }, st: SheetTols, o: { open?: boolean; take?: SheetTake; basis: () => NonNullable<DrawingDoc["basis"]> }): S {
  const left = st.diffs.filter((d) => d.dir !== "sheet" || (o.take && !o.take.includes(d.key)));
  const { spec: had, tols: old, ...b } = s.basis ?? o.basis();
  const tols = { ...Object.fromEntries(st.diffs.flatMap((d) => (old?.[d.key] !== undefined ? [[d.key, old[d.key]]] : []))), ...st.same };
  const spec = o.open || left.length ? had : tolSig(doc);
  return { ...s, basis: { ...b, ...(spec ? { spec } : {}), ...(Object.keys(tols).length ? { tols } : {}) } };
}
