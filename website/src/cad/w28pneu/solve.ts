/**
 * Vlna 28, LT28-03 – řešení soustavy v čase pro tuhé úlohy (malý objem za velkým ventilem): lineárně implicitní metoda 2. řádu
 * s řízenou délkou kroku (Shampine, Reichelt: The MATLAB ODE Suite, 1997, ode23s). O vzduchu nic neví – stejně poslouží hydraulice
 * a systémové simulaci (LT28-02, 06). Zachovává lineární bilance (součet hmot) na zaokrouhlení.
 *
 * Skoky (přestavení ventilu, náraz na doraz, utržení ze stání) jsou hlídače: funkce, která při události klesne pod nulu. Okamžik
 * se dohledá a `fire` změní stav; mezi událostmi je pravá strana hladká.
 */
export type Model = {
  /** řád velikosti každé veličiny – proti němu se měří dovolená chyba */
  scale: readonly number[];
  rhs: (t: number, y: Float64Array, dy: Float64Array) => void;
  /** hlídače událostí; záporná hodnota = nastala */
  guards?: (t: number, y: Float64Array) => number[];
  /** událost `i`: změní režim nebo stav `y`; vrátí true, když má výpočet skončit */
  fire?: (i: number, t: number, y: Float64Array) => boolean | void;
  /** nejbližší čas po `t`, kdy se mění zadání (konec přestavení ventilu) – krok ho nepřeskočí */
  next?: (t: number) => number;
  /** veličiny, na kterých pravá strana nezávisí (měřidla, počítadla) – ušetří výpočet citlivosti */
  idle?: ReadonlySet<number>;
  /** okamžik z `next` nastal: přepne zdroje, vzorkovače a časovače (LT28-06) */
  tick?: (t: number, y: Float64Array) => void;
};
export type SolveOpts = { /** metoda 4. řádu pro hladké soustavy (regulace, mechanika, obvody); bez ní 2. řád s plným útlumem pro tekutiny */ fine?: boolean; tol?: number; hmax?: number; maxSteps?: number; /** po každém přijatém kroku; true = konec */ step?: (t: number, y: Float64Array) => boolean | void };
export type SolveEnd = { t: number; y: Float64Array; why: "end" | "stop"; steps: number };

/** Kaps, Rentrop se Shampinovými koeficienty: 4 stupně, 4. řád, odhad chyby 3. řádem (Numerical Recipes, kap. 16.6) */
const K4 = {
  a: [[2], [48 / 25, 6 / 25]], at: [1, 3 / 5], x: [1 / 2, -3 / 2, 121 / 50, 29 / 250],
  c: [[-8], [372 / 25, 12 / 5], [-112 / 125, -54 / 125, -2 / 5]], b: [19 / 9, 1 / 2, 25 / 108, 125 / 108], e: [17 / 54, 7 / 36, 0, 125 / 108],
};
const D = 1 / (2 + Math.SQRT2);
const E32 = 6 + Math.SQRT2;

/** výpočet, který se na hraně nelinearity (téměř vyrovnaný tlak) zasekne na drobných krocích, se zopakuje s přísnější přesností */
export function steady<T>(tol: number, run: (tol: number, maxSteps: number) => T): T {
  for (let k = 0; k < 4; k++, tol /= 3) {
    try {
      return run(tol, 20_000 * (k + 1));
    } catch (e) {
      if (!(e instanceof Error && e.message === TOO_MANY)) throw e;
    }
  }
  return run(tol, 400_000);
}
const TOO_MANY = "solve: too many steps";

/** rozklad LU s výběrem hlavního prvku, na místě */
function lu(a: Float64Array, n: number, piv: Int32Array): void {
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i * n + k]) > Math.abs(a[p * n + k])) p = i;
    piv[k] = p;
    if (p !== k) for (let j = 0; j < n; j++) [a[k * n + j], a[p * n + j]] = [a[p * n + j], a[k * n + j]];
    const d = a[k * n + k];
    if (!d) throw new Error("solve: singular");
    for (let i = k + 1; i < n; i++) {
      const m = a[i * n + k];
      if (!m) continue;
      const q = (a[i * n + k] = m / d);
      for (let j = k + 1; j < n; j++) a[i * n + j] -= q * a[k * n + j];
    }
  }
}
function back(a: Float64Array, n: number, piv: Int32Array, b: Float64Array): void {
  for (let k = 0; k < n; k++) if (piv[k] !== k) [b[k], b[piv[k]]] = [b[piv[k]], b[k]];
  for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) b[i] -= a[i * n + j] * b[j];
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) b[i] -= a[i * n + j] * b[j];
    b[i] /= a[i * n + i];
  }
}

