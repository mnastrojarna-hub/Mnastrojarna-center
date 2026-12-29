// Vlna 27 (UK27-06): z jakého úhlu a v jakém stavu se ukázky fotí (úvodní obrazovka). Klíč = id ukázky v src/cad/defaults.ts.
//  posun = podsestava → posun jen pro obrázek (rozložený stav), bez = skryté díly, rez = [osa, mez, znaménko] řez s výjimkou `krome` (`rezSk` = jen v těchto podsestavách)
export const POHLEDY = {
  // vrchní a stírací část zvednuté a říznuté v ose pásu, razníky a hledáčky celé – je vidět každý krok
  tool: { az: 28, el: 24, rez: [1, 1, -1], rezSk: /Vrchní|Stírací/, krome: /Tažník|Razník|Ohybník|Raznice|Lemovník|Hledáček|Přidržovač|Vřeteno|jednotky|kolíku|Závitník|kolo/, posun: { "Vrchní část nástroje": [0, 0, 110], "Stírací část": [0, 0, 55] }, bez: /^(Stírací pružina)$/ },
  gearbox: { az: 20, el: 30, posun: { "Víko převodovky": [0, 0, 52] } },
  weldment: { az: 28, el: 26 },
  cover: { az: 32, el: 32 },
  gearshaft: { az: 30, el: 24 },
  funnel: { az: 32, el: 30, barva: "#E8A24C" },
  tube: { az: -40, el: 24, barva: "#5B8DEF" },
  bolt: { az: -30, el: 24, matice: [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1] }, // osa čepu položená do X
};
/** položky (scripts/cad-harness/start-examples.ts fileExample) → položky obrázku */
export function scena(items, o = {}) {
  return items
    .filter((i) => !o.bez?.test(i.name))
    .map((i) => {
      const d = o.posun?.[i.path[0]];
      const matrix = d ? i.matrix.map((v, k) => (k >= 12 && k < 15 ? v + d[k - 12] : v)) : i.matrix;
      return { ...i, matrix, cut: o.rez && !o.krome?.test(i.name) && (!o.rezSk || o.rezSk.test(i.path[0])) ? [o.rez] : undefined };
    });
}
