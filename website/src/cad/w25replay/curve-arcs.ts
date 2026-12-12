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
import { arcExplained } from "../drawing-free-arcs";
import { isFreeform } from "../dim-freeform";

export function markCurveArcs(views: PlacedView[], g: PartGeom | undefined): PlacedView[] {
  if (!g || (g.others ?? []).some(isFreeform)) return views;
  return views.map((v) => {
    if (!v.cam || !v.ents?.some((e) => e.t === "arc" && e.fit && !e.free)) return v;
    let hit = false;
    const ents = v.ents.map((e) => {
      if (e.t !== "arc" || !e.fit || e.free || arcExplained(v.cam!, e, g)) return e;
      hit = true;
      return { ...e, free: true as const, xcurve: true as const };
    });
    return hit ? { ...v, ents } : v;
  });
}
