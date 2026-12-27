/**
 * Oprava měřítka výkresu podle známé míry (DD27-05): stejně v obou osách, nebo jen v ose X / Y; celý výkres nebo výběr.
 * Geometrie se přepočítá na skutečnou velikost, kóty pak měří pravdu (DIMLFAC hlavního pohledu = 1, poměr detailů zůstává),
 * velikost písma kót, vzory čar a výřezy listů jdou s výkresem. Čisté výpočty bez okna; nic se nemění na místě.
 *
 * Různé měřítko os: kružnice a oblouky → elipsy (a elipsa, která po opravě vyjde kulatá, → kružnice), oblouky v křivkách se
 * rozdělí na čáry a eliptické oblouky, texty zůstanou nezkreslené. Co se změnilo, nese `Rescaled.notes` a `Rescaled.dims`.
 */
import { tr } from "../../i18n";
import { dimGeom, dimMeasuredText } from "../annot/kinds-annot";
import { dimStyles, resolveDimStyle } from "../annot/dimstyle";
import type { DDimension, DHatch } from "../annot/types";
import { bulgeArc, deg, rad, xfPt, xfScale, xfUniform, type Affine } from "../geom";
import { kindOf, type KindCtx } from "../kinds";
import type { DraftDimStyle, DraftEntity, DraftModel, DraftUnits, NewEntity, Vec2 } from "../model";
import "../layout/types";
import { evalNumber } from "../units";
import { nearestCurve, shopNumber } from "./measure";

export type RescaleAxes = "both" | "x" | "y";
export type RescaleOpts = {
  kx: number;
  ky: number;
  /** pevný bod (výchozí počátek výkresu; u výběru jeho levý dolní roh) */
  base?: Vec2;
  /** jen vybrané objekty; chybí = celý výkres i s bloky a listy */
  ids?: string[];
  /** „geometry“ = přepočte výkres, „labels“ = nechá čáry a opraví jen čísla kót */
  mode?: "geometry" | "labels";
  /** ručně přepsané texty kót vrátit na naměřenou hodnotu */
  fixTexts?: boolean;
  /** měřítko délek kóty, podle které se opravuje; chybí = nejčastější ve výkresu */
  lfac?: number;
  /** jednotky výkresu po opravě (celý výkres) */
  units?: DraftUnits;
};
export type DimCheck = { id: string; before: string; after: string; /** ručně psaný text kóty; ok = souhlasí s naměřenou hodnotou */ typed?: string; ok: boolean };
export type Rescaled = { model: DraftModel; count: number; dims: DimCheck[]; notes: string[]; /** druh → počet objektů, které změnily druh */ changed: { ellipses: number; circles: number; split: number }; failed: string[] };

const near = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));
const isDim = (e: DraftEntity): e is DDimension => e.type === "dimension";
const isAng = (e: DDimension) => e.kind === "angular" || e.kind === "angular3";
/** ručně napsaný text kóty (bez „<>“ = nesleduje geometrii) */
export const typedDimText = (e: DDimension): string | null => {
  const t = (e.text ?? "").trim();
  return t && !t.includes("<>") ? plainDim(t) : null;
};
const plainDim = (t: string) =>
  t
    .replace(/\\[A-Za-z][^;\\{}]*;/g, "")
    .replace(/[{}]/g, "")
    .replace(/%%c/gi, "Ø")
    .replace(/%%d/gi, "°")
    .replace(/%%p/gi, "±")
    .trim();
/** hlavní číslo z textu kóty („4× Ø9 H7“ → 9, „M8“ → 8, „R2,5“ → 2.5) */
export function typedNumber(t: string): number | null {
  const s = t.replace(/^\s*\d+\s*[x×]\s*/i, "");
  const m = /\d+(?:[.,]\d+)?/.exec(s);
  return m ? Number(m[0].replace(",", ".")) : null;
}
/** souhlasí ručně psané číslo s hodnotou (na počet míst, na která je napsané) */
function typedAgrees(t: string, v: number): boolean {
  const n = typedNumber(t);
  if (n === null) return true;
  const d = /[.,](\d+)/.exec(t.replace(/^\s*\d+\s*[x×]\s*/i, ""))?.[1].length ?? 0;
  return Math.abs(n - v) <= 0.5 * 10 ** -d + 1e-9 * Math.abs(v);
}

