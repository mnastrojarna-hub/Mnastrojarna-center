"use client";
/**
 * OP28: výběr náčrtu a jeho křivek v 3D okně. Náčrt se nikdy nevysune sám – klepnutím se vybere celá skica nebo jednotlivé
 * křivky, teprve potom se zvolí operace (nebo se křivky vyberou uvnitř operace). Místa, kde obrys není uzavřený, mají červené
 * kolečko; klepnutí na kolečko místo přiblíží.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { toWorld } from "@/cad/defaults";
import { tr } from "@/cad/i18n";
import { entityPath } from "@/cad/sketch";
import type { CadDoc, Feature, Vec3 } from "@/cad/types";
import type { SketchF } from "@/cad/w28profil/chosen";
import { openProfiles, type OpenProfile } from "@/cad/w28profil/open-profiles";
import { clickPick, patchPicks, picksOf, sketchRoles, type SketchPick } from "@/cad/w28profil/pick";
import { profileSpots, type ProfileSpot } from "@/cad/w28profil/profile-spots";
import { cn } from "@/lib/cn";
import type { ViewportHandle } from "../viewport";
import { ModeSwitch, roleNow } from "./profile-panel";
import { btnPlain } from "./spot-list";
import { setPickUi, usePickUi } from "./store";

export { ProfilePanel } from "./profile-panel";
export { resetPickUi, usePickUi } from "./store";

type Xy = { x: number; y: number };
type Hit = { sketch: SketchF; entity: string };
type Curve = Hit & { pts: Vec3[] };
const NONE: Curve[] = [];

export type SketchPicksProps = {
  doc: CadDoc;
  active: Feature | null;
  /** náčrty viditelné v modelu */
  sketches: SketchF[];
  busy: boolean;
  vp: () => ViewportHandle | null;
  box: () => HTMLElement | null;
  /** předvýběr bez otevřené operace */
  pick: SketchPick | null;
  setPick: (p: SketchPick | null) => void;
  update: (id: string, patch: Partial<Feature>) => void;
  /** klepnutí patřilo křivce – 3D okno ho nemá brát jako výběr plochy */
  taken: { current: number };
  run: (op: "extrude" | "revolve" | "sweep") => void;
  onSketch: (id: string) => void;
};

/** přiblížení na místo v náčrtu */
export function zoomSpot(vp: ViewportHandle | null, sk: SketchF, s: ProfileSpot) {
  const gap = s.to ? Math.hypot(s.to[0] - s.at[0], s.to[1] - s.at[1]) : 0;
  const mid: [number, number] = s.to && gap < 5 ? [(s.at[0] + s.to[0]) / 2, (s.at[1] + s.to[1]) / 2] : s.at;
  vp?.focus(toWorld(sk.plane, mid), Math.max(0.5, Math.min(gap, 5) * 4));
}

