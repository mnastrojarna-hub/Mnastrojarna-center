/**
 * Vlna 25 kolo 8 (A21, stopa a21e – cizí agent kola 7, T04): začátek díry „v x y“ / „polárně“ bez z na čele se zubením
 * (Hirth, drážky). Dřív začínala díra v nejvyšším bodě povrchu PŘESNĚ V OSE díry – v ose ležela drážka, díra začala na dně
 * drážky (Z 67 místo čela Z 70) a hloubka ↧10 se měřila ode dna drážky: model měl díru o 3 mm hlubší, než říká zadání
 * („hloubka 10 na čele náboje“), a A21 hlásilo NESHODU 12,733 ≠ 10.
 *
 * Teď: povrch na OBVODU díry rovný (dno kapsy, deska vedle náboje) → díra začíná tam jako dřív. Obvod nerovný (díra
 * protíná drážky / zuby) → díra začíná na ROVINĚ ČELA: povrch v tom místě na tělese bez odebírajících prvků (drážky, díry,
 * kapsy potlačené – tvar, do kterého se zubení řezalo; Hirth: čelo Z 70 z profilu náboje). Když nejde postavit, nejvyšší bod
 * obvodu. Když se začátek liší od povrchu v ose, protokol to vypíše (nic tiše).
 */
import type { Feature } from "../types";

type Mesh = { vertices: Float32Array | number[]; triangles: Uint32Array | number[] } | null | undefined;
type TopAt = (mesh: Mesh, axis: "X" | "Y" | "Z", u: number, v: number) => number | null;

export function rimTop(mesh: Mesh, axis: "X" | "Y" | "Z", u: number, v: number, r: number, topAt: TopAt): { h: number | null; axisH: number | null; textured: boolean } {
  const axisH = topAt(mesh, axis, u, v);
  if (!(r > 0)) return { h: axisH, axisH, textured: false };
  let h = axisH;
  let lo: number | null = axisH;
  const rr = r * (1 - 1e-4);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * 2 * Math.PI;
    const z = topAt(mesh, axis, u + rr * Math.cos(a), v + rr * Math.sin(a));
    // bod obvodu mimo těleso (díra na kraji) začátek neurčuje
    if (z === null) continue;
    if (h === null || z > h) h = z;
    if (lo === null || z < lo) lo = z;
  }
  return { h, axisH, textured: h !== null && lo !== null && h - lo > 1e-3 };
}

/** díl bez odebírajících prvků (řezy, díry, pole a zrcadlení jen z nich) – „rovina čela“ před zubením */
export function stockDoc<D extends { features: readonly Feature[] }>(doc: D): D {
  const cut = new Set<string>();
  const isCut = (f: Feature): boolean => f.type === "hole" || (f as { mode?: string }).mode === "cut";
  for (const f of doc.features) {
    if (isCut(f)) cut.add(f.id);
    else if (f.type === "pattern" || f.type === "mirror") {
      const ids = (f as { featureIds?: string[] }).featureIds?.length ? (f as { featureIds: string[] }).featureIds : "featureId" in f ? [(f as { featureId: string }).featureId] : [];
      if (ids.length && ids.every((x) => cut.has(x))) cut.add(f.id);
    }
  }
  return { ...doc, features: doc.features.map((f) => (cut.has(f.id) ? { ...f, suppressed: true } : f)) };
}
