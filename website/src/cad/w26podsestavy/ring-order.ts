/**
 * Vlna 27 (pozice v řadě, ISO 6433): čísla pozic jdou po směru hodinových ručiček kolem pohledu – nahoře zleva doprava, vpravo
 * shora dolů, dole zprava doleva, vlevo zdola nahoru; na každé straně leží v jedné přímce. Začít smí kterákoli strana.
 *
 * Hledá se nejlevnější rozmístění všech pozic pohledu najednou (postupně po číslech, pro každý začátek): krátké odkazy, co nejmíň
 * cizích dílů pod odkazem, co nejmíň stran; sousední odkazy se nekříží. Celá sestava odkazů se nakonec ověří každý s každým.
 */
import type { Vec2 } from "../types";

export type Side = "t" | "r" | "b" | "l";
export type RingRect = { x: number; y: number; w: number; h: number };
export type RingBalloon = { p: Vec2; a: Vec2 };

type Spot = { p: Vec2; t: number; side: Side };
type Cand = Spot & { a: Vec2; cost: number };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** místa po obvodu po směru hodin; na jedné straně vždy v přímce */
export function ringSpots(r: RingRect, off: (s: Side) => number, step = 4): Spot[] {
  const [x0, x1, y0, y1] = [r.x - off("l"), r.x + r.w + off("r"), r.y - off("t"), r.y + r.h + off("b")];
  const out: Spot[] = [];
  const line = (side: Side, a: Vec2, b: Vec2) => {
    const L = dist(a, b);
    const n = Math.max(1, Math.round(L / step));
    for (let i = 0; i <= n; i++) out.push({ side, t: out.length, p: [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] });
  };
  line("t", [r.x, y0], [r.x + r.w, y0]);
  line("r", [x1, r.y], [x1, r.y + r.h]);
  line("b", [r.x + r.w, y1], [r.x, y1]);
  line("l", [x0, r.y + r.h], [x0, r.y]);
  return out;
}

export type RingInput = {
  spots: Spot[];
  /** kotvy položek v pořadí čísel pozic */
  anchors: Vec2[][];
  /** nejmenší vzdálenost středů kroužků */
  gap: number;
  /** cena odkazu položky `i`; null = nejde */
  cost: (p: Vec2, a: Vec2, i: number) => number | null;
  /** dva odkazy se nesnesou (kříží se, vedou přes kroužek nebo kotvu) */
  clash: (x: RingBalloon, y: RingBalloon) => boolean;
};

