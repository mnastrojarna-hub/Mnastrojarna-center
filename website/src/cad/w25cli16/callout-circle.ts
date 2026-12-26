/**
 * Vlna 25 kolo 16 (CLI16-12): `překreslit` vlastního DXF výkresu MNCADu hlásil ✗ „text kóty ≠ geometrie: … text
 * 2× Ø6,8 skrz, geometrie 11“. Odkazová čára popisu zahloubené díry končí (podle zvyklosti) na VNĚJŠÍ kružnici
 * zahloubení Ø11, popis ale začíná průměrem díry Ø6,8 – čtečka vzala první zasaženou kružnici. Ze soustředných kružnic
 * v místě odkazu se teď vybere ta, jejíž průměr (po měřítku listu) nejlíp odpovídá číslu popisu.
 */
type Circle = { c: readonly [number, number]; r: number };

/** poloměry kružnic soustředných s `hit` (včetně `hit`), vzestupně */
export function concentricRadii(hit: Circle, circles: readonly Circle[]): number[] {
  const tol = Math.max(0.05, 0.01 * hit.r);
  const rs = circles.filter((k) => Math.hypot(k.c[0] - hit.c[0], k.c[1] - hit.c[1]) <= tol).map((k) => k.r);
  return [...new Set([hit.r, ...rs])].sort((a, b) => a - b);
}

/** poloměr (v jednotkách listu), jehož průměr po měřítku `k` je nejblíž hodnotě popisu `value` */
export function pickRadius(rs: readonly number[], k: number, value: number, fallback: number): number {
  if (!(k > 0) || rs.length < 2) return fallback;
  let best = fallback;
  let bd = Math.abs((2 * fallback) / k - value);
  for (const r of rs) {
    const d = Math.abs((2 * r) / k - value);
    if (d < bd - 1e-9) {
      bd = d;
      best = r;
    }
  }
  return best;
}
