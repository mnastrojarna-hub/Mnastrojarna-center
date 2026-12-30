"use client";
/**
 * TR28-01 – body trubky přímo ve 3D okně: očíslované body, šipky X Y Z u vybraného a klikání nových bodů v rovině. Myší i
 * prstem; tažením se při klikání otáčí model jako jindy (ukazatel se předá 3D oknu).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { fmt } from "@/cad/agent-asm";
import { tr } from "@/cad/i18n";
import type { BuildResult, CadDoc, Vec3 } from "@/cad/types";
import { dragStep } from "@/cad/w27tvary/handles";
import { bestPlane, planeMap, snapIn, tubeMesh, type PlaneName } from "@/cad/w28trubky/click";
import { parsePath, pathText, tubePath, type PathPoint } from "@/cad/w28trubky/path";
import { sketchIn, textOf, tubeSpec, type TubeF, type TubeSpec } from "@/cad/w28trubky/spec";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import type { ViewportHandle } from "../viewport";
import { DragHandles, type DragHandle } from "../w27tvary/drag-handles";
import { ghostOf, setGhosts } from "../w27tvary/store";
import { setTubeUi, useTubeUi } from "./store";

type P2 = { x: number; y: number };
const NAMES = ["X", "Y", "Z"] as const;
const COLORS = ["#d32f2f", "#2e7d32", "#1565c0"];
export const specOf = (f: TubeF, doc: CadDoc, data = f.data ?? {}): { spec?: TubeSpec; err?: string } => {
  try {
    return { spec: tubeSpec(data, sketchIn(doc)) };
  } catch (e) {
    noteBug(e, "tube.spec");
    return { err: (e as Error).message };
  }
};

export function TubePoints({ f, doc, result, vp, box, update }: { f: TubeF; doc: CadDoc; result: BuildResult | null; vp: () => ViewportHandle | null; box: () => HTMLElement | null; update: (data: Record<string, unknown>) => void }) {
  const ui = useTubeUi(f.id);
  const got = useMemo(() => specOf(f, doc), [f, doc]);
  const fromSketch = !!f.data?.pathId;
  // dráha, která zatím nejde ohnout, má body taky – jinak by posun jednoho bodu ostatní zahodil
  const typed = useMemo((): PathPoint[] => {
    try {
      return got.spec || fromSketch ? [] : parsePath(textOf(f.data?.path));
    } catch (e) {
      noteBug(e, "tube.typed");
      return [];
    }
  }, [got.spec, fromSketch, f.data?.path]);
  const pts = ui.draft ?? got.spec?.pts ?? typed;
  const size = got.spec ? Math.max(got.spec.sec.w, got.spec.sec.h) : 30;
  const [spots, setSpots] = useState<(P2 | null)[]>([]);
  const [hover, setHover] = useState<{ p: Vec3; at: P2; from: P2 | null; snap: boolean } | null>(null);
  const live = useRef({ pts, hover });
  live.current = { pts, hover };

  useEffect(() => () => (setGhosts("tube", null), setTubeUi(f.id, { draw: false, draft: null, sel: null, err: "" })), [f.id]);
  // poloha bodů na obrazovce podle kamery
  useEffect(() => {
    let raf = 0;
    let last = "";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = vp();
      const r = box()?.getBoundingClientRect();
      if (!v?.screenOfPoint || !r) return;
      const next = live.current.pts.map((q) => ((s) => s && { x: Math.round((s.x - r.left) * 2) / 2, y: Math.round((s.y - r.top) * 2) / 2 })(v.screenOfPoint!(q.p)));
      const key = JSON.stringify(next);
      if (key !== last) (last = key), setSpots(next);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [vp, box]);

  const put = (next: PathPoint[], sel: number | null) => {
    const data = { ...f.data, path: pathText(next), pathId: undefined };
    const t = next.length < 2 ? { err: "" } : specOf(f, doc, data);
    if (t.spec) {
      setTubeUi(f.id, { draft: null, err: "", sel });
      update(data);
    } else setTubeUi(f.id, { draft: next, err: t.err ?? "", sel });
  };
  const preview = (next: PathPoint[] | null) => {
    if (!next || !got.spec) return setGhosts("tube", null);
    try {
      const path = tubePath(next, got.spec.radius, Math.min(got.spec.sec.w, got.spec.sec.h));
      setGhosts("tube", [ghostOf("tube", tubeMesh(path, got.spec.sec, got.spec.roll), "#E03930", 0.4)]);
    } catch (e) {
      noteBug(e, "tube.preview"); // dráha v této poloze bodu nejde ohnout – náhled zmizí
      setGhosts("tube", null);
    }
  };

  const plane: PlaneName = ui.plane ?? "XZ";
  const pick = ui.draw && !ui.plane;
  useEffect(() => {
    // rovina, na kterou se právě díváte
    const v = vp();
    if (pick && v?.screenOfPoint) setTubeUi(f.id, { plane: bestPlane(v.screenOfPoint, live.current.pts[live.current.pts.length - 1]?.p ?? [0, 0, 0], 100) });
  }, [pick, vp, f.id]);
  /** kam klik padne: vrchol modelu do 14 px, jinak mřížka roviny procházející posledním bodem */
  const aim = (cx: number, cy: number): { p: Vec3; snap: boolean; flat?: boolean } | null => {
    const v = vp();
    if (!v?.screenOfPoint) return null;
    const last = live.current.pts[live.current.pts.length - 1]?.p ?? ([0, 0, 0] as Vec3);
    let best: { d: number; p: Vec3 } | null = null;
    const own = live.current.pts;
    const V = result?.vertices;
    for (let i = 0; V && i + 2 < V.length && i < 60000; i += 3) {
      const p: Vec3 = [V[i], V[i + 1], V[i + 2]];
      // vrcholy vlastní trubky nechytat
      if (own.some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) < size)) continue;
      const s = v.screenOfPoint(p);
      const d = s ? Math.hypot(s.x - cx, s.y - cy) : 99;
      if (d < 14 && (!best || d < best.d)) best = { d, p: p.map((x) => Math.round(x * 1e4) / 1e4) as Vec3 };
    }
    if (best) return { p: best.p, snap: true };
    const m = planeMap(v.screenOfPoint, plane, last, Math.max(100, size * 10));
    if (!m) return null;
    return { p: snapIn(m.at(cx, cy), plane, dragStep(m.ppm)), snap: false, flat: m.flat };
  };
  const down = useRef<{ x: number; y: number; id: number; e: PointerEvent } | null>(null);
  /** předá ukazatel 3D oknu – to si ho převezme a otáčí / přibližuje jako jindy */
  const hand = (e: PointerEvent) => box()?.querySelector("canvas")?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, button: e.button, buttons: e.buttons, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, width: e.width, height: e.height }));
  const show = (cx: number, cy: number) => {
    const r = box()?.getBoundingClientRect();
    const a = aim(cx, cy);
    const s = a && vp()?.screenOfPoint?.(a.p);
    if (!a || !s || !r) return setHover(null);
    const l = live.current.pts[live.current.pts.length - 1];
    const q = l && vp()?.screenOfPoint?.(l.p);
    setHover({ p: a.p, snap: a.snap, at: { x: s.x - r.left, y: s.y - r.top }, from: q ? { x: q.x - r.left, y: q.y - r.top } : null });
  };

  const setCoord = (k: number, v: number): PathPoint[] => pts.map((q, i) => (i === ui.sel ? { ...q, p: q.p.map((x, j) => (j === k ? v : x)) as Vec3 } : q));
  const sel = ui.sel !== null && ui.sel < pts.length ? pts[ui.sel] : null;
  const bound = !!doc.bindings?.[`${f.id}:data.path`];
  const handles: DragHandle[] = sel && !ui.draw && !fromSketch ? NAMES.map((n, k) => ({ id: n, label: n, at: sel.p, dir: [0, 1, 2].map((j) => (j === k ? 1 : 0)) as Vec3, value: sel.p[k], min: -1e6, max: 1e6, prefix: `${n} `, color: COLORS[k], locked: bound })) : [];
  const last = pts[pts.length - 1]?.p;
  const lenTo = hover && last ? Math.hypot(...hover.p.map((x, i) => x - last[i])) : 0;

  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" data-tube-points={pts.length}>
        {ui.draw && (
          <div
            data-tube-draw
            className="pointer-events-auto absolute inset-0 cursor-crosshair touch-none"
            onWheel={(e) => box()?.querySelector("canvas")?.dispatchEvent(new WheelEvent("wheel", e.nativeEvent))}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              const n = e.nativeEvent;
              if (down.current || n.button !== 0) {
                // druhý prst nebo jiné tlačítko = ovládání pohledu
                if (down.current) hand(down.current.e);
                down.current = null;
                return hand(n);
              }
              down.current = { x: n.clientX, y: n.clientY, id: n.pointerId, e: n };
              show(n.clientX, n.clientY);
            }}
            onPointerMove={(e) => {
              const d = down.current;
              if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
                down.current = null;
                setHover(null);
                hand(d.e);
              } else if (!d && e.buttons === 0) show(e.clientX, e.clientY);
            }}
            onPointerLeave={() => setHover(null)}
            onPointerCancel={() => (down.current = null)}
            onPointerUp={(e) => {
              const d = down.current;
              down.current = null;
              if (!d || d.id !== e.pointerId) return;
              const a = aim(d.x, d.y);
              if (!a) return setTubeUi(f.id, { err: tr("Poslední bod trubky není vidět – oddalte nebo posuňte pohled.") });
              if (a.flat) return setTubeUi(f.id, { err: tr("Na rovinu {0} se díváte z boku – otočte model, nebo zvolte jinou rovinu.", plane) });
              const l = live.current.pts[live.current.pts.length - 1]?.p;
              if (l && Math.hypot(...a.p.map((x, i) => x - l[i])) < 1e-6) return;
              put([...live.current.pts, { p: a.p }], null);
              setHover(null);
            }}
          />
        )}
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          {(ui.draw || ui.draft) && spots.map((s, i) => (i && s && spots[i - 1] ? <line key={i} x1={spots[i - 1]!.x} y1={spots[i - 1]!.y} x2={s.x} y2={s.y} stroke="#E03930" strokeWidth="2" strokeDasharray="6 4" /> : null))}
          {ui.draw && hover && (
            <>
              {hover.from && <line x1={hover.from.x} y1={hover.from.y} x2={hover.at.x} y2={hover.at.y} stroke="#1565c0" strokeWidth="2.5" />}
              <circle cx={hover.at.x} cy={hover.at.y} r={hover.snap ? 9 : 5} fill={hover.snap ? "none" : "#1565c0"} stroke="#1565c0" strokeWidth="2.5" />
            </>
          )}
        </svg>
        {ui.draw && hover && (
          <span data-tube-hover={hover.p.join(" ")} className="absolute whitespace-nowrap rounded bg-[#26303b] px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white" style={{ left: hover.at.x + 14, top: hover.at.y - 30 }}>
            {fmt(lenTo)} mm · {hover.p.map((x) => fmt(x)).join("; ")}
          </span>
        )}
        {!fromSketch && spots.map((s, i) => s && i < pts.length && (
          <button
            key={i}
            type="button"
            data-tube-point={i}
            aria-pressed={ui.sel === i}
            aria-label={tr("Bod {0}", i + 1)}
            title={tr("Bod {0}: klepněte a táhněte šipky", i + 1)}
            onClick={() => setTubeUi(f.id, { sel: ui.sel === i ? null : i })}
            style={{ left: s.x, top: s.y }}
            className={cn("absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center sm:h-8 sm:w-8", ui.draw ? "pointer-events-none" : "pointer-events-auto")}
          >
            <span className={cn("grid h-5 w-5 place-items-center rounded-full border-2 text-[11px] font-bold shadow", ui.sel === i ? "border-white bg-brand text-white" : "border-brand bg-white text-[#26303b]")}>{i + 1}</span>
          </button>
        ))}
        {ui.draw && <DrawBar id={f.id} n={pts.length} plane={plane} err={ui.err} onUndo={() => (pts.length ? put(pts.slice(0, -1), null) : undefined)} onClear={() => setTubeUi(f.id, { draft: [], err: "" })} onEnd={() => {
          // rozdělaná dráha, která nejde ohnout, zůstane: okno ukáže proč a body jdou opravit
          if (ui.draft && ui.draft.length > 1) update({ ...f.data, path: pathText(ui.draft), pathId: undefined });
          setTubeUi(f.id, { draw: false, draft: null, err: "" });
        }} />}
      </div>
      {handles.length > 0 && (
        <DragHandles
          key={`${f.id}.${ui.sel}`}
          handles={handles}
          vp={vp}
          box={box}
          onDrag={(id, v) => preview(v === null ? null : setCoord(NAMES.indexOf(id as "X"), v))}
          onDone={(id, v) => put(setCoord(NAMES.indexOf(id as "X"), v), ui.sel)}
        />
      )}
    </>
  );
}

