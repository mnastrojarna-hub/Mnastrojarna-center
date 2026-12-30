"use client";
/** Popisky tolerancí ve 3D (BD28-05): visí u ploch, otáčejí se s modelem, klepnutí vybere plochu. Načte se až po zapnutí skupiny. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { FaceLite } from "@/cad/agent";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { tr } from "@/cad/i18n";
import type { CadDoc, Vec3 } from "@/cad/types";
import { placeTags, tagPoint, TAGS_MAX, tagsOf, type Placed, type Rect, type Tag, type TagGroup } from "@/cad/w28bezvykresu/tags";
import { reportGuiError } from "../gui-error-report";
import type { ViewportHandle } from "../viewport";

const LINE = 15;
/** kostka pohledu, okna a lišta vzhledu – popisek pod nimi by nebyl čitelný */
const COVERS = '[data-viewcube="on"], [data-okno-panel], [data-visbar]';
const coversOf = (r: DOMRect): Rect[] => [...document.querySelectorAll(COVERS)].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0).map((b) => ({ x: Math.round(b.left - r.left), y: Math.round(b.top - r.top), w: Math.round(b.width), h: Math.round(b.height) }));
export function MbdTags({ doc, groups, vp, onSelect }: { doc: CadDoc; groups: readonly TagGroup[]; vp: () => ViewportHandle | null; onSelect: (faces: number[]) => void }) {
  const [topo, setTopo] = useState<{ sig: string; faces: FaceLite[] } | null>(null);
  const [spots, setSpots] = useState<(Placed & { back: boolean })[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const sig = geometrySig(doc);
  useEffect(() => {
    let live = true;
    cad.topology({ ...doc, activeBody: undefined })
      .then((t) => live && setTopo({ sig, faces: t?.faces ?? [] }))
      .catch((e) => live && reportGuiError("model.mbd", e));
    return () => {
      live = false;
    };
    // plochy závisí jen na geometrii
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const all = useMemo(() => (topo?.sig === sig ? tagsOf(doc, topo.faces).filter((t) => groups.includes(t.group)) : []), [topo, sig, doc, groups]);
  const tags = useMemo(() => all.slice(0, TAGS_MAX), [all]);
  const vpRef = useRef(vp);
  vpRef.current = vp;

  // přepočet jen při pohybu kamery nebo změně popisků; stojící pohled nestojí nic. Střed plochy může ležet v díře nebo pod
  // čepem: po zastavení pohledu se najde místo, kde je plocha opravdu vidět (jeden popisek na snímek, ať se nic nezasekne)
  useEffect(() => {
    let raf = 0;
    let last = "";
    let still = 0;
    let todo: Tag[] = [];
    let changed = false;
    let frame = 0;
    let taken: Rect[] = [];
    const seen = new Map<string, Vec3 | null>();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = vpRef.current();
      const r = box.current?.getBoundingClientRect();
      if (!v?.screenOfPoint || !r?.width) return;
      const s = v.viewState?.();
      if (frame++ % 15 === 0) taken = coversOf(r);
      const key = JSON.stringify([s, r.left, r.top, r.width, r.height, taken]);
      if (key !== last) {
        last = key;
        still = performance.now();
        todo = tags.filter((t) => !("inner" in t.at && t.at.inner));
      } else {
        if (!v.screenOf || performance.now() - still < 150) return;
        const t = todo.shift();
        if (t) {
          let hit: Vec3 | null = null;
          for (const index of t.faces.slice(0, 2)) hit ??= v.screenOf({ kind: "face", index })?.p ?? null;
          if (JSON.stringify(seen.get(t.id)) !== JSON.stringify(hit)) changed = true;
          seen.set(t.id, hit);
        }
        if (todo.length || !changed) return;
        changed = false;
      }
      const dir: Vec3 = s?.dir ?? [0, 0, 1];
      const back = new Map<string, boolean>();
      const at = tags.flatMap((t) => {
        const g = tagPoint(t, dir);
        const real = seen.get(t.id);
        const p = { p: real ?? g.p, back: g.back || real === null };
        const q = v.screenOfPoint!(p.p);
        if (!q) return [];
        back.set(t.id, p.back);
        return [{ id: t.id, x: q.x - r.left, y: q.y - r.top, w: Math.max(...t.lines.map((l) => l.length)) * 7.2 + 16, h: t.lines.length * LINE + 8 }];
      });
      setSpots(placeTags(at, { w: r.width, h: r.height }, taken).map((x) => ({ ...x, back: !!back.get(x.id) })));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [tags]);

  const byId = new Map(tags.map((t) => [t.id, t]));
  const hidden = all.length - spots.length;
  return (
    <div ref={box} data-mbd-tags={spots.length} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      <svg aria-hidden className="absolute inset-0 h-full w-full">
        {spots.map((s) => {
          const ex = Math.min(Math.max(s.x, s.lx), s.lx + s.w);
          const ey = Math.min(Math.max(s.y, s.ly), s.ly + s.h);
          return (
            <g key={s.id} opacity={s.back ? 0.45 : 1}>
              <line x1={s.x} y1={s.y} x2={ex} y2={ey} stroke="#fff" strokeWidth={3.5} />
              <line x1={s.x} y1={s.y} x2={ex} y2={ey} stroke="#272425" strokeWidth={1.2} strokeDasharray={s.back ? "4 3" : undefined} />
              <circle cx={s.x} cy={s.y} r={3} fill="#272425" stroke="#fff" />
            </g>
          );
        })}
      </svg>
      {spots.map((s) => {
        const t = byId.get(s.id);
        if (!t) return null;
        return (
          <button key={s.id} type="button" data-tap="wide" data-mbd-tag={t.group} data-mbd-tag-at={`${Math.round(s.x)},${Math.round(s.y)}`} title={s.back ? tr("Plocha je na odvrácené straně") : tr("Vybrat plochu")} onClick={() => onSelect(t.faces)} style={{ left: s.lx, top: s.ly, width: s.w, height: s.h, borderLeftColor: t.color ?? "#6c6d6f", lineHeight: `${LINE}px` }} className={`pointer-events-auto !absolute whitespace-nowrap rounded border border-l-4 border-[#6c6d6f] bg-white px-1.5 py-[3px] text-left text-[12px] font-medium text-[#272425] shadow-sm ${s.back ? "opacity-60" : ""}`}>
            {t.lines.map((l, i) => <span key={i} className="block">{l}</span>)}
          </button>
        );
      })}
      {hidden > 0 && topo && <p data-mbd-tags-hidden={hidden} className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded bg-white/90 px-2 py-1 text-[12px] text-[#26303b] shadow-sm">{tr("Dalších popisků mimo pohled: {0}", hidden)}</p>}
    </div>
  );
}
