/**
 * Doplňky výkresu z modelu, bod 2: úhel a poloha šikmých ploch už v nově založeném listu s Chytrými kótami. Plánovač kót
 * šikmé roviny neplánuje; dosud je doplnil jen příkaz `výkres dokótovat` / Kontrola kót. Tady se tatáž kontrola a tentýž
 * návrh pustí hned nad hotovým listem, omezené na šikmé plochy; kóty nesou klíč `auto`, takže se po změně modelu přegenerují
 * a smazané se nevracejí jako ostatní Chytré kóty.
 */
import { clearAngles } from "../w28klikani/clear-angles";
import { proj, type Cam, type DrawingOptions, type DrawingResult } from "../drawing";
import { brepRequirements, featureNames } from "../dim-brep";
import type { SmartDims } from "../drawing-dims";
import type { PartGeom } from "../drawing-dims-geom";
import type { DimReq } from "../dim-complete";
import { fillDims } from "../drawing-dimcheck";
import type { CadDoc, DrawingAnnotation, Vec2, Vec3 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

/** nejvýš tolik šikmých ploch se kótuje samo – odlitky a volné tvary by list zaplnily úhly */
const MAX_PLANES = 8;
const slantId = (q: Pick<DimReq, "id">) => q.id.startsWith("brep:obl:") || q.id.startsWith("brep:oblpos:");
const tilted = (n: readonly number[]) => n.filter((v) => Math.abs(v) > 1e-4).length > 1;

/**
 * Rohy, kde šikmé plochy začínají (souřadnice pohledu, ve kterém jsou vidět jako čára), podle osy pohledu, ve které se mají
 * okótovat. Jedna poloha na plochu – s úhlem ji určuje úplně (u odvozeného úhlu poloha obou rohů místo úhlu); přednost má vodorovná, roh na kraji dílu nese celkový rozměr.
 */
export function slantCorners(g: PartGeom, doc: CadDoc, views: readonly { key: string; cam: Cam }[]): { view: string; pts: [Vec2[], Vec2[]] }[] {
  if (doc.kind === "assembly" || doc.kind === "draft") return [];
  const n = g.planes.filter((p) => tilted(p.n)).length;
  if (!n || n > MAX_PLANES) return [];
  const out = new Map<string, [Vec2[], Vec2[]]>();
  try {
    const reqs = brepRequirements(g, [], g.bbox, featureNames(doc)).reqs;
    const byLen = reqs.flatMap((q) => q.byLen ?? []);
    for (const q of reqs) {
      if (!q.id.startsWith("brep:oblpos:") || !q.oblPos?.length) continue;
      // odvozený úhel (30,96°): plochu určují délky obou rohů, úhel se nekótuje
      const both = q.oblPos.filter((x) => byLen.some((y) => y.k === x.k && y.o.k === x.o.k && Math.abs(y.c - x.c) < 1e-6 && Math.abs(y.o.c - x.o.c) < 1e-6));
      const cand = q.oblPos.map(({ k, c, o }) => {
        const p: Vec3 = [0, 0, 0];
        p[k] = c;
        p[o.k] = o.c;
        const v = views.find((x) => x.key !== "section" && Math.abs(x.cam.d[3 - k - o.k]) > 0.999);
        return v ? { v, p: proj(v.cam, p), axis: (Math.abs(v.cam.x[k]) > 0.999 ? 0 : 1) as 0 | 1 } : null;
      });
      const one = cand.find((x) => x?.axis === 0) ?? cand.find((x) => x);
      for (const c of both.length ? cand : [one]) {
        if (!c) continue;
        const e = out.get(c.v.key) ?? [[], []];
        e[c.axis].push(c.p);
        out.set(c.v.key, e);
      }
    }
  } catch (bug0) {
    noteBug(bug0, "slant-dims.slantCorners");
    return [];
  }
  return [...out].map(([view, pts]) => ({ view, pts }));
}

export function withSlantDims<T extends DrawingResult & { smart?: SmartDims }>(doc: CadDoc, out: T, brep: PartGeom | undefined, opts: Partial<DrawingOptions>): T {
  const smart = out.smart;
  if (!smart?.annotations.length || !brep || doc.kind === "assembly" || doc.kind === "draft") return out;
  const n = brep.planes.filter((p) => tilted(p.n)).length;
  if (!n || n > MAX_PLANES) return out;
  try {
    const f = fillDims(doc, { ...out, brep }, smart.annotations, opts, { only: slantId, passes: 2 });
    if (!f.added.length) return out;
    const key = new Map<DrawingAnnotation, string>();
    const seen = new Map<string, number>();
    for (const x of f.added) {
      const k = x.item.id.startsWith("brep:obl:") ? `slant:ang:${x.item.id.slice(9)}` : `slant:pos:${"XYZ"[x.item.axis ?? 0]}`;
      const i = (seen.get(k) ?? 0) + 1;
      seen.set(k, i);
      key.set(x.ann, i > 1 ? `${k}#${i}` : k);
    }
    const anns = clearAngles(out, f.anns, new Set(f.added.map((x) => x.ann.id)));
    f.added.forEach((x) => key.set(anns.find((a) => a.id === x.ann.id) ?? x.ann, key.get(x.ann)!));
    const annotations = anns.map((a, i) => (a.auto ? a : { ...a, auto: key.get(a) ?? `slant:${i}` }));
    return { ...out, smart: { ...smart, annotations } };
  } catch {
    return out; // kóty navíc nesmí shodit list – chybějící ohlásí kontrola kót
  }
}
