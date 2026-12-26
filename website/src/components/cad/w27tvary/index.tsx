"use client";
/** TV27: jediné napojení práce s 3D tvary do cad-app.tsx – táhla rozměrů a náhledy v 3D okně. */
import { useEffect, useMemo } from "react";
import type { BuildResult, CadDoc, Feature } from "@/cad/types";
import { handlesOf, placeOf, previewOf } from "@/cad/w27tvary/handles";
import type { ViewportHandle } from "../viewport";
import { DragHandles, type DragHandle } from "./drag-handles";
import { ghostOf, setGhosts } from "./store";

export { useTvaryGhosts } from "./store";

export type TvaryHostProps = {
  doc: CadDoc;
  active: Feature | null;
  result: BuildResult | null;
  /** skica, výběr odkazu, měření… – táhla se neukazují */
  busy: boolean;
  vp: () => ViewportHandle | null;
  box: () => HTMLElement | null;
  update: (id: string, patch: Partial<Feature>) => void;
};

export function TvaryHost(p: TvaryHostProps) {
  const { doc, active, result, busy } = p;
  const on = !busy && !!active && !active.suppressed;
  const status = result?.status?.find((s) => s.id === active?.id);
  const place = useMemo(() => (active ? placeOf(active, status?.data) : null), [active, status]);
  const hs = useMemo(() => (on && active ? handlesOf(active, place) : []), [on, active, place]);
  const list: DragHandle[] = hs.map((h) => ({ id: h.id, label: h.label, at: h.at, dir: h.dir, value: h.value, gain: h.gain, min: h.min, prefix: h.round, locked: !!doc.bindings?.[`${active!.id}:${h.key}`] }));
  useEffect(() => () => setGhosts("shape", null), []);
  if (!list.length || !active) return null;
  const patchOf = (id: string, v: number) => hs.find((h) => h.id === id)?.set(v) ?? {};
  return (
    <DragHandles
      key={active.id}
      handles={list}
      vp={p.vp}
      box={p.box}
      onDrag={(id, v) => {
        const t = v === null ? null : previewOf({ ...active, ...patchOf(id, v) } as Feature, place);
        setGhosts("shape", t ? [ghostOf("shape", t, "#E03930", 0.4)] : null);
      }}
      onDone={(id, v) => p.update(active.id, patchOf(id, v))}
    />
  );
}
