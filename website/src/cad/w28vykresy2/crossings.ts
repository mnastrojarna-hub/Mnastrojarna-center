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
    for (let i = 0; i < l.length; i++) {
      const q = l[i];
      x0 = Math.min(x0, q[0]);
      y0 = Math.min(y0, q[1]);
      x1 = Math.max(x1, q[0]);
      y1 = Math.max(y1, q[1]);
      if (!i) continue;
      total += Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]);
      count++;
    }
  const step = Math.max((Math.max(x1 - x0, y1 - y0) || 1) / 500, count ? total / count : 1);
  const w = Math.floor((x1 - x0) / step) + 2;
  const cells = (a: Pt, b: Pt, f: (c: number) => void) => {
    const i0 = Math.floor((Math.min(a[0], b[0]) - x0) / step);
    const i1 = Math.floor((Math.max(a[0], b[0]) - x0) / step);
    const j0 = Math.floor((Math.min(a[1], b[1]) - y0) / step);
    const j1 = Math.floor((Math.max(a[1], b[1]) - y0) / step);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * w + i);
  };
  // VE28-16: úsečky v jednom poli a políčka v pořadí – sestava s tisíci čarami se jinak brodila mapami a množinami
  const h = Math.floor((y1 - y0) / step) + 2;
  const seg = new Float64Array(4 * count);
  const line = new Uint32Array(count);
  const from = new Uint32Array(lines.length ? w * h + 1 : 1);
  let m = 0;
  lines.forEach((l, k) => {
    for (let i = 1; i < l.length; i++) {
      const o = 4 * m;
      seg[o] = l[i - 1][0];
      seg[o + 1] = l[i - 1][1];
      seg[o + 2] = l[i][0];
      seg[o + 3] = l[i][1];
      line[m++] = k;
      cells(l[i - 1], l[i], (c) => void from[c + 1]++);
    }
  });
  for (let c = 1; c < from.length; c++) from[c] += from[c - 1];
  const grid = new Uint32Array(from[from.length - 1]);
  const next = from.slice();
  m = 0;
  for (const l of lines) for (let i = 1; i < l.length; i++, m++) cells(l[i - 1], l[i], (c) => void (grid[next[c]++] = m));
  /** naposledy porovnaná úsečka + 1 */
  const seen = new Uint32Array(count);
  m = 0;
  return lines.map((l, k) => {
    const n = l.length - 1;
    const at: number[] = [];
    for (let i = 1; i <= n; i++) {
      const a = l[i - 1];
      const b = l[i];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const long = Math.hypot(dx, dy);
      const mark = ++m;
      cells(a, b, (c) => {
        for (let g = from[c]; g < from[c + 1]; g++) {
          const o = grid[g];
          if (seen[o] === mark || line[o] === k) continue;
          seen[o] = mark;
          const px = seg[4 * o];
          const py = seg[4 * o + 1];
          const ex = seg[4 * o + 2] - px;
          const ey = seg[4 * o + 3] - py;
          const det = dx * ey - dy * ex;
          if (Math.abs(det) < 1e-9 * long * Math.hypot(ex, ey)) continue;
          const t = ((px - a[0]) * ey - (py - a[1]) * ex) / det;
          const u = ((px - a[0]) * dy - (py - a[1]) * dx) / det;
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
