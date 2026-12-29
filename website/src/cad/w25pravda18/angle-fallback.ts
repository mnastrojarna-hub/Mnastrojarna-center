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
    // KT28-10: vrchol úhlu dál od šikmé hrany, než je polovina její délky → oblouk přes půl listu; čitelnější je myšlené rameno z jejího rohu
    const [bu, bw] = [lineU(own.a, own.b), lineU(best.e.a, best.e.b)];
    const sin = bu && bw ? Math.abs(bu[0] * bw[1] - bu[1] * bw[0]) : 0;
    if (sin > 1e-6 && distLine(best.V, best.e) / sin > 0.5 * L) continue;
    const V = best.V;
    const [o1, o2]: [P2, P2] = Math.hypot(own.a[0] - V[0], own.a[1] - V[1]) < 1e-9 ? [own.a, own.b] : [own.b, own.a];
    const E = best.e;
    const [e1, e2]: [P2, P2] = Math.hypot(E.a[0] - V[0], E.a[1] - V[1]) <= Math.hypot(E.b[0] - V[0], E.b[1] - V[1]) ? [E.a, E.b] : [E.b, E.a];
    const u = lineU(o1, o2)!;
    const wv = lineU(e1, e2)!;
    return [[o1, o2], u[0] * wv[0] + u[1] * wv[1] >= 0 ? [e1, e2] : [e2, e1]];
  }
  // KT28-10: v pohledu žádná hrana rovnoběžná s osou není (obrys ze samých šikmých hran, šikmá trubka) – druhé rameno je krátká
  // úsečka ve směru osy z rohu šikmé hrany (ISO 129-1: úhel k vynesené přímce); vazba ramene je „h“ (virtualArm)
  const o = lineU(own.a, own.b);
  const w = axes[0];
  if (!o || !w || par(o, w)) return null;
  // roh s menším y = v pohledu výš: oblouk a číslo vyjdou spíš vně dílu
  const [o1, o2]: [P2, P2] = own.a[1] <= own.b[1] ? [own.a, own.b] : [own.b, own.a];
  const u = lineU(o1, o2)!;
  const sg = u[0] * w[0] + u[1] * w[1] >= 0 ? 1 : -1;
  const l = Math.min(0.5, L / 4);
  return [[o1, o2], [o1, [o1[0] + sg * w[0] * l, o1[1] + sg * w[1] * l]]];
}

/**
 * Myšlené rameno úhlové kóty: vodorovná nebo svislá úsečka vedená z konce druhého (skutečného) ramene. Vrací ji posazenou na
 * nynější polohu toho konce (změna modelu), nebo null = rameno takové není.
 */
export function virtualArm(arm: readonly [P2, P2], other: readonly [P2, P2] | null, tol: number): [P2, P2] | null {
  const u = lineU(arm[0], arm[1]);
  if (!u || !other || (Math.abs(u[0]) > 1e-6 && Math.abs(u[1]) > 1e-6)) return null;
  const c = other.find((p) => Math.hypot(p[0] - arm[0][0], p[1] - arm[0][1]) <= tol);
  return c ? [c, [c[0] + arm[1][0] - arm[0][0], c[1] + arm[1][1] - arm[0][1]]] : null;
}
