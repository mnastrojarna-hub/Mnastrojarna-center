/**
 * Hlášení agenta z výkresu půlené pánve, víka a klínku ventilu: celkový rozměr poloviny válce je dán jeho poloměrem (výška 29,5 =
 * R29,5, šířka 59 = 2 × R29,5). Kontrola úplnosti ho přesto žádala a doplněná kóta byla vzápětí „duplicitní“ (ISO 129-1:
 * každý rozměr jen jednou) – agent neměl jak vyhovět oběma. Rozměr se proto uzná, když oba jeho konce určuje okótovaná
 * válcová plocha: konec je buď její vrchol (povrchová přímka, které plocha opravdu dosahuje), nebo rovina její osou.
 * Totéž platí pro vrchol, který odebral výřez po obvodu – 31,78 přes hrany oken klece není rozměr k výrobě.
 */
import { axisOf, isMissing, type DimReq } from "../dim-complete";
import { tr } from "../i18n";
import type { GCyl, GPlane } from "../drawing-dims-geom";
import type { Vec3 } from "../types";

const TOL = 5e-3;

/** položky celkových rozměrů, které plynou z okótovaných R / Ø, dostanou stav „ok“ */
export function roundOverall(reqs: readonly DimReq[], bbox: readonly [Vec3, Vec3] | null, planes: readonly GPlane[] = []): void {
  if (!bbox) return;
  const open = reqs.filter((q) => q.id.startsWith("overall:") && isMissing(q) && q.axis !== undefined);
  if (!open.length) return;
  const known: { c: GCyl; q: DimReq }[] = reqs.flatMap((q) => (q.kind === "size" && q.status === "ok" && !q.id.startsWith("overall:") ? (q.brepGeom?.cyls ?? []).map((c) => ({ c, q })) : []));
  for (const q of open) {
    const k = q.axis!;
    const [lo, hi] = [bbox[0][k], bbox[1][k]];
    // vrchol plochy na ose k (jen když tam plocha opravdu je); osa plochy kolmá na k
    const tops = known.flatMap(({ c, q: by }) => {
      const a = axisOf(c.dir);
      if (!a || a.k === k || !c.ext || !c.box) return [];
      // vrchol odebraný výřezem (klec s okny: 31,78 místo Ø32) – konec drží hrana výřezu na téže ploše, ne rovina kolmá na osu k
      const nicked = (e: number) => Math.abs(e - c.p[k]) < c.r - TOL && Math.abs(e - c.p[k]) > 0.9 * c.r && !planes.some((p) => Math.abs(p.n[k]) > 0.999 && Math.abs(p.c[k] - e) <= TOL);
      return [lo, hi].flatMap((e) => ((Math.abs(Math.abs(e - c.p[k]) - c.r) <= TOL || nicked(e)) && Math.abs((e === lo ? c.box![0] : c.box![1])[k] - e) <= TOL ? [{ e, mid: c.p[k], by }] : []));
    });
    for (const t of tops) {
      const other = t.e === lo ? hi : lo;
      const end = tops.find((x) => x.e === other && Math.abs(x.mid - t.mid) <= TOL);
      if (!end && Math.abs(other - t.mid) > TOL) continue;
      q.status = "ok";
      delete q.why;
      q.anns = [...new Set([...(q.anns ?? []), ...(t.by.anns ?? []), ...(end?.by.anns ?? [])])];
      break;
    }
  }
}

/**
 * Díra souosá s okótovaným zaobleným koncem (oko táhla: R35 a v jeho středu Ø20): poloha osy od vrcholu oblouku se rovná poloměru –
 * kóta „35“ vedle „R35“ je týž rozměr podruhé. Poloha se uzná, když vrchol oblouku leží na kraji dílu; jinak ho nic nedrží.
 */
export function roundCentre(reqs: readonly DimReq[], bbox: readonly [Vec3, Vec3] | null): void {
  if (!bbox) return;
  const open = reqs.filter((q) => q.kind === "pos" && isMissing(q) && q.hole && q.axis !== undefined && q.point && !q.functional);
  if (!open.length) return;
  const known = reqs.flatMap((q) => (q.kind === "size" && q.status === "ok" && q.entity?.t === "round" ? (q.brepGeom?.cyls ?? []).map((c) => ({ c, q })) : []));
  for (const q of open) {
    const k = q.axis!;
    const hit = known.find(({ c }) => {
      const a = axisOf(c.dir);
      if (!a || a.k !== q.hole!.ka || !c.ext || !c.box) return false;
      if ([0, 1, 2].some((i) => i !== a.k && Math.abs(c.p[i] - q.point![i]) > TOL)) return false;
      return [0, 1].some((s) => Math.abs(Math.abs(bbox[s][k] - c.p[k]) - c.r) <= TOL && Math.abs(c.box![s][k] - bbox[s][k]) <= TOL);
    });
    if (!hit) continue;
    q.status = "ok";
    q.why = tr("souosá se zaoblením R{0}", String(Math.round(hit.c.r * 1000) / 1000).replace(".", ","));
    q.anns = [...new Set([...(q.anns ?? []), ...(hit.q.anns ?? [])])];
  }
}
