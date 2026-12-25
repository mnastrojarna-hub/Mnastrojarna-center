/**
 * Vlna 26 N21-05: šrafa se po zrcadlení a přesunu ztratila. Kopie šrafy (zrcadlit, kopírovat, pole, vložení výkresu) si nechala
 * odkaz na hranici ORIGINÁLU; jakmile se s hranicí pohnulo, přepočet asociativní šrafy vzal kopii smyčky originálu – dvě šrafy
 * ležely na sobě a zrcadlená polovina řezu zůstala prázdná (v datech, proto ji opakoval i tisk).
 *
 *  - `relink`: kopie ukazuje na zkopírovanou hranici; hranice nezkopírovaná (celá) = šrafa bez asociativity, smyčky zůstávají;
 *  - `loopsMatch`: před přepočtem se ověří, že šrafa ke své hranici opravdu patřila (soubory uložené starší verzí).
 */
import type { DraftEntity } from "../draft/model";
import type { DHatch } from "../draft/annot/types";
import { loopArea, loopPolygon } from "../draft/annot/patterns";

type Loops = DHatch["loops"];

/** odkazy šrafy podle mapy starý → nový objekt; chybí-li kterýkoli, asociativita se zruší (smyčky se nemění) */
export function relink(e: DraftEntity, ids: ReadonlyMap<string, string>): DraftEntity {
  const b = (e as { boundary?: unknown }).boundary;
  if (e.type !== "hatch" || !Array.isArray(b)) return e;
  const to = (b as string[]).map((x) => ids.get(x));
  const rest = { ...e } as DraftEntity & { boundary?: string[] };
  delete rest.boundary;
  return to.length && to.every((x) => x) ? ({ ...rest, boundary: to as string[] } as DraftEntity) : (rest as DraftEntity);
}

/** přesun / otočení na místě: šrafa, jejíž hranice se nepohnula s ní, přestává být asociativní */
export function unlinkIfAlone(e: DraftEntity, moved: ReadonlySet<string>): DraftEntity {
  const b = (e as { boundary?: string[] }).boundary;
  return e.type === "hatch" && b?.length && !b.every((x) => moved.has(x)) ? relink(e, new Map()) : e;
}

function measure(l: Loops): { area: number; box: [number, number, number, number] } {
  let area = 0;
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const x of l) {
    area += Math.abs(loopArea(x.pts, x.bulges));
    for (const [px, py] of loopPolygon(x.pts, x.bulges)) {
      box[0] = Math.min(box[0], px);
      box[1] = Math.min(box[1], py);
      box[2] = Math.max(box[2], px);
      box[3] = Math.max(box[3], py);
    }
  }
  return { area, box };
}

/** popisují dvoje smyčky tutéž oblast (plocha a obálka s přesností zobrazení)? */
export function loopsMatch(a: Loops, b: Loops): boolean {
  const p = measure(a);
  const q = measure(b);
  const size = Math.max(p.box[2] - p.box[0], p.box[3] - p.box[1], q.box[2] - q.box[0], q.box[3] - q.box[1], 1e-9);
  return p.box.every((v, i) => Math.abs(v - q.box[i]) <= size * 1e-3) && Math.abs(p.area - q.area) <= size * size * 1e-3;
}
