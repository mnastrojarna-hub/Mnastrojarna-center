/**
 * Vlna 25 kolo 6 (stopa replay, nález cizí T04/4): oblouk proložený PRŮSEČNICÍ dvou analytických ploch není oblouk dílu.
 *
 * Svislá díra Ø8 skrz kuželovou plochu náboje: průsečnice válce a kužele je prostorová křivka, její průmět v předním pohledu
 * se vešel do tolerance kružnice a projekce z ní udělala „oblouk proložený obrysem“ (`fit`) R10,664 se středem mimo cokoli
 * na dílu. R16 pak chtělo značku a polohu středu ve dvou osách (✗ drawing.arc-center, export odmítnut) a `výkres dokótovat`
 * to nevyřešilo – agent musel kótovat nesmyslný střed.
 *
 * Proložený oblouk, který nevysvětlí žádná analytická plocha tělesa (drawing-free-arcs.ts `arcExplained`: válec / kužel /
 * anuloid s osou ve směru pohledu, průřez anuloidu, kruhová hrana roviny, koule …), je i na dílu BEZ plochy volného tvaru
 * jen kus průsečnice: dostane `free` (R16 ho nekontroluje) a `xcurve` (v `výkres stav` se počítá zvlášť – „průsečnice ploch“).
 * Díl s plochou volného tvaru řeší `markFreeArcs` (beze změny).
 */
import type { PlacedView } from "../drawing";
import type { PartGeom } from "../drawing-dims-geom";
import type { Vec3 } from "../types";
import { arcExplained } from "../drawing-free-arcs";
import { isFreeform } from "../dim-freeform";

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * KT28-10: řez kulového rohu rovinou (zaoblený kvádr proříznutý kapsou) – kružnice menší než koule. Určuje ji R zaoblení a poloha
 * roviny, vlastní střed se nekótuje.
 */
function ballCut(cam: { d: Vec3; x: Vec3 }, e: { c: readonly number[]; r: number; da: number }, g: PartGeom): boolean {
  if (Math.abs(e.da) > 2 * Math.PI - 1e-6) return false;
  const up = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  if (!(g.others ?? []).some((o) => o.ball && e.r < o.ball.r - 0.01 && Math.hypot(dot(o.ball.c, cam.x) - e.c[0], -dot(o.ball.c, up) - e.c[1]) < 0.01)) return false;
  return !arcExplained(cam, { c: [e.c[0], e.c[1]], r: e.r }, { ...g, others: [], planes: [] });
}

export function markCurveArcs(views: PlacedView[], g: PartGeom | undefined): PlacedView[] {
  if (!g || (g.others ?? []).some(isFreeform)) return views;
  return views.map((v) => {
    if (!v.cam || !v.ents?.some((e) => e.t === "arc" && !e.free && (e.fit || g.others?.some((o) => o.ball)))) return v;
    let hit = false;
    const ents = v.ents.map((e) => {
      if (e.t !== "arc" || e.free || (!ballCut(v.cam!, e, g) && (!e.fit || arcExplained(v.cam!, e, g)))) return e;
      hit = true;
      return { ...e, free: true as const, xcurve: true as const };
    });
    return hit ? { ...v, ents } : v;
  });
}
