/**
 * Poslední překryvy po rozmístění řad: hodnota kóty se posune podél kótovací čáry, řada o rozestup dál nebo blíž, popis
 * s odkazem na volné místo. Každý posun projde stejnou kontrolou listu jako export a přijme se, jen když překryvů ubude
 * a nic se nepřiblíží k rámu. Kóty, které umístil uživatel, zůstávají.
 */
import { textBox, withAnnotations, type DrawingResult } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import type { DrawingAnnotation, Vec2 } from "../types";
import { crossedCallouts, moveCallouts, overlapsAll, tightAtFrame } from "../w26vykres/frame-gap";
import { hiddenLeaders } from "./callout-hits";
import { rowScale } from "./rows-outside";
import { rowHits } from "./neat";

type Box = [number, number, number, number];
const STEP = 7;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const meet = (a: Box, b: Box) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** kóty a popisy v místě překryvu: nejdřív ta s přeťatým textem, pak ta, jejíž čára tudy vede */
function idsAt(r: DrawingResult, at: Box): string[] {
  const own = (u?: string) => (u && /^(dim|callout):/.test(u) ? u.slice(u.indexOf(":") + 1) : null);
  const out = new Set<string>();
  for (const t of r.texts) {
    const id = own(t.u);
    if (id && t.s.trim() && meet(textBox(t) as unknown as Box, at)) out.add(id);
  }
  for (const p of r.polys) {
    const id = own(p.u);
    if (!id || p.fill || p.img) continue;
    if (p.pts.some((q, i) => i > 0 && meet([Math.min(p.pts[i - 1][0], q[0]), Math.min(p.pts[i - 1][1], q[1]), Math.max(p.pts[i - 1][0], q[0]), Math.max(p.pts[i - 1][1], q[1])], at))) out.add(id);
  }
  return [...out];
}

/** posuny jedné kóty / popisu od nejmenšího zásahu */
function moves(a: DrawingAnnotation, v: { s: number; x0: number; y0: number; w: number; h: number }): DrawingAnnotation[] {
  const s = v.s;
  if (a.type === "callout") {
    // nejdřív jen kousek vedle dosavadního místa: popis díry uprostřed velkého pohledu stojí až za obrysem, daleko od šipky
    const out: DrawingAnnotation[] = [];
    for (const d of [4, 8, 13, 19, 26, 34])
      for (const [x, y] of [[-d, 0], [d, 0], [0, -d], [0, d], [-d, -d], [d, -d], [-d, d], [d, d]]) out.push({ ...a, at: [r3(a.at[0] + x / s), r3(a.at[1] + y / s)] as Vec2 });
    for (const d of [10, 16, 24, 34, 46, 60, 76, 95])
      for (const deg of [-45, 45, -135, 135, -20, 20, -160, 160, -70, 70, -110, 110]) {
        const t = (deg * Math.PI) / 180;
        out.push({ ...a, at: [r3(a.tip[0] + (d * Math.cos(t)) / s), r3(a.tip[1] + (d * Math.sin(t)) / s)] as Vec2 });
      }
    return out;
  }
  // úhel (MO28-54): hodnota podél oblouku, pak oblouk s menším nebo větším poloměrem
  if (a.type === "dim" && a.kind === "angle") {
    const { jog: _j, ...bare } = a;
    void _j;
    const r = [0.85, 1.15, 0.7, 1.35, 0.55, 1.6, 0.4, 0.3, 0.2].map((q) => q * a.offset).filter((q) => q >= 8);
    const j = [4, 7, 10, 14, 19, 25, 32].flatMap((q) => [q, -q]);
    return [...j.map((jog) => ({ ...a, jog }) as DrawingAnnotation), ...r.flatMap((o) => [0, 7, -7, 14, -14].map((jog) => ({ ...bare, offset: r3(o), ...(jog ? { jog } : {}) }) as DrawingAnnotation))];
  }
  if (a.type !== "dim" || (a.kind !== "horizontal" && a.kind !== "vertical")) return [];
  // souřadnicová kóta (MO28-55): hodnota s tolerancí přes údaj listu uhne kousek do strany, teprve pak dál od obrysu
  if ((a as { ord?: unknown }).ord)
    return [
      ...[2, 4, 6, 8].flatMap((q) => [q, -q]).map((q) => ({ ...a, jog: r3(((a as { jog?: number }).jog ?? 0) + q) }) as DrawingAnnotation),
      ...[4, 7, 10, 14, 18, 21, 24, 28].map((q) => ({ ...a, offset: r3(Math.sign(a.offset || 1) * (Math.abs(a.offset) + q)) }) as DrawingAnnotation),
    ];
  const k = a.kind === "horizontal" ? 0 : 1;
  const span = Math.abs(a.b[k] - a.a[k]) * s;
  const jogs = new Set<number>();
  for (let j = 2; j <= Math.max(8, Math.min(span / 2, 60)); j += j < 12 ? 2 : 6) for (const q of [j, -j]) jogs.add(q);
  for (const j of [span / 2 + 5, span / 2 + 8]) for (const q of [j, -j]) jogs.add(r3(q));
  const row = STEP * rowScale();
  const { jog: _jog, ...rest } = a as typeof a & { jog?: number };
  void _jog;
  // KT28-10: řada těsně u obrysu na kterékoli straně pohledu (kóta odsunutá za překážku skončila až v sousedním pohledu)
  const o = 1 - k;
  const [lo, hi] = o ? [v.y0, v.y0 + v.h] : [v.x0, v.x0 + v.w];
  const outside = [1, 2, 3, 4, 5].flatMap((n) => [(hi - a.a[o]) * s + n * row, (lo - a.a[o]) * s - n * row]);
  return [
    ...[...jogs].map((jog) => ({ ...a, jog }) as DrawingAnnotation),
    ...[1, -1, 2, -2, 3, -3, 4].flatMap((n) => {
      const off = Math.abs(a.offset) + n * row;
      return off < 6 ? [] : [{ ...rest, offset: r3(Math.sign(a.offset || 1) * off) } as DrawingAnnotation];
    }),
    ...outside.map((offset) => ({ ...rest, offset: r3(offset) }) as DrawingAnnotation),
  ];
}

