"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Backdrop } from "@/cad/w28nacrt/backdrop";
import type { ModelEdge } from "@/cad/w28nacrt/model-refs";
import type { CadDoc, SketchPlane, Vec2 } from "@/cad/types";
import { noteBug } from "@/cad/w28hlaseni/quiet";

/** NA28-01: zešedlý model pod skicou (nepřijímá kliknutí) */
export const ModelUnder = memo(function ModelUnder({ b, transform }: { b: Backdrop; transform: string }) {
  const line = { fill: "none", vectorEffect: "non-scaling-stroke", strokeLinecap: "round" } as const;
  return (
    <g data-model-under="" transform={transform} pointerEvents="none">
      <path d={b.shade} fill="#8794a3" fillOpacity={0.2} />
      <path d={b.face} fill="#8794a3" fillOpacity={0.24} />
      <path d={b.lines} {...line} stroke="#9aa5b1" strokeWidth={0.9} />
      <path d={b.flat} {...line} stroke="#5b6773" strokeWidth={1.5} />
    </g>
  );
});

/** hrana modelu pod kurzorem / vybraná */
export function ModelMark({ pts, sel }: { pts: Vec2[]; sel: boolean }) {
  if (pts.length === 1) return <circle cx={pts[0][0]} cy={pts[0][1]} r={5} fill="none" stroke={sel ? "#E03930" : "#f59e0b"} strokeWidth={2} pointerEvents="none" />;
  return <polyline data-model-mark="" points={pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")} fill="none" stroke={sel ? "#E03930" : "#f59e0b"} strokeWidth={2.6} strokeLinecap="round" pointerEvents="none" />;
}

/** přesné hrany modelu v rovině skici; `key` = otisk modelu před skicou (null = ještě se staví) */
export function useSketchEdges(load: (doc: CadDoc, plane: SketchPlane) => Promise<ModelEdge[]>, doc: CadDoc, plane: SketchPlane | undefined, key: string | null): ModelEdge[] | null {
  const [got, setGot] = useState<{ id: string; edges: ModelEdge[] } | null>(null);
  const planeKey = useMemo(() => (plane ? JSON.stringify(plane) : null), [plane]);
  const id = key && planeKey ? `${planeKey}|${key}` : null;
  const now = useRef({ load, doc, plane });
  now.current = { load, doc, plane };
  useEffect(() => {
    if (!id || !now.current.plane) return;
    let live = true;
    now.current.load(now.current.doc, now.current.plane).then(
      (edges) => live && setGot({ id, edges }),
      (e) => noteBug(e, "model-under.edges"),
    );
    return () => {
      live = false;
    };
  }, [id]);
  return got && got.id === id ? got.edges : null;
}