/** nejlepší rozmístění po směru hodin; null = žádné čisté není */
export function clockwiseRing(inp: RingInput): { row: RingBalloon[]; cost: number } | null {
  const { spots, anchors, gap, clash } = inp;
  const n = anchors.length;
  if (n < 2) return null;
  // u každého místa dvě nejlevnější kotvy
  const cands = anchors.map((list, i) =>
    spots.flatMap((s) =>
      list
        .flatMap((a): Cand[] => {
          const c = inp.cost(s.p, a, i);
          return c === null ? [] : [{ ...s, a, cost: c }];
        })
        .sort((x, y) => x.cost - y.cost)
        .slice(0, 2),
    ),
  );
  if (cands.some((c) => !c.length)) return null;
  /** přechod na jinou stranu pohledu: raději jedna řada */
  const TURN = 10;
  const total = spots.length;
  // místa blíž než mez – spočítaná jednou, ptá se na ně každý krok každého začátku
  const near: Record<number, Set<number>> = {};
  for (const a of spots) near[a.t] = new Set(spots.filter((b) => dist(a.p, b.p) < gap - 1e-6).map((b) => b.t));
  const done: { row: Cand[]; cost: number }[] = [];
  /** stav hledání: poslední kandidát a odkud se do něj přišlo (řada se vypíše až na konci) */
  type St = { c: Cand; prev: St | null; cost: number; at: number };
  const rowOf = (q: St): Cand[] => {
    const row: Cand[] = [];
    for (let x: St | null = q; x; x = x.prev) row.push(x.c);
    return row.reverse();
  };
  // srážka dvou kandidátů se ptá znovu u každého začátku: 0 = neznámo, 1 = ne, 2 = ano
  const memo = cands.map((l, i) => (i ? new Uint8Array(l.length * cands[i - 1].length) : null));
  const nth = cands.map((l) => new Map(l.map((c, i) => [c, i])));
  for (const first of cands[0]) {
    let st: St[] = [{ c: first, prev: null, cost: first.cost, at: 0 }];
    for (let i = 1; i < n && st.length; i++) {
      const next: St[] = [];
      const hit = memo[i]!;
      const w = cands[i - 1].length;
      const from = st.map((q) => nth[i - 1].get(q.c)!);
      for (let ci = 0; ci < cands[i].length; ci++) {
        const c = cands[i][ci];
        if (i > 1 && near[first.t].has(c.t)) continue;
        const at = (c.t - first.t + total) % total;
        const close = near[c.t];
        let best: St | null = null;
        let bc = Infinity;
        for (let j = 0; j < st.length; j++) {
          const q = st[j];
          if (q.at >= at) continue;
          const k = q.cost + (q.c.side === c.side ? 0 : TURN);
          if (k >= bc) continue;
          const m = ci * w + from[j];
          if (!hit[m]) hit[m] = close.has(q.c.t) || clash(q.c, c) ? 2 : 1;
          if (hit[m] === 2) continue;
          best = q;
          bc = k;
        }
        if (best) next.push({ c, prev: best, cost: bc + c.cost, at });
      }
      st = next;
    }
    done.push(...st.sort((a, b) => a.cost - b.cost).slice(0, 3).map((q) => ({ row: rowOf(q), cost: q.cost })));
  }
  for (const d of done.sort((a, b) => a.cost - b.cost).slice(0, 400)) {
    const ok = !ringDisorder(d.row.map((x, i) => ({ n: i, c: x.p }))) && d.row.every((x, i) => d.row.every((y, j) => j <= i || (dist(x.p, y.p) >= gap - 1e-6 && !clash(x, y))));
    if (ok) return { row: d.row.map(({ p, a }) => ({ p, a })), cost: d.cost };
  }
  return null;
}

/**
 * Kroužky v pořadí čísel → text skutečného pořadí („3-1-2“, po směru hodin od levého horního), když nejdou po směru hodin nebo na
 * straně pohledu neleží v přímce; null = v pořádku.
 */
export function ringDisorder(list: readonly { n: number; c: Vec2 }[], tol = 0.3): string | null {
  if (list.length < 2) return null;
  const xs = list.map((q) => q.c[0]);
  const ys = list.map((q) => q.c[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (y1 - y0 <= tol || x1 - x0 <= tol) {
    // jediná řada se čte zleva doprava nebo shora dolů, ať stojí na kterékoli straně pohledu
    const k = y1 - y0 <= tol ? 0 : 1;
    return list.every((q, i) => !i || q.c[k] > list[i - 1].c[k]) ? null : [...list].sort((p, q) => p.c[k] - q.c[k]).map((q) => q.n).join("-");
  }
  const [w, h] = [x1 - x0, y1 - y0];
  const at = ([x, y]: Vec2) => (y - y0 <= tol ? x - x0 : x1 - x <= tol ? w + y - y0 : y1 - y <= tol ? w + h + x1 - x : x - x0 <= tol ? 2 * w + h + y1 - y : -1);
  const t = list.map((q) => at(q.c));
  const P = 2 * (w + h);
  const rel = t.map((q) => (q - t[0] + P) % P);
  if (t.every((q) => q >= 0) && rel.every((q, i) => !i || q > rel[i - 1])) return null;
  const mid: Vec2 = [(x0 + x1) / 2, (y0 + y1) / 2];
  const ang = (c: Vec2) => (Math.atan2(c[1] - mid[1], c[0] - mid[0]) + 2.75 * Math.PI) % (2 * Math.PI);
  return [...list].sort((p, q) => ang(p.c) - ang(q.c)).map((q) => q.n).join("-");
}
