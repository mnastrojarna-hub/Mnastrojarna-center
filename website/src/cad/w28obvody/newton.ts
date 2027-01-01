/**
 * Vlna 28, LT28-05 – řešení soustavy A·x + f(x) = b. Když přímá Newtonova metoda selže, zkusí se pomocné vodivosti k zemi,
 * postupné zvyšování zdrojů a nakonec ustalování v čase. Bez ustáleného výsledku se nevrací žádné číslo.
 */
import type { Device } from "./devices";
import { factorize, Singular, solveLu, type Lu } from "./linalg";
import type { Layout } from "./mna";

export type Solved = { x: Float64Array; lu: Lu; J: Float64Array };
type Opt = { gmin?: number; max?: number };
/** jedno řešení z odhadu x0; null = neustálilo se */
export function newton(A: Float64Array, q: Layout, b: Float64Array, x0: Float64Array, dev: readonly Device[], o: Opt = {}): Solved | null {
  const { n } = q;
  const x = Float64Array.from(x0);
  for (const d of dev) d.begin(x);
  for (let k = 0; k < (o.max ?? 100); k++) {
    const J = Float64Array.from(A);
    const r = Float64Array.from(b);
    for (let i = 0; i < n; i++) for (let j = 0, at = i * n; j < n; j++) if (A[at + j]) r[i] -= A[at + j] * x[j];
    let held = false;
    for (const d of dev) held = d.stamp(x, (i, f) => i >= 0 && (r[i] -= f), (i, j, g) => i >= 0 && j >= 0 && (J[i * n + j] += g), o.gmin ?? 0) || held;
    let lu: Lu;
    try {
      lu = factorize(J, n);
    } catch (e) {
      if (e instanceof Singular) return null;
      throw e;
    }
    const d = solveLu(lu, r);
    let big = 0;
    for (let i = 0; i < n; i++) {
      big = Math.max(big, Math.abs(d[i]) / ((q.kind[i] === 1 ? 1e-11 : 1e-8) + 1e-7 * Math.abs(x[i])));
      x[i] += d[i];
    }
    if (!Number.isFinite(big)) return null;
    if (big < 1 && !held) return { x, lu, J };
  }
  return null;
}

/** ustálený stav; `C` = zásobníky pro poslední možnost (ustalování v čase) */
export function operating(A: Float64Array, q: Layout, b: Float64Array, dev: readonly Device[], x0?: Float64Array, C?: Float64Array): Solved | null {
  const { n } = q;
  const zero = x0 ?? new Float64Array(n);
  const leak = (g: number) => {
    if (!g) return A;
    const M = Float64Array.from(A);
    for (let i = 0; i < q.nodes.length; i++) M[i * n + i] += g;
    return M;
  };
  /** bez pomocné vodivosti přechodů, když to jde */
  const finish = (r: Solved): Solved => newton(A, q, b, r.x, dev) ?? r;
  const direct = newton(A, q, b, zero, dev, { gmin: 1e-12 });
  if (direct) return finish(direct);
  // pomocná vodivost z každého uzlu k zemi, postupně k nule
  let at: Solved | null = null;
  let g = 1e-1;
  for (let step = 10, k = 0; k < 60; k++) {
    const r: Solved | null = newton(leak(g), q, b, at?.x ?? zero, dev, { gmin: Math.max(1e-12, g * 1e-3), max: 150 });
    if (r) {
      at = r;
      if (g < 1e-13) break;
      step = Math.min(step * 2, 100);
    } else if (at) {
      g *= step;
      step = Math.sqrt(step);
      if (step < 1.05) break;
    } else break;
    g /= step;
  }
  const last = at && newton(A, q, b, at.x, dev, { gmin: 1e-12 });
  if (last) return finish(last);
  // zdroje od nuly
  let x: Float64Array | null = new Float64Array(n);
  for (let s = 0, d = 0.05, k = 0; k < 400 && x; k++) {
    const t = Math.min(1, s + d);
    const r: Solved | null = newton(A, q, b.map((v) => v * t), x, dev, { gmin: 1e-12 });
    if (r) {
      x = r.x;
      s = t;
      if (s === 1) return finish(r);
      d = Math.min(d * 2, 0.2);
    } else if ((d /= 4) < 1e-7) x = null;
  }
  // ustalování v čase rostoucím implicitním krokem
  if (C) {
    let y = new Float64Array(n);
    for (let h = 1e-9, k = 0; k < 600; k++) {
      const M = A.map((v, i) => v + C[i] / h);
      const r = Float64Array.from(b);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) r[i] += (C[i * n + j] / h) * y[j];
        if (i < q.nodes.length) (M[i * n + i] += 1e-12 / h), (r[i] += (1e-12 / h) * y[i]);
      }
      const s = newton(M, q, r, y, dev, { gmin: 1e-12 });
      if (!s) {
        if ((h /= 8) < 1e-18) break;
        continue;
      }
      y = Float64Array.from(s.x);
      if (h > 1e6) {
        const e = newton(A, q, b, y, dev, { gmin: 1e-12 });
        return e && finish(e);
      }
      h *= 2;
    }
  }
  return null;
}