export function solveTime(m: Model, y0: ArrayLike<number>, t0: number, tEnd: number, o: SolveOpts = {}): SolveEnd {
  const n = y0.length;
  const tol = o.tol ?? 1e-4;
  const vec = () => new Float64Array(n);
  const fine = !!o.fine;
  const pow = fine ? (e: number) => e ** -0.25 : (e: number) => 1 / Math.cbrt(e);
  const G = Array.from({ length: fine ? 4 : 0 }, vec) as [Float64Array, Float64Array, Float64Array, Float64Array];
  const [g1, g2, g3, g4] = G;
  let y = Float64Array.from(y0);
  let [f0, f1, f2, k1, k2, k3, yn, yt] = Array.from({ length: 8 }, vec);
  const dfdt = vec();
  const W = new Float64Array(n * n);
  const J = new Float64Array(n * n);
  const piv = new Int32Array(n);
  const { scale, rhs } = m;
  const guards = m.guards ?? (() => []);
  const span = tEnd - t0;
  const hmax = o.hmax ?? span / 20;
  let t = t0;
  let steps = 0;
  let h = Math.min(hmax, span * 1e-6, 1e-6);
  const out = (why: SolveEnd["why"]): SolveEnd => ({ t, y, why, steps });
  /** události, které platí už teď (počáteční stav, následek jiné události) */
  const settle = (): boolean => {
    for (let k = 0; k < 40; k++) {
      const i = guards(t, y).findIndex((g) => g < 0);
      if (i < 0) return false;
      if (m.fire!(i, t, y)) return true;
    }
    throw new Error("solve: events do not settle");
  };
  if (settle()) return out("stop");
  if (o.step?.(t, y)) return out("stop");
  // zbytek pod zaokrouhlením času (konec úseku těsně za skokem v zadání) se už nepočítá
  while (tEnd - t > 4e-15 * Math.max(1, Math.abs(t))) {
    if (++steps > (o.maxSteps ?? 60_000)) throw new Error(TOO_MANY);
    const brk = Math.min(tEnd, m.next?.(t) ?? Infinity);
    rhs(t, y, f0);
    for (let j = 0; j < n; j++) {
      if (m.idle?.has(j)) continue;
      const d = 1e-7 * Math.max(Math.abs(y[j]), scale[j]);
      const keep = y[j];
      y[j] = keep + d;
      const real = y[j] - keep;
      rhs(t, y, f1);
      y[j] = keep;
      for (let i = 0; i < n; i++) J[i * n + j] = (f1[i] - f0[i]) / real;
    }
    const dt = Math.min(1e-7 * span, 0.1 * (brk - t));
    rhs(t + dt, y, f1);
    for (let i = 0; i < n; i++) dfdt[i] = (f1[i] - f0[i]) / dt;
    const g0 = guards(t, y);
    for (;;) {
      let last = false;
      h = Math.min(h, hmax);
      if (t + h >= brk - 1e-3 * h) {
        h = brk - t;
        last = true;
      }
      if (!(h > 1e-15 * Math.max(1, Math.abs(t)))) throw new Error("solve: step too small");
      let err = 0;
      const far = (i: number) => tol * Math.max(Math.abs(y[i]), Math.abs(yn[i]), scale[i]);
      if (fine) {
        for (let i = 0; i < n * n; i++) W[i] = -J[i];
        for (let i = 0; i < n; i++) W[i * n + i] += 2 / h;
        lu(W, n, piv);
        for (let s = 0; s < 4; s++) {
          // stupeň 4 bere pravou stranu stupně 3
          const f = s ? f1 : f0;
          if (s === 1 || s === 2) {
            for (let i = 0; i < n; i++) yt[i] = y[i] + K4.a[s - 1][0] * g1[i] + (s > 1 ? K4.a[1][1] * g2[i] : 0);
            rhs(t + K4.at[s - 1] * h, yt, f1);
          }
          for (let i = 0; i < n; i++) {
            let v = f[i] + h * K4.x[s] * dfdt[i];
            for (let k = 0; k < s; k++) v += (K4.c[s - 1][k] * G[k][i]) / h;
            G[s][i] = v;
          }
          back(W, n, piv, G[s]);
        }
        for (let i = 0; i < n; i++) yn[i] = y[i] + K4.b[0] * g1[i] + K4.b[1] * g2[i] + K4.b[2] * g3[i] + K4.b[3] * g4[i];
        for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(K4.e[0] * g1[i] + K4.e[1] * g2[i] + K4.e[3] * g4[i]) / far(i));
      } else {
        for (let i = 0; i < n * n; i++) W[i] = -h * D * J[i];
        for (let i = 0; i < n; i++) W[i * n + i] += 1;
        lu(W, n, piv);
        for (let i = 0; i < n; i++) k1[i] = f0[i] + h * D * dfdt[i];
        back(W, n, piv, k1);
        for (let i = 0; i < n; i++) yt[i] = y[i] + 0.5 * h * k1[i];
        rhs(t + 0.5 * h, yt, f1);
        for (let i = 0; i < n; i++) k2[i] = f1[i] - k1[i];
        back(W, n, piv, k2);
        for (let i = 0; i < n; i++) yn[i] = y[i] + h * (k2[i] += k1[i]);
        // na hraně zadání se pravá strana bere zleva
        rhs(last ? t + h * (1 - 1e-9) : t + h, yn, f2);
        for (let i = 0; i < n; i++) k3[i] = f2[i] - E32 * (k2[i] - f1[i]) - 2 * (k1[i] - f0[i]) + h * D * dfdt[i];
        back(W, n, piv, k3);
        for (let i = 0; i < n; i++) err = Math.max(err, Math.abs((h / 6) * (k1[i] - 2 * k2[i] + k3[i])) / far(i));
      }
      if (!(err <= 1)) {
        h *= Number.isFinite(err) ? Math.max(0.1, 0.8 * pow(err)) : 0.1;
        continue;
      }
      // událost uvnitř kroku: okamžik půlením nad spojitým výstupem metody
      let ends = false;
      const at = (s: number, to: Float64Array): Float64Array => {
        if (fine) {
          // kubický výstup z obou konců kroku
          if (!ends) rhs(t + h, yn, f2);
          ends = true;
          const [q, r] = [s * s * (3 - 2 * s), s * (1 - s)];
          for (let i = 0; i < n; i++) to[i] = y[i] + q * (yn[i] - y[i]) + h * r * ((1 - s) * f0[i] - s * f2[i]);
          return to;
        }
        const [a, b] = [(s * (1 - s)) / (1 - 2 * D), (s * (s - 2 * D)) / (1 - 2 * D)];
        for (let i = 0; i < n; i++) to[i] = y[i] + h * (a * k1[i] + b * k2[i]);
        return to;
      };
      const hit = (g: number[]) => g.some((v, i) => v < 0 && !(g0[i] < 0));
      let s = 1;
      let found = -1;
      if (hit(guards(t + h, yn))) {
        let lo = 0;
        for (let k = 0; k < 50 && s - lo > 1e-12; k++) {
          const mid = (lo + s) / 2;
          if (hit(guards(t + mid * h, at(mid, yt)))) s = mid;
          else lo = mid;
        }
        if (s < 1) yn.set(at(s, yt));
        found = guards(t + s * h, yn).findIndex((v, i) => v < 0 && !(g0[i] < 0));
        last = false;
      }
      t = s < 1 ? t + s * h : last ? brk : t + h;
      [y, yn] = [yn, y];
      if (s === 1) h *= Math.min(5, 0.8 * pow(Math.max(err, 1e-6)));
      if (o.step?.(t, y)) return out("stop");
      // hlídač po zaokrouhlení času přesně na nule: dohledaná událost platí, jinak by se hledala donekonečna na místě
      const miss = found >= 0 && !guards(t, y).some((g) => g < 0);
      if (miss && m.fire!(found, t, y)) return out("stop");
      const ev = miss || guards(t, y).some((g) => g < 0);
      if (settle()) return out("stop");
      if (ev) {
        // po události začni opatrně: pravá strana se změnila skokem
        h = Math.min(h, 1e-5 * Math.max(1e-3, hmax) * 20);
        if (o.step?.(t, y)) return out("stop");
      } else if (last) h = Math.min(h, hmax / 100);
      if (last && m.tick && t < tEnd) {
        m.tick(t, y);
        if (settle()) return out("stop");
        h = Math.min(h, 0.02 * ((m.next?.(t) ?? Infinity) - t));
        if (o.step?.(t, y)) return out("stop");
      }
      break;
    }
  }
  return out("end");
}
