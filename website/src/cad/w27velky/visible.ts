/**
 * Vlna 27 (MG27-06): viditelnost čar velké sestavy. Čára dílu (už bez toho, co zakrývá díl sám) se porovná s trojúhelníky
 * ostatních dílů, které přes ni v pohledu leží blíž k pozorovateli: z překryvů vzniknou přesné zakryté úseky, ne body rastru –
 * tenký díl přes dlouhou hranu se neztratí a hranice leží na hraně zakrývajícího dílu. Čisté funkce bez jádra.
 *
 * Souřadnice pohledu: u vpravo, v dolů, z k pozorovateli.
 */
import type { Vec2 } from "../types";

/** trojúhelníky jednoho výskytu v souřadnicích pohledu (u, v, z po vrcholech); `tol` = odchylka sítě od plochy */
export type Occluder = { /** body, nebo výpočet do pole platného do dalšího volání */ p: Float64Array | (() => Float64Array); t: Uint32Array; tol: number; lo: [number, number, number]; hi: [number, number, number]; /** uzavřená síť: smysl odvrácených trojúhelníků v pohledu (znaménko plochy) – za přivrácenými nic nepřidají a nedrží se */ back?: 1 | -1 };

export type Scene = { /** viditelné úseky lomené čáry výskytu `own` jako dvojice parametrů (pořadí úsečky + poměr); null = celá */ visible: (own: number, pts: readonly Vec2[]) => [number, number][] | null; /** žádná z úseček výskytu (x1, y1, x2, y2 za sebou) není vidět ani kouskem */ dark: (own: number, edges: () => Float64Array) => boolean };

const GRID = 192;

