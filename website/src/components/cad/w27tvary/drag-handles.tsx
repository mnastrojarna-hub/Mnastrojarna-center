"use client";
/**
 * TV27: táhla v modelu. Kolečko se šipkou leží nad 3D oknem v místě, které mění, a táhne se ve směru rozměru; u kolečka je
 * vidět číslo a klepnutím na něj se napíše přesně (čárka, tečka i vzorec). Během tahu běží průhledný náhled, model se přepočítá
 * po puštění. Ovládá se myší, prstem i klávesnicí (šipky nahoru / dolů).
 */
import { useEffect, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { Vec3 } from "@/cad/types";
import { dragStep } from "@/cad/w27tvary/handles";
import { cn } from "@/lib/cn";
import { NumField } from "../w25gui18/num-field";
import type { ViewportHandle } from "../viewport";

export type DragHandle = {
  id: string;
  label: string;
  at: Vec3;
  dir: Vec3;
  value: number;
  gain?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  prefix?: string;
  unit?: string;
  color?: string;
  /** rozměr řídí proměnná – táhlo jen ukazuje číslo */
  locked?: boolean;
  /** popisek kolmo vedle šipky (nad řadu kusů pole) – ve směru tažení by zakryl číslo sousedního kusu */
  aside?: boolean;
};
type Spot = { x: number; y: number; ux: number; uy: number; ppm: number };

const fmt = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");

export function DragHandles({ handles, vp, box, onDrag, onDone }: { handles: DragHandle[]; vp: () => ViewportHandle | null; box: () => HTMLElement | null; onDrag: (id: string, v: number | null) => void; onDone: (id: string, v: number) => void }) {
  const [spots, setSpots] = useState<Record<string, Spot | null>>({});
  const [drag, setDrag] = useState<{ id: string; v: number } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const live = useRef({ handles, spots, drag });
  live.current = { handles, spots, drag };
  const typed = useRef<number | null>(null);

  // poloha na obrazovce podle kamery – jen když se změní (otáčení, přiblížení, nový rozměr)
  useEffect(() => {
    let raf = 0;
    let last = "";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = vp();
      const r = box()?.getBoundingClientRect();
      if (!v?.screenOfPoint || !r) return;
      const next: Record<string, Spot | null> = {};
      for (const x of live.current.handles) {
        const d = live.current.drag;
        const k = d?.id === x.id ? (d.v - x.value) / (x.gain ?? 1) : 0;
        const p: Vec3 = [x.at[0] + x.dir[0] * k, x.at[1] + x.dir[1] * k, x.at[2] + x.dir[2] * k];
        const a = v.screenOfPoint(p);
        const L = 1;
        const b = a && v.screenOfPoint([p[0] + x.dir[0] * L, p[1] + x.dir[1] * L, p[2] + x.dir[2] * L]);
        if (!a || !b) {
          next[x.id] = null;
          continue;
        }
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const ppm = Math.hypot(dx, dy) / L;
        next[x.id] = { x: Math.round((a.x - r.left) * 10) / 10, y: Math.round((a.y - r.top) * 10) / 10, ux: ppm > 1e-9 ? dx / (ppm * L) : 0, uy: ppm > 1e-9 ? dy / (ppm * L) : -1, ppm };
      }
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      setSpots(next);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [vp, box]);

  const limit = (x: DragHandle, v: number) => {
    const r = x.integer ? Math.round(v) : Math.round(v * 1e4) / 1e4;
    return Math.min(x.max ?? Infinity, Math.max(x.min ?? 0.01, r));
  };
  const start = (e: React.PointerEvent, x: DragHandle) => {
    if (x.locked || e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    const s = live.current.spots[x.id];
    if (!s) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const from = { x: e.clientX, y: e.clientY };
    let v = x.value;
    let moved = false;
    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 4) return;
      moved = true;
      const px = (m.clientX - from.x) * s.ux + (m.clientY - from.y) * s.uy;
      const gain = x.gain ?? 1;
      const raw = x.value + (px / Math.max(s.ppm, 1e-6)) * gain;
      const st = x.integer ? 1 : dragStep(s.ppm / Math.abs(gain), m.shiftKey);
      v = limit(x, Math.round(raw / st) * st);
      setDrag({ id: x.id, v });
      onDrag(x.id, v);
    };
    const end = (m: PointerEvent) => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      setDrag(null);
      onDrag(x.id, null);
      if (m.type === "pointercancel") return;
      if (!moved) return setEdit(x.id);
      if (Math.abs(v - x.value) > 1e-9) onDone(x.id, v);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };
  const finish = (x: DragHandle) => {
    const v = typed.current;
    typed.current = null;
    setEdit(null);
    if (v !== null && Math.abs(limit(x, v) - x.value) > 1e-9) onDone(x.id, limit(x, v));
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" data-tvary-handles={handles.length}>
      {handles.map((x) => {
        const s = spots[x.id];
        if (!s) return null;
        const flat = s.ppm < 0.02 || (s.ux === 0 && s.uy === 0); // míří přímo k oku – táhnout nejde, číslo ano
        const ang = (Math.atan2(s.uy, s.ux) * 180) / Math.PI;
        const val = drag?.id === x.id ? drag.v : x.value;
        const [ox, oy] = [s.x + s.ux * 18, s.y + s.uy * 18];
        // kolmo ke směru tažení, vždy nahoru
        const [nx, ny] = s.ux >= 0 ? [s.uy, -s.ux] : [-s.uy, s.ux];
        return (
          <div key={x.id}>
            <button
              type="button"
              data-handle={x.id}
              data-value={val}
              disabled={x.locked}
              title={x.locked ? tr("{0} řídí proměnná – změňte ji ve formuláři.", x.label) : tr("{0}: táhněte, nebo klepněte a napište číslo", x.label)}
              aria-label={`${x.label} ${fmt(val)}`}
              onPointerDown={(e) => (flat ? (e.preventDefault(), !x.locked && setEdit(x.id)) : start(e, x))}
              onKeyDown={(e) => {
                if (e.key === "Enter") return setEdit(x.id);
                const d = e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                onDone(x.id, limit(x, x.value + d * (x.integer ? 1 : e.shiftKey ? 0.1 : 1)));
              }}
              className={cn("pointer-events-auto absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center sm:h-8 sm:w-8", x.locked ? "cursor-default opacity-50" : "cursor-grab active:cursor-grabbing")}
              style={{ left: ox, top: oy }}
            >
              <svg viewBox="-16 -16 32 32" className="h-8 w-8 drop-shadow" style={{ transform: `rotate(${flat ? 0 : ang}deg)` }} aria-hidden>
                {flat ? <circle r="7" fill="#fff" stroke={x.color ?? "#E03930"} strokeWidth="3.5" /> : <path d="M-13 -4H1V-10L14 0L1 10V4H-13Z" fill={x.color ?? "#E03930"} stroke="#fff" strokeWidth="2" strokeLinejoin="round" />}
              </svg>
            </button>
            <div className="absolute" style={x.aside && !flat ? { left: ox + nx * 46, top: oy + ny * 46, transform: "translate(-50%, -50%)" } : { left: ox + (s.ux >= -0.2 ? 16 : -16), top: oy - 12, transform: s.ux >= -0.2 ? undefined : "translateX(-100%)" }}>
              {edit === x.id ? (
                <span className="pointer-events-auto flex items-center gap-1 rounded border border-brand bg-white px-1.5 py-1 text-[13px] shadow-lg">
                  <span className="text-[11px] text-[#6b7785]">{x.label}</span>
                  <NumField
                    autoFocus
                    data-handle-input={x.id}
                    aria-label={x.label}
                    value={x.value}
                    min={x.min}
                    max={x.max}
                    integer={x.integer}
                    onValue={(n: number) => (typed.current = n)}
                    onKeyDown={(e: React.KeyboardEvent) => {
                      if (e.key === "Escape") (e.stopPropagation(), (typed.current = null), setEdit(null));
                      if (e.key === "Enter") (e.stopPropagation(), e.preventDefault(), (e.currentTarget as HTMLElement).blur());
                    }}
                    onBlur={() => setTimeout(() => finish(x), 0)}
                    className="w-20 rounded border border-[#cfd6de] px-1 py-0.5 text-right text-[13px] outline-none"
                  />
                </span>
              ) : (
                <button type="button" data-handle-label={x.id} disabled={x.locked} onClick={() => setEdit(x.id)} className={cn("pointer-events-auto whitespace-nowrap rounded px-1.5 py-0.5 text-[12px] font-semibold tabular-nums shadow ring-1 ring-black/10", drag?.id === x.id ? "bg-[#26303b] text-white" : "bg-white/95 text-[#26303b]")}>
                  {x.prefix}
                  {fmt(val)}
                  {x.unit}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
