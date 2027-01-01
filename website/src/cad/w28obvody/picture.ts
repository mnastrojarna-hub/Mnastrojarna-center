/** Vlna 28, LT28-04 – graf průběhů (napětí, proudy, otáčky pod sebou) a jednoduché schéma jako SVG, pro okno i soubor. */
import { tr } from "../i18n";
import { chartSvg, type Series } from "../w28potrubi/chart";
import { n3 } from "../w28potrubi/text";
import { stateAt } from "./check";
import { eng } from "./fmt";
import type { El, Net } from "./net";
import type { Result } from "./solve";

const COLORS = ["#1F6FB2", "#E03930", "#2E8B57", "#B7791F", "#6B4FA0", "#272425"];
type Want = { nodes: string[]; els: string[]; speeds: string[] };
/** výběr křivek: `B`, `I(R1)`, `n(M1)`; bez výběru nejvýš čtyři uzly a čtyři proudy */
export function pick(r: Result, want: readonly string[]): Want & { lost: string[] } {
  const out: Want & { lost: string[] } = { nodes: [], els: [], speeds: [], lost: [] };
  for (const x of want.flatMap((w) => w.split(",")).filter(Boolean)) {
    const m = /^([IUVN])\((.+)\)$/i.exec(x);
    const name = (m?.[2] ?? x).toUpperCase();
    const k = m?.[1].toUpperCase();
    if (k === "I" && r.els.some((e) => e.name === name)) out.els.push(name);
    else if (k === "N" && r.motors.some((e) => e.name === name)) out.speeds.push(name);
    else if (k !== "I" && k !== "N" && r.nodes.some((n) => n.name === name)) out.nodes.push(name);
    else if (!m && r.els.some((e) => e.name === name)) out.els.push(name);
    else out.lost.push(x);
  }
  if (out.nodes.length + out.els.length + out.speeds.length) return out;
  // stejné napětí (za sepnutým spínačem) a stejný proud (v sérii) se nekreslí dvakrát
  const seen = new Set<string>();
  for (const n of r.nodes) {
    const key = `u${Math.abs(n.rms ?? n.u).toPrecision(5)}|${(n.max ?? n.ph ?? 0).toPrecision(4)}`;
    if (seen.has(key) || out.nodes.length >= 4) continue;
    seen.add(key);
    out.nodes.push(n.name);
  }
  const load = r.els.filter((e) => e.k !== "U" && e.k !== "I");
  for (const e of load.length ? load : r.els) {
    const key = `${Math.abs(e.rms ?? e.i).toPrecision(5)}|${Math.abs(e.max ?? e.phi ?? 0).toPrecision(4)}`;
    if (e.k === "A" || seen.has(key) || out.els.length >= 4) continue;
    seen.add(key);
    out.els.push(e.name);
  }
  if (r.run) out.speeds = r.motors.map((m) => m.name);
  return out;
}

/** křivky v čase [s]; bez průběhu (stejnosměrný ustálený stav) null */
function curves(r: Result): { t: number[]; of: (col: number) => number[]; q: NonNullable<Result["run"]>["q"] } | null {
  if (r.run) return { t: r.run.t, q: r.run.q, of: (c) => r.run!.x.map((x) => x[c]) };
  if (!r.ac) return null;
  const t = Array.from({ length: 241 }, (_, k) => k / 120 / r.f!);
  return { t, q: r.ac.q, of: (c) => t.map((s) => Math.SQRT2 * (r.ac!.re[c] * Math.sin(2 * Math.PI * r.f! * s) + r.ac!.im[c] * Math.cos(2 * Math.PI * r.f! * s))) };
}
const nice = (top: number): [number, string] => (top >= 1e3 ? [1e3, "k"] : top >= 1 || top === 0 ? [1, ""] : top >= 1e-3 ? [1e-3, "m"] : [1e-6, "µ"]);

