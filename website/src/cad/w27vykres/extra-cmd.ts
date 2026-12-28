/**
 * Vlna 27 (VM27-11) textem:
 *  - `výkres kóta oblouk pohled přední střed x y [r R] [úhel A] [odsazení 8] [text "…"]` – délka oblouku
 *  - `výkres kóty zarovnat a1 a2 a3` (jedna řada) · `výkres kóty rozestoupit a1 a2 a3 [po 7]` (řady po stejném rozestupu)
 *  - `výkres obláček pohled přední x1 y1 x2 y2 [revize B]` · `výkres obláček x1 y1 x2 y2` (mm listu) · `výkres obláček na a3`
 * EN `drawing dimension arc …`, `drawing dimensions align|space …`, `drawing cloud …`; DE `zeichnung maß bogen …`,
 * `zeichnung maße ausrichten|verteilen …`, `zeichnung revisionswolke …`.
 */
import { viewRef, type RawTok, type ViewRef } from "../agent-drawing";
import type { DrawingOptions, DrawingResult } from "../drawing";
import { annotationShapes } from "../drawing-boxsel";
import { agentToSheet, agentToView, annLabel, findView, resolveOne, shortId, viewToAgent } from "../drawing-marks";
import { cadLocale, tr } from "../i18n";
import type { DrawingAnnotation, DrawingDoc, Vec2 } from "../types";
import { alignDims, type AlignMode } from "./align-dims";
import { findArc, viewArcs } from "./arc-len";
import { rowScale } from "./rows-outside";

export type ExtraCmd = { k: "extra" } & (
  | { op: "arclen"; view: ViewRef; c: Vec2; r?: number; ang?: number; offset?: number; text?: string }
  | { op: "align"; mode: AlignMode; refs: string[]; step?: number }
  | { op: "cloud"; on: string; rev?: string }
  | { op: "cloud"; view?: ViewRef; p: Vec2; q: Vec2; rev?: string }
);
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (s: string) => new Set(s.split(" "));
const DIMS_W = W("koty kot dimensions dims masse bemassungen");
const ALIGN_W = W("zarovnat zarovnej srovnat align ausrichten");
const SPREAD_W = W("rozestoupit rozestup rozestupy space spread distribute verteilen staffeln");
const STEP_W = W("po rozestup krok by step um abstand schritt");
const CLOUD_W = W("oblacek oblak cloud revcloud revisionswolke wolke revisioncloud");
const REV_W = W("revize rev revision");
const VIEW_W = W("pohled view ansicht");
const ON_W = W("na on an auf");
const AT_W = W("v at bei od from von do to bis");

export const ALIGN_USAGE = () => tr("výkres kóty zarovnat a1 a2 a3 (do jedné řady) · výkres kóty rozestoupit a1 a2 a3 [po 7] (řady nad sebou)");
export const CLOUD_USAGE = () => tr("výkres obláček pohled přední x1 y1 x2 y2 [revize B] · výkres obláček x1 y1 x2 y2 (mm listu) · výkres obláček na a3");

