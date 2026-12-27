/**
 * Vlna 25 kolo 18 (pravda): `výkres dokótovat` a úhel šikmé plochy (z fronty hlášení 38× STOP „úhel nejde okótovat
 * automaticky“). Návrh úhlové kóty (dim-angles.ts) chtěl VIDITELNOU hranu šikmé plochy a hranu rovnoběžnou s osou se
 * SPOLEČNÝM rohem. Šikmá kapsa (stěny uvnitř materiálu – v pohledu skryté), šikmá plocha navazující na zaoblení nebo na
 * hranu bez společného rohu → žádný návrh, kontrola ale úhel chtěla → STOP. Náhradní výběr: hrana šikmé plochy i skrytá,
 * druhé rameno = nejbližší hrana rovnoběžná s osou modelu (i bez společného rohu – úhel mezi přímkami, rameno k prodloužení).
 */
type Seg = { a: [number, number]; b: [number, number]; hidden?: boolean };
type P2 = [number, number];

const lineU = (a: P2, b: P2): P2 | null => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return l < 1e-9 ? null : [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
const par = (u: P2, w: P2) => Math.abs(u[0] * w[1] - u[1] * w[0]) < 1e-6;
/** vzdálenost bodu od přímky úsečky */
const distLine = (p: P2, s: Seg) => {
  const u = lineU(s.a, s.b);
  return u ? Math.abs(u[0] * (p[1] - s.a[1]) - u[1] * (p[0] - s.a[0])) : Infinity;
};

/**
 * Ramena úhlové kóty šikmé plochy: `own` = hrana šikmé plochy (i skrytá), `axes` = směry os modelu v rovině pohledu (přednostní
 * první). Vrací [l1, l2] v souřadnicích pohledu (y dolů) orientované k ostrému úhlu, nebo null.
 */
export function angleArmsFallback(own: Seg, segs: readonly Seg[], axes: readonly P2[]): [[P2, P2], [P2, P2]] | null {
  const L = Math.hypot(own.b[0] - own.a[0], own.b[1] - own.a[1]);
  for (const w of axes) {
    let best: { e: Seg; V: P2; d: number } | null = null;
    for (const e of segs) {
      if (e === own) continue;
      const m = lineU(e.a, e.b);
      if (!m || !par(m, w)) continue;
      // roh šikmé hrany nejblíž přímce hrany (u společného rohu 0); viditelná hrana má přednost před skrytou
      const V = [own.a, own.b].sort((p, q) => distLine(p, e) - distLine(q, e))[0];
      const d = distLine(V, e) + (e.hidden ? 1.5 * L : 0); // vlna 27: vzdálená viditelná hrana dala vrchol úhlu mimo pohled a ramena přes celý list
      if (!best || d < best.d - 1e-6) best = { e, V, d };
    }
    if (!best) continue;
    const V = best.V;
    const [o1, o2]: [P2, P2] = Math.hypot(own.a[0] - V[0], own.a[1] - V[1]) < 1e-9 ? [own.a, own.b] : [own.b, own.a];
    const E = best.e;
    const [e1, e2]: [P2, P2] = Math.hypot(E.a[0] - V[0], E.a[1] - V[1]) <= Math.hypot(E.b[0] - V[0], E.b[1] - V[1]) ? [E.a, E.b] : [E.b, E.a];
    const u = lineU(o1, o2)!;
    const wv = lineU(e1, e2)!;
    return [[o1, o2], u[0] * wv[0] + u[1] * wv[1] >= 0 ? [e1, e2] : [e2, e1]];
  }
  return null;
}