export function waveSvg(r: Result, want: readonly string[] = [], size: { width?: number; height?: number } = {}): string | null {
  const w = pick(r, want);
  const c = curves(r);
  if (!c) return null;
  const end = c.t[c.t.length - 1];
  const [tk, tu] = end >= 1 ? [1, "s"] : end >= 1e-3 ? [1e-3, "ms"] : [1e-6, "µs"];
  // napěťová špička po rozepnutí cívky by graf zploštila na čáru
  const cap = r.run?.spark ? 3 * Math.max(...r.els.filter((e) => e.k === "U").map((e) => Math.abs(e.u)), 1) : Infinity;
  const src = new Map(r.els.map((e) => [e.name, e.k === "U" || e.k === "I"]));
  const part = (names: string[], col: (n: string) => number, unit: string, y: (u: string) => string, k0 = 1): string | null => {
    if (!names.length) return null;
    const data = names.map((n) => c.of(col(n)).map((v) => Math.max(-cap, Math.min(cap, v * k0 * (src.get(n) && unit === "A" ? -1 : 1)))));
    const [k, p] = unit === "V" || unit === "A" ? nice(Math.max(...data.flat().map(Math.abs))) : [1, ""];
    const series: Series[] = data.map((d, i) => ({ name: names[i], color: COLORS[i % COLORS.length], pts: d.map((v, j): [number, number] => [c.t[j] / tk, v / k]) }));
    return chartSvg({ width: size.width ?? 640, height: size.height ?? 240, x: tr("čas [{0}]", tu), y: y(p + unit), zero: true, series });
  };
  const parts = [
    part(w.nodes, (n) => c.q.at.get(n)!, "V", (u) => tr("napětí [{0}]", u)),
    part(w.els.filter((n) => c.q.cur.has(n)), (n) => c.q.cur.get(n)!, "A", (u) => tr("proud [{0}]", u)),
    part(w.speeds.filter((n) => c.q.speed.has(n)), (n) => c.q.speed.get(n)!, "ot", () => tr("otáčky [1/min]"), 30 / Math.PI),
  ].filter((s): s is string => !!s);
  if (!parts.length) return null;
  const [W, H] = [size.width ?? 640, size.height ?? 240];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H * parts.length}" width="${W}" height="${H * parts.length}">${parts.map((s, i) => s.replace("<svg ", `<svg y="${i * H}" `)).join("")}</svg>`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** hodnota prvku do schématu */
export function valueText(e: El): string {
  const src = (s: Extract<El, { k: "U" }>["src"], u: string) => (s.k === "sin" ? `${eng(s.rms, u)} ${eng(s.f, "Hz")}` : eng(s.v, u) + (s.k === "rect" ? ` ${eng(s.f, "Hz")}` : ""));
  switch (e.k) {
    case "U": return src(e.src, "V");
    case "I": return src(e.src, "A");
    case "R": return eng(e.r, "Ω");
    case "L": return eng(e.l, "H");
    case "C": return eng(e.c, "F");
    case "Z": return eng(e.p, "W");
    case "S": return e.at.length ? eng(e.at[0].t, "s") : "";
    case "F": return `${e.type}${e.type === "gG" ? " " : ""}${n3(e.In)}`;
    case "W": return `${n3(e.len)} m ${n3(e.S)} mm²`;
    case "T": return `${n3(e.n)} : 1`;
    case "M": return tr("dc");
    case "A": return eng(e.p, "W");
  }
}
/**
 * Schéma: uzly jsou vodorovné čáry pod sebou (zdroj nahoře, zem dole), každý prvek má svůj svislý sloupec mezi dvěma uzly.
 * Kreslí se vždy bez křížení popisů, i když neodpovídá rozmístění v rozvaděči.
 */
