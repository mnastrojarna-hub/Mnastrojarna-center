/**
 * Údaje ploch na výkres (BD28-01, BD28-15): tolerance na jejich kóty, drsnost, geometrické tolerance a základny jako značky.
 * Volá to nový / dokótovaný výkres (doplní, co chybí) a `výkres aktualizovat tolerance` (i přepíše starší hodnotu a odebere
 * zrušený údaj). Jiná cesta list nemění – starší list se jen označí (sheet-state.ts).
 */
import type { DrawingCmd, MarkSpec, MarkTarget } from "../agent-drawing";
import type { DimCompleteResult } from "../dim-complete";
import type { DrawingResult } from "../drawing";
import { dimValue, shortId } from "../drawing-marks";
import { holeDrillD } from "../hole-spec";
import { tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, FunctionalMark, Vec2, Vec3 } from "../types";
import { modelTolerances } from "../w26vykres/surface";
import { planeEdges } from "../w26vykres/plane-surface";
import { groupTols, mixedGroup } from "./dias";
import { GDT_NAME } from "./table";
import { sheetTols, type SheetTake, type TolDiff } from "../w28provazani/sheet-tols";

export type SheetHost = {
  doc: CadDoc;
  /** `fill` = nový / dokótovaný list (jen chybějící), `update` = i změněné a zrušené údaje */
  mode: "fill" | "update";
  /** společný základ hodnot (BD28-15) a údaje, které má list převzít, i když je na něm vlastní hodnota */
  base?: Record<string, string>;
  take?: SheetTake;
  anns: () => DrawingAnnotation[];
  setAnns: (a: DrawingAnnotation[]) => void;
  compute: () => Promise<DrawingResult>;
  check: (res: DrawingResult) => DimCompleteResult | null;
  apply: (c: DrawingCmd) => Promise<void>;
};

type Want = { key: string; mark: MarkSpec; label: string; m: FunctionalMark };
/** značky, které má list podle modelu nést */
function wants(doc: CadDoc): Want[] {
  return (doc.functional ?? []).flatMap((m): Want[] => {
    if (m.kind === "datum" && m.label) return [{ key: `${m.id}:datum`, mark: { type: "datum", label: m.label }, label: tr("základna {0}", m.label), m }];
    if (m.kind !== "spec") return [];
    return [
      ...(m.ra ? [{ key: `${m.id}:ra`, mark: { type: "roughness", ra: m.ra } as MarkSpec, label: m.ra, m }] : []),
      ...(m.gtol ?? []).map((g) => ({ key: `${m.id}:${g.symbol}`, mark: { type: "gdt", ...g } as MarkSpec, label: `${GDT_NAME[g.symbol]()} ${g.value}${g.datum ? ` ${g.datum.replace(/\|/g, " ")}` : ""}`, m })),
    ];
  });
}
/** táž hodnota značky? (list ji už nese – i ručně vloženou) */
function same(a: DrawingAnnotation, w: MarkSpec): boolean {
  if (a.type === "datum" && w.type === "datum") return a.label === w.label;
  if (a.type === "roughness" && w.type === "roughness") return a.ra === w.ra;
  return a.type === "gdt" && w.type === "gdt" && a.symbol === w.symbol && a.value === w.value && (a.datum ?? "") === (w.datum ?? "");
}

const diaOf = (doc: CadDoc, m: FunctionalMark): number | null => {
  const f = m.feature ? doc.features.find((x) => x.id === m.feature) : undefined;
  if (f?.type === "hole") return holeDrillD(f);
  return m.geom?.t === "cyl" ? 2 * m.geom.r : null;
};

