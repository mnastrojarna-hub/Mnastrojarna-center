/**
 * Vlna 25, kolo 18 (pravda) – NS18-03: detektor překryvů na VŠECHNY prvky listu.
 *
 * Zkouška: úchylka „(0/−0,009)“ za „Ø10 h6“ přeťatá vlastní vynášecí čarou kóty a značka drsnosti „Ra 0,4“ (čáry, odkaz, šipka)
 * přes čáry a texty kót prošly jako „Překryvy na listu: 0“ a list jako HOTOVO. Dosavadní kontrola (drawing-overlaps-dim.ts)
 * brala jen text kóty × čára JINÉ kóty a značky na vrstvě kót (jednotka `roughness:…`, `gdt:…`, `datum:…`, `weld:…`) vynechala.
 *
 * Doplněno:
 * - `text-ext`: text kóty (hodnota i úchylka) přeťatý **vlastní** vynášecí čarou – úsečka kóty napříč směrem textu skrz tělo písma;
 *   kótovací čára pod textem (podél textu) je záměr a nepočítá se;
 * - `mark-dim`: čára / šipka značky (drsnost, GD&T, základna, svar) křížící čáru jiné kóty, šipku kóty nebo tělo textu kóty, a čára
 *   kóty přes text značky. Dotyk koncem (značka postavená na vynášecí čáře, šipka odkazu na čáře) se nepočítá – jen průsečík
 *   uvnitř obou úseček (≥ 0,3 mm od jejich konců).
 */
import { textBox, type DText, type Poly } from "../drawing";
import { isDimUnit } from "../drawing-overlaps-dim";
import { tr } from "../i18n";
import type { Vec2 } from "../types";

type Box = [number, number, number, number];
export type AllHit = { kind: "text-ext" | "mark-dim"; at: Box; what: string };

// značka drsnosti (zkouška NS18-03). Rámeček GD&T, základna a svar sedí u kóty záměrně (na vynášecí čáře, pod textem) –
// jejich styk s kótou bez ověření obrazem listu zatím nehlásíme (kolo 18: rámeček ⌖ na kótě kola A15 – neověřeno, odloženo)
const MARKS = new Set(["roughness"]);
const markUnit = (u: string | undefined): u is string => !!u && MARKS.has(u.slice(0, u.indexOf(":")));
const unitId = (u: string) => u.slice(u.indexOf(":") + 1);

