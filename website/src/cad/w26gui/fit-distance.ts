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