/** tokeny za slovem výkres → povel; null = jiný podpříkaz (délku oblouku rozebírá agent-drawing.ts u `výkres kóta`) */
export function parseExtra(rt: RawTok[]): ExtraCmd | null {
  const w = (i: number) => (rt[i] && !rt[i].q && !rt[i].key ? fold(rt[i].s) : "");
  const num = (i: number): number | null => (rt[i] && /^[+\-−]?(\d+([.,]\d*)?|[.,]\d+)$/.test(rt[i].s) ? Number(rt[i].s.replace("−", "-").replace(",", ".")) : null);
  if (DIMS_W.has(w(0)) && (ALIGN_W.has(w(1)) || SPREAD_W.has(w(1)))) {
    const mode: AlignMode = ALIGN_W.has(w(1)) ? "row" : "spread";
    const refs: string[] = [];
    let step: number | undefined;
    for (let i = 2; i < rt.length; i++) {
      if (mode === "spread" && STEP_W.has(w(i))) {
        const n = num(++i);
        if (n === null) throw new Error(ALIGN_USAGE());
        step = n;
      } else refs.push(rt[i].s.replace(/,$/, ""));
    }
    if (refs.length < 2) throw new Error(ALIGN_USAGE());
    return { k: "extra", op: "align", mode, refs, ...(step !== undefined ? { step } : {}) };
  }
  if (!CLOUD_W.has(w(0))) return null;
  let r = rt.slice(1);
  let rev: string | undefined;
  const ri = r.findIndex((t) => !t.q && REV_W.has(fold(t.key ?? t.s)));
  if (ri >= 0) {
    const v = r[ri].key ? r[ri].s : r[ri + 1]?.s;
    if (!v || !/^[a-z0-9]{1,3}$/i.test(v)) throw new Error(tr("obláček: za slovem revize patří písmeno, např. revize B"));
    rev = v.toUpperCase();
    r = [...r.slice(0, ri), ...r.slice(ri + (r[ri].key ? 1 : 2))];
  }
  const rv = rev ? { rev } : {};
  const f = (i: number) => (r[i] && !r[i].q ? fold(r[i].s) : "");
  if (ON_W.has(f(0))) {
    const on = r.slice(1).map((t) => t.s).join(" ").trim();
    if (!on) throw new Error(CLOUD_USAGE());
    return { k: "extra", op: "cloud", on, ...rv };
  }
  let view: ViewRef | undefined;
  if (VIEW_W.has(f(0))) {
    const [v, n] = viewRef(r, 1);
    view = v;
    r = r.slice(1 + n);
  }
  const t = r.filter((x) => x.q || !AT_W.has(fold(x.s)));
  const v = t.map((x) => (/^[+\-−]?(\d+([.,]\d*)?|[.,]\d+)$/.test(x.s) ? Number(x.s.replace("−", "-").replace(",", ".")) : NaN));
  if (v.length !== 4 || !v.every(Number.isFinite)) throw new Error(CLOUD_USAGE());
  if (Math.abs(v[0] - v[2]) < 1e-6 || Math.abs(v[1] - v[3]) < 1e-6) throw new Error(tr("obláček: dva protější rohy musí tvořit obdélník"));
  return { k: "extra", op: "cloud", ...(view ? { view } : {}), p: [v[0], v[1]], q: [v[2], v[3]], ...rv };
}

const nf = (n: number) => (Math.round(n * 1000) / 1000 || 0).toLocaleString(cadLocale(), { maximumFractionDigits: 3, useGrouping: false });
/** poslední písmeno revize listu */
export const lastRev = (meta: Record<string, unknown> | undefined): string | undefined => {
  const l = meta?.revisions as { rev?: string }[] | undefined;
  return l?.length ? l[l.length - 1].rev || undefined : undefined;
};
/** obdélník kolem kóty nebo značky na listu [mm listu, y dolů] */
export function boxOf(res: DrawingResult, a: DrawingAnnotation, pad = 3): [Vec2, Vec2] | null {
  const pts = annotationShapes(res, [a]).flatMap((s) => [...(s.polys ?? []).flat(), ...(s.rects ?? []).flatMap((r): Vec2[] => [[r.x0, r.y0], [r.x1, r.y1]])]);
  if (!pts.length) return null;
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  return [[Math.min(...xs) - pad, Math.min(...ys) - pad], [Math.max(...xs) + pad, Math.max(...ys) + pad]];
}

