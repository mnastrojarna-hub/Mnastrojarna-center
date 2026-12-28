"use client";

/**
 * Výkresové prostředí – další pohledy a řezy (vlna 7): nástroje na listu (pomocný pohled z hrany, zalomený a natočený
 * řez, částečný řez, přerušení), seznamy s úpravami, uložení ISO 286 (zobrazení úchylek, Tabulka uložení, výběr pole
 * tolerance u kóty), trojúhelníky revizí a zóny listu. Stav listu drží výkresové prostředí (drawing-workspace.tsx) –
 * tady jsou jen nástroje a ovládací prvky; jádro je v cad/drawing-views.ts a cad/drawing-fits.ts.
 */
import { NumField, formulaCommitProps } from "./w25gui18/num-field"; // kolo 18 gui: vzorce v číselných polích
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";
import { tr } from "@/cad/i18n";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { annToSheet, nextDetailLabel, pickViewEnt, sheetToAnn, STANDARD_SCALES, VIEW_LABEL, type DetailView, type DrawingMeta, type DrawingOptions, type DrawingResult, type PlacedView, type RevisionItem, type ViewKey } from "@/cad/drawing";
import { describeFit, fitSuffix, HOLE_LETTERS, parseFit, PREFERRED_FITS, SHAFT_LETTERS, type FitShow } from "@/cad/drawing-fits";
import { splitSuffix } from "@/cad/drawing-agent";
import { dimTolDeviations, dimTolOf, fmtDimTol, parseDimTol, type DimTol } from "@/cad/dim-tol";
import { nearestPreferredFit, parseTolArg, PREFERRED_HOLE, PREFERRED_SHAFT } from "@/cad/drawing-tolrules";
import { dimValue } from "@/cad/drawing-marks";
import { cutKindText, cutName, nextRevolvedLabel, nextViewLetter, viewNameOf } from "@/cad/drawing-views-agent";
import { projectFrom, withViewOpt } from "@/cad/w27vykres/view-cmd";
import { rect4 } from "@/cad/w27vykres/view-geom";
import { uid, type DrawingAnnotation, type Vec2 } from "@/cad/types";
import { cn } from "@/lib/cn";

export type ViewTool = "project" | "aux" | "crop" | "break" | "stepped" | "aligned" | "removed" | "revolved" | "bo" | "bo1" | "dwin";
export const VIEW_TOOLS: { id: ViewTool; label: () => string; hint: () => string }[] = [
  { id: "project", label: () => tr("Promítnout"), hint: () => tr("klik na pohled, pak klik na stranu, kam se má promítnout další pohled (jde i táhnout)") },
  { id: "crop", label: () => tr("Výřez"), hint: () => tr("částečný pohled: 2 protilehlé rohy oblasti, která má na listu zůstat") },
  { id: "dwin", label: () => tr("Detail oknem"), hint: () => tr("2 protilehlé rohy zvětšované oblasti v pohledu") },
  { id: "aux", label: () => tr("Pomocný pohled"), hint: () => tr("pohled kolmo na šikmou plochu: klik na její hranu v pohledu, pak umístění (Enter = zarovnaně)") },
  { id: "stepped", label: () => tr("Zalomený řez"), hint: () => tr("body čáry řezu v pohledu (úseky se přichytí vodorovně / svisle), Enter = hotovo") },
  { id: "aligned", label: () => tr("Natočený řez"), hint: () => tr("3 body: konec hlavního ramena, vrchol (osa otočení), konec šikmého ramena") },
  { id: "removed", label: () => tr("Vynesený průřez"), hint: () => tr("jen řezná plocha vedle pohledu: klik na místo řezu, druhý klik určí směr čáry (na stejné místo = napříč dílem)") },
  { id: "revolved", label: () => tr("Sklopený průřez"), hint: () => tr("řezná plocha otočená přímo do pohledu: klik na místo řezu, druhý klik určí směr čáry (na stejné místo = napříč dílem)") },
  { id: "bo", label: () => tr("Částečný řez"), hint: () => tr("body oblasti v pohledu (≥ 3), Enter nebo klik na první bod = hotovo") },
  { id: "bo1", label: () => tr("Částečný řez 1 klikem"), hint: () => tr("klik do pohledu na místo, které má řez ukázat – oblast kolem bodu do poloviny hloubky dílu (C3)") },
  { id: "break", label: () => tr("Přerušení"), hint: () => tr("2 kliky v pohledu: začátek a konec vynechané části (směr podle delšího posunu)") },
];
const PRINCIPAL = new Set(["front", "top", "left", "right", "back", "bottom"]);
const fmt = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

type Params = {
  res: DrawingResult | null;
  opts: DrawingOptions;
  set: <K extends keyof DrawingOptions>(k: K, v: DrawingOptions[K]) => void;
  flash: (m: string) => void;
  /** px náhledu na mm listu */
  zoom: number;
  /** spuštění nástroje vypne nástroj kót / poznámek */
  onStart: () => void;
  /** nový pohled / detail na listu – hned se vybere a otevře se jeho nastavení */
  onMade?: (key: string) => void;
};

