// LT28-29: úchylky uložení „(−0,016/−0,034)“ nesmějí ležet přes čáry pohledu – výběr polohy znal jen texty a vlastní vynášecí
// čáru, takže úchylka odskočená od popisku „1:2“ skončila přes izometrický pohled.
import type { DText, Poly } from "../drawing";
import { segInBox } from "../drawing-overlaps";

export type DevBox = [number, number, number, number];

/** Leží některý z obdélníků textu přes hranu pohledu (kóty, výplně a obrázky se nepočítají)? */
export function crossesViewLines(polys: readonly Poly[], boxes: readonly DevBox[]): boolean {
  if (!boxes.length || !polys.length) return false;
  const all: DevBox = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
  return polys.some((p) => {
    if (p.fill || p.img || (p.layer !== "visible" && p.layer !== "thin" && !p.rev)) return false; // stejné čáry jako kontrola listu
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1];
      const b = p.pts[i];
      if ((a[0] < all[0] && b[0] < all[0]) || (a[0] > all[2] && b[0] > all[2]) || (a[1] < all[1] && b[1] < all[1]) || (a[1] > all[3] && b[1] > all[3])) continue;
      if (boxes.some((x) => segInBox(a, b, x))) return true;
    }
    return false;
  });
}

/**
 * Popisek a jeho vlastní úchylky (nad sebou písmem 2,2, nebo v jednom řádku v závorce) – není to překryv: šířka popisku je
 * v kontrole jen odhad. Stejné pravidlo má kontrola listu i hledání volné polohy; dokud ho hledání neznalo, měla každá poloha
 * s úchylkami „překryv“ a kóta zůstala přes obrys dílu.
 */
export const ownDeviation = (a: DText, b: DText): boolean => !!a.u && a.u === b.u && [a, b].some((t) => t.size === 2.2 || /^\([^()]*\/[^()]*\)$/.test(t.s));
