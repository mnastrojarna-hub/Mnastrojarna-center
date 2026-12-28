/**
 * Šipka popisu Ø musí stát na nakreslené hraně: kružnici díry mohou přerušovat výřezy (kotouč s vybráním pro nýty, díra
 * s drážkou) – šipka v mezeře ukazuje do prázdna a kontrola kót (dim-brep.ts) ji právem žádné ploše nepřiřadí.
 */
import type { Vec2 } from "../types";
import type { ViewEnt } from "../drawing";

type Arc = Extract<ViewEnt, { t: "arc" }>;
const TAU = Math.PI * 2;

const arcsOf = (ents: readonly ViewEnt[] | undefined, c: Vec2, r: number): Arc[] =>
  (ents ?? []).filter((e): e is Arc => e.t === "arc" && !e.hidden && Math.abs(e.r - r) <= 0.02 + 1e-4 * r && Math.hypot(e.c[0] - c[0], e.c[1] - c[1]) <= 0.02 + 1e-4 * r);

/** úhel `ang` leží na oblouku aspoň `edge` rad od jeho konců (u krátkého oblouku ve střední polovině) */
function covers(e: Arc, ang: number, edge: number): boolean {
  if (Math.abs(e.da) >= TAU - 1e-6) return true;
  const start = e.da >= 0 ? e.a0 : e.a0 + e.da;
  const len = Math.abs(e.da);
  const m = Math.min(edge, len / 4);
  const t = (((ang - start) % TAU) + TAU) % TAU;
  return t >= m && t <= len - m;
}

/**
 * Leží bod kružnice ve směru `u` na viditelné hraně? `edge` = odstup od konce oblouku v jednotkách pohledu. Kružnice, kterou
 * pohled jako oblouky nekreslí (roztečná, kosá), se neposuzuje.
 */
export function tipOnRing(ents: readonly ViewEnt[] | undefined, ring: { c: Vec2; r: number }, u: Vec2, edge: number): boolean {
  if (!(ring.r > 0)) return true;
  const arcs = arcsOf(ents, ring.c, ring.r);
  const ang = Math.atan2(u[1], u[0]);
  return !arcs.length || arcs.some((e) => covers(e, ang, edge / ring.r));
}

/** směry do středů viditelných oblouků přerušené kružnice – záloha, když žádný obvyklý směr na hranu nevyjde */
export function ringArcDirs(ents: readonly ViewEnt[] | undefined, ring: { c: Vec2; r: number }): Vec2[] {
  return arcsOf(ents, ring.c, ring.r)
    .map((e) => e.a0 + e.da / 2)
    .map((a): Vec2 => [Math.cos(a), Math.sin(a)])
    .filter((u) => Math.min(Math.abs(u[0]), Math.abs(u[1])) > 0.17);
}