/** kam značka ukáže: kóta / popis Ø válce, u roviny bod na její hraně v pohledu zboku */
function targets(doc: CadDoc, m: FunctionalMark, res: DrawingResult, anns: DrawingAnnotation[]): MarkTarget[] {
  const f = m.feature ? doc.features.find((x) => x.id === m.feature) : undefined;
  const d = diaOf(doc, m);
  if (d !== null) {
    const num = String(Math.round((f?.type === "hole" && f.kind === "tapped" ? 0 : d) * 1000) / 1000).replace(".", "[.,]");
    const thread = f?.type === "hole" && f.kind === "tapped" ? (f.thread ?? "").split(/[x×]/)[0] : null;
    const hit = (a: DrawingAnnotation) => (a.type === "dim" ? (a.kind === "diameter" || /Ø/.test(a.prefix ?? "")) && Math.abs(dimValue(res.views, a) - d) < 1e-3 : a.type === "callout" && a.lines.some((l) => (thread ? new RegExp(`(^|[^\\w])${thread}(?!\\d)`).test(l) : new RegExp(`Ø\\s*${num}(?![\\d.,]*\\d)`).test(l))));
    return anns.flatMap((a, i) => (hit(a) ? [{ on: shortId(i, anns) }] : []));
  }
  if (m.geom?.t !== "plane") return [];
  const out: MarkTarget[] = [];
  for (const e of planeEdges(res, { id: m.id, label: "", n: m.geom.n as Vec3, c: m.geom.c as Vec3, ra: 0 })) {
    const v = e.res.views.find((x) => x.key === (e.ann as { view: string }).view);
    const l = (v?.ents ?? []).flatMap((q) => (q.t === "line" ? [[q.a, q.b] as [Vec2, Vec2]] : [])).sort((a, b) => Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) - Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]))[0];
    if (!v || !l) continue;
    for (const k of m.kind === "datum" ? [0.3, 0.7] : [0.7, 0.3, 0.5]) out.push({ view: v.key as never, at: [l[0][0] + k * (l[1][0] - l[0][0]), -(l[0][1] + k * (l[1][1] - l[0][1]))] });
  }
  return out;
}

/** dvě značky téže plochy (Ra a rovinnost) nemají mířit do jednoho bodu – druhá by se vešla jen skrz materiál */
function freeFirst(l: MarkTarget[], anns: DrawingAnnotation[]): MarkTarget[] {
  const taken = (t: MarkTarget) =>
    "view" in t &&
    anns.some((a) => {
      if (a.view !== t.view || (a.type !== "roughness" && a.type !== "gdt" && a.type !== "datum")) return false;
      const p = (a.type === "datum" ? undefined : a.leader) ?? a.at;
      return Math.hypot(p[0] - t.at[0], p[1] + t.at[1]) < 0.5;
    });
  return [...l.filter((t) => !taken(t)), ...l.filter(taken)];
}

