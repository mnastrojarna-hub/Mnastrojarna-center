/**
 * Vlna 26, N20-01 a N20-02: co na listu předlohy bez entit kót (PDF, rozložené DXF) vypadá jako číslo kóty, ale kóta není –
 * zóny rámečku výkresu (ISO 5457: 1…n a A…n po okraji) a rámečky geometrických tolerancí (ISO 1101) se základnami.
 * Rozpoznají se DŘÍV než délkové kóty; tolerance se vrátí jako značka (druh, hodnota, základna), zóny se jen spočítají.
 */
import type { GeomItem, TextItem } from "../reference/geom";
import type { RefSheet } from "../reference/types";
import type { Vec2 } from "../draft/model";

/** střed textu podle odhadu šířky (0,6 výšky na znak – jako reference/extract.ts) */
export function textMid(t: TextItem): Vec2 {
  const a = (t.rot * Math.PI) / 180;
  const w = 0.3 * t.h * t.s.trim().length;
  return [t.p[0] + Math.cos(a) * w - Math.sin(a) * t.h * 0.5, t.p[1] + Math.sin(a) * w + Math.cos(a) * t.h * 0.5];
}

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
/** pořadí zóny: číslo 1…99, nebo písmeno (I a O se podle ISO 5457 vynechávají) */
const zoneRank = (s: string): { k: "n" | "a"; v: number } | null => {
  if (/^[1-9]\d?$/.test(s)) return { k: "n", v: Number(s) };
  if (/^[A-Z]$/.test(s) && LETTERS.includes(s)) return { k: "a", v: LETTERS.indexOf(s) + 1 };
  return null;
};

/** čísla a písmena zón rámečku: řada po sobě jdoucích značek s pravidelnou roztečí u okraje listu (nebo u čáry rámečku) */
export function frameZoneTexts(texts: readonly TextItem[], geom: readonly GeomItem[], sheets: readonly RefSheet[]): Set<TextItem> {
  const out = new Set<TextItem>();
  for (const s of sheets) {
    const u = s.unitPerMm;
    const f = s.frame;
    const size = [f.x1 - f.x0, f.y1 - f.y0];
    type Lab = { t: TextItem; k: "n" | "a"; v: number; c: Vec2 };
    const labs: Lab[] = [];
    for (const t of texts) {
      if (t.attrib || t.acm) continue;
      const z = zoneRank(t.s.trim());
      if (!z) continue;
      const c = textMid(t);
      if (c[0] < f.x0 - u || c[0] > f.x1 + u || c[1] < f.y0 - u || c[1] > f.y1 + u) continue;
      labs.push({ t, ...z, c });
    }
    if (labs.length < 2) continue;
    // okraje: hrany listu a dlouhé čáry rámečku (≥ 70 % rozměru listu) v krajní čtvrtině
    const edges: { ax: 0 | 1; at: number; band: number }[] = [
      { ax: 0, at: f.x0, band: 25 * u },
      { ax: 0, at: f.x1, band: 25 * u },
      { ax: 1, at: f.y0, band: 25 * u },
      { ax: 1, at: f.y1, band: 25 * u },
    ];
    for (const g of geom) {
      if (g.curve.k !== "line") continue;
      const { a, b } = g.curve;
      for (const ax of [0, 1] as const) {
        const o = (1 - ax) as 0 | 1;
        if (Math.abs(a[ax] - b[ax]) > 0.01 * u || Math.abs(a[o] - b[o]) < 0.7 * size[o]) continue;
        const rel = (a[ax] - (ax ? f.y0 : f.x0)) / size[ax];
        if (rel < -0.01 || rel > 1.01 || (rel > 0.25 && rel < 0.75)) continue;
        if (!edges.some((e) => e.ax === ax && Math.abs(e.at - a[ax]) < 0.5 * u)) edges.push({ ax, at: a[ax], band: 12 * u });
      }
    }
    const runs: { ax: 0 | 1; k: "n" | "a"; labs: Lab[] }[] = [];
    const seen = new Set<string>();
    for (const ax of [0, 1] as const) {
      const o = (1 - ax) as 0 | 1;
      const near = labs.filter((l) => edges.some((e) => e.ax === ax && Math.abs(e.at - l.c[ax]) <= e.band));
      for (const l0 of near) {
        for (const dir of [1, -1]) {
          // řada od l0: další značka má pořadí +dir, stejnou vzdálenost od okraje a navazující rozteč
          const run = [l0];
          let pitch = 0;
          for (;;) {
            const last = run[run.length - 1];
            const next = near
              .filter((l) => l.k === l0.k && l.v === last.v + dir && Math.abs(l.c[ax] - l0.c[ax]) <= 1.5 * u && l.c[o] - last.c[o] >= 12 * u)
              .filter((l) => !pitch || Math.abs(l.c[o] - last.c[o] - pitch) <= 0.3 * pitch || run.length === 2)
              .sort((x, y) => x.c[o] - y.c[o])[0];
            if (!next) break;
            const p = next.c[o] - last.c[o];
            // krajní pole bývá kratší – rozteč určí druhá mezera
            if (run.length <= 2) pitch = p;
            run.push(next);
          }
          if (run.length < 2) continue;
          const key = `${ax}|${run.map((r) => labs.indexOf(r)).join(",")}`;
          if (!seen.has(key)) {
            seen.add(key);
            runs.push({ ax, k: l0.k, labs: run });
          }
        }
      }
    }
    // řada 3 a víc značek je zóna sama; dvojice jen s protější stranou (1 2 nahoře i dole ve stejných místech) nebo
    // vedle řady zón na jiné straně téhož listu
    const strong = runs.filter((r) => r.labs.length >= 3);
    for (const r of runs) {
      const o = (1 - r.ax) as 0 | 1;
      const ok =
        r.labs.length >= 3 ||
        runs.some((q) => q !== r && q.ax === r.ax && q.k === r.k && Math.abs(q.labs[0].c[r.ax] - r.labs[0].c[r.ax]) > 0.5 * size[r.ax] && r.labs.every((l) => q.labs.some((m) => m.v === l.v && Math.abs(m.c[o] - l.c[o]) <= 3 * u))) ||
        strong.some((q) => q.ax !== r.ax && q.k !== r.k);
      if (ok) for (const l of r.labs) out.add(l.t);
    }
  }
  return out;
}