/** Objekt po přepočtu; víc kusů = musel se rozdělit. null = nejde přepočítat. */
export function rescaleEntity(e: DraftEntity, m: Affine, ctx: KindCtx, changed: Rescaled["changed"]): NewEntity[] | null {
  const k = xfUniform(m);
  const kd = kindOf(e);
  if (!kd) return null;
  if (k !== null) {
    const n = kd.transform(e, m, ctx) as DraftEntity | null;
    if (!n) return null;
    if (n.type === "mtext") n.s = scaleMtext(n.s, k);
    if (isDim(n) && n.overrides?.dimscale) n.overrides = { ...n.overrides, dimscale: n.overrides.dimscale * k };
    return [n];
  }
  const kt = Math.sqrt(Math.abs(m[0] * m[3])); // písmo: střed obou měřítek, nezkreslené
  switch (e.type) {
    case "text":
      return [{ ...e, p: xfPt(m, e.p), h: e.h * kt, ...(e.p2 ? { p2: xfPt(m, e.p2) } : {}) }];
    case "mtext":
      return [{ ...e, p: xfPt(m, e.p), h: e.h * kt, w: (e.w || 0) * kt, s: scaleMtext(e.s, kt) }];
    case "attdef":
      return [{ ...e, p: xfPt(m, e.p), h: e.h * kt, ...(e.p2 ? { p2: xfPt(m, e.p2) } : {}) }];
    case "tolerance":
    case "surfsym":
      return [{ ...e, p: xfPt(m, e.p), h: e.h * kt }];
    case "leader":
      return [{ ...e, pts: e.pts.map((p) => xfPt(m, p)), ...(e.textPos ? { textPos: xfPt(m, e.textPos) } : {}), ...(e.textH ? { textH: e.textH * kt } : {}), ...(e.arrowSize ? { arrowSize: e.arrowSize * kt } : {}) }];
    case "polyline": {
      if (!e.bulges?.some((b) => Math.abs(b) > 1e-12)) return one(kd.transform(e, m, ctx));
      changed.split++;
      return splitPolyline(e, m, changed);
    }
    case "dimension": {
      const n = kd.transform(e, m, ctx) as DraftEntity | null;
      if (n) return [n];
      const X = (p?: Vec2) => (p ? xfPt(m, p) : undefined);
      const out: DDimension = { ...e };
      for (const key of ["p1", "p2", "line", "center", "chord", "far", "vertex", "arc", "origin", "textPos"] as const) if (e[key]) out[key] = X(e[key]);
      if (e.l1) out.l1 = [X(e.l1[0])!, X(e.l1[1])!];
      if (e.l2) out.l2 = [X(e.l2[0])!, X(e.l2[1])!];
      delete out.jog;
      return [out];
    }
    case "hatch": {
      const hasArcs = e.loops.some((l) => l.bulges?.some((b) => Math.abs(b) > 1e-12));
      return one(kd.transform(hasArcs ? flattenHatch(e) : e, m, ctx));
    }
    case "circle":
    case "arc": {
      const n = kd.transform(e, m, ctx) as DraftEntity | null;
      if (n) changed.ellipses++;
      return one(n);
    }
    case "ellipse": {
      const n = kd.transform(e, m, ctx) as DraftEntity | null;
      if (n?.type === "ellipse" && n.t0 === undefined && Math.abs(n.ratio - 1) < 2e-3) {
        // kružnice zkreslená chybným měřítkem je po opravě zase kružnice
        changed.circles++;
        const { major, ratio, t0: _t0, t1: _t1, ...rest } = n;
        void _t0, void _t1;
        return [{ ...rest, type: "circle", r: (Math.hypot(major[0], major[1]) * (1 + ratio)) / 2 } as NewEntity];
      }
      return one(n);
    }
    default: {
      const n = kd.transform(e, m, ctx) as DraftEntity | null;
      if (n) return [n];
      // vložený blok šikmo k osám: rozloží se a přepočtou se jeho čáry
      const parts = kd.explode?.(e, ctx);
      if (!parts) return null;
      changed.split++;
      const out: NewEntity[] = [];
      for (const p of parts) {
        const r = rescaleEntity({ ...(p as object), id: "~x", layer: (p as { layer?: string }).layer ?? e.layer } as DraftEntity, m, ctx, changed);
        if (r) out.push(...r.map((q) => ({ ...(q as object), id: undefined }) as unknown as NewEntity));
      }
      return out;
    }
  }
}
const one = (n: unknown): NewEntity[] | null => (n ? [n as NewEntity] : null);
/** výšky písma zapsané uvnitř textu (\\H2.5; – ne násobky \\H0.7x;) */
const scaleMtext = (s: string, k: number) => s.replace(/\\H(\d*\.?\d+);/g, (_, v: string) => `\\H${+(Number(v) * k).toPrecision(8)};`);

