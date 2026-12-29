/**
 * Vlna 26, nález A3: které díry řez listu neukazuje a jaký lomený řez by je ukázal. Čte se z obrazu rodičovského pohledu
 * (kružnice ve směru pohledu, soustředné = jeden prvek), takže platí stejně pro díl i sestavu. Výsledek je hotový příkaz
 * `výkres řez zalomený …` – nabídne ho hodnocení listu i tlačítko v panelu; list se sám nemění.
 */
import type { DrawingOptions, DrawingResult, ViewKey } from "../drawing";
import type { PlaneName, Vec2, Vec3 } from "../types";

type Hole = { c: Vec2; r: number; kind: string };
/** směr, kterým se měří odsazení roviny (XZ se měří proti ose Y) */
const N: Record<PlaneName, Vec3> = { XY: [0, 0, 1], XZ: [0, -1, 0], YZ: [1, 0, 0] };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const WORD: Partial<Record<ViewKey, string>> = { front: "přední", top: "horní", left: "levý", right: "pravý", bottom: "spodní", back: "zadní" };
/** příkaz lomeného řezu; body příkazu mají y nahoru */
const stepCmd = (p: ViewKey, pts: readonly Vec2[]) => `výkres řez zalomený ${WORD[p]} body ${pts.map((q) => `${q[0]} ${-q[1] || 0}`).join(" ")}`;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** prvky pohledu ve směru pozorovatele: soustředné kružnice, druh = poloměry (a závit) */
export function roundFeatures(v: DrawingResult["views"][number], threads: readonly { c: Vec2; R: number }[] = []): Hole[] {
  const m = new Map<string, { c: Vec2; r: Set<number> }>();
  for (const e of v.ents ?? []) {
    if (e.t !== "arc" || e.hidden || Math.abs(e.da) < 6.2) continue;
    const k = `${e.c[0].toFixed(1)}|${e.c[1].toFixed(1)}`;
    const g = m.get(k) ?? { c: e.c, r: new Set<number>() };
    g.r.add(r2(e.r));
    m.set(k, g);
  }
  return [...m.values()].map((g) => {
    const R = [...g.r].sort((a, b) => a - b);
    const s: Vec2 = [v.px + (g.c[0] - v.x0) * v.s, v.py + (g.c[1] - v.y0) * v.s];
    const th = threads.find((t) => Math.hypot(t.c[0] - s[0], t.c[1] - s[1]) < 0.05);
    return { c: g.c, r: R[R.length - 1], kind: `${th ? `M${r2((2 * th.R) / v.s)}` : `Ø${r2(2 * R[0])}`}|${th ? "" : R.join("/")}` };
  });
}

/** popis druhů děr „2× Ø10, 2× M8“ */
const names = (l: readonly Hole[]) => [...new Set(l.map((h) => h.kind))].map((k) => ((n) => `${n > 1 ? `${n}× ` : ""}${k.split("|")[0].replace(".", ",")}`)(l.filter((h) => h.kind === k).length)).join(", ");

