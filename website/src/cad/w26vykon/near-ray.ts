/**
 * Předvýběr komponent pro najetí myší a výběr ve velké sestavě (vlna 26, A3/A6): místo procházení všech komponent (30 000
 * výskytů šroubu × jejich vrcholy) se nejdřív jen z obalových koulí najdou ty, kterými paprsek pod kurzorem prochází nebo je
 * míjí nejvýš o daný počet pixelů. Čistá čísla – 30 000 koulí projde za zlomek milisekundy.
 */
export type RayLike = { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } };

/**
 * Indexy koulí (`c` po trojicích, `r`), které paprsek míjí nejvýš o `pad` jednotek + `padPerDist` × vzdálenost po paprsku
 * (perspektiva: 10 px u vzdáleného dílu je víc milimetrů). `skip` = nulové poloměry (prázdná geometrie) se přeskočí.
 */
export function nearRay(n: number, c: Float32Array, r: Float32Array, ray: RayLike, pad = 0, padPerDist = 0): number[] {
  const out: number[] = [];
  const { x: ox, y: oy, z: oz } = ray.origin;
  const { x: dx, y: dy, z: dz } = ray.direction;
  for (let i = 0; i < n; i++) {
    const rad = r[i];
    if (!(rad >= 0)) continue;
    const x = c[i * 3] - ox;
    const y = c[i * 3 + 1] - oy;
    const z = c[i * 3 + 2] - oz;
    const t = x * dx + y * dy + z * dz;
    if (t < -rad - pad) continue; // za kamerou
    const lim = rad + pad + Math.max(0, t) * padPerDist;
    if (x * x + y * y + z * z - t * t <= lim * lim) out.push(i);
  }
  return out;
}