function splitPolyline(e: Extract<DraftEntity, { type: "polyline" }>, m: Affine, changed: Rescaled["changed"]): NewEntity[] {
  const { type: _t, pts, bulges, widths: _w, width: _w2, closed, id: _id, ...base } = e;
  void _t, void _w, void _w2, void _id;
  const out: NewEntity[] = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const g = bulges?.[i] ?? 0;
    if (Math.abs(g) < 1e-12) out.push({ ...base, type: "line", a: xfPt(m, a), b: xfPt(m, b) } as NewEntity);
    else {
      const c = bulgeArc(a, b, g);
      if (!c) continue;
      const [a0, a1] = c.sweep >= 0 ? [c.a0, c.a0 + c.sweep] : [c.a0 + c.sweep, c.a0];
      const n2 = kindOf("arc")!.transform({ ...base, id: "~a", type: "arc", c: c.c, r: c.r, a0: deg(a0), a1: deg(a1) } as DraftEntity, m, { model: {} as DraftModel });
      if (n2) {
        changed.ellipses++;
        out.push({ ...(n2 as object), id: undefined } as unknown as NewEntity);
      }
    }
  }
  return out;
}
/** oblouky hranice šrafy jako jemná lomená čára (hranice šrafy elipsy neumí) */
function flattenHatch(e: DHatch): DHatch {
  return {
    ...e,
    loops: e.loops.map((l) => {
      if (!l.bulges) return l;
      const pts: Vec2[] = [];
      l.pts.forEach((a, i) => {
        pts.push(a);
        const g = l.bulges![i] ?? 0;
        if (Math.abs(g) < 1e-12) return;
        const c = bulgeArc(a, l.pts[(i + 1) % l.pts.length], g);
        if (!c) return;
        const n = Math.max(2, Math.ceil(Math.abs(c.sweep) / rad(3)));
        for (let j = 1; j < n; j++) pts.push([c.c[0] + c.r * Math.cos(c.a0 + (c.sweep * j) / n), c.c[1] + c.r * Math.sin(c.a0 + (c.sweep * j) / n)]);
      });
      return { ...l, pts, bulges: undefined };
    }),
  };
}