type Cell = { x0: number; x1: number; y0: number; y1: number };
type AxLine = { at: number; a: number; b: number };
export type FcfFrame = { text: string; at: Vec2; box: Cell; texts: TextItem[] };
export type DatumFrame = { text: string; at: Vec2; box: Cell; t: TextItem };

const GLYPHS = "∠⊥⏥⌓○∥⌭↗⌯⌖⌒◎⌰⏤";
const TOL_RE = /^[Ø∅⌀]?\s*\d+(?:[.,]\d+)?\s*(?:[ⓂⓁⓅⒻⓈ]|\([MLPFS]\)|CZ|SZ)?$/;

/** druh tolerance podle čar značky v první buňce rámečku (ISO 1101) – neznámý tvar = „?“ */
export function glyphOf(items: readonly GeomItem[], cell: Cell): string {
  const H = cell.y1 - cell.y0;
  // kružnice značky bývá lomená čára (náš PDF: 24 úseků jedné entity) – počítá se jako kružnice / oblouk, ne jako čáry
  const poly = new Map<string, GeomItem[]>();
  for (const g of items) if (g.curve.k === "line") poly.set(g.top, [...(poly.get(g.top) ?? []), g]);
  const round = [...poly.values()].filter((v) => v.length >= 12);
  const closed = round.filter((v) => {
    const a = (v[0].curve as { a: Vec2 }).a;
    const b = (v[v.length - 1].curve as { b: Vec2 }).b;
    return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05 * H && !v.some((g) => g.curve.k === "line" && Math.hypot(g.curve.b[0] - g.curve.a[0], g.curve.b[1] - g.curve.a[1]) > 0.3 * H);
  });
  const full = [...items.filter((g) => g.curve.k === "arc" && Math.abs(g.curve.sweep) > 6).map((g) => (g.curve as { r: number }).r), ...closed.map(() => 0)];
  const profile = round.length - closed.length;
  items = items.filter((g) => !round.some((v) => v.includes(g)));
  if (profile) return "⌓";
  const arcs = items.filter((g) => g.curve.k === "arc" && Math.abs(g.curve.sweep) <= 6).length;
  const lines = items.flatMap((g) => (g.curve.k === "line" ? [{ dx: Math.abs(g.curve.b[0] - g.curve.a[0]), dy: Math.abs(g.curve.b[1] - g.curve.a[1]), L: Math.hypot(g.curve.b[0] - g.curve.a[0], g.curve.b[1] - g.curve.a[1]) }] : []));
  const long = lines.filter((l) => l.L >= 0.2 * H);
  const hor = long.filter((l) => l.dy < 0.05 * l.L).length;
  const ver = long.filter((l) => l.dx < 0.05 * l.L).length;
  const obl = long.length - hor - ver;
  if (full.length >= 2) return "◎";
  if (full.length === 1) return hor && ver ? "⌖" : obl >= 2 ? "⌭" : "○";
  if (arcs) return hor ? "⌓" : "⌒";
  if (hor === 3 && !ver && !obl) return "⌯";
  if (hor === 1 && ver === 1 && !obl) return "⊥";
  if (hor === 1 && !ver && !obl) return "⏤";
  if (hor === 2 && obl === 2) return "⏥";
  if (hor === 1 && obl === 1) return "∠";
  if (!hor && !ver && obl === 2 && long.length === lines.length) return "∥";
  if (!hor && !ver && obl === 1) return "↗";
  if (hor && obl >= 2) return "⌰";
  return "?";
}

