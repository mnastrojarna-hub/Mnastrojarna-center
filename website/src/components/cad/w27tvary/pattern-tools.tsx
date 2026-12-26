"use client";
/** TV27-05: pole přímo v modelu – značka na každém kusu (klik = vynechat / vrátit), táhlo rozteče a počet − / +. */
import { useEffect, useMemo, useRef, useState } from "react";
import { bodiesAt } from "@/cad/bodies";
import { tr } from "@/cad/i18n";
import { isBodyPattern } from "@/cad/pattern-sources";
import type { BuildResult, CadDoc, Feature, Vec3 } from "@/cad/types";
import { cn } from "@/lib/cn";
import type { ViewportHandle } from "../viewport";
import { bodyGhost } from "./body-mesh";
import { DragHandles, type DragHandle } from "./drag-handles";
import { setGhosts } from "./store";

type PatternF = Extract<Feature, { type: "pattern" }>;
export type Spot = { i: number; p: Vec3 };
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(...a);

/** jednotkový krok kusu ve směru 1 a kolikrát ho kus obsahuje (lineární pole) */
export function linearSteps(f: Extract<PatternF, { kind: "linear" }>, spots: Spot[]): { dir: Vec3; step: number; times: (i: number) => number } | null {
  const n1 = Math.max(1, Math.round(f.count));
  const n2 = Math.max(1, Math.round(f.count2 ?? 1));
  const step = f.spacingMode === "total" ? (n1 > 1 ? f.spacing / (n1 - 1) : 0) : f.spacing;
  const next = spots.find((s) => s.i === n2);
  if (!next || !step) return null;
  const v = sub(next.p, spots[0].p);
  const l = len(v);
  if (l < 1e-9) return null;
  const s = Math.sign(step);
  return { dir: v.map((x) => (x / l) * s || 0) as Vec3, step, times: (i) => Math.floor(i / n2) + (f.stagger && (i % n2) % 2 === 1 ? 0.5 : 0) };
}