/** Nástroje dalších pohledů na listu: stav rozpracovaného zadání, kliknutí, Enter / Esc a překryv. */
export function useViewTools(p: Params) {
  const [tool, setToolRaw] = useState<ViewTool | null>(null);
  const [view, setView] = useState<string | null>(null);
  const [pts, setPts] = useState<Vec2[]>([]);
  const [edge, setEdge] = useState<[Vec2, Vec2] | null>(null);
  const [hover, setHover] = useState<Vec2 | null>(null);
  const [depth, setDepth] = useState(10);
  const [spline, setSpline] = useState(true);
  const [gap, setGap] = useState(8);
  const [style, setStyle] = useState<"zigzag" | "wave">("zigzag");
  const reset = () => {
    setView(null);
    setPts([]);
    setEdge(null);
  };
  const setTool = (t: ViewTool | null) => {
    reset();
    setToolRaw(t);
    if (t) p.onStart();
  };
  const views = p.res?.views ?? [];
  const tol = 10 / Math.max(0.1, p.zoom);
  const allowed = (k: string) => (tool === "bo" || tool === "crop" ? PRINCIPAL.has(k) : PRINCIPAL.has(k) || k === "section");
  /** pohled pod kurzorem; u čáry řezu a přerušení i kousek vedle pohledu (čára řezu začíná mimo obrys) – nejbližší pohled */
  const viewUnder = (q: Vec2, margin = tol): PlacedView | null => {
    let best: PlacedView | null = null;
    let bd = Infinity;
    for (const v of views) {
      if (!allowed(v.key)) continue;
      const d = Math.hypot(Math.max(v.px - q[0], 0, q[0] - (v.px + v.w * v.s)), Math.max(v.py - q[1], 0, q[1] - (v.py + v.h * v.s)));
      if (d <= margin && d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  };
  const pv = view ? views.find((v) => v.key === view) ?? null : null;
  /** vodorovné / svislé úseky zalomeného řezu (do ~10°) */
  const ortho = (last: Vec2 | undefined, q: Vec2): Vec2 => {
    if (!last || (tool !== "stepped" && tool !== "removed" && tool !== "revolved")) return q;
    const dx = q[0] - last[0];
    const dy = q[1] - last[1];
    if (Math.abs(dy) < Math.abs(dx) * 0.18) return [q[0], last[1]];
    if (Math.abs(dx) < Math.abs(dy) * 0.18) return [last[0], q[1]];
    return q;
  };
  const done = (msg: string) => {
    p.flash(msg);
    setTool(null);
  };
  const createAux = (at?: Vec2) => {
    if (!view || !edge) return;
    const label = nextViewLetter(p.opts);
    p.set("aux", [...(p.opts.aux ?? []), { id: uid(), label, parent: view, edge, ...(at ? { at } : {}) }]);
    done(tr("Pomocný pohled {0} vložen.", label));
  };
  const createCut = (kind: "stepped" | "aligned", list: Vec2[]) => {
    if (!view) return;
    const label = nextViewLetter(p.opts);
    p.set("cuts", [...(p.opts.cuts ?? []), { id: uid(), label, parent: view, kind, pts: list }]);
    done(tr("Řez {0}–{0} vložen.", label));
  };
  /** průřez jedním místem: druhý klik na totéž místo = čára napříč kratším rozměrem pohledu, jinak směrem kliku; čára vede přes celý pohled */
  const createProfile = (form: "removed" | "revolved", v: PlacedView, a: Vec2, b: Vec2) => {
    const same = Math.hypot(b[0] - a[0], b[1] - a[1]) * v.s < Math.max(3, tol);
    const down = same ? v.w >= v.h : Math.abs(b[1] - a[1]) >= Math.abs(b[0] - a[0]);
    const slanted = !same && Math.min(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) > 1e-6;
    const r = (n: number) => Math.round(n * 100) / 100;
    const list: Vec2[] = slanted ? [a, b] : down ? [[r(a[0]), v.y0], [r(a[0]), v.y0 + v.h]] : [[v.x0, r(a[1])], [v.x0 + v.w, r(a[1])]];
    const label = form === "revolved" ? nextRevolvedLabel(p.opts) : nextViewLetter(p.opts, true);
    p.set("cuts", [...(p.opts.cuts ?? []), { id: uid(), label, parent: v.key, kind: "stepped", pts: list, form }]);
    done(form === "revolved" ? tr("Průřez sklopen do pohledu – jde po něm táhnout.") : tr("Průřez {0}–{0} vložen.", label));
    p.onMade?.(`cut:${label}`);
  };
  const createBo = (list: Vec2[]) => {
    if (!view) return;
    p.set("brokenOut", [...(p.opts.brokenOut ?? []), { id: uid(), view, pts: list, depth, ...(spline ? { spline: true } : {}) }]);
    done(tr("Částečný řez vložen."));
  };
  const createBreak = (a: Vec2, b: Vec2) => {
    if (!view) return;
    const horiz = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
    // osa x = souřadnice pohledu u, osa y = souřadnice nahoru (−v)
    const [f, t] = horiz ? [a[0], b[0]] : [-a[1], -b[1]];
    if (Math.abs(t - f) < 1e-3) return p.flash(tr("Přerušení: zvolte dva různé body."));
    p.set("breaks", [...(p.opts.breaks ?? []), { id: uid(), view, axis: horiz ? "x" : "y", from: Math.min(f, t), to: Math.max(f, t), gap, style }]);
    done(tr("Přerušení vloženo."));
  };
  /** C3: částečný řez jedním klikem – hladká oblast kolem bodu, hloubka do poloviny dílu ve směru pohledu */
  const createBo1 = (v: PlacedView, q: Vec2) => {
    const c = sheetToAnn(v, q);
    const R = Math.max(2, 0.2 * Math.min(v.w, v.h));
    const list: Vec2[] = Array.from({ length: 8 }, (_, i) => [c[0] + R * Math.cos((i * Math.PI) / 4), c[1] + R * Math.sin((i * Math.PI) / 4)] as Vec2);
    // tloušťka dílu ve směru pohledu = šířka / výška sousedního pohledu, jehož osa x / svislá osa míří podél směru pohledu
    const d = v.cam?.d;
    let full = 0;
    for (const u of views) {
      if (!d || !u.cam || u.key === v.key) continue;
      const ux = u.cam.x;
      const uu = [u.cam.d[1] * ux[2] - u.cam.d[2] * ux[1], u.cam.d[2] * ux[0] - u.cam.d[0] * ux[2], u.cam.d[0] * ux[1] - u.cam.d[1] * ux[0]];
      if (Math.abs(ux[0] * d[0] + ux[1] * d[1] + ux[2] * d[2]) > 0.999) full = Math.max(full, u.w);
      else if (Math.abs(uu[0] * d[0] + uu[1] * d[1] + uu[2] * d[2]) > 0.999) full = Math.max(full, u.h);
    }
    const dep = full > 0 ? Math.round((full / 2) * 100) / 100 : depth;
    p.set("brokenOut", [...(p.opts.brokenOut ?? []), { id: uid(), view: v.key, pts: list, depth: dep, spline: true }]);
    done(tr("Částečný řez vložen (hloubka {0} mm – upravíte v seznamu).", fmt(dep)));
  };
  /** kam se promítne další pohled: podle toho, na které straně výchozího pohledu bod leží */
  const projectAt = (q: Vec2): { to: "l" | "r" | "t" | "b"; key: string | null } | null => {
    if (tool !== "project" || !pv?.cam) return null;
    const [x0, y0, x1, y1] = [pv.px, pv.py, pv.px + pv.w * pv.s, pv.py + pv.h * pv.s];
    const out = { l: x0 - q[0], r: q[0] - x1, t: y0 - q[1], b: q[1] - y1 };
    const to = (Object.keys(out) as (keyof typeof out)[]).reduce((a, b) => (out[b] > out[a] ? b : a));
    return out[to] > 0 ? { to, key: projectFrom(p.opts, pv.cam, to) } : null;
  };
  const project = (q: Vec2): boolean => {
    const t = projectAt(q);
    if (!t) return false;
    if (!t.key) p.flash(tr("Tímto směrem základní pohled nevznikne – použijte Pomocný pohled."));
    else {
      const key = t.key as ViewKey;
      const had = p.opts.views[key];
      if (!had) p.set("views", { ...p.opts.views, [key]: true });
      done(had ? tr("Pohled {0} už na listu je.", viewLabel(key)) : tr("Pohled {0} vložen.", viewLabel(key)));
      p.onMade?.(key);
    }
    return true;
  };
  /** puštění tlačítka: tažení z pohledu ven ho promítne stejně jako druhý klik */
  const release = (q: Vec2 | null) => {
    if (q && tool === "project" && view) project(q);
  };
  const click = (q: Vec2) => {
    if (!tool || !p.res) return;
    if (tool === "project") {
      const v = viewUnder(q);
      if (v && PRINCIPAL.has(v.key)) return setView(v.key);
      if (!view) return p.flash(tr("Klikněte na pohled, ze kterého se má promítat."));
      if (!project(q)) p.flash(tr("Klikněte vedle pohledu na stranu, kam promítnout."));
      return;
    }
    if (tool === "bo1") {
      const v = viewUnder(q);
      if (!v || !PRINCIPAL.has(v.key)) return p.flash(tr("Klikněte do pravoúhlého pohledu."));
      return createBo1(v, q);
    }
    if (tool === "aux") {
      if (edge) return createAux(q);
      const v = viewUnder(q);
      const pick = v ? pickViewEnt(v.ents ?? [], sheetToAnn(v, q), tol / v.s, "line") : null;
      if (!v || pick?.kind !== "line") return p.flash(tr("Klikněte na hranu šikmé plochy v pohledu."));
      setView(v.key);
      setEdge([pick.a, pick.b]);
      return;
    }
    const v0 = pv ?? viewUnder(q, Math.max(tol, 20));
    if (!v0) return p.flash(tr("Klikněte do pohledu."));
    if (!view) setView(v0.key);
    const local = ortho(pts[pts.length - 1], sheetToAnn(v0, q));
    // částečný řez: klik na první bod uzavře oblast
    if (tool === "bo" && pts.length >= 3) {
      const first = annToSheet(views, v0.key, pts[0]);
      if (Math.hypot(first[0] - q[0], first[1] - q[1]) < tol) return createBo(pts);
    }
    const next = [...pts, local];
    if ((tool === "removed" || tool === "revolved") && next.length === 2) return createProfile(tool, v0, next[0], next[1]);
    if (tool === "aligned" && next.length === 3) return createCut("aligned", next);
    if ((tool === "crop" || tool === "dwin") && next.length === 2) {
      const [a, b] = next;
      const [w, h] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
      if (w < 0.5 || h < 0.5) return p.flash(tr("Oblast je moc malá – klikněte dva protilehlé rohy."));
      if (tool === "crop") {
        p.set("viewOpts", withViewOpt(p.opts, v0.key, { crop: rect4(a, b) }).viewOpts);
        done(tr("Na listu zůstal jen výřez pohledu."));
        return p.onMade?.(v0.key);
      }
      const d: DetailView = { id: uid(), label: nextDetailLabel(p.opts), view: v0.key, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, r: Math.max(w, h) / 2, scale: STANDARD_SCALES.find((x) => x <= p.res!.scaleValue * 2) ?? p.res.scaleValue * 2, win: [w / 2, h / 2] };
      p.set("details", [...(p.opts.details ?? []), d]);
      done(tr("Detail {0} vložen.", d.label));
      return p.onMade?.(`detail:${d.id}`);
    }
    if (tool === "break" && next.length === 2) return createBreak(next[0], next[1]);
    setPts(next);
  };
  /** Enter: dokončit zadání; vrací true, když ho nástroj zpracoval */
  const finish = (): boolean => {
    if (!tool) return false;
    if (tool === "aux" && edge) createAux();
    else if (tool === "stepped" && pts.length >= 2) createCut("stepped", pts);
    else if (tool === "bo" && pts.length >= 3) createBo(pts);
    else p.flash(tr("Zadání ještě není úplné."));
    return true;
  };
  /** Esc: zrušit rozpracované zadání, druhý Esc nástroj vypne */
  const cancel = (): boolean => {
    if (!tool) return false;
    if (pts.length || edge || view) reset();
    else setTool(null);
    return true;
  };
  const move = (q: Vec2 | null) => setHover(q);
  const step = tool === "aux" ? (edge ? 1 : 0) : tool === "project" ? (view ? 1 : 0) : pts.length;
  const hint = tool ? `${VIEW_TOOLS.find((t) => t.id === tool)!.hint()} (${step})` : "";
  return { tool, setTool, release, projectAt, click, finish, cancel, move, hint, view, pts, edge, hover, depth, setDepth, spline, setSpline, gap, setGap, style, setStyle, ortho };
}
export type ViewTools = ReturnType<typeof useViewTools>;

/** Překryv nástroje na listu (mm listu): vybraná hrana, body čáry řezu / oblasti a pomocná čára ke kurzoru. */
export function ViewToolsOverlay({ vt, res, tf }: { vt: ViewTools; res: DrawingResult; tf: { x: number; y: number; z: number } }) {
  if (!vt.tool) return null;
  const S = (q: Vec2) => (vt.view ? annToSheet(res.views, vt.view, q) : q);
  const pts = vt.pts.map(S);
  const pv = vt.view ? res.views.find((v) => v.key === vt.view) : null;
  let hover = vt.hover;
  if (hover && pv && vt.pts.length) hover = annToSheet(res.views, pv.key, vt.ortho(vt.pts[vt.pts.length - 1], sheetToAnn(pv, hover)));
  const w = 1 / tf.z;
  const box = (vt.tool === "crop" || vt.tool === "dwin") && pts[0] && hover ? { x: Math.min(pts[0][0], hover[0]), y: Math.min(pts[0][1], hover[1]), width: Math.abs(hover[0] - pts[0][0]), height: Math.abs(hover[1] - pts[0][1]) } : null;
  const to = vt.tool === "project" && pv && vt.hover ? vt.projectAt(vt.hover) : null;
  // náhled promítnutí: obrys na místě, kam pohled padne (rozměr napříč zůstává stejný)
  const [gw, gh] = pv ? [pv.w * pv.s, pv.h * pv.s] : [0, 0];
  const ghost = to && pv ? { x: pv.px + (to.to === "l" ? -gw - 15 : to.to === "r" ? gw + 15 : 0), y: pv.py + (to.to === "t" ? -gh - 15 : to.to === "b" ? gh + 15 : 0) } : null;
  return (
    <svg data-view-tool-overlay className="pointer-events-none absolute left-0 top-0 overflow-visible" width={res.sheet.w * tf.z} height={res.sheet.h * tf.z} style={{ transform: `translate(${tf.x}px,${tf.y}px)` }} viewBox={`0 0 ${res.sheet.w} ${res.sheet.h}`}>
      {vt.edge && <polyline points={vt.edge.map(S).map((q) => q.join(",")).join(" ")} fill="none" stroke="#E03930" strokeWidth={3 * w} />}
      {vt.tool === "project" && pv && <rect x={pv.px - 2} y={pv.py - 2} width={gw + 4} height={gh + 4} fill="rgba(37,99,235,.06)" stroke="#2563eb" strokeWidth={1.5 * w} />}
      {ghost && to && (
        <g data-project-ghost={to.key ?? ""} fill="none" stroke={to.key ? "#E03930" : "#9ca3af"}>
          <rect {...ghost} width={gw} height={gh} strokeWidth={1.5 * w} strokeDasharray={`${5 * w} ${4 * w}`} fill="rgba(224,57,48,.06)" />
          <text x={ghost.x + gw / 2} y={ghost.y + gh / 2} fontSize={14 * w} textAnchor="middle" fill={to.key ? "#E03930" : "#6b7280"} stroke="none">
            {to.key ? viewLabel(to.key) : tr("jen pomocný pohled")}
          </text>
        </g>
      )}
      {box && <rect {...box} fill="rgba(224,57,48,.08)" stroke="#E03930" strokeWidth={1.5 * w} />}
      {!box && pts.length > 0 && <polyline points={[...pts, ...(hover ? [hover] : [])].map((q) => q.join(",")).join(" ")} fill="none" stroke="#E03930" strokeWidth={1.5 * w} strokeDasharray={`${4 * w} ${3 * w}`} />}
      {pts.map((q, i) => (
        <circle key={i} cx={q[0]} cy={q[1]} r={3 * w} fill="#E03930" />
      ))}
      {hover && <circle cx={hover[0]} cy={hover[1]} r={3 * w} fill="none" stroke="#f59e0b" strokeWidth={w} />}
    </svg>
  );
}

const inputCls = "w-full rounded-md border border-ink-700/15 bg-white px-2 py-1 text-[12.5px] outline-none focus:border-brand";
// kolo 18 gui: vzorce (15-5, 2*12,5, proměnné modelu) – společné pole NumField; neplatné zadání se už tiše nevrací
function Num({ value, onChange, title, w = "w-14" }: { value: number; onChange: (n: number) => void; title?: string; w?: string }) {
  return <NumField title={title} aria-label={title} className={cn("rounded border border-ink-700/15 px-1 py-0.5 font-mono text-[11px]", w)} value={value} live={false} format={fmt} onValue={onChange} />;
}
function Tick({ checked, onChange, children, title }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; title?: string }) {
  return (
    <label title={title} className="flex shrink-0 cursor-pointer items-center gap-1 text-[11px] text-ink-700/70">
      <input type="checkbox" className="h-3 w-3 accent-[#E03930]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}
const Del = ({ onClick, title }: { onClick: () => void; title: string }) => (
  <button type="button" title={title} onClick={onClick} className="ml-auto shrink-0 px-1 text-ink-700/40 hover:text-brand">
    ×
  </button>
);
const viewLabel = (k: string) => (VIEW_LABEL[k as ViewKey] ? tr(VIEW_LABEL[k as ViewKey]) : viewNameOf(k));

/** Rozpracovaný nástroj pohledu v pásu výkresu: co se má kliknout, volby a Hotovo. */
export function ViewToolActive({ vt }: { vt: ViewTools }) {
  if (!vt.tool) return null;
  return (
    <div data-view-tool-active className="cad-dw-nastroj">
          <strong className="text-brand">{VIEW_TOOLS.find((t) => t.id === vt.tool)!.label()}</strong> · {vt.hint} · {tr("Esc ruší")}
          {vt.tool === "bo" && (
            <div className="flex items-center gap-2">
              <span>{tr("Hloubka")}</span>
              <Num value={vt.depth} onChange={(n) => vt.setDepth(Math.max(0.1, n))} title={tr("Hloubka částečného řezu od přední strany [mm]")} />
              <Tick checked={vt.spline} onChange={vt.setSpline}>{tr("hladká hranice")}</Tick>
            </div>
          )}
          {vt.tool === "break" && (
            <div className="flex items-center gap-2">
              <span>{tr("Mezera")}</span>
              <Num value={vt.gap} onChange={(n) => vt.setGap(Math.max(1, n))} title={tr("Mezera mezi částmi na listu [mm]")} />
              <Tick checked={vt.style === "wave"} onChange={(v) => vt.setStyle(v ? "wave" : "zigzag")}>{tr("vlnovka")}</Tick>
            </div>
          )}
          {(vt.tool === "stepped" || vt.tool === "bo" || (vt.tool === "aux" && vt.edge)) && (
            <button type="button" data-view-tool-finish onClick={() => vt.finish()} className="cad-dw-hotovo">
              {tr("Hotovo (Enter)")}
            </button>
          )}
        </div>
  );
}

/** Sekce „Pomocné pohledy a řezy“: seznamy s úpravami (nástroje jsou v pásu výkresu – w27vykres/bar.tsx). */
export function ViewToolsSection({ opts, set }: { opts: DrawingOptions; set: Params["set"] }) {
  const upd = <K extends "aux" | "cuts" | "brokenOut" | "breaks">(k: K, i: number, patch: Partial<NonNullable<DrawingOptions[K]>[number]>) => set(k, (opts[k] ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)) as DrawingOptions[K]);
  const del = <K extends "aux" | "cuts" | "brokenOut" | "breaks">(k: K, i: number) => set(k, (opts[k] ?? []).filter((_, j) => j !== i) as DrawingOptions[K]);
  return (
    <section data-view-tools className="space-y-2 border-b border-ink-700/10 px-4 py-3">
      <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-700/45">{tr("Pomocné pohledy a řezy")}</h3>
      {(opts.aux ?? []).map((a, i) => (
        <div key={a.id} data-aux-row={a.label} className="flex items-center gap-2 text-[12px]">
          <span className="w-16 shrink-0 font-semibold">{tr("Pohled {0}", a.label)}</span>
          <span className="min-w-0 truncate text-ink-700/55">{a.parent ? viewLabel(a.parent) : a.face != null ? `F${a.face}` : tr("směr")}</span>
          {a.edge && (
            <Tick checked={a.mode === "along"} onChange={(v) => upd("aux", i, { mode: v ? "along" : "normal" })} title={tr("Pohled podél hrany místo kolmo na ni")}>
              {tr("podél")}
            </Tick>
          )}
          <Tick checked={!!a.flip} onChange={(v) => upd("aux", i, { flip: v })} title={tr("Pohled z opačné strany")}>
            {tr("otočit")}
          </Tick>
          <Del title={tr("Smazat pohled")} onClick={() => del("aux", i)} />
        </div>
      ))}
      {(opts.cuts ?? []).map((c, i) => (
        <div key={c.id} data-cut-row={c.label} className="flex items-center gap-2 text-[12px]">
          <span className="w-16 shrink-0 font-semibold">{cutName(c)}</span>
          <span className="min-w-0 truncate text-ink-700/55">
            {cutKindText(c)} · {viewLabel(c.parent)}
          </span>
          {c.form !== "revolved" && (
            <Tick checked={!!c.flip} onChange={(v) => upd("cuts", i, { flip: v })} title={tr("Pohled na řez z druhé strany")}>
              {tr("otočit")}
            </Tick>
          )}
          <Del title={tr("Smazat řez")} onClick={() => del("cuts", i)} />
        </div>
      ))}
      {(opts.brokenOut ?? []).map((b, i) => (
        <div key={b.id} data-bo-row={i + 1} className="flex items-center gap-2 text-[12px]">
          <span className="w-16 shrink-0 font-semibold">{tr("Částečný {0}", i + 1)}</span>
          <span className="min-w-0 truncate text-ink-700/55">{viewLabel(b.view)}</span>
          <Num value={b.depth} onChange={(n) => upd("brokenOut", i, { depth: Math.max(0.1, n) })} title={tr("Hloubka částečného řezu od přední strany [mm]")} w="w-12" />
          <Tick checked={!!b.spline} onChange={(v) => upd("brokenOut", i, { spline: v })} title={tr("Hladká hranice (křivka od ruky)")}>
            {tr("křivka")}
          </Tick>
          <Del title={tr("Smazat částečný řez")} onClick={() => del("brokenOut", i)} />
        </div>
      ))}
      {(opts.breaks ?? []).map((b, i) => (
        <div key={b.id} data-break-row={i + 1} className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="w-16 shrink-0 font-semibold">{tr("Přerušení {0}", i + 1)}</span>
          <span className="text-ink-700/55">
            {viewLabel(b.view)} {b.axis}
          </span>
          <Num value={b.from} onChange={(n) => upd("breaks", i, { from: n })} title={tr("Začátek vynechané části [mm modelu]")} w="w-12" />
          <span>…</span>
          <Num value={b.to} onChange={(n) => upd("breaks", i, { to: n })} title={tr("Konec vynechané části [mm modelu]")} w="w-12" />
          <Tick checked={b.style === "wave"} onChange={(v) => upd("breaks", i, { style: v ? "wave" : "zigzag" })} title={tr("Vlnovka místo cikcaku")}>
            {tr("vlna")}
          </Tick>
          <Del title={tr("Smazat přerušení")} onClick={() => del("breaks", i)} />
        </div>
      ))}
      {!opts.aux?.length && !opts.cuts?.length && !opts.brokenOut?.length && !opts.breaks?.length && (
        <p className="text-[10.5px] leading-snug text-ink-700/50">{tr("Pomocný pohled ukáže šikmou plochu ve skutečném tvaru; zalomený a natočený řez vedou čáru řezu přes několik prvků; přerušení zkrátí dlouhý díl – kóty drží skutečnou délku.")}</p>
      )}
    </section>
  );
}

/** Sekce „Uložení, revize a zóny“: zobrazení úchylek, Tabulka uložení, zóny listu, trojúhelníky revizí a dotaz na uložení. */
export function FitsSection({ opts, set, meta, setMeta }: { opts: DrawingOptions; set: Params["set"]; meta: DrawingMeta; setMeta: (p: Partial<DrawingMeta>) => void }) {
  const [q, setQ] = useState({ size: "40", code: "H7/g6" });
  let info = "";
  try {
    // M26-04: jmenovitý rozměr i vzorcem (40-2, 2*12,5); chybný vzorec = hláška místo výsledku, zadání zůstane
    const size = evalNumText(q.size, getNumScope());
    info = size.ok ? describeFit(size.value, q.code) : size.error;
  } catch (e) {
    info = (e as Error).message;
  }
  const revs: RevisionItem[] = meta.revisions ?? [];
  return (
    <section data-fits-section className="space-y-2 border-b border-ink-700/10 px-4 py-3">
      <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-700/45">{tr("Uložení, revize a zóny")}</h3>
      <div>
        <span className="mb-0.5 block text-[11px] text-ink-700/55">{tr("Kóty s polem tolerance (H7, g6)")}</span>
        <div className="flex rounded-md bg-steel-100 p-0.5" data-fit-show>
          {(["code", "dev", "limits"] as FitShow[]).map((v) => (
            <button key={v} type="button" onClick={() => set("fitShow", v)} className={cn("flex-1 rounded px-1.5 py-1 text-[11.5px]", (opts.fitShow ?? "dev") === v ? "bg-white font-semibold shadow-sm" : "text-ink-700/60")}>
              {v === "code" ? tr("Značka") : v === "dev" ? tr("+ úchylky") : tr("+ mezní")}
            </button>
          ))}
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-steel-100">
        <input type="checkbox" data-fit-table className="h-3.5 w-3.5 accent-[#E03930]" checked={!!opts.fitTable} onChange={(e) => set("fitTable", e.target.checked)} />
        <span className="text-[12px]">{tr("Tabulka uložení na listu")}</span>
      </label>
      <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-steel-100">
        <input type="checkbox" data-zones className="h-3.5 w-3.5 accent-[#E03930]" checked={!!opts.zones} onChange={(e) => set("zones", e.target.checked)} />
        <span className="text-[12px]">{tr("Zóny listu (ISO 5457) a sloupec Zóna v revizích")}</span>
      </label>
      {revs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
          <span className="text-ink-700/55">{tr("Trojúhelníky revizí:")}</span>
          {revs.map((r, i) => (
            <Tick key={i} checked={r.marks !== false} onChange={(v) => setMeta({ revisions: revs.map((x, k) => (k === i ? { ...x, marks: v } : x)) })} title={tr("Kreslit trojúhelník revize {0} u změněných kót (revizi kótě přiřadíte v seznamu kót)", r.rev)}>
              {r.rev || "?"}
            </Tick>
          ))}
        </div>
      )}
      <div className="rounded-md bg-steel-100/60 p-2">
        <span className="mb-1 block text-[11px] text-ink-700/55">{tr("Dotaz na uložení")}</span>
        <div className="flex gap-1">
          <input data-fit-size aria-label={tr("Jmenovitý rozměr [mm]")} className={cn(inputCls, "w-16 font-mono")} value={q.size} {...formulaCommitProps(q.size, (size) => setQ({ ...q, size }))} onChange={(e) => setQ({ ...q, size: e.target.value })} />
          <input aria-label={tr("Uložení (H7/g6)")} className={cn(inputCls, "font-mono")} value={q.code} onChange={(e) => setQ({ ...q, code: e.target.value })} />
        </div>
        <p data-fit-info className="mt-1 text-[10.5px] leading-snug text-ink-700/70">{info}</p>
      </div>
    </section>
  );
}

/** poznámka s revizí (prázdná = bez trojúhelníku) */
function withRev(a: DrawingAnnotation, rev: string): DrawingAnnotation {
  if (rev) return { ...a, rev };
  const { rev: _r, ...rest } = a;
  void _r;
  return rest as DrawingAnnotation;
}

/** tolerance kóty / popisu díry: strukturované pole kóty, starší přípona, nebo tolerance popisu díry (C8, R13) */
function annTol(a: DrawingAnnotation): DimTol | null {
  if (a.type === "callout") return a.tol?.trim() ? parseDimTol(a.tol) : null;
  const t = dimTolOf(a);
  return t && t.src !== "text" ? t.tol : null;
}

/** kóta / popis díry s novou tolerancí (null = bez): strukturované pole, ručně psaná přípona tolerance zmizí */
export function withDimTol(a: DrawingAnnotation, tol: DimTol | null): DrawingAnnotation {
  if (a.type === "callout") return { ...a, tol: tol ? fmtDimTol(tol) : undefined };
  if (a.type !== "dim") return a;
  const p = splitSuffix(a);
  const { tolerance: _o, ...rest } = a;
  void _o;
  return { ...rest, suffix: p.head + p.tail || undefined, ...(tol ? { tolerance: tol } : {}) } as DrawingAnnotation;
}
/**
 * Pole tolerance a revize u kóty / popisu díry v seznamu kót: tlačítko výběru tolerance (uložení ISO 286 s přednostními poli
 * jedním klikem, souměrná ±, úchylky, mezní rozměry – C8, K1) a výběr revize. Tolerance se zapíše STRUKTUROVANĚ (pole kóty
 * `tolerance`), dřívější ručně psaná přípona z kóty zmizí (R13).
 */
export function AnnFitRev({ a, res, revisions, onChange }: { a: DrawingAnnotation; res: DrawingResult | null; revisions: RevisionItem[]; onChange: (next: DrawingAnnotation) => void }) {
  const [open, setOpen] = useState<null | { x: number; y: number }>(null);
  const dia = a.type === "callout" || (a.type === "dim" && (a.kind === "diameter" || /Ø/.test(a.prefix ?? "")));
  const size = !res ? 0 : a.type === "dim" && a.kind !== "angle" && a.prefix !== "M" && a.prefix !== "(" && a.text == null ? dimValue(res.views, a) : a.type === "callout" ? Number(/Ø(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "")?.[1]?.replace(",", ".") ?? 0) : 0;
  const cur = annTol(a);
  const label = cur ? fmtDimTol(cur) : "";
  const apply = (tol: DimTol | null, show?: FitShow | "", why?: string) => {
    let next: DrawingAnnotation = withDimTol(a, tol);
    if (show !== undefined) {
      const { tolShow: _t, ...rest } = next;
      void _t;
      next = (show ? { ...rest, tolShow: show } : rest) as DrawingAnnotation;
    }
    if (tol || !why) {
      const { tolWhy: _w, ...rest } = next;
      void _w;
      next = (tol && why?.trim() ? { ...rest, tolWhy: why.trim() } : rest) as DrawingAnnotation;
    }
    onChange(next);
    setOpen(null);
  };
  return (
    <>
      {size > 0 && (
        <button
          type="button"
          data-fit-open
          data-tol-current={label}
          title={tr("Tolerance kóty – uložení ISO 286, ±, úchylky, mezní rozměry")}
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setOpen(open ? null : { x: r.right + 6, y: r.top });
          }}
          className={cn("shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px]", label ? "border-brand/40 text-brand" : "border-ink-700/20 text-ink-700/70 hover:text-brand")}
        >
          {label || tr("Tol.")}
        </button>
      )}
      {revisions.length > 0 && (
        <select data-ann-rev aria-label={tr("Revize změny (trojúhelník)")} title={tr("Revize, ve které se údaj změnil – trojúhelník u kóty")} value={a.rev ?? ""} onChange={(e) => onChange(withRev(a, e.target.value))} className="w-9 shrink-0 rounded border border-ink-700/15 bg-white px-0 py-0.5 text-[10.5px]">
          <option value="">–</option>
          {revisions.map((r) => (
            <option key={r.rev} value={r.rev}>
              {r.rev}
            </option>
          ))}
        </select>
      )}
      {open && <FitPicker x={open.x} y={open.y} size={size} dia={dia} hole={a.type === "callout" || (a.type === "dim" && a.kind === "diameter")} value={cur} show={a.tolShow ?? ""} why={a.tolWhy ?? ""} onApply={apply} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * Výběr tolerance kóty (C8, K1): druh (uložení ISO 286 / ± / úchylky / mezní rozměry). Uložení: přednostní pole jedním
 * klikem (R10 – díry H7 H8 H11 …, hřídele f7 g6 h6 …), doporučená uložení dvojicí, nebo písmeno a stupeň IT; náhled úchylek.
 * Číselná tolerance na průměru v jakosti uložení ukáže nejbližší přednostní pole (R10) – jedním klikem ho použije.
 */
function FitPicker({ x, y, size, dia, hole: hole0, value, show: show0, why: why0, onApply, onClose }: { why: string; x: number; y: number; size: number; dia: boolean; hole: boolean; value: DimTol | null; show: FitShow | ""; onApply: (tol: DimTol | null, show?: FitShow | "", why?: string) => void; onClose: () => void }) {
  const fitV = value?.kind === "fit" ? value.code : "";
  const f = fitV ? parseFit(fitV) : null;
  const z0 = f?.hole ?? f?.shaft;
  const [kind, setKind] = useState<DimTol["kind"]>(value?.kind ?? "fit");
  const [hole, setHole] = useState(z0 ? z0.hole : hole0);
  const [letter, setLetter] = useState(z0?.letter ?? (hole0 ? "H" : "h"));
  const [grade, setGrade] = useState(z0?.grade ?? (hole0 ? 7 : 6));
  const [pair, setPair] = useState(f?.hole && f?.shaft ? fitV : "");
  const [show, setShow] = useState<FitShow | "">(show0);
  const [why, setWhy] = useState(why0);
  const n0 = (v: number | undefined) => (v === undefined ? "" : String(Math.round(v * 10000) / 10000).replace(".", ","));
  const [a1, setA1] = useState(value?.kind === "sym" ? n0(value.v) : value?.kind === "dev" ? n0(value.upper) : value?.kind === "limits" ? n0(value.max) : "");
  const [a2, setA2] = useState(value?.kind === "dev" ? n0(value.lower) : value?.kind === "limits" ? n0(value.min) : "");
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
  }, [x, y]);
  const code = pair || `${letter}${grade}`;
  // zadání číselné tolerance → strukturovaná hodnota (chyba = text pod poli, nic se nezapíše)
  let tol: DimTol | null = null;
  let err = "";
  try {
    const arg = kind === "fit" ? code : kind === "sym" ? `±${a1}` : kind === "dev" ? `úchylky ${/^[+\-−]/.test(a1) ? a1 : `+${a1}`} ${/^[+\-−]/.test(a2) || a2 === "0" ? a2 : `-${a2}`}` : `mezní ${a1} ${a2}`;
    tol = parseTolArg(arg, size).tol;
    // pole „max“ a „min“: prohozené meze se neopravují potichu – ohlásí se
    const n = (v: string) => Number(v.replace(",", ".").replace("−", "-"));
    if (kind === "limits" && n(a1) < n(a2)) throw new Error(tr("největší rozměr {0} je menší než nejmenší {1} – prohoďte meze", a1, a2));
  } catch (e) {
    tol = null;
    err = (e as Error).message;
  }
  let preview = "";
  if (kind === "fit") {
    try {
      preview = describeFit(size, code);
    } catch (e) {
      preview = (e as Error).message;
    }
  }
  const dev = kind === "fit" ? fitSuffix(size, code, show || "dev") : "";
  // R10: číselná tolerance na průměru v jakosti uložení → nejbližší přednostní pole
  const near = dia && tol && tol.kind !== "fit" ? (() => {
    const d = dimTolDeviations(tol, size);
    return d && d.upper - d.lower <= 0.2 ? nearestPreferredFit(size, d, hole0 ? "hole" : "shaft") : null;
  })() : null;
  const letters = hole ? HOLE_LETTERS : SHAFT_LETTERS;
  const preferred = hole ? PREFERRED_HOLE : PREFERRED_SHAFT;
  const sel = "rounded border border-ink-700/15 bg-white px-1 py-0.5 text-[12px]";
  const num = cn(sel, "w-20 font-mono");
  const KINDS: { k: DimTol["kind"]; l: string }[] = [
    { k: "fit", l: tr("Uložení") },
    { k: "sym", l: "±" },
    { k: "dev", l: tr("Úchylky") },
    { k: "limits", l: tr("Mezní") },
  ];
  return (
    <div ref={ref} data-fit-picker className="cad-okno-telo cad-male fixed z-50 w-80 max-w-[calc(100vw-16px)] rounded-lg border border-ink-700/15 bg-white p-3 text-[12px] shadow-2xl" style={{ left: pos.x, top: pos.y }} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <p className="mb-2 font-semibold">{tr("Tolerance kóty – {0}{1}", dia ? "Ø" : "", fmt(size))}</p>
      <div className="mb-2 flex rounded-md bg-steel-100 p-0.5" role="tablist">
        {KINDS.map((x) => (
          <button key={x.k} type="button" data-tol-kind={x.k} onClick={() => setKind(x.k)} className={cn("flex-1 rounded px-1.5 py-1.5 text-[12px]", kind === x.k ? "bg-white font-semibold shadow-sm" : "text-ink-700/60")}>
            {x.l}
          </button>
        ))}
      </div>
      {kind === "fit" ? (
        <>
          <div className="mb-2 flex rounded-md bg-steel-100 p-0.5">
            {[true, false].map((h) => (
              <button
                key={String(h)}
                type="button"
                onClick={() => {
                  setHole(h);
                  setPair("");
                  setLetter(h ? letter.toUpperCase() : letter.toLowerCase());
                }}
                className={cn("flex-1 rounded px-1.5 py-1 text-[11.5px]", hole === h && !pair ? "bg-white font-semibold shadow-sm" : "text-ink-700/60")}
              >
                {h ? tr("Díra (velká)") : tr("Hřídel (malá)")}
              </button>
            ))}
          </div>
          <p className="mb-1 text-[10.5px] text-ink-700/55">{tr("Přednostní uložení – kliknutím použít")}</p>
          <div className="mb-2 flex flex-wrap gap-1">
            {preferred.map((p) => (
              <button key={p} type="button" data-fit-pref={p} onClick={() => onApply({ kind: "fit", code: p }, show, why)} className={cn("min-w-[2.6rem] rounded-md border px-2 py-1.5 font-mono text-[12.5px] font-semibold", code === p ? "border-brand bg-brand/10 text-brand" : "border-brand/30 text-brand hover:bg-brand/10")}>
                {p}
              </button>
            ))}
          </div>
          <div className="mb-2 flex items-center gap-2">
            <select data-fit-letter aria-label={tr("Základní úchylka")} className={sel} value={letter} onChange={(e) => (setLetter(e.target.value), setPair(""))}>
              {letters.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <select data-fit-grade aria-label={tr("Stupeň přesnosti IT")} className={sel} value={grade} onChange={(e) => (setGrade(Number(e.target.value)), setPair(""))}>
              {Array.from({ length: 18 }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  {`IT${g}`}
                </option>
              ))}
            </select>
            <span className="font-mono text-[12px] font-semibold text-brand">{code}</span>
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {PREFERRED_FITS.slice(0, 12).map((p) => (
              <button key={p} type="button" onClick={() => setPair(p)} className={cn("rounded border px-1 py-0.5 font-mono text-[10.5px]", pair === p ? "border-brand bg-brand/10 text-brand" : "border-ink-700/15 hover:bg-steel-100")}>
                {p}
              </button>
            ))}
          </div>
          <p data-fit-preview className="mb-2 min-h-[2.4em] text-[11px] leading-snug text-ink-700/70">
            {preview}
            {dev ? ` · ${tr("na výkrese")} ${code} ${dev}` : ""}
          </p>
          <label className="mb-2 flex items-center gap-2 text-[11.5px]">
            <span className="text-ink-700/55">{tr("Zobrazení")}</span>
            <select aria-label={tr("Zobrazení úchylek u kóty")} className={sel} value={show} onChange={(e) => setShow(e.target.value as FitShow | "")}>
              <option value="">{tr("podle listu")}</option>
              <option value="code">{tr("jen značka")}</option>
              <option value="dev">{tr("úchylky")}</option>
              <option value="limits">{tr("mezní rozměry")}</option>
            </select>
          </label>
        </>
      ) : (
        <div className="mb-2 flex items-center gap-2">
          <label className="flex items-center gap-1">
            <span className="text-ink-700/55">{kind === "sym" ? "±" : kind === "dev" ? tr("horní") : tr("max")}</span>
            <input data-tol-a1 inputMode="decimal" aria-label={kind === "sym" ? tr("Souměrná úchylka ±") : kind === "dev" ? tr("Horní úchylka") : tr("Největší rozměr")} className={num} value={a1} {...formulaCommitProps(a1, setA1)} onChange={(e) => setA1(e.target.value)} />
          </label>
          {kind !== "sym" && (
            <label className="flex items-center gap-1">
              <span className="text-ink-700/55">{kind === "dev" ? tr("dolní") : tr("min")}</span>
              <input data-tol-a2 inputMode="decimal" aria-label={kind === "dev" ? tr("Dolní úchylka") : tr("Nejmenší rozměr")} className={num} value={a2} {...formulaCommitProps(a2, setA2)} onChange={(e) => setA2(e.target.value)} />
            </label>
          )}
        </div>
      )}
      {kind !== "fit" && (a1 || a2) && err && <p data-tol-error className="mb-2 text-[11px] text-brand-600">{err}</p>}
      {near && (
        <button type="button" data-fit-near={near.code} onClick={() => onApply({ kind: "fit", code: near.code }, show, why)} className="mb-2 w-full rounded-md border border-amber-400 bg-amber-50 px-2 py-1.5 text-left text-[11.5px] text-amber-900">
          {tr("Lícovaný průměr: použijte přednostní uložení {0} (nejbližší) – kliknutím", near.code)}
        </button>
      )}
      {(near || why || (value && value.kind !== "fit")) && (
        // N22-06: číselná tolerance je tu správně (průstřih, vedení…) – důvod ji doloží a kontrola ji přestane hlásit
        <label className="mb-2 block text-[11.5px]">
          <span className="text-ink-700/70">{tr("Proč platí číselná tolerance (průstřih, vedení, nakupovaný díl)")}</span>
          <input data-tol-why value={why} onChange={(e) => setWhy(e.target.value)} placeholder={tr("nechte prázdné, když důvod není")} className="mt-0.5 w-full rounded border border-ink-700/15 px-2 py-1.5" />
        </label>
      )}
      <div className="flex justify-end gap-1.5">
        {value && (
          <button type="button" data-tol-remove onClick={() => onApply(null, "")} className="rounded-md border border-ink-700/15 px-2 py-1.5 text-[12px] hover:bg-steel-100">
            {tr("Volný rozměr")}
          </button>
        )}
        <button type="button" onClick={onClose} className="rounded-md border border-ink-700/15 px-2 py-1.5 text-[12px] hover:bg-steel-100">
          {tr("Zrušit")}
        </button>
        <button type="button" data-fit-apply disabled={!tol} onClick={() => tol && onApply(tol, kind === "fit" ? show : undefined, why)} className="rounded-md bg-brand px-3 py-1.5 text-[12px] font-medium text-white hover:bg-brand-600 disabled:opacity-40">
          {tr("Použít")}
        </button>
      </div>
    </div>
  );
}