const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function modelToSheet(h: SheetHost): Promise<{ log: string[]; changed: number; /** údaj, který list nést nemůže (díry s různou tolerancí na společné kótě) */ open: number }> {
  const log: string[] = [];
  let changed = 0;
  // tolerance rozměrů na jejich kóty
  let res = await h.compute();
  const dc = h.check(res);
  let open = 0;
  for (const q of dc?.items ?? []) {
    const other = q.functional && q.kind === "size" && q.tol ? mixedGroup(h.doc, { source: q.source, tol: q.tol }) : [];
    if (!other.length) continue;
    open++;
    log.push(tr("! kóta „{0}“ popisuje díry s různou tolerancí v modelu ({1}) – sjednoťte údaj, nebo díry okótujte zvlášť", q.label, groupTols(h.doc, q.source)));
  }
  // hodnotu, kterou na listu změnil nebo odebral člověk, model sám nepřepíše: rozhodne se příkazem `aktualizovat výstupy`
  const cmp = sheetTols(h.doc, { annotations: h.anns(), basis: { rev: "", sig: "", ...(h.base ? { tols: h.base } : {}) } }, res, dc);
  const mayPut = (d: TolDiff | undefined) => !d || (h.take ? h.take.includes(d.key) : d.dir === "sheet");
  const held = h.mode === "update" && !h.take ? cmp.diffs.filter((d) => !mayPut(d)) : [];
  if (held.length) log.push(tr("! na výkresu je jiná hodnota než v modelu a list ji ponechal: {0} – rozhodněte příkazem aktualizovat výstupy", held.map((d) => tr("{0}: výkres {1}, model {2}", d.label, d.sheet || "–", d.model || "–")).join("; ")));
  const byKey = (key: string) => cmp.diffs.find((d) => d.key === key);
  // tolerance zrušená v modelu zmizí i z kóty, kterou z něj měla
  if (h.mode === "update")
    for (const d of cmp.diffs) {
      if (d.what !== "tol" || d.model || !d.ann || !mayPut(d)) continue;
      await h.apply({ k: "tol", target: shortId(h.anns().findIndex((a) => a.id === d.ann), h.anns()), tol: "ne" });
      changed++;
      log.push(tr("  tolerance zrušená v modelu odebrána z kóty: {0} {1}", d.label, d.sheet));
    }
  for (const t of modelTolerances(dc, res, h.anns(), h.mode === "update")) {
    const i = h.anns().findIndex((a) => a.id === t.ann);
    if (i < 0) continue;
    if (mixedGroup(h.doc, t).length) continue;
    if (!mayPut(cmp.diffs.find((d) => d.what === "tol" && d.ann === t.ann))) continue;
    try {
      await h.apply({ k: "tol", target: shortId(i, h.anns()), tol: t.tol });
      changed++;
      log.push(t.was ? tr("  tolerance z modelu: {0} {1} → {2}", t.label, t.was, t.tol) : tr("  tolerance z modelu: {0} {1}", t.label, t.tol));
    } catch (e) {
      log.push(tr("! tolerance z modelu {0} {1}: {2}", t.label, t.tol, err(e)));
    }
  }
  const list = wants(h.doc);
  if (h.mode === "update") {
    // údaj v modelu zrušený nebo změněný: značka, kterou založil model, jde s ním; ruční značky zůstávají
    const by = new Map(list.map((w) => [w.key, w]));
    const gone = h.anns().filter((a) => a.src && !by.has(a.src) && mayPut(byKey(a.src)));
    const moved = h.anns().filter((a) => a.src && by.has(a.src) && !same(a, by.get(a.src)!.mark) && mayPut(byKey(a.src)));
    if (gone.length || moved.length) {
      h.setAnns(h.anns().filter((a) => !gone.includes(a)).map((a) => (moved.includes(a) ? patched(a, by.get(a.src!)!.mark) : a)));
      changed += gone.length + moved.length;
      if (moved.length) log.push(tr("  značky s novou hodnotou: {0}", moved.map((a) => by.get(a.src!)!.label).join(", ")));
      if (gone.length) log.push(tr("  odebrané značky zrušených údajů: {0}", gone.length));
    }
  }
  const missing: string[] = [];
  for (const w of list) {
    if (h.anns().some((a) => a.src === w.key || (!a.src && same(a, w.mark))) || !mayPut(byKey(w.key))) continue;
    res = await h.compute();
    const before = new Set(h.anns().map((a) => a.id));
    let ok = false;
    for (const t of freeFirst(targets(h.doc, w.m, res, h.anns()), h.anns()).slice(0, 4)) {
      try {
        await h.apply({ k: "mark", mark: w.mark, target: t });
        ok = true;
        break;
      } catch {
        ok = false; // jiné místo; nenajde-li se žádné, řekne to řádek níž
      }
    }
    if (!ok) {
      missing.push(w.label);
      continue;
    }
    h.setAnns(h.anns().map((a) => (before.has(a.id) ? a : { ...a, src: w.key })));
    changed++;
    log.push(tr("  z modelu: {0}", w.label));
  }
  if (missing.length) log.push(tr("! z modelu se na list nevešlo nebo plochu žádný pohled neukazuje: {0} – doplňte značku ručně", missing.join(", ")));
  return { log, changed, open };
}

function patched(a: DrawingAnnotation, w: MarkSpec): DrawingAnnotation {
  if (a.type === "roughness" && w.type === "roughness") return { ...a, ra: w.ra };
  if (a.type === "gdt" && w.type === "gdt") {
    const { datum: _d, ...rest } = a;
    void _d;
    return { ...rest, symbol: w.symbol, value: w.value, ...(w.datum ? { datum: w.datum } : {}) } as DrawingAnnotation;
  }
  return a.type === "datum" && w.type === "datum" && w.label ? { ...a, label: w.label } : a;
}
