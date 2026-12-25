/**
 * Vlna 26 (V26-09, V26-10): `výkres auto` – strojařský list jedním příkazem, bez dalších parametrů.
 *
 * 1. pohledy podle tělesa (plan.ts): nejúspornější sada, se kterou je list úplně okótovaný,
 * 2. formát a normalizované měřítko (V26-01): A4 → A3 → A2 …, větší jen když se menší čitelně nevejde – s důvodem,
 * 3. detaily drobných prvků (V26-02), izometrie nejvýš v polovičním měřítku s popisem (V26-03),
 * 4. drsnost funkčních ploch a doplnění razítka (V26-05, V26-06).
 *
 * Každý kandidát se skutečně spočítá (jádro promítnuté pohledy drží v mezipaměti) a rozhoduje výsledek: chybějící kóty,
 * překryvy, vynechané pohledy. Vlastní kóty a značky uživatele na listu zůstávají.
 */
import { featureNames } from "../dim-brep";
import { isMissing, type DimCompleteResult } from "../dim-complete";
import { mergeSmart, sheetMeta, sheetOptions, type DrawingCompute, type DrawingExtras } from "../drawing-agent";
import { scaleLabel, STANDARD_SCALES, withAnnotations, type DrawingOptions, type DrawingResult, type SheetName, type ViewKey } from "../drawing";
import { fillDims, sheetDimCheck } from "../drawing-dimcheck";
import { sheetOverlaps } from "../drawing-overlaps";
import { tr } from "../i18n";
import type { CadDoc, DrawingAnnotation, DrawingDoc, Vec2 } from "../types";
import { markFilled } from "../w25g/fill-mark";
import { freeSpot, occupancy } from "./free";
import { moveDims, planDetails } from "./details";
import { isProposal } from "./proposals";
import { connectionDims } from "./asm";
import { planAssembly, planViews, type ViewPlan } from "./plan";

export type AutoCtx = { doc: CadDoc; idx: number; compute: DrawingCompute; extras?: DrawingExtras };
export type AutoSheetResult = { sheet: DrawingDoc; log: string[]; /** kontrola kót hotového listu */ dc: DimCompleteResult | null; res: DrawingResult };

/** spočítaný kandidát listu */
export type Eval = {
  sheet: DrawingDoc;
  o: DrawingOptions;
  res: Awaited<ReturnType<DrawingCompute>>;
  anns: DrawingAnnotation[];
  dc: DimCompleteResult | null;
  missing: number;
  overlaps: number;
  /** Chytré kóty, které se na list nevešly (stav listu je hlásí jako otevřený bod) */
  skipped: number;
  /** pohled se nevešel / leží přes razítko */
  lost: boolean;
};

const NO_VIEWS: DrawingOptions["views"] = { front: false, back: false, top: false, bottom: false, left: false, right: false, iso: false };
const viewsOf = (keys: ViewKey[], iso: boolean) => ({ ...NO_VIEWS, ...Object.fromEntries(keys.map((k) => [k, true])), iso }) as DrawingOptions["views"];

