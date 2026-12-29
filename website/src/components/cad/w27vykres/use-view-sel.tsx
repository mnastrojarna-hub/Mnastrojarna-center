"use client";
/** Výběr pohledu na listu klikem a jeho přesun tažením (vlna 27). Kóty a značky mají přednost – ty vybírá drawing-select.tsx. */
import { useEffect, useRef, useState } from "react";
import type { DrawingOptions, DrawingResult } from "@/cad/drawing";
import type { Vec2 } from "@/cad/types";
import { cutShiftInside, withCutShift, withViewOpt } from "@/cad/w27vykres/view-cmd";

type R = { x: number; y: number; w: number; h: number };
export function rectOf(res: DrawingResult, k: string): R | null {
  if (k === "iso") return res.isoRect ?? null;
  if (k.startsWith("detail:")) return res.details?.find((d) => d.id === k.slice(7)) ?? null;
  const s = res.extraViews?.find((x) => x.key === k && x.form === "revolved");
  if (s) return s;
  const v = res.views.find((x) => x.key === k);
  return v ? { x: v.px, y: v.py, w: v.w * v.s, h: v.h * v.s } : null;
}
const inside = (r: R, q: Vec2, m = 0) => q[0] >= r.x - m && q[0] <= r.x + r.w + m && q[1] >= r.y - m && q[1] <= r.y + r.h + m;
/** pohled pod bodem listu: detail, průřez sklopený do pohledu, ISO, pak nejmenší pohled */
export function viewKeyAt(res: DrawingResult, q: Vec2): string | null {
  const d = res.details?.find((x) => inside(x, q));
  if (d) return `detail:${d.id}`;
  const s = res.extraViews?.find((x) => x.form === "revolved" && inside(x, q));
  if (s) return s.key;
  if (res.isoRect && inside(res.isoRect, q)) return "iso";
  const l = res.views.filter((v) => !v.key.startsWith("m") && inside(rectOf(res, v.key)!, q)).sort((a, b) => a.w * a.h * a.s ** 2 - b.w * b.h * b.s ** 2);
  return l[0]?.key ?? null;
}

type Down = { q: Vec2; x: number; y: number; hit: boolean; key: string | null; moved: boolean; at: Vec2 };
export function useViewSel(o: {
  res: DrawingResult | null;
  opts: DrawingOptions;
  patch: (p: Partial<DrawingOptions>) => void;
  enabled: boolean;
  zoom: number;
  /** poznámka / kóta pod bodem listu */
  hitAt: (q: Vec2) => string | null;
  /** klepnutí prstem na poznámku (myš ji vybírá v drawing-select) */
  onTapAnn: (id: string) => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<Vec2 | null>(null);
  const d = useRef<Down | null>(null);
  const { res } = o;
  // pohled z listu zmizel (jiný list, vypnutí) – okno se zavře; nový pohled (řez jedním klikem) se teprve počítá
  const seen = useRef<string | null>(null);
  useEffect(() => {
    seen.current = null;
  }, [sel]);
  useEffect(() => {
    if (!sel || !res) return;
    if (rectOf(res, sel)) seen.current = sel;
    else if (seen.current === sel) {
      seen.current = null;
      setSel(null);
    }
  }, [res, sel]);
  useEffect(() => {
    if (!o.enabled) setSel(null);
  }, [o.enabled]);

  const end = () => {
    d.current = null;
    setDrag(null);
  };
  /** true = tažení vybraného pohledu (list se neposouvá, okno výběru se nekreslí) */
  const down = (e: React.PointerEvent, q: Vec2 | null): boolean => {
    if (!o.enabled || !res || !q || (e.button !== 0 && e.pointerType !== "touch")) return false;
    const hit = !!o.hitAt(q);
    const r = sel ? rectOf(res, sel) : null;
    const plain = !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey);
    const key = plain && !hit && sel && r && inside(r, q) ? sel : null;
    d.current = { q, x: e.clientX, y: e.clientY, hit, key, moved: false, at: q };
    if (key) (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    return !!key;
  };
  const move = (e: React.PointerEvent, q: Vec2 | null): boolean => {
    const c = d.current;
    if (!c || !q) return false;
    if (!c.moved && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 5) c.moved = true;
    c.at = q;
    if (c.key && c.moved) setDrag([q[0] - c.q[0], q[1] - c.q[1]]);
    return !!c.key;
  };
  /** true = obslouženo (posunutý pohled nebo klik do už vybraného) */
  const up = (e: React.PointerEvent): boolean => {
    const c = d.current;
    end();
    if (!c || !res) return false;
    if (c.key) {
      if (c.moved) {
        const by: Vec2 = [Math.round((c.at[0] - c.q[0]) * 2) / 2, Math.round((c.at[1] - c.q[1]) * 2) / 2];
        if (c.key.startsWith("detail:")) {
          const id = c.key.slice(7);
          const at = res.details?.find((x) => x.id === id);
          if (at) o.patch({ details: o.opts.details?.map((x) => (x.id === id ? { ...x, at: [at.x + by[0], at.y + by[1]] as Vec2 } : x)) });
        } else if (res.extraViews?.some((x) => x.key === c.key && x.form === "revolved")) {
          // sklopený průřez se tažením posune po pohledu (čára řezu v modelu)
          const v = res.views.find((x) => x.key === res.extraViews!.find((y) => y.key === c.key)!.parent);
          const cut = o.opts.cuts?.find((x) => x.label === c.key!.slice(4));
          if (v && cut) o.patch(withCutShift(o.opts, cut.label, cutShiftInside(cut.pts, v, [by[0] / v.s, by[1] / v.s])));
        } else {
          const m = o.opts.viewOpts?.[c.key]?.move ?? [0, 0];
          o.patch(withViewOpt(o.opts, c.key, { move: [m[0] + by[0], m[1] + by[1]] }));
        }
      }
      return true;
    }
    if (c.moved || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return false;
    if (c.hit) {
      setSel(null);
      const id = e.pointerType === "touch" ? o.hitAt(c.q) : null;
      if (id) o.onTapAnn(id);
    } else setSel(viewKeyAt(res, c.q));
    return false;
  };
  const r = res && sel ? rectOf(res, sel) : null;
  const w = 1 / o.zoom;
  const overlay = r ? (
    <g data-view-sel={sel!}>
      <rect x={r.x - 2} y={r.y - 2} width={r.w + 4} height={r.h + 4} fill="rgba(37,99,235,.05)" stroke="#2563eb" strokeWidth={1.4 * w} strokeDasharray={`${6 * w} ${4 * w}`} />
      {drag && <rect x={r.x + drag[0]} y={r.y + drag[1]} width={r.w} height={r.h} fill="rgba(224,57,48,.08)" stroke="#E03930" strokeWidth={1.6 * w} />}
    </g>
  ) : null;
  return { sel, setSel, down, move, up, cancel: end, overlay, dragging: !!drag };
}
