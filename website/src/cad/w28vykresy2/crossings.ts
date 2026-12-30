/**
 * Vlna 28 (MO28-60): kde se na čáře průmětu může změnit viditelnost. Zakrytí se měřilo jen uprostřed stejných dílků – na
 * kružnici trysky (4 m, 96 dílků) se úsek za 15mm žebrem mezi vzorky ztratil a konec žebra pod okrajem náboje taky. Zakrytí
 * se mění jen tam, kde čára v pohledu křižuje jinou hranu nebo obrys; tam se dílky rozdělí.
 */
type Pt = readonly number[];

/** uzly čáry (parametr 0…1): stejné dílky a místa křížení s ostatními čarami; dva uzly nejsou blíž než `min` */
export function visibilityNodes(lines: readonly (readonly Pt[])[], min: number): number[][] {
  let [x0, y0, x1, y1, total, count] = [Infinity, Infinity, -Infinity, -Infinity, 0, 0];
  for (const l of lines)
    l.forEach((q, i) => {
      [x0, y0, x1, y1] = [Math.min(x0, q[0]), Math.min(y0, q[1]), Math.max(x1, q[0]), Math.max(y1, q[1])];
      if (i) [total, count] = [total + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]), count + 1];
    });
  const step = Math.max((Math.max(x1 - x0, y1 - y0) || 1) / 500, count ? total / count : 1);
  const w = Math.floor((x1 - x0) / step) + 2;
  const grid = new Map<number, [number, number][]>();
  const cells = (a: Pt, b: Pt, f: (c: number) => void) => {
    const [i0, i1] = [Math.floor((Math.min(a[0], b[0]) - x0) / step), Math.floor((Math.max(a[0], b[0]) - x0) / step)];
    const [j0, j1] = [Math.floor((Math.min(a[1], b[1]) - y0) / step), Math.floor((Math.max(a[1], b[1]) - y0) / step)];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * w + i);
  };
  lines.forEach((l, k) => {
    for (let i = 1; i < l.length; i++) cells(l[i - 1], l[i], (c) => void ((g) => (g ? g.push([k, i]) : grid.set(c, [[k, i]])))(grid.get(c)));
  });
  return lines.map((l, k) => {
    const n = l.length - 1;
    const at: number[] = [];
    const seen = new Set<number>();
    for (let i = 1; i <= n; i++) {
      const [a, b] = [l[i - 1], l[i]];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      seen.clear();
      cells(a, b, (c) => {
        for (const [m, j] of grid.get(c) ?? []) {
          if (m === k || seen.has(m * 4096 + j)) continue;
          seen.add(m * 4096 + j);
          const [p, q] = [lines[m][j - 1], lines[m][j]];
          const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
          const det = dx * ey - dy * ex;
          if (Math.abs(det) < 1e-9 * Math.hypot(dx, dy) * Math.hypot(ex, ey)) continue;
          const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / det;
          const u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / det;
          if (t >= 0 && t <= 1 && u >= -1e-6 && u <= 1 + 1e-6) at.push((i - 1 + t) / n);
        }
      });
    }
    // délka od začátku čáry k parametru
    const run = [0];
    for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
    const s = (t: number) => ((i) => run[i] + (run[i + 1] - run[i]) * (t * n - i))(Math.min(n - 1, Math.floor(t * n)));
    const out = [0];
    for (const t of at.sort((p, q) => p - q)) if (s(t) - s(out[out.length - 1]) > min && run[n] - s(t) > min) out.push(t);
    // křížení mají přednost, stejné dílky vyplní zbytek
    const all = [...out, 1];
    for (let i = 1; i < n; i++) if (!out.some((t) => Math.abs(s(t) - s(i / n)) <= min)) all.push(i / n);
    return all.sort((p, q) => p - q);
  });
}