/** Spočítá list s volbami `opts` a poznámkami `anns` (Chytré kóty sloučené, chybějící kóty doplněné). */
export async function evalSheet(c: AutoCtx, s0: DrawingDoc, opts: Partial<DrawingOptions>, anns0: DrawingAnnotation[], fill = true): Promise<Eval> {
  let sheet: DrawingDoc = { ...s0, options: opts as Record<string, unknown>, annotations: anns0 };
  const at = (s: DrawingDoc): CadDoc => ({ ...c.doc, drawings: c.doc.drawings!.map((x, i) => (i === c.idx ? s : x)) });
  let doc = at(sheet);
  const o = sheetOptions(sheet);
  const res = await c.compute(doc, sheetMeta(doc, sheet, c.idx, c.extras), o);
  let anns = anns0;
  if (res.smart && o.dimensions === "smart") {
    const m = mergeSmart(anns, o, res.smart, false, res.views);
    if (m) {
      anns = m.annotations;
      sheet = { ...sheet, options: { ...o, smartGen: m.gen } as unknown as Record<string, unknown>, annotations: anns };
    }
  }
  doc = at(sheet);
  let dc: DimCompleteResult | null = null;
  if (doc.kind !== "assembly") {
    if (fill) {
      const f = fillDims(doc, withAnnotations(res, anns), anns, sheetOptions(sheet), { which: "all", passes: 4, base: res });
      markFilled(f.added);
      anns = f.anns;
      dc = f.after;
      const off = f.off ?? [];
      const so = sheet.options as { smartOff?: string[] };
      sheet = { ...sheet, annotations: anns, options: { ...sheet.options, ...(off.length ? { smartOff: [...new Set([...(so.smartOff ?? []), ...off])] } : {}) } };
    } else dc = sheetDimCheck(doc, withAnnotations(res, anns), anns, sheetOptions(sheet));
  } else if (fill) {
    anns = connectionDims(doc, res, sheetOptions(sheet), anns).anns;
    sheet = { ...sheet, annotations: anns };
  }
  const lost = (res.issues ?? []).some((x) => x.level === "error" || x.kind === "sheet-fit" || x.kind === "view-lost" || x.kind === "gear-table-overlap");
  return { sheet, o: sheetOptions(sheet), res, anns, dc, missing: dc ? dc.items.filter(isMissing).length : 0, overlaps: sheetOverlaps(withAnnotations(res, anns)).total, skipped: res.smart?.report.noRoom ?? 0, lost };
}

const toSheet2 = (v: { px: number; py: number; s: number; x0: number; y0: number }, q: Vec2): Vec2 => [v.px + (q[0] - v.x0) * v.s, v.py + (q[1] - v.y0) * v.s];
const box = (r: { x: number; y: number; w: number; h: number }): Vec2[] => {
  const out: Vec2[] = [];
  for (let y = r.y; y <= r.y + r.h; y += 4) out.push([r.x, y], [r.x + r.w, y]);
  return out;
};

/** formáty v pořadí přednosti a nejmenší přijatelné měřítko (čitelnost); poslední řádek = cokoli, co se vejde */
const TIERS: { n: SheetName; min: number }[] = [
  { n: "A4", min: 1 }, { n: "A3", min: 1 }, { n: "A4", min: 0.5 }, { n: "A3", min: 0.5 }, { n: "A2", min: 0.5 },
  { n: "A3", min: 0.2 }, { n: "A2", min: 0.2 }, { n: "A1", min: 0.2 }, { n: "A0", min: 0.2 }, { n: "A2", min: 0.01 }, { n: "A0", min: 0 },
];

/** největší rozumné měřítko: zvětšují se jen malé díly (drobné prvky většího dílu patří do detailu, ne zvětšit celý list) */
const maxScale = (size: number) => (size > 90 ? 1 : size > 25 ? 2 : size > 10 ? 5 : 10);

/** kóty a texty blíž než 4 mm k rámu (na listu leží, ale stísněně) – rozhoduje mezi listem na šířku a na výšku */
const nearFrame = (e: Eval): number => {
  const f = e.res.frameRect;
  if (!f) return 0;
  const out = (p: Vec2) => p[0] < f.x + 4 || p[0] > f.x + f.w - 4 || p[1] < f.y + 4 || p[1] > f.y + f.h - 4;
  return withAnnotations(e.res, e.anns).polys.filter((p) => p.layer === "dim" && p.pts.some(out)).length;
};

const bad = (e: Eval) => (e.lost ? 1000 : 0) + e.missing * 20 + e.overlaps * 5 + e.skipped * 5;

