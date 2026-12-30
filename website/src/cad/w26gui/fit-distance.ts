/**
 * Noční oprava 24. 12. (stopa gui): vzdálenost kamery pro „Přizpůsobit“ / pohled z kostky.
 *
 * Dřív `poloměr / sin(svislý úhel / 2)` – v okně na výšku (telefon) je vodorovný zorný úhel menší než svislý, model
 * přesáhl boční okraje a jeho rohy nešlo vybrat. Rozhoduje menší z obou úhlů; v okně na šířku se nic nemění.
 */
export function fitDistance(radius: number, fovDeg: number, aspect: number, margin = 1.12): number {
  const v = (fovDeg * Math.PI) / 360;
  const h = Number.isFinite(aspect) && aspect > 0 && aspect < 1 ? Math.atan(Math.tan(v) * aspect) : v;
  return (radius / Math.sin(Math.min(v, h))) * margin;
}

type V3 = readonly [number, number, number];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * MO28-02: dlouhý hřídel viděný od konce měl na obrazovce 60 px, protože vzdálenost určoval poloměr koule opsané celému
 * dílu. Když je průmět obálky do pohledu znatelně menší než ta koule, přiblíží se na průmět; jinak se nic nemění.
 *
 * `half` = půlky rozměrů obálky, `dir` = směr od modelu ke kameře. Vrací vzdálenost kamery a zvětšení pravoúhlé kamery
 * (ta hloubku dílu nepotřebuje obcházet).
 */
export function fitView(half: V3, dir: V3, up: V3, radius: number, fovDeg: number, aspect: number): { dist: number; zoom: number } {
  const sphere = fitDistance(radius, fovDeg, aspect);
  const d = unit(dir);
  const side = cross(up, d);
  if (Math.hypot(...side) < 1e-6 || !(radius > 0)) return { dist: sphere, zoom: 1 };
  const x = unit(side);
  const y = cross(d, x);
  const reach = (a: V3) => Math.abs(a[0]) * half[0] + Math.abs(a[1]) * half[1] + Math.abs(a[2]) * half[2];
  const tan = Math.tan((fovDeg * Math.PI) / 360);
  const flat = Math.max(reach(y) / tan, reach(x) / (tan * (aspect > 0 ? aspect : 1))) * 1.25;
  if (!(flat > 0) || flat > 0.7 * sphere) return { dist: sphere, zoom: 1 };
  const dist = Math.min(sphere, flat + reach(d));
  return { dist, zoom: dist / flat };
}
