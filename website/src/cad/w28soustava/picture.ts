/** Vlna 28, LT28-06 – obrázky soustavy: schéma bloků a grafy v čase (SVG, bez prohlížeče). */
import { tr } from "../i18n";
import { thin } from "../w28pneu/chart";
import { chartSvg, type Series } from "../w28potrubi/chart";
import { n3 } from "../w28potrubi/text";
import { inputsOf } from "./blocks";
import { id, type El } from "./model";
import type { SysResult, Trace } from "./result";
import { shown } from "./units";

const INK = ["#E03930", "#1d4ed8", "#272425", "#8795a5"];
export type Size = { width?: number; height?: number };
/** grafy pod sebou: veličiny se stejnou jednotkou a podobnou velikostí sdílejí jeden */
export function sysChart(r: SysResult, o: Size = {}): string {
  const W = o.width ?? 620;
  const H = o.height ?? 200;
  const size = (t: Trace) => Math.max(Math.abs(t.max), Math.abs(t.min));
  const sets: Trace[][] = [];
  for (const t of r.traces) {
    const home = sets.find((s) => s.length < 3 && s[0].dim === t.dim && (!size(t) || !size(s[0]) || Math.abs(Math.log10(size(t) / size(s[0]))) < 1));
    if (home && t.dim) home.push(t);
    else sets.push([t]);
  }
  const all = sets.map((set) => {
    const u = shown(set[0].dim);
    const goal = r.aims.find((a) => set.some((t) => id(t.name) === id(a.goal.s)));
    const series = set.map((t, i): Series => ({ name: t.name, color: INK[i], pts: thin(t.pts, (p) => p[0], 500).map(([x, y]) => [x, y * u.k]) }));
    return chartSvg({
      x: `${tr("čas")} [s]`, y: u.u ? `[${u.u}]` : "", width: W, height: H, zero: true, series,
      ...(goal ? { line: { y: goal.goal.to * u.k, text: tr("cíl") } } : {}),
      ...(goal?.time ? { mark: { x: goal.time, y: at(set.find((t) => id(t.name) === id(goal.goal.s))!, goal.time) * u.k, text: `${n3(goal.time)} s` } } : {}),
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H * all.length}" width="${W}" height="${H * all.length}">${all.map((s, i) => s.replace("<svg ", `<svg x="0" y="${i * H}" `)).join("")}</svg>`;
}
const at = (t: Trace, x: number): number => t.pts.find((p) => p[0] >= x)?.[1] ?? t.end;

const short = (v: number): string => (Number.isFinite(v) ? n3(v) : "∞");
/** druh prvku a jeho hlavní číslo do schématu */
export function brief(e: El): string {
  const big = (v: number, u: string) => (v >= 1000 ? `${short(v / 1000)} k${u}` : `${short(v)} ${u}`);
  const src = (v: number, d: Trace["dim"]) => `${short(v * shown(d).k)}${shown(d).u ? ` ${shown(d).u}` : ""}`;
  switch (e.k) {
    case "const": return src(e.v, e.dim);
    case "input": return tr("vstup");
    case "step": return `${tr("skok")} ${src(e.v, e.dim)}`;
    case "ramp": return `${tr("rampa")} ${src(e.v, e.dim)}`;
    case "sine": return `${short(e.f)} Hz`;
    case "series": return tr("průběh");
    case "sum": return e.in.map((q) => (q.m < 0 ? "−" : "+")).join(" ");
    case "mul": return "×";
    case "div": return "÷";
    case "gain": return e.K === 1 && !e.off ? "=" : `× ${short(e.K)}`;
    case "func": return { abs: "|u|", sqrt: "√u", sin: "sin", cos: "cos", square: "u²", wrap: "±180°" }[e.f];
    case "int": return "∫";
    case "der": return "d/dt";
    case "tf": return tr("přenos {0}. řádu", e.den.length - 1);
    case "limit": return `${short(e.lo)} … ${short(e.hi)}`;
    case "slew": return tr("strmost");
    case "dead": return tr("necitlivost");
    case "play": return tr("vůle");
    case "delay": return `${tr("zpoždění")} ${short(1000 * e.T)} ms`;
    case "relay": return tr("relé");
    case "table": case "map": return tr("tabulka");
    case "cmp": return typeof e.b === "number" ? `${e.op} ${src(e.b, e.dim ?? "")}` : `${e.op} ${e.b}`;
    case "and": return tr("zároveň");
    case "or": return tr("nebo");
    case "not": return tr("ne");
    case "switch": return tr("přepínač");
    case "latch": return tr("paměť");
    case "timer": return `${tr("časovač")} ${short(e.T)} s`;
    case "states": return tr("stavy");
    case "pid": return e.Ts ? `PID ${short(1000 * e.Ts)} ms` : e.D ? "PID" : e.I ? "PI" : "P";
    case "hold": return `${tr("vzorek")} ${short(1000 * e.Ts)} ms`;
    case "ztf": return tr("číslicový");
    case "mass": return e.from && !e.m ? tr("z dílu") : e.rot ? `${short(e.m)} kg·m²` : `${short(e.m)} kg`;
    case "gear": return tr("převod");
    case "spring": return tr("pružina");
    case "damper": return tr("tlumič");
    case "stopper": return tr("doraz");
    case "force": return typeof e.v === "number" ? big(e.v, "N") : tr("síla");
    case "motor": return tr("motor");
    case "circuit": return tr("obvod");
    case "hydro": return tr("hydraulika");
    case "pneu": return tr("pneumatika");
    case "model": return tr("vlastní model");
  }
}
const tone = (e: El): [string, string] =>
  ["mass", "gear", "spring", "damper", "stopper", "force"].includes(e.k) ? ["#f2f5f8", "#6b7785"] : e.k === "motor" || e.k === "circuit" ? ["#fff7e0", "#b7791f"] : e.k === "hydro" || e.k === "pneu" ? ["#e6f0ff", "#1d4ed8"] : ["#ffffff", "#272425"];

type Edge = { a: number; b: number; /** pevné spojení těles, bez šipky */ solid: boolean };
function edgesOf(els: readonly El[]): Edge[] {
  const by = new Map(els.map((e, i) => [id(e.name), i]));
  const at = (ref: string | undefined) => (ref === undefined ? undefined : by.get(id(ref).split(".")[0]));
  const out: Edge[] = [];
  const add = (a: number | undefined, b: number | undefined, solid: boolean) => {
    if (a !== undefined && b !== undefined && a !== b && !out.some((q) => q.a === a && q.b === b)) out.push({ a, b, solid });
  };
  els.forEach((e, i) => {
    for (const r of inputsOf(e)) add(at(r), i, false);
    if (e.k === "force") add(i, at(e.on), false);
    if (e.k === "gear") add(at(e.of), i, true);
    if (e.k === "mass") add(at(e.on), i, true);
    if (e.k === "spring" || e.k === "damper" || e.k === "stopper") add(at(e.a), i, true), add(i, at(e.b), true);
    if ((e.k === "hydro" || e.k === "pneu") && e.with) add(at(e.with), i, true);
  });
  return out;
}
const BOX = { w: 112, h: 40, gx: 46, gy: 16 };
/** schéma: signál jde zleva doprava, zpětná vazba pod bloky zpět; tělesa spojuje silná čára */
export function schemeSvg(els: readonly El[]): string {
  const edges = edgesOf(els);
  const n = els.length;
  // zpětné hrany: hloubkový průchod od zdrojů
  const color = new Uint8Array(n);
  const back = new Set<Edge>();
  const walk = (v: number): void => {
    color[v] = 1;
    for (const q of edges) if (q.a === v) {
      if (color[q.b] === 1) back.add(q);
      else if (!color[q.b]) walk(q.b);
    }
    color[v] = 2;
  };
  const fed = new Set(edges.map((q) => q.b));
  els.forEach((_, i) => !fed.has(i) && !color[i] && walk(i));
  els.forEach((_, i) => !color[i] && walk(i));
  const go = edges.filter((q) => !back.has(q));
  const layer = new Int32Array(n);
  for (let k = 0; k < n; k++) for (const q of go) layer[q.b] = Math.max(layer[q.b], layer[q.a] + 1);
  // zdroj hned před svým odběratelem
  for (let i = 0; i < n; i++) if (!fed.has(i)) {
    const to = go.filter((q) => q.a === i).map((q) => layer[q.b] - 1);
    if (to.length) layer[i] = Math.min(...to);
  }
  // dlouhá hrana dostane ve vrstvách, kterými prochází, vlastní místo
  type Spot = { el?: number; row: number };
  const spots: Spot[][] = Array.from({ length: Math.max(...layer) + 1 }, () => []);
  const place = Array.from({ length: n }, (_, i): Spot => ({ el: i, row: 0 }));
  place.forEach((p, i) => spots[layer[i]].push(p));
  const path = new Map<Edge, Spot[]>();
  for (const q of go) {
    const way: Spot[] = [place[q.a]];
    for (let k = layer[q.a] + 1; k < layer[q.b]; k++) {
      const p: Spot = { row: 0 };
      spots[k].push(p);
      way.push(p);
    }
    path.set(q, [...way, place[q.b]]);
  }
  const links = [...path.values()].flatMap((w) => w.slice(1).map((p, i) => [w[i], p] as const));
  spots.forEach((s) => s.forEach((p, i) => (p.row = i)));
  for (let k = 0; k < 12; k++) {
    for (const s of k % 2 ? [...spots].reverse() : spots) {
      const want = new Map(s.map((p) => {
        const near = links.flatMap(([a, b]) => (a === p ? [b.row] : b === p ? [a.row] : []));
        return [p, near.length ? near.reduce((a, v) => a + v, 0) / near.length : p.row] as const;
      }));
      s.sort((a, b) => want.get(a)! - want.get(b)!);
      // co nejblíž sousedům, ale bez překrytí
      let last = -1;
      for (const p of s) last = p.row = Math.max(last + 1, Math.round(want.get(p)!));
      const over = Math.min(...s.map((p) => p.row));
      if (over < 0) s.forEach((p) => (p.row -= over));
    }
  }
  const rows = [...new Set(spots.flat().map((p) => p.row))].sort((a, b) => a - b);
  spots.flat().forEach((p) => (p.row = rows.indexOf(p.row)));
  const X = (k: number) => 26 + k * (BOX.w + BOX.gx);
  const Y = (r: number) => 12 + r * (BOX.h + BOX.gy);
  const bottom = Y(rows.length) - BOX.gy + 12;
  const W = X(spots.length) - BOX.gx + 26;
  const H = bottom + 9 * back.size + 6;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const mid = (p: Spot) => Y(p.row) + BOX.h / 2;
  // víc čar do jednoho bloku: každá má svou výšku
  const port = (i: number, q: Edge, side: "a" | "b") => {
    const all = edges.filter((z) => z[side] === i).sort((a, b) => (back.has(a) ? 1 : 0) - (back.has(b) ? 1 : 0) || place[side === "a" ? a.b : a.a].row - place[side === "a" ? b.b : b.a].row);
    return mid(place[i]) + (all.indexOf(q) - (all.length - 1) / 2) * Math.min(9, 30 / all.length);
  };
  const lines: string[] = [];
  const draw = (d: string, q: Edge) => lines.push(`<path d="${d}" fill="none" stroke="${q.solid ? "#6b7785" : "#272425"}" stroke-width="${q.solid ? 3 : 1.3}"${q.solid ? "" : ' marker-end="url(#a)"'}/>`);
  for (const [q, way] of path) {
    let d = "";
    way.forEach((p, i) => {
      const k = layer[q.a] + i;
      if (!i) d += `M${X(k) + BOX.w} ${port(q.a, q, "a")}`;
      else {
        const y0 = i === 1 ? port(q.a, q, "a") : mid(way[i - 1]);
        const y1 = i === way.length - 1 ? port(q.b, q, "b") : mid(p);
        // svislý úsek v mezeře, pro každého odběratele jinde
        const x = X(k) - BOX.gx / 2 + ((q.a * 7) % 5) * 4 - 8;
        d += `${y0 === y1 ? "" : `H${x}V${y1}`}H${X(k) + (i === way.length - 1 ? (q.solid ? 0 : -2) : BOX.w)}`;
      }
    });
    draw(d, q);
  }
  [...back].forEach((q, i) => {
    const y = bottom + 9 * i;
    draw(`M${X(layer[q.a]) + BOX.w} ${port(q.a, q, "a")}h${7 + (i % 4) * 3}V${y}H${X(layer[q.b]) - 10 - (i % 4) * 3}V${port(q.b, q, "b")}H${X(layer[q.b]) - (q.solid ? 0 : 2)}`, q);
  });
  const boxes = els.map((e, i) => {
    const [x, y] = [X(layer[i]), Y(place[i].row)];
    const [fill, edge] = tone(e);
    const t = brief(e);
    const cutName = e.name.length > 15 ? `${e.name.slice(0, 14)}…` : e.name;
    return `<g data-block="${esc(e.name)}"><rect x="${x}" y="${y}" width="${BOX.w}" height="${BOX.h}" rx="4" fill="${fill}" stroke="${edge}" stroke-width="1.3"/><text x="${x + BOX.w / 2}" y="${y + 17}" text-anchor="middle" font-weight="bold">${esc(cutName)}</text><text x="${x + BOX.w / 2}" y="${y + 32}" text-anchor="middle" font-size="11" fill="#5b6776">${esc(t.length > 19 ? `${t.slice(0, 18)}…` : t)}</text></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Arial, sans-serif" font-size="12.5" fill="#26303b"><defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#272425"/></marker></defs><rect width="${W}" height="${H}" fill="#ffffff"/>${lines.join("")}${boxes.join("")}</svg>`;
}