const PLAIN = "border-[#cfd6de] bg-white text-[#26303b]";
function DrawBar({ id, n, plane, err, onUndo, onClear, onEnd }: { id: string; n: number; plane: PlaneName; err: string; onUndo: () => void; onClear: () => void; onEnd: () => void }) {
  const b = "min-h-10 rounded border px-2.5 text-[12.5px] font-medium disabled:opacity-40 sm:min-h-8";
  return (
    <div data-tube-bar className="pointer-events-auto absolute left-1/2 top-14 w-max max-sm:top-[86px] max-w-[calc(100%-12px)] -translate-x-1/2 rounded-lg border border-[#cfd6de] bg-white/95 p-2 shadow-lg max-sm:p-1">
      <p className={cn("mb-1.5 text-[12.5px] text-[#26303b]", n > 0 && "max-sm:hidden")}>{n ? tr("Klikněte, kudy trubka povede dál. Tažením se model otáčí.") : tr("Klikněte, kde trubka začíná.")}</p>
      <div className="flex items-center gap-1.5 max-sm:gap-1">
        <span className="text-[12px] max-sm:hidden text-[#5b6776]">{tr("Rovina")}</span>
        {(["XY", "XZ", "YZ"] as PlaneName[]).map((p) => (
          <button key={p} type="button" data-tube-plane={p} aria-pressed={p === plane} onClick={() => setTubeUi(id, { plane: p, err: "" })} className={cn(b, p === plane ? "border-brand bg-brand/10 text-brand-600"  : PLAIN)}>{p}</button>
        ))}
        <button type="button" data-tube-undo disabled={!n} onClick={onUndo} aria-label={tr("Smazat poslední")} title={tr("Smazat poslední")} className={cn(b, PLAIN)}>
          <CadIcon name="undo" className="h-5 w-5 sm:hidden" />
          <span className="max-sm:hidden">{tr("Smazat poslední")}</span>
        </button>
        <button type="button" data-tube-clear disabled={!n} onClick={onClear} aria-label={tr("Od začátku")} title={tr("Od začátku")} className={cn(b, PLAIN)}>
          <CadIcon name="trash" className="h-5 w-5 sm:hidden" />
          <span className="max-sm:hidden">{tr("Od začátku")}</span>
        </button>
        <button type="button" data-tube-end onClick={onEnd} className={cn(b, "border-brand bg-brand text-white")}>{tr("Hotovo")}</button>
      </div>
      {err && <p role="alert" data-tube-err className="mt-1.5 max-w-[420px] rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
    </div>
  );
}

/** zapne klikání bodů: rovina podle pohledu, na telefonu se okno prvku sbalí, ať je vidět model */
export function startDraw(id: string) {
  setTubeUi(id, { draw: true, sel: null, err: "", plane: null });
  if (window.innerWidth < 640) document.querySelector<HTMLElement>('[data-form-peek][aria-pressed="false"]')?.click();
}