export function schemeSvg(net: Net): string {
  const ends = (e: El): [string, string][] => (e.k === "T" ? [[e.a, e.b], [e.c, e.d]] : [[e.a, e.b]]);
  const order: string[] = [];
  const see = (n: string) => n !== net.ground && !order.includes(n) && order.push(n);
  // pořadí uzlů po proudu od zdrojů
  for (const e of net.els) if (e.k === "U" || e.k === "I") see(e.a), see(e.b);
  for (let k = 0; k < order.length; k++) for (const e of net.els) for (const p of ends(e)) if (p.includes(order[k])) p.forEach(see);
  for (const e of net.els) for (const p of ends(e)) p.forEach(see), e.k === "A" && see(e.c);
  order.push(net.ground);
  const ROW = 78;
  const COL = 92;
  const y = (n: string) => 34 + order.indexOf(n) * ROW;
  const cols = net.els.reduce((s, e) => s + (e.k === "T" ? 2 : 1), 0);
  const [W, H] = [70 + cols * COL, 34 + (order.length - 1) * ROW + 40];
  const out: string[] = [];
  const line = (d: string, extra = "") => out.push(`<path d="${d}" fill="none" stroke="#272425" stroke-width="1.6" ${extra}/>`);
  const used = new Map<string, [number, number]>();
  const touch = (n: string, x: number) => {
    const u = used.get(n) ?? [x, x];
    used.set(n, [Math.min(u[0], x), Math.max(u[1], x)]);
  };
  const dots: string[] = [];
  const body: string[] = [];
  const symbol = (e: El, x: number, m: number, flip: boolean, side: 0 | 1) => {
    const o: string[] = [];
    const L = (d: string, w = 1.8, fill = "#ffffff") => o.push(`<path d="${d}" fill="${fill}" stroke="#272425" stroke-width="${w}"/>`);
    const C = (r: number) => o.push(`<circle cx="${x}" cy="${m}" r="${r}" fill="#ffffff" stroke="#272425" stroke-width="1.8"/>`);
    const T = (s: string, dy = 4, size = 12) => o.push(`<text x="${x}" y="${m + dy}" text-anchor="middle" font-size="${size}" font-weight="bold">${esc(s)}</text>`);
    const gap = (h: number) => o.push(`<path d="M${x} ${m - h}V${m + h}" stroke="#ffffff" stroke-width="5"/>`);
    if (e.k === "U" || e.k === "I") {
      C(14);
      if (e.src.k === "sin") L(`M${x - 8} ${m}q4 -9 8 0t8 0`, 1.8, "none");
      else if (e.src.k === "rect") L(`M${x - 8} ${m + 4}V${m - 4}H${x}V${m + 4}H${x + 8}V${m - 4}`, 1.6, "none");
      else if (e.k === "I") T("I");
      else T("=", 5, 16);
      if (e.k === "U" && e.src.k !== "sin") o.push(`<text x="${x - 20}" y="${m + (flip ? 22 : -14)}" font-size="13">+</text>`);
    } else if (e.k === "R" || e.k === "Z") L(`M${x - 7} ${m - 15}h14v30h-14Z`), e.k === "Z" && T("Z");
    else if (e.k === "W") L(`M${x - 3} ${m - 15}h6v30h-6Z`, 1.3, "#F3E3D3");
    else if (e.k === "L" || e.k === "T") {
      gap(16);
      const d = side ? 0 : 1;
      L(`M${x} ${m - 16}${Array.from({ length: 4 }, () => `a4 4 0 0 ${d} 0 8`).join("")}`, 1.8, "none");
    } else if (e.k === "C") gap(4), L(`M${x - 11} ${m - 4}h22M${x - 11} ${m + 4}h22`, 2.2, "none");
    else if (e.k === "S") gap(10), L(stateAt(e, net.time ?? Infinity) ? `M${x} ${m + 10}L${x - 2} ${m - 11}` : `M${x} ${m + 10}L${x - 12} ${m - 9}`, 2, "none");
    else if (e.k === "F") {
      if (e.type === "gG") L(`M${x - 6} ${m - 14}h12v28h-12Z`), L(`M${x} ${m - 14}v28`, 1.2);
      else gap(10), L(`M${x} ${m + 10}L${x - 11} ${m - 8}M${x - 4} ${m - 14}l8 8M${x + 4} ${m - 14}l-8 8`, 1.8, "none");
    } else {
      C(15);
      T(e.k === "M" ? "M=" : "M3~", 4, e.k === "M" ? 12 : 10);
    }
    body.push(...o);
  };
  let c = 0;
  for (const e of net.els) {
    const x = 74 + c * COL;
    if (e.k === "A") {
      const m = Math.max(y(e.a), y(e.b), y(e.c)) - ROW / 2;
      [e.a, e.b, e.c].forEach((n, k) => {
        const xx = x + (k - 1) * 9;
        line(`M${xx} ${y(n)}V${m}`);
        touch(n, xx);
        dots.push(`<circle cx="${xx}" cy="${y(n)}" r="3" fill="#272425"/>`);
      });
      symbol(e, x, m, false, 0);
      body.push(`<text x="${x + 20}" y="${m - 2}" font-weight="bold">${esc(e.name)}</text><text x="${x + 20}" y="${m + 12}" fill="#5b6776">${esc(valueText(e))}</text>`);
      c++;
      continue;
    }
    ends(e).forEach(([a, b], side) => {
      const xx = x + side * (COL * 0.42);
      const [y0, y1] = [Math.min(y(a), y(b)), Math.max(y(a), y(b))];
      // značka v mezeře mezi uzly, ne na cizí čáře
      const gaps = Math.round((y1 - y0) / ROW);
      const m = y0 + (Math.floor(gaps / 2) + 0.5) * ROW;
      line(`M${xx} ${y0}V${y1}`);
      for (const n of [a, b]) touch(n, xx), dots.push(`<circle cx="${xx}" cy="${y(n)}" r="3" fill="#272425"/>`);
      symbol(e, xx, m, y(a) > y(b), side as 0 | 1);
      if (e.k !== "T" || side) body.push(`<text x="${xx + 18}" y="${m - 2}" font-weight="bold">${esc(e.name)}</text><text x="${xx + 18}" y="${m + 12}" fill="#5b6776" font-size="10.5">${esc(valueText(e))}</text>`);
    });
    c += e.k === "T" ? 2 : 1;
  }
  const rails: string[] = [];
  for (const n of order) {
    const [x0, x1] = used.get(n) ?? [74, 74];
    rails.push(`<path d="M${Math.min(40, x0)} ${y(n)}H${x1}" stroke="${n === net.ground ? "#272425" : "#1F6FB2"}" stroke-width="2.2"/>`);
    rails.push(`<text x="34" y="${y(n) + 4}" text-anchor="end" font-weight="bold" fill="#1F6FB2">${esc(n.length > 5 ? `${n.slice(0, 4)}…` : n)}</text>`);
  }
  const g = y(net.ground);
  rails.push(`<path d="M46 ${g}v8M38 ${g + 8}h16M41 ${g + 12}h10M44 ${g + 16}h4" stroke="#272425" stroke-width="1.6" fill="none"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Arial, sans-serif" font-size="11.5" fill="#26303b"><rect width="${W}" height="${H}" fill="#ffffff"/>${out.join("")}${rails.join("")}${body.join("")}${dots.join("")}</svg>`;
}