/** měřítko délek (DIMLFAC) kóty */
export const dimLfac = (m: DraftModel, e: DDimension) => Math.abs(resolveDimStyle(m, e.style, e.overrides).dimlfac || 1);
/** nejčastější DIMLFAC kót v modelu */
export function mainLfac(m: DraftModel): number {
  const n = new Map<number, number>();
  for (const e of m.entities) if (isDim(e) && !isAng(e)) n.set(dimLfac(m, e), (n.get(dimLfac(m, e)) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
}

/** Přepočte výkres. Nic nevynechá mlčky: co nejde, je v `failed` a v `notes`. */
export function rescale(model: DraftModel, o: RescaleOpts): Rescaled {
  const { kx, ky } = o;
  if (!(kx > 0 && ky > 0 && Number.isFinite(kx) && Number.isFinite(ky))) throw new Error(tr("měřítko musí být kladné číslo"));
  const whole = !o.ids;
  const pick = new Set(o.ids ?? []);
  const uniform = near(kx, ky);
  const kt = Math.sqrt(kx * ky);
  const ctx: KindCtx = { model };
  const changed: Rescaled["changed"] = { ellipses: 0, circles: 0, split: 0 };
  const failed: string[] = [];
  const notes: string[] = [];
  const L0 = Math.abs(o.lfac ?? mainLfac(model)) || 1;
  const before = new Map(model.entities.filter(isDim).map((e) => [e.id, dimMeasuredText(e, ctx)]));
  let seq = model.seq;
  const out: DraftModel = { ...model };
  const M = xfScale(kx, o.base ?? [0, 0], ky);
  let count = 0;

  if (o.mode === "labels") {
    out.entities = model.entities.map((e) => {
      if (!isDim(e) || isAng(e) || (!whole && !pick.has(e.id))) return e;
      count++;
      return { ...e, overrides: { ...e.overrides, dimlfac: dimLfac(model, e) * dirScale(e, kx, ky, ctx) } };
    });
  } else {
    const many = (list: DraftEntity[], m: Affine, only?: Set<string>): DraftEntity[] => {
      const res: DraftEntity[] = [];
      for (const e of list) {
        if (only && !only.has(e.id)) {
          res.push(e);
          continue;
        }
        const r = rescaleEntity(e, m, ctx, changed);
        if (!r) {
          failed.push(e.id);
          res.push(e);
          continue;
        }
        count++;
        r.forEach((x, i) => res.push({ ...(x as object), id: i === 0 ? e.id : `e${++seq}`, layer: (x as { layer?: string }).layer ?? e.layer } as DraftEntity));
      }
      return res;
    };
    if (whole && uniform) {
      // stejné měřítko: přepočtou se i definice bloků a vložení zůstanou 1 : 1 – kóty a texty uvnitř bloků tak sedí také
      const keepIns = (list: DraftEntity[], m: Affine) =>
        many(list, m).map((e) => (e.type === "insert" ? { ...e, sx: e.sx / kx, sy: e.sy / kx } : e));
      out.entities = keepIns(model.entities, M);
      if (model.blocks) out.blocks = model.blocks.map((b) => ({ ...b, base: [b.base[0] * kx, b.base[1] * kx] as Vec2, entities: keepIns(b.entities, xfScale(kx)) }));
    } else out.entities = many(model.entities, M, whole ? undefined : pick);

    if (whole) {
      const styles = (s: DraftDimStyle): DraftDimStyle => ({ ...s, dimscale: (s.dimscale || 1) * kt, dimlfac: (s.dimlfac || 1) / L0 });
      if (model.dimStyles?.length || model.entities.some(isDim)) out.dimStyles = dimStyles(model).map(styles);
      const ov = (e: DraftEntity): DraftEntity => {
        if (!isDim(e)) return e;
        const p = { ...e.overrides };
        if (!uniform && p.dimscale) p.dimscale *= kt;
        if (p.dimlfac) p.dimlfac /= L0;
        return e.overrides ? { ...e, overrides: p } : e;
      };
      out.entities = out.entities.map(ov);
      if (out.blocks) out.blocks = out.blocks.map((b) => ({ ...b, entities: b.entities.map(ov) }));
      out.vars = { ...model.vars, ltscale: model.vars.ltscale * kt, textsize: model.vars.textsize * kt, ...(o.units ? { units: o.units } : {}) };
      // výřezy listů ukazují totéž místo ve stejné velikosti na papíru
      if (model.layouts)
        out.layouts = model.layouts.map((l) => ({
          ...l,
          entities: l.entities.map((e) => {
            if (e.type === "viewport") return { ...e, viewCenter: xfPt(M, e.viewCenter), scale: e.scale / kt };
            if (isDim(e) && !isAng(e)) return { ...e, overrides: { ...e.overrides, dimlfac: (dimLfac(model, e) / L0) * kt } };
            return e;
          }),
        }));
      if (!uniform && model.layouts?.some((l) => l.entities.some((e) => e.type !== "viewport"))) notes.push(tr("Na listech zkontrolujte výřezy a kóty: osy X a Y se změnily různě."));
      if (!uniform && model.blocks?.some((b) => b.entities.some((e) => isDim(e) || e.type === "text" || e.type === "mtext"))) notes.push(tr("Texty a kóty uvnitř bloků se roztáhly s blokem. Rozložte je, pokud na nich záleží."));
    } else {
      // jen výběr: styly patří i ostatním kótám, změna jde do každé vybrané kóty zvlášť
      out.entities = out.entities.map((e) => {
        if (!isDim(e) || !pick.has(e.id)) return e;
        const st = resolveDimStyle(model, e.style, e.overrides);
        const L = isAng(e) ? {} : { dimlfac: (st.dimlfac || 1) / L0 };
        return { ...e, overrides: { ...e.overrides, dimscale: (st.dimscale || 1) * kt, ...L } };
      });
    }
    out.seq = seq;
  }

  // kóty po opravě: co ukazují a jestli ručně psaný text souhlasí
  const nctx: KindCtx = { model: out };
  const dims: DimCheck[] = [];
  const touched = (id: string) => whole || pick.has(id);
  out.entities = out.entities.map((e) => {
    if (!isDim(e) || !before.has(e.id)) return e;
    const typed = typedDimText(e);
    const st = resolveDimStyle(out, e.style, e.overrides);
    const v = dimGeom(e, nctx).measured * (isAng(e) ? 1 : st.dimlfac || 1);
    const ok = !typed || typedAgrees(typed, v);
    const after = dimMeasuredText(e, nctx);
    if (typed || (touched(e.id) && before.get(e.id) !== after)) dims.push({ id: e.id, before: before.get(e.id)!, after, ...(typed ? { typed } : {}), ok });
    return typed && !ok && o.fixTexts && touched(e.id) ? { ...e, text: "" } : e;
  });
  if (changed.ellipses) notes.push(tr("Kružnice a oblouky se změnily na elipsy: {0}.", changed.ellipses));
  if (changed.circles) notes.push(tr("Elipsy se narovnaly na kružnice: {0}.", changed.circles));
  if (changed.split) notes.push(tr("Křivky a bloky rozdělené na jednotlivé čáry: {0}.", changed.split));
  if (!uniform) {
    const rd = out.entities.filter((e) => isDim(e) && (e.kind === "radius" || e.kind === "diameter" || e.kind === "arc") && touched(e.id)).length;
    if (rd && changed.ellipses) notes.push(tr("Kóty průměrů a poloměrů na elipsách zkontrolujte ručně: {0}.", rd));
  }
  const bad = dims.filter((d) => !d.ok).length;
  if (bad) notes.push(o.fixTexts ? tr("Ručně přepsané kóty vrácené na skutečnou míru: {0}.", bad) : tr("Kóty s ručně napsaným číslem, které nesouhlasí: {0}.", bad));
  if (failed.length) notes.push(tr("Nešlo přepočítat, zůstalo beze změny: {0}.", failed.slice(0, 8).join(", ")));
  return { model: out, count, dims, notes, changed, failed };
}

/** poměr, kterým se při různém měřítku os změní délka ve směru kóty */
function dirScale(e: DDimension, kx: number, ky: number, ctx: KindCtx): number {
  if (near(kx, ky)) return kx;
  const g = dimGeom(e, ctx).measured;
  const t = rescaleEntity(e, xfScale(kx, [0, 0], ky), ctx, { ellipses: 0, circles: 0, split: 0 })?.[0] as DDimension | undefined;
  return t && g > 0 ? dimGeom({ ...t, id: "~d" }, ctx).measured / g : 1;
}

/** Známá míra: vodorovný a svislý rozdíl ve výkresu a naměřená délka. `lfac` u kóty = její měřítko délek. */
export type ScaleRef = { dx: number; dy: number; len: number; label: string; id?: string; lfac?: number; /** kružnice: míra nezávisí na směru */ round?: boolean; at: Vec2; a?: Vec2; b?: Vec2 };

/** násobky os, aby míra `ref` vyšla `real`; jen jedna osa: druhá zůstane */
export function factorsFor(ref: ScaleRef, real: number, axes: RescaleAxes): { kx: number; ky: number } {
  if (!(real > 0)) throw new Error(tr("Zadejte skutečnou míru větší než nula"));
  if (axes === "both") return { kx: real / ref.len, ky: real / ref.len };
  if (ref.round) return axes === "x" ? { kx: real / ref.len, ky: 1 } : { kx: 1, ky: real / ref.len };
  const [d, o] = axes === "x" ? [Math.abs(ref.dx), Math.abs(ref.dy)] : [Math.abs(ref.dy), Math.abs(ref.dx)];
  if (d < 1e-9 * ref.len || d === 0) throw new Error(axes === "x" ? tr("Tahle míra je svislá, osu X podle ní opravit nejde. Vyberte vodorovnou.") : tr("Tahle míra je vodorovná, osu Y podle ní opravit nejde. Vyberte svislou."));
  const q = o < 1e-6 * ref.len ? real * real : real * real - o * o;
  if (q <= 0) throw new Error(tr("Takovou délku změnou jedné osy získat nejde. Vyberte vodorovnou nebo svislou míru."));
  const k = Math.sqrt(q) / d;
  return axes === "x" ? { kx: k, ky: 1 } : { kx: 1, ky: k };
}

/** pravděpodobná příčina chybného měřítka; `exact` = přesný násobek */
export type ScaleGuess = { k: number; label: string };
export function guessScale(k: number, tol = 0.006): ScaleGuess | null {
  const L: [number, () => string][] = [
    [25.4, () => tr("výkres je v palcích")],
    [1 / 25.4, () => tr("milimetry se četly jako palce")],
    [304.8, () => tr("výkres je ve stopách")],
    [10, () => tr("výkres je v centimetrech, nebo nakreslený 1:10")],
    [1000, () => tr("výkres je v metrech")],
    [0.001, () => tr("výkres je v mikrometrech")],
  ];
  for (const n of [2, 2.5, 5, 20, 50, 100, 200, 500]) L.push([n, () => tr("nakresleno zmenšené {0}", `1:${shopNumber(n)}`)], [1 / n, () => tr("nakresleno zvětšené {0}", `${shopNumber(n)}:1`)]);
  L.push([0.1, () => tr("nakresleno zvětšené {0}", "10:1")]);
  if (Math.abs(k - 1) <= 1e-6) return { k: 1, label: tr("měřítko už sedí") };
  let best: { k: number; label: string; d: number } | null = null;
  for (const [v, l] of L) {
    const d = Math.abs(k / v - 1);
    if (d <= tol && (!best || d < best.d)) best = { k: v, label: l(), d };
  }
  return best ? { k: best.k, label: best.label } : null;
}

/**
 * Samo pozná chybné měřítko z ručně psaných kót („120“ u čáry dlouhé 4,72): nejčastější poměr zvlášť pro vodorovné a svislé.
 * null = není z čeho (kóty měří geometrii, nebo souhlasí).
 */
export function guessFromDims(m: DraftModel): { kx: number; ky: number; dims: number; label: string } | null {
  const ctx: KindCtx = { model: m };
  const rx: number[] = [];
  const ry: number[] = [];
  const rAny: number[] = [];
  let n = 0;
  for (const e of m.entities) {
    if (!isDim(e) || isAng(e)) continue;
    const t = typedDimText(e);
    const v = t ? typedNumber(t) : null;
    if (!v) continue;
    const g = dimGeom(e, ctx).measured;
    if (!(g > 0)) continue;
    n++;
    const r = v / g;
    const dir = e.kind === "linear" ? rad(e.rot ?? 0) : e.kind === "aligned" && e.p1 && e.p2 ? Math.atan2(e.p2[1] - e.p1[1], e.p2[0] - e.p1[0]) : null;
    if (dir === null) rAny.push(r);
    else if (Math.abs(Math.sin(dir)) < 0.01) rx.push(r);
    else if (Math.abs(Math.cos(dir)) < 0.01) ry.push(r);
    else rAny.push(r);
  }
  const mode = (l: number[]) => {
    const best = l.map((r) => ({ r, n: l.filter((q) => Math.abs(q / r - 1) < 0.01).length })).sort((a, b) => b.n - a.n)[0];
    if (!best || best.n * 2 < l.length) return null;
    const near = l.filter((q) => Math.abs(q / best.r - 1) < 0.01).sort((a, b) => a - b);
    return near[near.length >> 1];
  };
  const snap = (k: number) => guessScale(k)?.k ?? k;
  const x = mode(rx);
  const y = mode(ry);
  const any = mode([...rx, ...ry, ...rAny]);
  const kx = snap(x ?? (y !== null ? (any ?? y) : (any ?? 1)));
  const ky = snap(y ?? (x !== null ? (any ?? x) : (any ?? 1)));
  if (n < 2 || (Math.abs(kx - 1) < 0.006 && Math.abs(ky - 1) < 0.006)) return null;
  const same = Math.abs(kx / ky - 1) < 0.006;
  return { kx, ky: same ? kx : ky, dims: n, label: same ? (guessScale(kx)?.label ?? tr("násobek {0}", shopNumber(kx, 4))) : tr("osa X {0}×, osa Y {1}×", shopNumber(kx, 4), shopNumber(ky, 4)) };
}

/** Míra objektu, na který uživatel klikl: kóta, čára, kružnice (průměr), oblouk (poloměr). */
export function refOfEntity(m: DraftModel, e: DraftEntity, p: Vec2, ctx: KindCtx = { model: m }): ScaleRef | null {
  if (isDim(e)) {
    if (isAng(e)) return null;
    const g = dimGeom(e, ctx).measured;
    if (!(g > 0)) return null;
    const lfac = dimLfac(m, e);
    const shown = typedDimText(e) ?? dimMeasuredText(e, ctx);
    const base = { len: g, id: e.id, lfac, label: tr("Kóta {0}", shown), at: p };
    if (e.kind === "linear") return { ...base, dx: g * Math.cos(rad(e.rot ?? 0)), dy: g * Math.sin(rad(e.rot ?? 0)), a: e.p1, b: e.p2 };
    if (e.kind === "aligned" && e.p1 && e.p2) return { ...base, dx: e.p2[0] - e.p1[0], dy: e.p2[1] - e.p1[1], a: e.p1, b: e.p2 };
    if (e.kind === "ordinate") return { ...base, dx: e.xAxis ? g : 0, dy: e.xAxis ? 0 : g };
    return { ...base, dx: g, dy: 0, round: true };
  }
  const c = nearestCurve(e, p, ctx);
  if (!c) return null;
  if (c.k === "line") return refOfPoints(c.a, c.b, tr("Čára {0}", shopNumber(Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]))), e.id);
  if (c.k === "arc") {
    const full = Math.abs(Math.abs(c.sweep) - 2 * Math.PI) < 1e-9;
    const v = full ? 2 * c.r : c.r;
    return { dx: v, dy: 0, len: v, round: true, id: e.id, at: p, label: full ? tr("Průměr Ø{0}", shopNumber(v)) : tr("Poloměr R{0}", shopNumber(v)) };
  }
  return null;
}
export const refOfPoints = (a: Vec2, b: Vec2, label?: string, id?: string): ScaleRef => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dy);
  return { dx, dy, len, a, b, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], label: label ?? tr("Dva body {0}", shopNumber(len)), ...(id ? { id } : {}) };
};
/** směr míry: jen vodorovná / jen svislá (podle ní jde opravit jen jedna osa zvlášť) */
export const refDir = (r: ScaleRef): "h" | "v" | "any" => (r.round ? "any" : Math.abs(r.dy) < 1e-6 * r.len ? "h" : Math.abs(r.dx) < 1e-6 * r.len ? "v" : "any");
/** číslo napsané člověkem: „25,4“, „25.4“, „3,5*2“, „4 3/4“ */
export function shopParse(raw: string): number {
  const s = raw.trim().replace(/\s*mm$/i, "").replace(/(\d)\s*,\s*(\d)/g, "$1.$2").replace(/^(\d+)\s+(\d+\/\d+)$/, "$1+$2");
  return evalNumber(s, true);
}
