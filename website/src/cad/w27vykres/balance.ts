/**
 * Rozmístění pohledů na ploše listu (VM27-11): nový list nemá pohledy namačkané vlevo nahoře a polovinu papíru prázdnou.
 * Celá skupina (promítání zůstane zarovnané) se posune tam, kde je zaplnění listu – pohledy, ISO pohled, razítko, tabulky –
 * nejblíž středu rámu a kolem pohledů zbude místo. ISO pohled se kvůli tomu nesmí zmenšit.
 */
export type Rect = { x: number; y: number; w: number; h: number };
const hits = (a: Rect, b: Rect) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;
const bounds = (l: readonly Rect[]): Rect => {
  const x = Math.min(...l.map((q) => q.x));
  const y = Math.min(...l.map((q) => q.y));
  return { x, y, w: Math.max(...l.map((q) => q.x + q.w)) - x, h: Math.max(...l.map((q) => q.y + q.h)) - y };
};
const at = (q: Rect, dx: number, dy: number): Rect => ({ ...q, x: q.x + dx, y: q.y + dy });

export type BalanceIn = {
  /** obrazy pohledů a totéž s místem na kóty */
  views: readonly Rect[];
  feet: readonly Rect[];
  fixed: readonly Rect[];
  frame: Rect;
  /** místo a měřítko ISO pohledu při posunu (dx, dy); null = nevejde se; bez funkce list ISO pohled nemá */
  iso?: (dx: number, dy: number) => (Rect & { s: number }) | null;
};
/** posun skupiny [mm listu] nebo null (není kam, nebo by si list nepolepšil) */
export function balancedShift(q: BalanceIn, cells = 9): [number, number] | null {
  if (!q.views.length) return null;
  const e = bounds(q.feet);
  const v0 = bounds(q.views);
  const range = (lo: number, hi: number): number[] => {
    if (hi < lo - 1e-6) return [0];
    const n = Math.min(cells, Math.max(1, Math.ceil((hi - lo) / 6)));
    return [0, ...Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n)];
  };
  const xs = range(q.frame.x - e.x, q.frame.x + q.frame.w - e.x - e.w);
  const ys = range(q.frame.y - e.y, q.frame.y + q.frame.h - e.y - e.h);
  const iso0 = q.iso?.(0, 0) ?? null;
  const [cx, cy] = [q.frame.x + q.frame.w / 2, q.frame.y + q.frame.h / 2];
  const gap = (F: readonly Rect[], k: "x" | "y") => {
    const [o, w, h] = k === "x" ? (["y", "w", "h"] as const) : (["x", "h", "w"] as const);
    let g = 25;
    for (const f of F) {
      g = Math.min(g, f[k] - q.frame[k], q.frame[k] + q.frame[w] - f[k] - f[w]);
      for (const t of q.fixed) if (f[o] < t[o] + t[h] && t[o] < f[o] + f[h]) g = Math.min(g, Math.max(t[k] - f[k] - f[w], f[k] - t[k] - t[w]));
    }
    return Math.max(0, g);
  };
  const score = (dx: number, dy: number): number | null => {
    const F = q.feet.map((f) => at(f, dx, dy));
    if (F.some((f) => q.fixed.some((t) => hits(f, t)))) return null;
    const mass = [...q.views.map((v) => at(v, dx, dy)), ...q.fixed];
    if (q.iso) {
      const i = q.iso(dx, dy);
      if (iso0 && (!i || i.s < iso0.s - 1e-9)) return null;
      // hlavní pohled zůstává vlevo, názorný obraz vpravo nebo pod ním
      if (i && i.x + i.w / 2 < v0.x + dx + v0.w * 0.5 && iso0 && iso0.x + iso0.w / 2 >= v0.x + v0.w * 0.5) return null;
      if (i) mass.push(i);
    }
    const A = mass.reduce((s, m) => s + m.w * m.h, 0) || 1;
    const mx = mass.reduce((s, m) => s + (m.x + m.w / 2) * m.w * m.h, 0) / A;
    const my = mass.reduce((s, m) => s + (m.y + m.h / 2) * m.w * m.h, 0) / A;
    return gap(F, "x") + gap(F, "y") - 0.6 * Math.hypot(mx - cx, my - cy);
  };
  let best: [number, number] | null = null;
  let bs = (score(0, 0) ?? -Infinity) + 2; // drobný posun za to nestojí
  for (const dx of xs)
    for (const dy of ys) {
      if (!dx && !dy) continue;
      const s = score(dx, dy);
      if (s !== null && s > bs + 1e-9) [bs, best] = [s, [dx, dy]];
    }
  return best;
}
