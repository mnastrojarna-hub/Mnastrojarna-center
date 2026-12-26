/** TV27: průhledné náhledy (tažení rozměru, kopie pole, umístění, nástroj odečtení) – jedno místo, odkud je bere 3D okno. */
import { useSyncExternalStore } from "react";
import type { Tri } from "@/cad/w27tvary/solids";
import type { Ghost } from "../viewport";

const layers = new Map<string, Ghost[]>();
let shown: Ghost[] | null = null;
const subs = new Set<() => void>();

export const ghostOf = (key: string, t: Tri, color: string, opacity = 0.35, xray = false): Ghost => ({ key, vertices: new Float32Array(t.positions), triangles: new Uint32Array(t.indices), color, opacity, xray });
/** nastaví (nebo zruší) vrstvu náhledu; vrstvy se kreslí všechny najednou */
export function setGhosts(layer: string, g: Ghost[] | null) {
  if (g?.length) layers.set(layer, g);
  else if (!layers.delete(layer)) return;
  const all = [...layers.values()].flat();
  shown = all.length ? all : null;
  subs.forEach((f) => f());
}
export const useTvaryGhosts = (): Ghost[] | null =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => shown,
    () => null,
  );

// ---------- akce s tělesem z formulářů (dodá cad-app přes TvaryHost) ----------
import type { BodyAct } from "@/cad/w27tvary/actions";
import type { CadDoc } from "@/cad/types";
type Acts = { run: (a: BodyAct, name?: string) => void; partOf: (name: string) => CadDoc | null };
let acts: Acts = { run: () => undefined, partOf: () => null };
export const setBodyActs = (a: Acts) => void (acts = a);
export const bodyActs = (): Acts => acts;