export async function autoSheet(c: AutoCtx, want: { sheet?: SheetName } = {}): Promise<AutoSheetResult> {
  const log: string[] = [];
  const s0 = c.doc.drawings![c.idx];
  const o0 = sheetOptions(s0);
  // vlastní poznámky uživatele zůstávají; vygenerované a doplněné kóty se rozmístí znovu
  const own = s0.annotations.filter((a) => !(a as { filled?: true }).filled && !isProposal(a));
  const base: Partial<DrawingOptions> = {
    ...o0, sheet: "A3", orientation: "landscape", scale: "auto", hidden: false, centerLines: true, dimensions: "smart", section: null, details: [], projection: o0.projection,
    isoNote: true, dimPads: undefined, smartGen: undefined, sectionIn: undefined,
  };
  const optsOf = (p: ViewPlan, x: Partial<DrawingOptions>): Partial<DrawingOptions> => ({
    ...base, views: viewsOf(p.views, false), rotation: p.rotation, section: p.section, sectionIn: p.sectionIn, ...x,
  });
  // výtah tělesa pro úvahu o pohledech
  const asm = c.doc.kind === "assembly";
  const first = await evalSheet(c, s0, { ...base, views: viewsOf(asm ? ["front", "top"] : ["front"], false) }, [], false);
  const brep = first.res.brep;
  if (!brep && !(asm && first.res.views.length)) throw new Error(tr("výkres auto: model je prázdný – nejdřív vymodelujte díl"));
  const plans = asm || !brep ? planAssembly(first.res.views) : planViews(brep, featureNames(c.doc).teeth.map((t) => t.tip));
  // 1. nejúspornější sada pohledů bez chybějící kóty (vlastní poznámky uživatele jen v pohledech, které na listu jsou)
  const need = [...new Set(own.map((a) => a.view))].filter((v) => v in NO_VIEWS) as ViewKey[];
  let plan = plans.list[0];
  let top: Eval | null = null;
  for (const p0 of plans.list) {
    const p = { ...p0, views: [...new Set([...p0.views, ...need])] };
    const e = await evalSheet(c, s0, optsOf(p, { sheet: "A2" }), own);
    if (!top || e.missing < top.missing) {
      top = e;
      plan = p;
    }
    if (!e.missing) break;
  }
  // 2. formát a měřítko
  const tiers = want.sheet ? [{ n: want.sheet, min: 0 }] : TIERS;
  const cap = maxScale(plans.size);
  let best: Eval | null = null;
  const why: string[] = [];
  const seen = new Map<string, Eval>();
  for (const t of tiers) {
    const cands: Eval[] = [];
    for (const orientation of t.n === "A4" ? (["landscape", "portrait"] as const) : (["landscape"] as const)) {
      const k = `${t.n}|${orientation}`;
      let e = seen.get(k) ?? (await evalSheet(c, s0, optsOf(plan, { sheet: t.n, orientation }), own));
      if (e.res.scaleValue > cap) e = await evalSheet(c, s0, optsOf(plan, { sheet: t.n, orientation, scale: cap }), own);
      seen.set(k, e);
      if (e.lost || e.res.scaleValue < t.min - 1e-9) continue;
      cands.push(e);
      if (!best || bad(e) < bad(best)) best = e;
    }
    // totéž rozmístění se zapsaným měřítkem (list ukládá číslo, ne „auto“) se musí vejít taky – jinak „pohledy se nevejdou“
    for (const [i, e] of cands.entries()) {
      if (e.o.scale !== "auto") continue;
      cands[i] = await evalSheet(c, s0, optsOf(plan, { sheet: t.n, orientation: e.o.orientation, scale: e.res.scaleValue }), own);
      if (best === e) best = null;
      if (!best || bad(cands[i]) < bad(best)) best = cands[i];
    }
    const ok = cands.filter((e) => !e.lost).filter((e) => e.missing <= top!.missing && !e.overlaps && !e.skipped).sort((a, b) => b.res.scaleValue - a.res.scaleValue || nearFrame(a) - nearFrame(b));
    if (ok.length) {
      best = ok[0];
      break;
    }
    if (cands.length) why.push(tr("{0}: {1} překryvů, chybí {2} kót", t.n, Math.min(...cands.map((e) => e.overlaps)), Math.min(...cands.map((e) => e.missing))));
  }
  best ??= [...seen.values()].sort((a, b) => bad(a) - bad(b))[0];
  // 3. detaily drobných prvků: kóty, které se nevejdou mezi šipky, do detailu ve větším měřítku na volné místo listu
  const pd = brep && !asm ? planDetails(best.res, best.o, best.anns, brep) : { details: [], moves: [] };
  if (pd.moves.length) {
    const drop = new Set(pd.moves.flatMap((m) => m.anns.map((a) => a.id)));
    const placed: typeof pd.details = [];
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    const full = withAnnotations(best.res, best.anns.filter((a) => !drop.has(a.id)));
    for (const d of pd.details) {
      const v = best.res.views.find((x) => x.key === d.view);
      if (d.at || !v) {
        placed.push(d);
        continue;
      }
      const at = toSheet2(v, [d.cx, d.cy]);
      const size = 2 * d.r * d.scale;
      const occ = occupancy({ ...full, polys: [...full.polys, ...taken.map((r) => ({ layer: "thin" as const, pts: box(r) }))] }, 2);
      const spot = freeSpot(occ, size + 20, size + 26, at);
      const p: Vec2 = spot ? [spot[0] + 10, spot[1] + 13] : [NaN, NaN];
      if (!spot) continue;
      taken.push({ x: spot[0], y: spot[1], w: size + 20, h: size + 26 });
      placed.push({ ...d, at: p });
    }
    const moves = pd.moves.filter((m) => placed.some((d) => d.label === m.label));
    if (moves.length) {
      const e1 = await evalSheet(c, s0, { ...best.sheet.options, scale: best.res.scaleValue, details: placed } as Partial<DrawingOptions>, best.anns, false);
      const mv = moveDims(e1.res, e1.o, e1.anns, moves);
      const e2 = await evalSheet(c, s0, { ...e1.sheet.options, smartOff: [...new Set([...(e1.o.smartOff ?? []), ...mv.off])] } as Partial<DrawingOptions>, mv.anns);
      if (bad(e2) <= bad(best)) {
        best = e2;
        for (const m of moves) log.push(tr("  detail {0} ({1}): kóty drobného prvku – {2}", m.label, scaleLabel(placed.find((d) => d.label === m.label)!.scale), m.anns.length));
      }
    }
  }
  // 4. izometrie v rohu: nejvýš poloviční normalizované měřítko, jen na skutečně volné místo (kóty nesmí zakrýt)
  const probe = await evalSheet(c, s0, { ...best.sheet.options, scale: best.res.scaleValue, views: { ...best.o.views, iso: true }, isoAt: { x: 20, y: 20, scale: 0.01 } } as Partial<DrawingOptions>, best.anns, false);
  const ir = probe.res.isoRect;
  if (ir) {
    const occ = occupancy(withAnnotations(best.res, best.anns), 2);
    const W = best.res.sheet.w;
    for (const k of STANDARD_SCALES.filter((x) => x <= best!.res.scaleValue / 2 + 1e-9).slice(0, 3)) {
      const [w, h] = [ir.w * 100 * k, ir.h * 100 * k];
      if (Math.max(w, h) < 18) break;
      const spot = freeSpot(occ, w + 4, h + 12, [W, 0]);
      if (!spot) continue;
      const e = await evalSheet(c, s0, { ...probe.sheet.options, isoAt: { x: spot[0] + 2, y: spot[1] + 2, scale: k } } as Partial<DrawingOptions>, best.anns, false);
      if (bad(e) <= bad(best)) best = e;
      break;
    }
  }
  const sheetName = best.res.sheet.name;
  log.push(tr("✓ výkres auto: {0} {1}, měřítko {2}, pohledy {3}{4}{5}", sheetName, best.o.orientation === "portrait" ? tr("na výšku") : tr("na šířku"), scaleLabel(best.res.scaleValue), plan.views.join(", "), plan.section ? tr(" (řez {0})", plan.section.plane) : "", best.o.views.iso ? tr(", izometrie") : ""));
  if (!want.sheet && !["A4", "A3"].includes(sheetName)) log.push(tr("  větší formát, protože se díl na menší čitelně nevejde: {0}", why.join("; ") || tr("pohledy v normalizovaném měřítku")));
  return { sheet: { ...best.sheet, options: { ...best.sheet.options, sheet: sheetName, scale: best.res.scaleValue } }, log, dc: best.dc, res: best.res };
}

export type { DrawingResult };