export function PatternTools({ f, doc, result, vp, box, update }: { f: PatternF; doc: CadDoc; result: BuildResult | null; vp: () => ViewportHandle | null; box: () => HTMLElement | null; update: (p: Partial<Feature>) => void }) {
  const data = result?.status?.find((s) => s.id === f.id)?.data as { spots?: Spot[] } | undefined;
  const spots = useMemo(() => data?.spots ?? [], [data]);
  const lin = f.kind === "linear" && spots.length ? linearSteps(f, spots) : null;
  const total = f.kind === "linear" && f.spacingMode === "total";
  const n1 = "count" in f ? Math.max(1, Math.round(f.count)) : 0;
  const [live, setLive] = useState<number | null>(null);
  const liveStep = live === null || !lin ? 0 : (total ? live / Math.max(1, n1 - 1) : live) - lin.step;
  const at = (s: Spot): Vec3 => {
    const k = lin && liveStep ? lin.times(s.i) * liveStep : 0;
    return k ? (s.p.map((v, i) => v + lin!.dir[i] * k) as Vec3) : s.p;
  };
  // poloha značek na obrazovce
  const [xy, setXy] = useState<Record<number, { x: number; y: number }>>({});
  const cur = useRef({ spots, at });
  cur.current = { spots, at };
  useEffect(() => {
    let raf = 0;
    let last = "";
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = vp();
      const r = box()?.getBoundingClientRect();
      if (!v?.screenOfPoint || !r) return;
      const next: Record<number, { x: number; y: number }> = {};
      for (const s of cur.current.spots) {
        const q = v.screenOfPoint(cur.current.at(s));
        if (q) next[s.i] = { x: Math.round(q.x - r.left), y: Math.round(q.y - r.top) };
      }
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setXy(next);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [vp, box]);
  useEffect(() => () => setGhosts("pattern", null), []);

  const skip = f.skip ?? [];
  const toggle = (i: number) => update({ skip: skip.includes(i) ? skip.filter((x) => x !== i) : [...skip, i].sort((a, b) => a - b) } as Partial<Feature>);
  const locked = !!doc.bindings?.[`${f.id}:count`];
  const setCount = (n: number) => {
    const c = Math.max(1, Math.min(400, n));
    const max = f.kind === "linear" ? c * Math.max(1, Math.round(f.count2 ?? 1)) : f.kind === "circular" && f.symmetric ? 2 * c - 1 : c;
    update({ count: c, ...(skip.length ? { skip: skip.filter((i) => i < max) } : {}) } as Partial<Feature>);
  };
  const handles: DragHandle[] = lin && spots.length > 1 ? [{ id: "spacing", label: total ? tr("Celková délka") : tr("Rozteč"), at: (total ? spots.find((s) => s.i === (n1 - 1) * Math.max(1, Math.round((f as { count2?: number }).count2 ?? 1)))! : spots.find((s) => s.i === Math.max(1, Math.round((f as { count2?: number }).count2 ?? 1)))!).p, dir: lin.dir, value: (f as { spacing: number }).spacing, min: 0.01, locked: !!doc.bindings?.[`${f.id}:spacing`] }] : [];
  const drag = (v: number | null) => {
    setLive(v);
    const b = v !== null && isBodyPattern(f) && result?.mesh ? result.bodies?.find((x) => x.name === (f.body ?? bodiesAt(doc, doc.features.indexOf(f)).active)) : null;
    // náhled: celé těleso (už s kopiemi) je posunuté o rozdíl posledního kusu – ukáže, kam pole dosáhne
    if (!b || !lin || !result?.mesh) return setGhosts("pattern", null);
    const k = lin.times(n1 - 1) * ((total ? v! / Math.max(1, n1 - 1) : v!) - lin.step);
    setGhosts("pattern", [bodyGhost("pattern", result.mesh, b, "#2563EB", { opacity: 0.18, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, lin.dir[0] * k, lin.dir[1] * k, lin.dir[2] * k, 1] })]);
  };
  const pill = "grid h-9 w-9 place-items-center rounded-full border border-[#cfd6de] bg-white text-[20px] leading-none hover:bg-[#eef2f6] disabled:opacity-40 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" data-pattern-tools={spots.length}>
        {spots.map((s) => {
          const q = xy[s.i];
          if (!q) return null;
          const off = skip.includes(s.i);
          if (s.i === 0) return <span key={0} aria-hidden data-pattern-source className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#2563EB] shadow" style={{ left: q.x, top: q.y }} />;
          return (
            <button
              key={s.i}
              type="button"
              data-pattern-spot={s.i}
              data-tap="spot"
              aria-pressed={off}
              title={off ? tr("Kus {0} je vynechaný – klikem ho vrátíte", s.i) : tr("Klikem kus {0} vynecháte", s.i)}
              aria-label={off ? tr("Vrátit kus {0}", s.i) : tr("Vynechat kus {0}", s.i)}
              onClick={() => toggle(s.i)}
              className={cn("pointer-events-auto absolute grid h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 px-1 text-[11.5px] font-semibold leading-none shadow [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:min-w-9", off ? "border-dashed border-[#D92E25] bg-white text-[#D92E25]" : "border-white bg-[#2563EB] text-white hover:bg-[#D92E25]")}
              style={{ left: q.x, top: q.y }}
            >
              {off ? "×" : s.i}
            </button>
          );
        })}
      </div>
      {n1 > 0 && (
        <div className="absolute bottom-14 left-1/2 z-10 flex max-sm:bottom-auto max-sm:top-28 -translate-x-1/2 items-center gap-2 rounded-full border border-[#cfd6de] bg-white/95 px-2 py-1 shadow-lg" data-pattern-count={n1} role="group" aria-label={tr("Počet kusů")}>
          <button type="button" className={pill} disabled={locked || n1 <= 1} aria-label={tr("Ubrat kus")} onClick={() => setCount(n1 - 1)}>
            −
          </button>
          <span className="whitespace-nowrap text-[13px]">
            {tr("Počet")} <b>{n1}</b>
            {skip.length > 0 && <span className="text-[#5b6776]"> · {tr("vynecháno {0}", skip.length)}</span>}
          </span>
          <button type="button" className={pill} disabled={locked} aria-label={tr("Přidat kus")} onClick={() => setCount(n1 + 1)}>
            +
          </button>
        </div>
      )}
      {handles.length > 0 && <DragHandles handles={handles} vp={vp} box={box} onDrag={(_, v) => drag(v)} onDone={(_, v) => update({ spacing: v } as Partial<Feature>)} />}
    </>
  );
}