/** úsečka p–q zasahuje do obdélníku (Liang–Barsky) */
function segHitsRect(p: Vec2, q: Vec2, r: Box): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  for (const [pp, qq] of [
    [-dx, p[0] - r[0]],
    [dx, r[2] - p[0]],
    [-dy, p[1] - r[1]],
    [dy, r[3] - p[1]],
  ] as const) {
    if (Math.abs(pp) < 1e-12) {
      if (qq < 0) return false;
      continue;
    }
    const t = qq / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** průsečík uvnitř obou úseček, aspoň `m` mm od jejich konců (dotyk koncem se nepočítá) */
function crossInside(a: Vec2, b: Vec2, c: Vec2, d: Vec2, m = 0.3): boolean {
  const r: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const s: Vec2 = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return false;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  const lr = Math.hypot(r[0], r[1]);
  const ls = Math.hypot(s[0], s[1]);
  return t * lr > m && (1 - t) * lr > m && u * ls > m && (1 - u) * ls > m;
}

function inPoly(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** tělo písma textu v jeho souřadnicích (jako drawing-overlaps-dim.ts) + převod bodu listu do nich */
function textCore(t: DText): { core: Box; loc: (p: Vec2) => Vec2 } | null {
  const b0 = textBox({ ...t, rotate: 0 });
  const w = b0[2] - b0[0];
  const x0 = b0[0] - t.x;
  const inset = Math.max(0.3, 0.15 * w);
  const core: Box = [x0 + inset, -0.7 * t.size, x0 + w - inset, -0.12 * t.size];
  if (core[2] <= core[0]) return null;
  const rad = ((t.rotate ?? 0) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    core,
    loc: (p: Vec2): Vec2 => {
      const dx = p[0] - t.x;
      const dy = p[1] - t.y;
      return [dx * c + dy * s, -dx * s + dy * c];
    },
  };
}

type Seg = { a: Vec2; b: Vec2; u: string };

/** úsečka zasahuje do těla písma textu */
function segInText(g: { a: Vec2; b: Vec2 }, tc: NonNullable<ReturnType<typeof textCore>>): boolean {
  return segHitsRect(tc.loc(g.a), tc.loc(g.b), tc.core);
}

/** šipka (vyplněný mnohoúhelník) zasahuje do těla písma */
function fillInText(pts: Vec2[], tc: NonNullable<ReturnType<typeof textCore>>): boolean {
  const L = pts.map(tc.loc);
  const [x0, y0, x1, y1] = tc.core;
  const corners: Vec2[] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  return L.some((p) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1) || L.some((p, i) => segHitsRect(p, L[(i + 1) % L.length], tc.core)) || corners.some((q) => inPoly(q, L));
}

const bboxOf = (pts: Vec2[]): Box => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];

/** překryvy úchylek / textů kót s vlastní vynášecí čarou a značek s kótami (každá dvojice jednou) */
export function allElementOverlaps(res: { polys: readonly Poly[]; texts: readonly DText[] }, strict = false): AllHit[] {
  const dimSegs: Seg[] = [];
  const dimFills: { pts: Vec2[]; u: string }[] = [];
  const markSegs: Seg[] = [];
  const markFills: { pts: Vec2[]; u: string }[] = [];
  for (const p of res.polys) {
    if (p.img || p.sym) continue;
    const dim = p.layer === "dim" && isDimUnit(p.u);
    const mark = markUnit(p.u);
    if (!dim && !mark) continue;
    const u = p.u as string;
    if (p.fill) (dim ? dimFills : markFills).push({ pts: p.pts, u });
    else for (let i = 0; i + 1 < p.pts.length; i++) (dim ? dimSegs : markSegs).push({ a: p.pts[i], b: p.pts[i + 1], u });
  }
  const out: AllHit[] = [];
  const seen = new Set<string>();
  const add = (key: string, h: AllHit) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(h);
  };
  const dimTexts = res.texts.filter((t) => isDimUnit(t.u) && t.s.trim());
  const markTexts = res.texts.filter((t) => markUnit(t.u) && t.s.trim());

  // (a) text kóty × vlastní vynášecí čára (úsečka kóty napříč směrem textu skrz tělo písma)
  for (const t of dimTexts) {
    const tc = textCore(t);
    if (!tc) continue;
    for (const g of dimSegs) {
      if (g.u !== t.u) continue;
      const a = tc.loc(g.a);
      const b = tc.loc(g.b);
      if (Math.abs(b[1] - a[1]) < 3 * Math.abs(b[0] - a[0])) continue; // podél textu = kótovací čára pod textem
      if (!segHitsRect(a, b, tc.core)) continue;
      add(`e|${t.u}|${t.s}`, { kind: "text-ext", at: textBox(t) as Box, what: `„${t.s}“ × ${tr("vynášecí čára kóty {0}", unitId(t.u as string))}` });
      break;
    }
  }
  if (!markSegs.length && !markFills.length && !markTexts.length) return out;
  const mname = (u: string) => `${tr("drsnosti")} ${unitId(u)}`;
  // kóta, NA KTEROU je značka postavená (`výkres značka drsnost … na <kóta>`: hrot značky v prodloužení kótovací / vynášecí
  // čáry, ≤ 3 mm za jejím koncem – drawing-marks.ts dimAnchorDir). Rameno značky přes čáru této kóty je umístění u kóty, ne
  // překryv (parita 86-w23-round3); čára / šipka / text JINÉ kóty se hlásí dál.
  const hostOf = (mu: string): Set<string> => {
    const tips = markSegs.filter((m) => m.u === mu).flatMap((m) => [m.a, m.b]);
    const host = new Set<string>();
    for (const g of dimSegs) {
      const d: Vec2 = [g.b[0] - g.a[0], g.b[1] - g.a[1]];
      const L = Math.hypot(d[0], d[1]);
      if (L < 1e-9) continue;
      for (const q of tips) {
        const w: Vec2 = [q[0] - g.a[0], q[1] - g.a[1]];
        const along = (w[0] * d[0] + w[1] * d[1]) / L;
        const perp = Math.abs(w[0] * d[1] - w[1] * d[0]) / L;
        if (perp < 0.3 && along > -3 && along < L + 3) host.add(g.u);
      }
    }
    return host;
  };
  const hosts = new Map<string, Set<string>>();
  const isHost = (mu: string, du: string) => {
    if (!hosts.has(mu)) hosts.set(mu, hostOf(mu));
    return hosts.get(mu)!.has(du);
  };
  // vlna 26 (A4): rovný odkaz značky (končí šipkou na ploše) smí napříč přejít tenkou vynášecí čáru – u stupňovitého čepu jsou
  // všechny menší průměry mezi vynášecími čarami většího. Vlna 28 (BD28-14): stejně smí napříč přejít kótovací čáru – k ploše za
  // celkovým rozměrem (dosedací plocha příruby za Ø) jinak odkaz nevede; rámeček tolerance to smí taky. Šipka a text jsou překryv
  // dál; `strict` = hlásit vše.
  const near = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05;
  const along = (f: Vec2[], g: Seg): number => {
    const [ax, ay] = [(f[1][0] + f[2][0]) / 2 - f[0][0], (f[1][1] + f[2][1]) / 2 - f[0][1]];
    const [bx, by] = [g.b[0] - g.a[0], g.b[1] - g.a[1]];
    return Math.abs(ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
  };
  const leaderSeg = (m: Seg) => markFills.some((f) => f.u === m.u && f.pts.length >= 3 && (near(f.pts[0], m.a) || near(f.pts[0], m.b)));
  const extLine = (g: Seg) => {
    const f = dimFills.filter((q) => q.u === g.u && q.pts.length >= 3);
    return f.length > 0 && f.every((q) => along(q.pts, g) < 0.05);
  };
  const dimLine = (g: Seg) => dimFills.some((q) => q.u === g.u && q.pts.length >= 3 && along(q.pts, g) > 0.99);
  const steep = (m: Seg, g: Seg) => {
    const [ax, ay, bx, by] = [m.b[0] - m.a[0], m.b[1] - m.a[1], g.b[0] - g.a[0], g.b[1] - g.a[1]];
    return Math.abs(ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1) > 0.6;
  };
  // (b) značka × kóta
  for (const m of markSegs) {
    for (const g of dimSegs)
      if (!isHost(m.u, g.u) && !(!strict && leaderSeg(m) && (extLine(g) || dimLine(g)) && steep(m, g)) && crossInside(m.a, m.b, g.a, g.b)) add(`m|${m.u}|${g.u}`, { kind: "mark-dim", at: bboxOf([m.a, m.b, g.a, g.b]), what: tr("značka {0} × čára kóty {1}", mname(m.u), unitId(g.u)) });
    for (const f of dimFills) {
      if (isHost(m.u, f.u)) continue;
      const L = f.pts;
      if (L.some((p, i) => crossInside(m.a, m.b, p, L[(i + 1) % L.length], 0.05)) || inPoly(m.a, L) || inPoly(m.b, L))
        add(`m|${m.u}|${f.u}`, { kind: "mark-dim", at: bboxOf([m.a, m.b, ...L]), what: tr("značka {0} × šipka kóty {1}", mname(m.u), unitId(f.u)) });
    }
  }
  for (const t of dimTexts) {
    const tc = textCore(t);
    if (!tc) continue;
    const hitBy = markSegs.find((m) => segInText(m, tc))?.u ?? markFills.find((f) => fillInText(f.pts, tc))?.u;
    if (hitBy) add(`t|${hitBy}|${t.u}|${t.s}`, { kind: "mark-dim", at: textBox(t) as Box, what: `„${t.s}“ × ${tr("značka {0}", mname(hitBy))}` });
  }
  for (const t of markTexts) {
    const tc = textCore(t);
    if (!tc) continue;
    const g = dimSegs.find((s) => segInText(s, tc)) ?? dimFills.find((f) => fillInText(f.pts, tc));
    if (g) add(`k|${t.u}|${g.u}`, { kind: "mark-dim", at: textBox(t) as Box, what: `„${t.s}“ × ${tr("kóta {0}", unitId(g.u))}` });
  }
  return out;
}