type Ctx = { sheet: () => DrawingDoc; put: (s: DrawingDoc) => void; compute: () => Promise<DrawingResult>; uid: () => string };
export async function applyExtra(ctx: Ctx, cmd: ExtraCmd): Promise<{ log: string[]; changed: boolean; ann?: DrawingAnnotation; /** posunuté řady kót */ rows?: string[] }> {
  const res = await ctx.compute();
  const o = ctx.sheet().options as Partial<DrawingOptions>;
  const anns = ctx.sheet().annotations;
  const add = (ann: DrawingAnnotation, text: string) => {
    ctx.put({ ...ctx.sheet(), annotations: [...anns, ann] });
    return { log: [`${text} · ${shortId(anns.length, [...anns, ann])}`], changed: true, ann };
  };
  if (cmd.op === "align") {
    const ids = cmd.refs.map((r) => anns[resolveOne(res.views, anns, r, o)].id);
    const name = (a: DrawingAnnotation) => `${shortId(anns.indexOf(a), anns)} (${annLabel(res.views, a)})`;
    const r = alignDims(res.views, anns, [...new Set(ids)], cmd.mode, name, cmd.step);
    if (!r.moved.length) return { log: [tr("ℹ kóty už zarovnané jsou")], changed: false };
    ctx.put({ ...ctx.sheet(), annotations: r.anns });
    const list = r.moved.map((id) => shortId(anns.findIndex((a) => a.id === id), anns)).join(", ");
    return { log: [cmd.mode === "row" ? tr("✓ kóty v jedné řadě, posunuto: {0}", list) : tr("✓ řady kót po {0} mm, posunuto: {1}", nf(cmd.step ?? 7 * rowScale()), list)], changed: true, rows: r.moved };
  }
  if (cmd.op === "arclen") {
    const v = findView(res, o, cmd.view);
    if (!v.ents) throw new Error(tr("v pohledu {0} nejsou oblouky pro kótu", cmd.view));
    const c = agentToView(cmd.c);
    const tol = Math.max(0.02, 0.5 / v.s);
    const here = viewArcs(v.ents).filter((e) => Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) <= tol && (cmd.r === undefined || Math.abs(e.r - cmd.r) <= Math.max(tol, 0.01 * cmd.r)));
    const radii = [...new Set(here.map((e) => nf(e.r)))];
    // více oblouků téhož poloměru: rozhodne směr od středu (0 = vpravo, 90 = nahoru)
    const e = here.length === 1 ? here[0] : here.length && cmd.ang !== undefined && radii.length === 1 ? findArc(v.ents, here[0].c, here[0].r, (-cmd.ang * Math.PI) / 180) : null;
    if (!e) {
      const mid = (x: (typeof here)[number]) => nf((((-(x.a0 + x.da / 2) * 180) / Math.PI) % 360 + 360) % 360);
      if (radii.length > 1) throw new Error(tr("ve středu {0} jsou oblouky R {1} – přidejte poloměr, např. r {2}", cmd.c.map(nf).join(" "), radii.join(", "), radii[0]));
      if (here.length) throw new Error(tr("ve středu {0} je oblouků {1} – přidejte směr: {2}", cmd.c.map(nf).join(" "), here.length, here.map((x) => tr("úhel {0}", mid(x))).join(", ")));
      const all = viewArcs(v.ents).slice(0, 12).map((x) => `${tr("střed")} ${viewToAgent(x.c).map(nf).join(" ")} R${nf(x.r)}`);
      throw new Error(tr("oblouk se středem {0} v pohledu není – oblouky: {1}", cmd.c.map(nf).join(" "), [...new Set(all)].join(", ") || "—"));
    }
    const ann = { id: ctx.uid(), view: v.key, type: "arclen", c: e.c, r: e.r, a0: e.a0, da: e.da, offset: cmd.offset ?? 8 * rowScale(), ...(cmd.text !== undefined ? { text: cmd.text } : {}), by: "agent" } as DrawingAnnotation;
    return add(ann, tr("✓ délka oblouku {0} (R{1})", annLabel(res.views, ann), nf(e.r)));
  }
  let [view, p, q]: [string, Vec2, Vec2] = ["sheet", [0, 0], [0, 0]];
  if ("on" in cmd) {
    const b = boxOf(res, anns[resolveOne(res.views, anns, cmd.on, o)]);
    if (!b) throw new Error(tr("„{0}“ se na listu nekreslí – obláček není kolem čeho dát", cmd.on));
    [p, q] = b;
  } else if (cmd.view) {
    view = findView(res, o, cmd.view).key;
    [p, q] = [agentToView(cmd.p), agentToView(cmd.q)];
  } else [p, q] = [agentToSheet(res.sheet.h, cmd.p), agentToSheet(res.sheet.h, cmd.q)];
  const rev = cmd.rev ?? lastRev(ctx.sheet().meta);
  const ann = { id: ctx.uid(), view, type: "cloud", a: p, b: q, ...(rev ? { rev } : {}), by: "agent" } as DrawingAnnotation;
  return add(ann, rev ? tr("✓ revizní obláček, revize {0}", rev) : tr("✓ revizní obláček (list nemá revizi – přidejte ji: výkres revize B \"popis změny\")"));
}