/**
 * Je ustálený stav stabilní? Implicitní krok h zesílí odchylku T = (M/h + J)⁻¹·M/h. Opakovaným umocněním vyjde, jestli T^N roste,
 * a to pro široký rozsah h: rostoucí odchylka znamená, že se skutečný obvod překlopí nebo kmitá. Norma T^N pod 1 stačí jako důkaz
 * opaku. Uzlům se přidá nepatrná kapacita, aby se poznala i vazba bez kondenzátorů.
 */
export function unstable(J: Float64Array, C: Float64Array, q: Layout): boolean {
  const { n } = q;
  const M = Float64Array.from(C);
  for (let i = 0; i < q.nodes.length; i++) M[i * n + i] += 1e-15;
  // jen neznámé, které nesou zásobu
  const mass = Array.from({ length: n }, (_, j) => j).filter((j) => Array.from({ length: n }, (_, i) => M[i * n + j]).some(Boolean));
  const m = mass.length;
  /** normalizuje na největší součet řádku, vrátí jeho logaritmus */
  const scale = (T: Float64Array): number => {
    let big = 0;
    for (let i = 0; i < m; i++) {
      let s = 0;
      for (let j = 0; j < m; j++) s += Math.abs(T[i * m + j]);
      big = Math.max(big, s);
    }
    if (big > 0) for (let i = 0; i < T.length; i++) T[i] /= big;
    return Math.log(big);
  };
  for (let h = 1e-15; h < 100; h *= 2) {
    let T = new Float64Array(m * m);
    try {
      const lu = factorize(J.map((v, i) => v + M[i] / h), n);
      for (let c = 0; c < m; c++) {
        const e = solveLu(lu, Float64Array.from({ length: n }, (_, i) => M[i * n + mass[c]] / h));
        // proudy a napětí ve srovnatelném měřítku
        for (let r = 0; r < m; r++) T[r * m + c] = (e[mass[r]] * (q.kind[mass[r]] === 1 ? 1e3 : 1)) / (q.kind[mass[c]] === 1 ? 1e3 : 1);
      }
    } catch (e) {
      if (e instanceof Singular) continue; // krok přesně na vlastní hodnotě; sousední kroky ji zachytí
      throw e;
    }
    let log = scale(T);
    for (let k = 0; k < 16 && log >= 0; k++) {
      const S = new Float64Array(m * m);
      for (let i = 0; i < m; i++)
        for (let l = 0; l < m; l++) {
          const v = T[i * m + l];
          if (v) for (let j = 0; j < m; j++) S[i * m + j] += v * T[l * m + j];
        }
      T = S;
      log = 2 * log + scale(T);
    }
    if (log / 65536 > 1e-3) return true;
  }
  return false;
}