export function makeScene(list: readonly Occluder[]): Scene {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  let n = 0;
  /** přivrácený a nenulový v pohledu (hrana na výšku nic nezakrývá) */
  const area = (P: Float64Array, a: number, b: number, c: number) => (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
  const keeps = (o: Occluder, s: number) => Math.abs(s) >= 1e-9 && !(o.back && s * o.back > 0);
  for (const o of list) {
    x0 = Math.min(x0, o.lo[0]);
    y0 = Math.min(y0, o.lo[1]);
    x1 = Math.max(x1, o.hi[0]);
    y1 = Math.max(y1, o.hi[1]);
    const P = typeof o.p === "function" ? o.p() : o.p;
    for (let k = 0; k < o.t.length; k += 3) if (keeps(o, area(P, 3 * o.t[k], 3 * o.t[k + 1], 3 * o.t[k + 2]))) n++;
  }
  const step = Math.max((x1 - x0) / GRID, (y1 - y0) / GRID, 1e-9);
  const nx = Math.floor((x1 - x0) / step) + 1;
  const ny = Math.floor((y1 - y0) / step) + 1;
  const cx = (x: number) => Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / step)));
  const cy = (y: number) => Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / step)));
  // trojúhelníky: 9 souřadnic + vlastník; hrana na výšku (nulový průmět) nic nezakrývá
  // jednoduchá přesnost jako síť sama – milion trojúhelníků drží 64 MB místo 124
  const T = new Float32Array(n * 9);
  const own = new Int32Array(n);
  let m = 0;
  /** trojúhelníky výskytu i: first[i] … first[i + 1] − 1 */
  const first = new Int32Array(list.length + 1);
  list.forEach((o, i) => {
    first[i] = m;
    const P = typeof o.p === "function" ? o.p() : o.p;
    for (let k = 0; k < o.t.length; k += 3) {
      const [a, b, c] = [3 * o.t[k], 3 * o.t[k + 1], 3 * o.t[k + 2]];
      const s0 = area(P, a, b, c);
      if (!keeps(o, s0)) continue;
      const q = 9 * m;
      // jednotná orientace – vnitřek je vždy na téže straně hran
      const [s, e] = s0 > 0 ? [b, c] : [c, b];
      for (let j = 0; j < 3; j++) {
        T[q + j] = P[a + j];
        T[q + 3 + j] = P[s + j];
        T[q + 6 + j] = P[e + j];
      }
      own[m++] = i;
    }
  });
  first[list.length] = m;
  // obálka trojúhelníku v pohledu a rozsah hloubky (x0, y0, x1, y1, z0, z1) – většina dvojic se vyřadí bez počítání průsečíku
  const B = new Float32Array(m * 6);
  for (let k = 0; k < m; k++) {
    const [q, b] = [9 * k, 6 * k];
    B[b] = Math.min(T[q], T[q + 3], T[q + 6]);
    B[b + 1] = Math.min(T[q + 1], T[q + 4], T[q + 7]);
    B[b + 2] = Math.max(T[q], T[q + 3], T[q + 6]);
    B[b + 3] = Math.max(T[q + 1], T[q + 4], T[q + 7]);
    B[b + 4] = Math.min(T[q + 2], T[q + 5], T[q + 8]);
    B[b + 5] = Math.max(T[q + 2], T[q + 5], T[q + 8]);
  }
  const count = new Int32Array(nx * ny + 1);
  const each = (f: (cell: number, k: number) => void) => {
    for (let k = 0; k < m; k++) {
      const q = 9 * k;
      const [ax, ay, bx, by, ex, ey] = [T[q], T[q + 1], T[q + 3], T[q + 4], T[q + 6], T[q + 7]];
      const [i0, i1] = [cx(Math.min(ax, bx, ex)), cx(Math.max(ax, bx, ex))];
      const [j0, j1] = [cy(Math.min(ay, by, ey)), cy(Math.max(ay, by, ey))];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          // velký trojúhelník jen do buněk, kterých se dotýká
          if (i1 > i0 && j1 > j0) {
            const [mx, my] = [x0 + (i + 0.5) * step, y0 + (j + 0.5) * step];
            const h = 0.51 * step;
            const out = (px: number, py: number, qx: number, qy: number) => (qx - px) * (my - py) - (qy - py) * (mx - px) < -h * (Math.abs(qx - px) + Math.abs(qy - py));
            if (out(ax, ay, bx, by) || out(bx, by, ex, ey) || out(ex, ey, ax, ay)) continue;
          }
          f(j * nx + i, k);
        }
    }
  };
  each((c) => count[c + 1]++);
  for (let i = 0; i < nx * ny; i++) count[i + 1] += count[i];
  const bin = new Int32Array(count[nx * ny]);
  const fill = count.slice();
  each((c, k) => void (bin[fill[c]++] = k));
  // v buňce od nejbližšího k pozorovateli – za dílem se dál nehledá
  for (let c = 0; c < nx * ny; c++) if (count[c + 1] - count[c] > 1) bin.subarray(count[c], count[c + 1]).sort((a, b) => B[6 * b + 5] - B[6 * a + 5]);
  const seen = new Int32Array(m);
  let stamp = 0;

  /**
   * Hloubka trojúhelníku k v bodě těsně vedle něj: podle nejbližší strany. MO28-100: vážený průměr vrcholů s vynulovanou zápornou
   * váhou se u třímetrového trojúhelníku hřídele spletl o 170 mm a povrchová přímka hřídele pak byla vidět skrz pouzdro.
   */
  const rim = { d: 0, z: 0 };
  const beside = (k: number, x: number, y: number): typeof rim => {
    rim.d = Infinity;
    for (let e = 0; e < 3; e++) {
      const [p, r] = [9 * k + 3 * e, 9 * k + 3 * ((e + 1) % 3)];
      const [dx, dy] = [T[r] - T[p], T[r + 1] - T[p + 1]];
      const t = Math.max(0, Math.min(1, ((x - T[p]) * dx + (y - T[p + 1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - T[p] - dx * t, y - T[p + 1] - dy * t);
      if (d < rim.d) [rim.d, rim.z] = [d, T[p + 2] + (T[r + 2] - T[p + 2]) * t];
    }
    return rim;
  };

  /** hloubka výskytu v bodě: nejbližší vlastní plocha, i těsně za okrajem sítě (oblouk je proložený tětivami) */
  const depthAt = (i: number, x: number, y: number): number => {
    const tol = list[i].tol * 1.5 + 0.005;
    const c = cy(y) * nx + cx(x);
    let z = -Infinity;
    // jednoduchý díl má méně vlastních trojúhelníků než buňka
    const few = first[i + 1] - first[i] < count[c + 1] - count[c];
    const [s0, s1] = few ? [first[i], first[i + 1]] : [count[c], count[c + 1]];
    for (let s = s0; s < s1; s++) {
      const k = few ? s : bin[s];
      const o = 6 * k;
      if (own[k] !== i || B[o + 5] <= z || B[o] > x + tol || B[o + 2] < x - tol || B[o + 1] > y + tol || B[o + 3] < y - tol) continue;
      const q = 9 * k;
      let ok = true;
      let inside = true;
      const w = [0, 0, 0];
      for (let e = 0; e < 3; e++) {
        const [p, r] = [q + 3 * e, q + 3 * ((e + 1) % 3)];
        const [dx, dy] = [T[r] - T[p], T[r + 1] - T[p + 1]];
        const d = dx * (y - T[p + 1]) - dy * (x - T[p]);
        if (d < -tol * Math.hypot(dx, dy)) {
          ok = false;
          break;
        }
        if (d < 0) inside = false;
        w[(e + 2) % 3] = d;
      }
      if (!ok) continue;
      if (!inside) {
        const q0 = beside(k, x, y);
        if (q0.d <= tol) z = Math.max(z, q0.z);
        continue;
      }
      const sum = w[0] + w[1] + w[2];
      if (!(sum > 0)) continue;
      z = Math.max(z, (w[0] * T[q + 2] + w[1] * T[q + 5] + w[2] * T[q + 8]) / sum);
    }
    return z;
  };

  /** zakryté úseky jedné úsečky (parametry 0…1) */
  const hiddenOf = (i: number, ax: number, ay: number, bx: number, by: number): [number, number][] => {
    const me = list[i];
    const gap = me.tol * 2 + 0.02;
    const [dx, dy] = [bx - ax, by - ay];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) return [];
    stamp++;
    const cover: [number, number][] = [];
    const maybe: { a: number; b: number; k: number }[] = [];
    const [bx0, bx1, by0, by1] = [Math.min(ax, bx) - 1e-4, Math.max(ax, bx) + 1e-4, Math.min(ay, by) - 1e-4, Math.max(ay, by) + 1e-4];
    const back = me.lo[2] + gap;
    /** true = jeden trojúhelník před dílem zakrývá celou úsečku */
    const visit = (c: number): boolean => {
      for (let s = count[c]; s < count[c + 1]; s++) {
        const k = bin[s];
        const o = 6 * k;
        if (B[o + 5] <= back) break; // tento i všechny další leží celé za dílem
        if (seen[k] === stamp) continue;
        seen[k] = stamp;
        if (own[k] === i || B[o] > bx1 || B[o + 2] < bx0 || B[o + 1] > by1 || B[o + 3] < by0) continue;
        const q = 9 * k;
        let [t0, t1] = [0, 1];
        for (let e = 0; e < 3 && t0 < t1; e++) {
          const [p, r] = [q + 3 * e, q + 3 * ((e + 1) % 3)];
          const [ex, ey] = [T[r] - T[p], T[r + 1] - T[p + 1]];
          // d(t) = d0 + t·(d1 − d0) ≥ −ε: okraj sousedních trojúhelníků zakrývá taky (čára po společné hraně)
          const eps = 1e-5 * Math.hypot(ex, ey);
          const d0 = ex * (ay - T[p + 1]) - ey * (ax - T[p]) + eps;
          const d1 = ex * (by - T[p + 1]) - ey * (bx - T[p]) + eps;
          if (d0 < 0 && d1 < 0) t1 = -1;
          else if (d0 < 0) t0 = Math.max(t0, d0 / (d0 - d1));
          else if (d1 < 0) t1 = Math.min(t1, d0 / (d0 - d1));
        }
        if ((t1 - t0) * len < 1e-6) continue;
        if (B[o + 4] > me.hi[2] + gap) {
          if (t0 <= 0 && t1 >= 1) return true;
          cover.push([t0, t1]);
        } else maybe.push({ a: t0, b: t1, k });
      }
      return false;
    };
    // buňky podél úsečky
    const [i0, i1] = ax < bx ? [cx(ax), cx(bx)] : [cx(bx), cx(ax)];
    for (let gx = i0; gx <= i1; gx++) {
      let [ya, yb] = [ay, by];
      if (Math.abs(dx) > 1e-12) {
        const at = (x: number) => ay + dy * Math.max(0, Math.min(1, (x - ax) / dx));
        [ya, yb] = [at(x0 + gx * step), at(x0 + (gx + 1) * step)];
        if (gx === i0) ya = dx > 0 ? ay : by;
        if (gx === i1) yb = dx > 0 ? by : ay;
      }
      const [j0, j1] = ya < yb ? [cy(ya - 1e-9), cy(yb + 1e-9)] : [cy(yb - 1e-9), cy(ya + 1e-9)];
      for (let gy = j0; gy <= j1; gy++) if (visit(gy * nx + gx)) return [[0, 1]];
    }
    let u = union(cover);
    // sporné: kdo je v překryvu blíž, rozhodne hloubka uprostřed (tělesa se neprotínají, pořadí se v překryvu nemění)
    maybe.sort((p, q) => q.b - q.a - (p.b - p.a));
    for (const c of maybe) {
      if (u.some(([a, b]) => a <= c.a + 1e-9 && b >= c.b - 1e-9)) continue;
      const tm = (c.a + c.b) / 2;
      const [x, y] = [ax + dx * tm, ay + dy * tm];
      const q = 9 * c.k;
      const area = (T[q + 3] - T[q]) * (T[q + 7] - T[q + 1]) - (T[q + 4] - T[q + 1]) * (T[q + 6] - T[q]);
      const wb = ((x - T[q]) * (T[q + 7] - T[q + 1]) - (y - T[q + 1]) * (T[q + 6] - T[q])) / area;
      const wc = ((T[q + 3] - T[q]) * (y - T[q + 1]) - (T[q + 4] - T[q + 1]) * (x - T[q])) / area;
      const z = T[q + 2] + wb * (T[q + 5] - T[q + 2]) + wc * (T[q + 8] - T[q + 2]);
      if (z <= me.lo[2] + gap) continue;
      const mine = depthAt(i, x, y);
      if (mine > -Infinity ? z > mine + gap + list[own[c.k]].tol : z > me.hi[2]) u = union([...u, [c.a, c.b]]);
    }
    return u;
  };

  // výskyty, které přes sebe v pohledu vůbec leží (blíž k pozorovateli)
  const alone = list.map((o, i) => !list.some((q, j) => j !== i && q.hi[2] > o.lo[2] && q.lo[0] < o.hi[0] && q.hi[0] > o.lo[0] && q.lo[1] < o.hi[1] && q.hi[1] > o.lo[1]));

  return {
    dark: (i, edges) => {
      if (alone[i]) return false;
      const E = edges();
      for (let k = 0; k < E.length; k += 4) {
        const len = Math.hypot(E[k + 2] - E[k], E[k + 3] - E[k + 1]);
        if (len < 1e-6) continue;
        const u = hiddenOf(i, E[k], E[k + 1], E[k + 2], E[k + 3]);
        if (u.reduce((s, [a, b]) => s + b - a, 0) * len < len - 1e-3) return false;
      }
      return true;
    },
    visible: (i, pts) => {
      if (alone[i]) return null;
      const n = pts.length - 1;
      const hid: [number, number][] = [];
      for (let k = 0; k < n; k++) for (const [a, b] of hiddenOf(i, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1])) hid.push([k + a, k + b]);
      if (!hid.length) return null;
      const eps = Math.max(1e-3, 1e-4 * lengthOf(pts, 0, n));
      const dark = union(hid).filter(([a, b]) => lengthOf(pts, a, b) > eps);
      if (!dark.length) return null;
      const out: [number, number][] = [];
      let from = 0;
      for (const [a, b] of [...dark, [n, n] as [number, number]]) {
        if (a > from + 1e-9 && lengthOf(pts, from, a) > eps) out.push([from, a]);
        from = Math.max(from, b);
      }
      return out;
    },
  };
}

function union(l: [number, number][]): [number, number][] {
  if (l.length < 2) return l;
  const s = [...l].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [[...s[0]]];
  for (const [a, b] of s.slice(1)) {
    const q = out[out.length - 1];
    if (a <= q[1] + 1e-6) q[1] = Math.max(q[1], b);
    else out.push([a, b]);
  }
  return out;
}
const at = (pts: readonly Vec2[], t: number): Vec2 => {
  const k = Math.min(pts.length - 2, Math.floor(t));
  const f = t - k;
  return f <= 0 ? pts[k] : f >= 1 ? pts[k + 1] : [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f];
};
/** část lomené čáry mezi parametry */
export function sliceLine(pts: readonly Vec2[], a: number, b: number): Vec2[] {
  const out: Vec2[] = [at(pts, a)];
  for (let k = Math.floor(a + 1e-9) + 1; k < b - 1e-9; k++) out.push(pts[k]);
  out.push(at(pts, b));
  return out;
}
/** délka lomené čáry mezi parametry */
export const lengthOf = (pts: readonly Vec2[], a: number, b: number) => sliceLine(pts, a, b).reduce((s, q, i, l) => (i ? s + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0);