/**
 * Rámečky geometrických tolerancí a základny kreslené čarami: buňka s číslem, vlevo od ní buňka se značkou (čáry nebo znak
 * písma GDT, žádný jiný text), vpravo základny. Základna = písmeno samo v čtvercové buňce bez sousední tolerance.
 */
export function toleranceFrames(texts: readonly TextItem[], geom: readonly GeomItem[], skip: (t: TextItem) => boolean): { frames: FcfFrame[]; datums: DatumFrame[] } {
  const H: AxLine[] = [];
  const V: AxLine[] = [];
  const small: { g: GeomItem; x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const g of geom) {
    const c = g.curve;
    if (c.k === "arc") {
      const r = c.r;
      if (r < 10) small.push({ g, x0: c.c[0] - r, x1: c.c[0] + r, y0: c.c[1] - r, y1: c.c[1] + r });
      continue;
    }
    if (c.k !== "line") continue;
    const dx = Math.abs(c.b[0] - c.a[0]);
    const dy = Math.abs(c.b[1] - c.a[1]);
    if (dy <= 0.02 && dx > 1) H.push({ at: c.a[1], a: Math.min(c.a[0], c.b[0]), b: Math.max(c.a[0], c.b[0]) });
    else if (dx <= 0.02 && dy > 1) V.push({ at: c.a[0], a: Math.min(c.a[1], c.b[1]), b: Math.max(c.a[1], c.b[1]) });
    if (dx < 40 && dy < 40) small.push({ g, x0: Math.min(c.a[0], c.b[0]), x1: Math.max(c.a[0], c.b[0]), y0: Math.min(c.a[1], c.b[1]), y1: Math.max(c.a[1], c.b[1]) });
  }
  const E = 0.05;
  const covered = (y: number, x0: number, x1: number) => H.some((l) => Math.abs(l.at - y) < E && l.a <= x0 + E && l.b >= x1 - E);
  /** buňka kolem bodu: nejbližší svislé strany téže výšky s vodorovnými čarami nahoře i dole (cizí čára přes buňku nevadí) */
  const cellAt = (p: Vec2, h: number): Cell | null => {
    let best: Cell | null = null;
    for (const l of V) {
      const hh = l.b - l.a;
      if (hh < 1.1 * h || hh > 3.5 * h || l.a >= p[1] || l.b <= p[1] || l.at >= p[0] || p[0] - l.at > 60) continue;
      let x1 = Infinity;
      for (const r of V) if (r.at > p[0] && r.at < x1 && Math.abs(r.a - l.a) < E && Math.abs(r.b - l.b) < E) x1 = r.at;
      if (!Number.isFinite(x1) || !covered(l.a, l.at, x1) || !covered(l.b, l.at, x1)) continue;
      if (!best || x1 - l.at < best.x1 - best.x0) best = { x0: l.at, x1, y0: l.a, y1: l.b };
    }
    return best;
  };
  const inCell = (c: Cell, p: Vec2) => p[0] > c.x0 && p[0] < c.x1 && p[1] > c.y0 && p[1] < c.y1;
  const mids = texts.filter((t) => !t.attrib && !t.acm && !skip(t)).map((t) => ({ t, c: textMid(t) }));
  const same = (a: Cell | null, b: Cell) => !!a && Math.abs(a.y0 - b.y0) < E && Math.abs(a.y1 - b.y1) < E;
  const frames: FcfFrame[] = [];
  const used = new Set<TextItem>();
  for (const { t, c } of mids) {
    if (!TOL_RE.test(t.s.trim())) continue;
    const cell = cellAt(c, t.h);
    if (!cell) continue;
    const hh = cell.y1 - cell.y0;
    const left = cellAt([cell.x0 - 0.3 * hh, (cell.y0 + cell.y1) / 2], t.h);
    if (!left || !same(left, cell) || Math.abs(left.x1 - cell.x0) > E || left.x1 - left.x0 < 0.6 * hh || left.x1 - left.x0 > 2.2 * hh) continue;
    const lt = mids.filter((m) => inCell(left, m.c));
    const glyphText = lt.length === 1 && lt[0].t.s.trim().length === 1 && GLYPHS.includes(lt[0].t.s.trim()) ? lt[0].t.s.trim() : null;
    if (lt.length && !glyphText) continue;
    const inner = small.filter((g) => g.x0 >= left.x0 + E && g.x1 <= left.x1 - E && g.y0 >= left.y0 + E && g.y1 <= left.y1 - E).map((g) => g.g);
    if (!glyphText && !inner.length) continue;
    // základny vpravo
    const own = [t, ...(glyphText ? [lt[0].t] : [])];
    const datums: string[] = [];
    let cur = cell;
    for (let i = 0; i < 3; i++) {
      const r = cellAt([cur.x1 + 0.3 * hh, (cell.y0 + cell.y1) / 2], t.h);
      if (!r || !same(r, cell) || Math.abs(r.x0 - cur.x1) > E) break;
      const rt = mids.filter((m) => inCell(r, m.c));
      if (!rt.length || !rt.every((m) => /^[A-Z](?:\s*[-–]\s*[A-Z])?$/.test(m.t.s.trim()))) break;
      datums.push(rt.map((m) => m.t.s.trim()).join(""));
      own.push(...rt.map((m) => m.t));
      cur = r;
    }
    for (const x of own) used.add(x);
    frames.push({ text: [glyphText ?? glyphOf(inner, left), t.s.trim(), ...datums].join(" | "), at: t.p, box: { ...left, x1: cur.x1 }, texts: own });
  }
  const datums: DatumFrame[] = [];
  for (const { t, c } of mids) {
    if (used.has(t) || !/^[A-Z]$/.test(t.s.trim())) continue;
    const cell = cellAt(c, t.h);
    if (!cell) continue;
    const w = cell.x1 - cell.x0;
    const h = cell.y1 - cell.y0;
    if (w < 0.6 * h || w > 1.6 * h) continue;
    // samostatný čtvereček (ne buňka tabulky): čáry stran nepřesahují
    const alone = H.filter((l) => (Math.abs(l.at - cell.y0) < E || Math.abs(l.at - cell.y1) < E) && l.a <= c[0] && l.b >= c[0]).every((l) => l.b - l.a <= 1.3 * w);
    if (alone) datums.push({ text: t.s.trim(), at: t.p, box: cell, t });
  }
  return { frames, datums };
}