export function SketchPicks(p: SketchPicksProps) {
  const { doc, active, sketches, busy, pick } = p;
  const ui = usePickUi();
  const role = active ? roleNow(active, ui.role) : null;
  const on = !busy && (!active || (!!role && !active.suppressed));
  const curves = useMemo(
    () => (on ? sketches.flatMap((sketch) => sketch.entities.flatMap((e): Curve[] => {
      if (e.construction || e.type === "point") return [];
      const { pts, closed } = entityPath(e);
      const w = pts.map((q) => toWorld(sketch.plane, q));
      return w.length > 1 ? [{ sketch, entity: e.id, pts: closed ? [...w, w[0]] : w }] : [];
    })) : NONE),
    [on, sketches],
  );
  const picks = useMemo(() => (active ? sketchRoles(active).map((r) => ({ role: r, list: picksOf(active, r.id) })) : pick ? [{ role: null, list: [pick] }] : []), [active, pick]);
  const open = useMemo((): Pick<OpenProfile, "sketch" | "spots">[] => {
    if (!on) return [];
    if (active) return openProfiles(doc, active);
    const sk = pick && sketches.find((s) => s.id === pick.sketchId);
    if (!sk) return [];
    // předem vybraná otevřená čára může být dráha – hlásí se jen to, co obrys opravdu kazí
    const st = profileSpots(sk.entities, pick.curves);
    return st.spots.length ? [{ sketch: sk, spots: st.spots }] : [];
  }, [on, active, doc, pick, sketches]);
  /** průmět počátku a os po 100 mm – mění se s kamerou a slouží i klikacím zkouškám */
  const [view, setView] = useState("");
  const [hover, setHover] = useState<Curve | null>(null);
  const live = useRef({ p, ui, role, curves, picks });
  live.current = { p, ui, role, curves, picks };
  // přežije i přepočet modelu mezi dvěma klepnutími
  const lastHit = useRef({ key: "", at: 0 });
  const { vp, box } = p;

  const project = (q: Vec3): Xy | null => {
    const r = box()?.getBoundingClientRect();
    const s = r && vp()?.project?.(q);
    return s ? { x: s.x - r.left, y: s.y - r.top } : null;
  };
  // překreslit jen při změně kamery nebo okna
  useEffect(() => {
    if (!curves.length) return;
    let raf = 0;
    let last = "";
    const probe: Vec3[] = [[0, 0, 0], [100, 0, 0], [0, 100, 0], [0, 0, 100]];
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const key = probe.map((q) => project(q)).map((s) => (s ? `${s.x.toFixed(1)},${s.y.toFixed(1)}` : "-")).join(" ");
      if (key === last) return;
      last = key;
      setView(key);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curves]);

  const near = (x: number, y: number, reach: number): Curve | null => {
    let best: Curve | null = null;
    let d = reach;
    for (const c of live.current.curves) {
      let a: Xy | null = null;
      for (const q of c.pts) {
        const b = project(q);
        if (a && b) {
          const [ux, uy] = [b.x - a.x, b.y - a.y];
          const t = Math.max(0, Math.min(1, ((x - a.x) * ux + (y - a.y) * uy) / (ux * ux + uy * uy || 1)));
          const dd = Math.hypot(a.x + ux * t - x, a.y + uy * t - y);
          if (dd < d) (d = dd), (best = c);
        }
        a = b;
      }
    }
    return best;
  };
  useEffect(() => {
    const el = box();
    if (!el || !curves.length) return;
    let from: (Xy & { id: number }) | null = null;
    let raf = 0;
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const canvas = (e: Event) => (e.target as HTMLElement | null)?.tagName === "CANVAS";
    const down = (e: PointerEvent) => (from = canvas(e) && e.button === 0 && e.isPrimary ? { ...local(e), id: e.pointerId } : null);
    const up = (e: PointerEvent) => {
      const a = from;
      from = null;
      const touch = e.pointerType !== "mouse";
      const b = local(e);
      if (!a || a.id !== e.pointerId || Math.hypot(a.x - b.x, a.y - b.y) > (touch ? 10 : 4)) return;
      const hit = near(b.x, b.y, touch ? 20 : 9);
      const { p: q, ui: u, role: r } = live.current;
      if (!hit) {
        if (!q.active && q.pick && u.mode === "whole") q.setPick(null);
        return;
      }
      q.taken.current = performance.now();
      const key = `${hit.sketch.id}:${hit.entity}`;
      const twice = lastHit.current.key === key && performance.now() - lastHit.current.at < 400;
      lastHit.current = { key, at: performance.now() };
      if (q.active && r) {
        const next = clickPick(r, picksOf(q.active, r.id), hit, u.mode, twice);
        q.update(q.active.id, patchPicks(q.active, r.id, next));
        // vyplněné pole předá klepnutí dalšímu prázdnému (tažení: profil → dráha)
        if (u.role && r.id !== "sections" && u.mode === "whole") setPickUi({ role: null });
      } else if (!q.active) q.setPick(clickPick({ id: "profile", label: "", closed: false, partial: true }, q.pick ? [q.pick] : [], hit, u.mode, twice)[0] ?? null);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || raf) return;
      const b = canvas(e) && !e.buttons ? local(e) : null;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setHover(b && near(b.x, b.y, 9));
      });
    };
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointerup", up, true);
    el.addEventListener("pointermove", move, true);
    return () => {
      cancelAnimationFrame(raf);
      setHover(null);
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointerup", up, true);
      el.removeEventListener("pointermove", move, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curves, box]);

  if (!on || (!curves.length && !open.length)) return null;
  const d = (list: Curve[]) => list.map((c) => {
    let pen = false;
    return c.pts.map((q) => {
      const s = project(q);
      const out = s ? `${pen ? "L" : "M"}${s.x.toFixed(1)} ${s.y.toFixed(1)}` : "";
      pen = !!s;
      return out;
    }).join("");
  }).join("");
  const chosen = picks.flatMap(({ role: r, list }) => list.map((x) => ({ path: r?.id === "path", list: curves.filter((c) => c.sketch.id === x.sketchId && (!x.curves || x.curves.includes(c.entity))) })));
  const whole = !role?.partial && !!role ? true : ui.mode === "whole";
  const over = hover ? curves.filter((c) => c.sketch.id === hover.sketch.id && (whole || c.entity === hover.entity)) : NONE;
  const idle = !active && pick ? doc.features.find((x) => x.id === pick.sketchId) : null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" data-sketch-picks={curves.length} data-view={view} data-sketch-picked={chosen.reduce((n, c) => n + c.list.length, 0)}>
      <svg className="absolute inset-0 h-full w-full" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {over.length > 0 && <path d={d(over)} stroke="#60a5fa" strokeWidth={7} opacity={0.55} />}
        {chosen.map((c, i) => <path key={i} d={d(c.list)} stroke={c.path ? "#7c3aed" : "#f59e0b"} strokeWidth={4} />)}
      </svg>
      {open.flatMap((o) => o.spots.map((s) => {
        const at = project(toWorld(o.sketch.plane, s.at));
        return at ? (
          <button key={o.sketch.id + s.key} type="button" data-spot={s.key} title={`${s.text} – ${tr("klepnutím přiblížíte")}`} aria-label={s.text} onClick={() => zoomSpot(vp(), o.sketch, s)} className="pointer-events-auto absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ left: at.x, top: at.y }}>
            <span className="flex h-6 w-6 items-center justify-center rounded-full border-[3px] border-[#dc2626] bg-[#dc2626]/10 ring-2 ring-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-[#dc2626]" />
            </span>
          </button>
        ) : null;
      }))}
      {idle && pick && (
        <div data-sketch-chip className="pointer-events-auto absolute left-1/2 top-14 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-lg border border-[#c9d1da] bg-white/95 p-1.5 shadow-lg">
          <span className="px-1 text-[12.5px] font-semibold text-[#26303b]">
            {idle.name}
            {pick.curves ? ` · ${tr("vybrané křivky: {0}", pick.curves.length)}` : ""}
          </span>
          <ModeSwitch />
          <button type="button" className={btnPlain} data-chip-op="extrude" onClick={() => p.run("extrude")}>{tr("Vysunout")}</button>
          <button type="button" className={btnPlain} data-chip-op="revolve" onClick={() => p.run("revolve")}>{tr("Rotovat")}</button>
          <button type="button" className={btnPlain} data-chip-op="sweep" onClick={() => p.run("sweep")}>{tr("Tažení")}</button>
          <button type="button" className={btnPlain} onClick={() => p.onSketch(pick.sketchId)}>{tr("Upravit skicu")}</button>
          <button type="button" className={cn(btnPlain, "px-2")} aria-label={tr("Zrušit výběr")} onClick={() => p.setPick(null)}>×</button>
        </div>
      )}
    </div>
  );
}