export function clearHits(res: DrawingResult, anns0: readonly DrawingAnnotation[], limit = 400): DrawingAnnotation[] {
  let anns = [...anns0];
  let now = withAnnotations(res, anns);
  let n = overlapsAll(now);
  if (!n) return anns;
  const mc = moveCallouts(res, anns);
  const rows0 = rowHits(res, anns).length;
  const first = withAnnotations(res, mc);
  const m0 = overlapsAll(first);
  if (m0 < n) [anns, now, n] = [mc, first, m0];
  let tries = 0;
  const seen = new Set<string>();
  for (let g = 0; g < 12 && n; g++) {
    const tight = tightAtFrame(now).length;
    let done = false;
    const spots = [
      ...sheetOverlaps(now).hits.map((h) => ({ key: `${h.kind}|${h.what}|${h.at.map((x) => Math.round(x)).join()}`, ids: () => idsAt(now, h.at) })),
      ...crossedCallouts(now).map((id) => ({ key: `callout|${id}`, ids: () => [id] })),
    ];
    for (const h of spots) {
      if (seen.has(h.key)) continue;
      seen.add(h.key);
      for (const id of h.ids()) {
        const a = anns.find((x) => x.id === id);
        const v = a && res.views.find((x) => x.key === a.view);
        if (!a || !v || a.placed === "user") continue;
        for (const q of moves(a, v)) {
          if (++tries > limit) return anns;
          const next = anns.map((x) => (x === a ? ({ ...q, ...(a.auto ? { placed: "pack" } : {}) } as DrawingAnnotation) : x));
          const r = withAnnotations(res, next);
          const m = overlapsAll(r);
          if (m >= n || tightAtFrame(r).length > tight || rowHits(res, next).length > rows0) continue;
          [anns, now, n] = [next, r, m];
          done = true;
          seen.clear(); // po posunu se zbylá místa zkusí znovu – jiný poloměr nebo řada je teď může uvolnit (počet zkoušek drží limit)
          break;
        }
        if (done) break;
      }
      if (done) break;
    }
    if (!done) break;
  }
  return anns;
}

/**
 * Popis, jehož odkaz míří na skrytou hranu, do pohledu nebo řezu, kde je tatáž hrana vidět. Vygenerovaný popis se stane
 * doplněným (jinak by ho Chytré kóty vrátily zpět); `off` = klíče, které se už negenerují.
 */
export function revealCallouts(res: DrawingResult, anns0: readonly DrawingAnnotation[]): { anns: DrawingAnnotation[]; off: string[]; moved: { id: string; to: string }[] } {
  let anns = [...anns0];
  const off: string[] = [];
  const moved: { id: string; to: string }[] = [];
  for (const h of hiddenLeaders(withAnnotations(res, anns))) {
    if (!h.u.startsWith("callout:")) continue;
    const a = anns.find((x) => x.id === h.u.slice(8));
    const w = res.views.find((x) => x.key === h.to);
    if (!a || a.type !== "callout" || a.placed === "user" || !(a.auto || a.filled) || a.circle || !w) continue;
    const { auto, placed: _p, ...rest } = a;
    void _p;
    const base = { ...rest, view: w.key, tip: h.q, at: [r3(h.q[0] + 10 / w.s), r3(h.q[1] - 10 / w.s)] as Vec2, filled: true, ...(auto ? { covers: [...new Set([...(a.covers ?? []), auto])] } : {}) } as DrawingAnnotation;
    const put = (q: DrawingAnnotation) => anns.map((x) => (x === a ? q : x));
    const now = withAnnotations(res, anns);
    const [n, tight] = [overlapsAll(now), tightAtFrame(now).length];
    for (const q of [base, ...moves(base, w).slice(48)]) {
      const r = withAnnotations(res, put(q));
      if (overlapsAll(r) >= n || tightAtFrame(r).length > tight) continue;
      anns = put(q);
      if (auto) off.push(auto);
      moved.push({ id: a.id, to: w.key });
      break;
    }
  }
  return { anns, off, moved };
}
