/**
 * Vlna 25 kolo 18 (pravda, AG1-03): otevřené odlehčení × průchozí díra – JEDNO kritérium pro dokótovat i kontrolu kót.
 *
 * Odebraný válec, který vychází přes okraj příruby (odlehčení, výřez), nechá v tělese jen část válcové plochy. Kontrola kót
 * (dim-brep.ts) ho podle úhlu plochy kolem osy bere jako oblouk R; popis díry (drawing-prim.ts) ho dřív bral jako díru
 * „Ø skrz“ – dokótovat pak dal Ø68,2 skrz, kontrola chtěla R34,1 a doplnit ho odmítla jako duplicitu (smyčka STOP).
 * Díra = souosé úseky vnitřní válcové plochy téhož poloměru pokrývají aspoň 3/4 obvodu (práh dim-brep FULL).
 */
import type { GCyl, PartGeom } from "../drawing-dims-geom";

/** práh „celý válec“ – stejný jako v kontrole kót (dim-brep.ts) */
export const FULL_SWEEP = 1.5 * Math.PI;

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axisDist = (q: readonly number[], c: GCyl) => {
  const w = [q[0] - c.p[0], q[1] - c.p[1], q[2] - c.p[2]];
  const k = dot(w, c.dir);
  return Math.hypot(w[0] - c.dir[0] * k, w[1] - c.dir[1] * k, w[2] - c.dir[2] * k);
};

/** úhel, který válcová plocha díry (a její souosé úseky téhož poloměru) skutečně pokrývá kolem osy [rad] */
export function boreSweep(g: Pick<PartGeom, "cyls">, c: GCyl): number {
  const grp = g.cyls.filter((x) => x.ext === c.ext && Math.abs(x.r - c.r) < 1e-3 && Math.abs(Math.abs(dot(x.dir, c.dir)) - 1) < 1e-6 && axisDist(x.p, c) < 0.01);
  return Math.min(2 * Math.PI, grp.reduce((t, x) => t + (x.sweep ?? 2 * Math.PI), 0));
}

/** odebraný válec tvoří díru (ne otevřené odlehčení přes okraj) */
export const isClosedBore = (g: Pick<PartGeom, "cyls">, c: GCyl): boolean => boreSweep(g, c) >= FULL_SWEEP;

type PosReq = { id: string; kind: string; axis?: 0 | 1 | 2; point?: readonly number[]; value: number; from?: number; featureId?: string; span?: [number, number] };

/**
 * Poloha středu otevřeného odlehčení na rotačním dílu (AG1-03): střed leží mimo materiál, kraj obálky v místě odlehčení
 * chybí (odlehčení ho odebralo) – kóta od kraje dílu by visela ve vzduchu („2,058“ od kraje, nulová vodorovná vzdálenost).
 * Poloha se kótuje od osy dílu (osa vnějšího obrysového válce rovnoběžného s osou odlehčení); střed NA ose dílu je určen
 * osou dílu a samostatnou kótu nepotřebuje (požadavek odpadne). Vrací požadavky po úpravě.
 */
export function reliefPositions<Q extends PosReq>(reqs: Q[], g: Pick<PartGeom, "cyls">): Q[] {
  const out: Q[] = [];
  const reliefs = g.cyls.filter((c) => !c.ext && !isClosedBore(g, c));
  for (const q of reqs) {
    // celkový rozměr napříč rotačním dílem, který zkrátilo otevřené odlehčení (Ø160 → 154,1): je odvozený z Ø obrysu, polohy
    // a R odlehčení – samostatná kóta by byla předurčená (ISO 129-1); dřív ho kontrola chtěla a dokótovat ho nedal
    if (q.id.startsWith("overall:") && q.axis !== undefined && q.span && reliefs.length) {
      const k = q.axis;
      const L = q.span[1] - q.span[0];
      const env = g.cyls.filter((c) => c.ext && Math.abs(c.dir[k]) < 1e-6 && boreSweep(g, c) >= FULL_SWEEP).sort((a, b) => b.r - a.r)[0];
      const cut = env && L < 2 * env.r - 0.01 && reliefs.some((r) => Math.abs(Math.abs(dot(r.dir, env.dir)) - 1) < 1e-6 && Math.abs(r.p[k] - env.p[k]) + r.r > env.r - 1e-6);
      if (cut) continue;
    }
    if (!q.id.startsWith("cylpos:") || q.kind !== "pos" || q.axis === undefined || !q.point) {
      out.push(q);
      continue;
    }
    const k = q.axis;
    const P = q.point;
    // válcová plocha odlehčení: vnitřní, osa prochází bodem prvku, osa kolmá na osu kóty
    const bore = g.cyls.find((c) => !c.ext && Math.abs(c.dir[k]) < 1e-6 && axisDist(P, c) < 0.01);
    if (!bore || isClosedBore(g, bore)) {
      out.push(q);
      continue;
    }
    // obrys rotačního dílu: největší vnější téměř celý válec s osou rovnoběžnou s osou odlehčení
    const env = g.cyls
      .filter((c) => c.ext && Math.abs(Math.abs(dot(c.dir, bore.dir)) - 1) < 1e-6 && boreSweep(g, c) >= FULL_SWEEP)
      .sort((a, b) => b.r - a.r)[0];
    if (!env) {
      out.push(q);
      continue;
    }
    const axisAt = env.p[k];
    if (Math.abs(q.value - axisAt) < 1e-3) continue; // střed na ose dílu – poloha je určena osou dílu
    out.push({ ...q, from: axisAt });
  }
  return out;
}
