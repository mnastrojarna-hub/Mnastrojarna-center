"use client";
/** TV27-03 až 05: co 3D okno ukazuje při práci s tělesy – stav před prvkem, barvy „zůstane / nástroj / posouvá se“, skrytá tělesa. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bodiesAt } from "@/cad/bodies";
import type { BodyInfo, BuildResult, CadDoc, Feature, MeshData } from "@/cad/types";
import type { PlaceData } from "@/cad/w27tvary/place";
import { bodyGhost, withoutBodies } from "./body-mesh";
import { setGhosts } from "./store";

export const STAY = "#2f9e5f";
export const TOOL = "#e8862e";

// ---------- skrytá tělesa (jen zobrazení, neukládá se do souboru) ----------
let hidden: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const toggleBody = (name: string) => {
  const n = new Set(hidden);
  if (!n.delete(name)) n.add(name);
  hidden = n;
  emit();
};
export const showAllBodies = () => {
  if (!hidden.size) return;
  hidden = new Set();
  emit();
};
export const useHiddenBodies = (): ReadonlySet<string> =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => hidden,
    () => hidden,
  );

const combineNames = (doc: CadDoc, f: Extract<Feature, { type: "combine" }>) => {
  const i = doc.features.findIndex((x) => x.id === f.id);
  const bs = bodiesAt(doc, i < 0 ? doc.features.length : i);
  return { target: f.target || bs.active, tool: f.tool, names: bs.names };
};

type Before = { id: string; mesh: MeshData; bodies: BodyInfo[] };
/**
 * Umístit k a Sloučit / Odečíst / Průnik: dokud se vybírá, ukazuje se stav PŘED prvkem (plochy obou těles jsou na svém místě);
 * z něj se zachytí síť nástroje pro průhledný náhled. `true` = stavět model jen po prvek před upravovaným.
 */
export function useBodyBefore(doc: CadDoc, active: Feature | null, picking: boolean, result: BuildResult | null): boolean {
  const [got, setGot] = useState<Before | null>(null);
  const cap = useRef(got);
  cap.current = got;
  const c = active?.type === "combine" ? combineNames(doc, active) : null;
  const ready = !!c && !!c.tool && c.tool !== c.target && c.names.includes(c.tool) && c.names.includes(c.target);
  const bodies = result?.bodies;
  const usable = !!c && !!result?.mesh && !!bodies && c.names.length === bodies.length && c.names.every((n) => bodies.some((b) => b.name === n));
  const id = active?.id;
  useEffect(() => {
    if (usable && id && cap.current?.id !== id) setGot({ id, mesh: result!.mesh!, bodies: bodies! });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- zachytit jen první stav před prvkem
  }, [usable, id, result]);
  useEffect(() => {
    if (!c && cap.current) setGot(null);
  }, [c]);
  // náhled nástroje po odečtení / sloučení / průniku
  const tool = ready && got?.id === id && !picking ? c!.tool : null;
  const clashGone = !!bodies && !bodies.some((b) => b.name === tool);
  useEffect(() => {
    const b = tool && clashGone ? got?.bodies.find((x) => x.name === tool) : null;
    setGhosts("tool", b ? [bodyGhost("tool", got!.mesh, b, TOOL, { opacity: 0.28, xray: false })] : null);
    return () => setGhosts("tool", null);
  }, [tool, clashGone, got]);
  if (!active || active.suppressed) return false;
  if (active.type === "ext" && active.ext === "body.place") {
    const d = active.data as unknown as PlaceData;
    return picking || !d.pairs?.length || d.pairs.some((p) => !p.a || !p.b);
  }
  if (!c) return false;
  return picking || !ready || got?.id !== id;
}

/** síť a barvy pro 3D okno: skrytá tělesa pryč, u práce s tělesy barva podle úlohy */
export function useBodyView(doc: CadDoc, active: Feature | null, result: BuildResult | null, colors: Record<number, string> | undefined): { mesh: MeshData | null; colors: Record<number, string> | undefined } {
  const off = useHiddenBodies();
  const bodies = result?.bodies;
  const raw = result?.mesh ?? null;
  const mesh = useMemo(() => (raw && off.size && (bodies?.length ?? 0) > 1 ? withoutBodies(raw, bodies, off) : raw), [raw, bodies, off]);
  const roles = useMemo(() => {
    if (!active || !bodies || bodies.length < 1) return null;
    if (active.type === "combine") {
      const c = combineNames(doc, active);
      return { [c.target]: STAY, ...(c.tool && c.tool !== c.target ? { [c.tool]: TOOL } : {}) };
    }
    if (active.type === "ext" && active.ext === "body.place") return { [(active.data as unknown as PlaceData).body]: TOOL };
    return null;
  }, [doc, active, bodies]);
  const out = useMemo(() => {
    if (!roles || !bodies) return colors;
    const n: Record<number, string> = { ...(colors ?? {}) };
    for (const b of bodies) {
      const col = (roles as Record<string, string>)[b.name];
      if (col) for (let i = 0; i < b.faceCount; i++) n[b.faceStart + i] = col;
    }
    return n;
  }, [roles, bodies, colors]);
  return { mesh, colors: out };
}