export function missedHoles(out: DrawingResult, o: Partial<DrawingOptions>): { what: string; /** přidá druhý řez k rovnému */ cmd: string; pts: Vec2[]; parent: ViewKey } | null {
  if (!o.section || o.section.kind === "half") return null;
  const n = N[o.section.plane];
  // rodičovský pohled: rovina řezu je v něm vidět jako čára a leží v něm nejvíc děr
  const cand = out.views.filter((v) => !v.sec && v.key !== "section" && !v.brk?.length).flatMap((v) => {
    if (!["front", "top", "left", "right", "bottom", "back"].includes(v.key)) return [];
    const cam = v.cam;
    if (!cam || Math.abs(dot(cam.d, n)) > 1e-6) return [];
    return [{ v, cam, holes: roundFeatures(v, (out.threads ?? []).filter((t) => t.view === v.key)) }];
  }).sort((a, b) => b.holes.length - a.holes.length)[0];
  if (!cand || cand.holes.length < 2) return null;
  const { v, cam, holes } = cand;
  // souřadnice napříč čárou řezu v obraze (k = 1: čára vodorovná) – y obrazu jde dolů
  const k: 0 | 1 = Math.abs(dot(cam.x, n)) > 0.5 ? 0 : 1;
  const up: Vec3 = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  const at = k === 0 ? o.section.offset * dot(cam.x, n) : -o.section.offset * dot(up, n);
  const tol = 0.05;
  const paths: Vec2[][] = (o.cuts ?? []).filter((c) => c.parent === v.key).map((c) => c.pts);
  const hit = (h: Hole): boolean =>
    Math.abs(h.c[k] - at) < tol ||
    paths.some((p) => p.slice(1).some((q, i) => {
      const a = p[i];
      const L = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1;
      const t = ((h.c[0] - a[0]) * (q[0] - a[0]) + (h.c[1] - a[1]) * (q[1] - a[1])) / L;
      const d = Math.abs((q[0] - a[0]) * (h.c[1] - a[1]) - (q[1] - a[1]) * (h.c[0] - a[0])) / L;
      return d < tol && (t > -tol || i === 0) && (t < L + tol || i === p.length - 2);
    }));
  const seen = new Set(holes.filter(hit).map((h) => h.kind));
  const missed = holes.filter((h) => !seen.has(h.kind));
  if (!missed.length) return null;
  // lomený řez: jedna díra od každého druhu, po řadě zleva doprava, skoky uprostřed mezi dírami
  const j: 0 | 1 = k === 0 ? 1 : 0;
  const kinds = [...new Set(holes.map((h) => h.kind))].slice(0, 5);
  let best: { l: Hole[]; cost: number } | null = null;
  const walk = (left: string[], l: Hole[]) => {
    if (!left.length) {
      const s = [...l].sort((a, b) => a.c[j] - b.c[j]);
      let cost = 0;
      for (let i = 1; i < s.length; i++) {
        const gap = s[i].c[j] - s[i - 1].c[j] - s[i].r - s[i - 1].r;
        if (Math.abs(s[i].c[k] - s[i - 1].c[k]) < tol) continue;
        if (gap < 1) return; // není kde skočit
        cost += 10 + Math.abs(s[i].c[k] - s[i - 1].c[k]) / 1000;
      }
      cost -= Math.abs(s[s.length - 1].c[j] - s[0].c[j]) / 1e5;
      if (!best || cost < best.cost) best = { l: s, cost };
      return;
    }
    for (const h of holes.filter((q) => q.kind === left[0]).slice(0, 8)) walk(left.slice(1), [...l, h]);
  };
  walk(kinds, []);
  const pick = best as { l: Hole[]; cost: number } | null;
  // druhy, které jednou čarou obejít nejde: samostatný rovný řez první chybějící dírou
  const l = pick?.l ?? [missed[0]];
  const [lo, hi] = j === 0 ? [v.x0, v.x0 + v.w] : [v.y0, v.y0 + v.h];
  const over = 4 / v.s;
  const P = (a: number, c: number): Vec2 => (j === 0 ? [r2(a), r2(c)] : [r2(c), r2(a)]);
  const pts: Vec2[] = [P(lo - over, l[0].c[k])];
  for (let i = 1; i < l.length; i++) {
    if (Math.abs(l[i].c[k] - l[i - 1].c[k]) < tol) continue;
    const m = (l[i - 1].c[j] + l[i - 1].r + l[i].c[j] - l[i].r) / 2;
    pts.push(P(m, l[i - 1].c[k]), P(m, l[i].c[k]));
  }
  pts.push(P(hi + over, l[l.length - 1].c[k]));
  return { what: names(missed), parent: v.key as ViewKey, pts, cmd: stepCmd(v.key as ViewKey, pts) };
}
