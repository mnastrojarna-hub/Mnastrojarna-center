/** Vlna 28, LT28-04 – graf průběhů (napětí, proudy, otáčky pod sebou) a jednoduché schéma jako SVG, pro okno i soubor. */
import { tr } from "../i18n";
import { chartSvg, type Series } from "../w28potrubi/chart";
import { n3 } from "../w28potrubi/text";
import { stateAt } from "./check";
import { eng } from "./fmt";
import { feeds, isLogic, nodesOf, type El, type Net } from "./net";
import type { Result } from "./solve";
import { db } from "./sweep";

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
  const load = r.els.filter((e) => !feeds(e.k) && !/\.C\w*$/.test(e.name));
  for (const e of load.length ? load : r.els) {
    const c = r.ac?.q.cur.get(e.name);
    const ph = c === undefined ? 0 : Math.atan2(r.ac!.im[c], r.ac!.re[c]);
    const key = `${Math.abs(e.rms ?? e.i).toPrecision(5)}|${Math.abs(e.max ?? ph).toPrecision(4)}${ph < 0 && e.max === undefined ? "-" : ""}`;
    if (r.run && !e.max && !e.rms) continue; // číslicový vstup proud nebere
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

/** zesílení [dB] a fáze [°] proti kmitočtu v logaritmické stupnici */
function bodeSvg(b: NonNullable<Result["bode"]>, size: { width?: number; height?: number }): string {
  const [W, H] = [size.width ?? 640, size.height ?? 240];
  const x = (v: number) => Math.log10(v);
  const label = (v: number) => eng(10 ** v, "Hz");
  const one = (y: string, d: number[], k: number) => chartSvg({ width: W, height: H, x: tr("kmitočet"), y, fx: label, series: [{ name: `${b.src} → ${b.out}`, color: COLORS[k], pts: d.map((v, j): [number, number] => [x(b.f[j]), v]) }] });
  return stack([one(tr("zesílení [dB]"), b.mag.map(db), 0), one(tr("fáze [°]"), b.ph, 1)], W, H);
}
const stack = (parts: string[], W: number, H: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H * parts.length}" width="${W}" height="${H * parts.length}">${parts.map((s, i) => s.replace("<svg ", `<svg y="${i * H}" `)).join("")}</svg>`;

export function waveSvg(r: Result, want: readonly string[] = [], size: { width?: number; height?: number } = {}): string | null {
  if (r.bode) return bodeSvg(r.bode, size);
  const w = pick(r, want);
  const c = curves(r);
  if (!c) return null;
  const end = c.t[c.t.length - 1];
  const [tk, tu] = end >= 1 ? [1, "s"] : end >= 1e-3 ? [1e-3, "ms"] : [1e-6, "µs"];
  // napěťová špička po rozepnutí cívky by graf zploštila na čáru
  const cap = r.run?.spark ? 3 * Math.max(...r.els.filter((e) => e.k === "U").map((e) => Math.abs(e.u)), 1) : Infinity;
  const src = new Map(r.els.map((e) => [e.name, feeds(e.k)]));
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
  return stack(parts, size.width ?? 640, size.height ?? 240);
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
    case "M": return "";
    case "A": return eng(e.p, "W");
    case "D": return e.bv ? eng(e.bv.v, "V") : "";
    case "Q": return `β ${n3(e.bf)}`;
    case "N": return `Uth ${n3(e.vth)} V`;
    case "O": return `${n3(e.lo)} / ${n3(e.hi)} V`;
    case "X": return e.fn === "ton" || e.fn === "tof" || e.fn === "tp" ? eng(e.time!, "s") : e.fn === "ad" || (e.fn === "out" && e.bits) ? `${e.bits} bit` : e.fn === "count" && e.mod ? `mod ${e.mod}` : "";
  }
}
/** vývody prvku kresleného jako rámeček: písmeno a uzel */
function pins(e: El): [string, string][] | null {
  if (e.k === "A") return [["U", e.a], ["V", e.b], ["W", e.c]];
  if (e.k === "Q") return [["B", e.b], ["C", e.a], ["E", e.c]];
  if (e.k === "N") return [["G", e.b], ["D", e.a], ["S", e.c]];
  if (e.k === "O") return [["+", e.a], ["−", e.b], [">", e.c]];
  if (!isLogic(e)) return null;
  const I: Partial<Record<typeof e.fn, string[]>> = { dko: ["D", "C"], tko: ["T", "C"], jkko: ["J", "K", "C"], rsko: ["S", "R"], count: ["C", "R"], pid: ["x", "w"] };
  const many = e.fn === "count" || e.fn === "ad";
  return [...e.ins.map((n, k): [string, string] => [I[e.fn]?.[k] ?? (e.ins.length > 1 ? String(e.fn === "da" ? k : k + 1) : "x"), n]), ...e.outs.map((n, k): [string, string] => [many ? String(k) : k ? "Q̅" : I[e.fn] && e.fn !== "pid" ? "Q" : "y", n])];
}
const PIN = 17;
const boxName = (e: El): string => (e.k === "A" ? "M3~" : e.k === "Q" ? (e.pol > 0 ? "NPN" : "PNP") : e.k === "N" ? (e.pol > 0 ? "NMOS" : "PMOS") : e.k === "O" ? (e.cmp ? "CMP" : "▷∞") : isLogic(e) ? ({ and: "&", or: "≥1", nand: "& ¬", nor: "≥1 ¬", xor: "=1", xnor: "=1 ¬", not: "1 ¬", buf: "1", count: "CTR", out: "OUT" } as Record<string, string>)[e.fn] ?? e.fn.toUpperCase() : "");
const ROW = 78;
const COL = 92;
const widthOf = (e: El): number => {
  const p = pins(e);
  return p ? Math.max(COL + (e.k === "A" ? 0 : 14), p.length * PIN + 66) : e.k === "T" ? 2 * COL : COL;
};
/**
 * Schéma: uzly jsou vodorovné čáry pod sebou (zdroj nahoře, zem dole), každý prvek má svůj svislý sloupec mezi svými uzly.
 * Kreslí se vždy bez křížení popisů, i když neodpovídá rozmístění v rozvaděči. Se zadanou šířkou se sloupce zalomí do pásů pod
 * sebou, aby písmo v úzkém okně nezmenšilo.
 */
export function schemeSvg(net: Net, o: { width?: number } = {}): string {
  const bands: El[][] = [[]];
  let w = 62;
  for (const e of net.els) {
    const c = widthOf(e);
    if (o.width && w + c > o.width && bands[bands.length - 1].length) bands.push([]), (w = 62);
    bands[bands.length - 1].push(e);
    w += c;
  }
  const parts = bands.map((els) => band({ ...net, els }, net));
  const W = Math.max(...parts.map((p) => p.W));
  let y = 0;
  const body = parts.map((p, k) => {
    const s = `<g transform="translate(0 ${y})">${p.svg}</g>${k ? `<path d="M8 ${y}H${W - 8}" stroke="#dde3ea" stroke-width="1"/>` : ""}`;
    y += p.H;
    return s;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}" font-family="Roboto, Arial, sans-serif" font-size="11.5" fill="#26303b"><rect width="${W}" height="${y}" fill="#ffffff"/>${body.join("")}</svg>`;
}
function band(net: Net, whole: Net): { svg: string; W: number; H: number } {
  const ends = (e: El): [string, string][] => (e.k === "T" ? [[e.a, e.b], [e.c, e.d]] : [[e.a, e.b]]);
  const full: string[] = [];
  const see = (n: string) => n !== net.ground && !full.includes(n) && full.push(n);
  // pořadí uzlů po proudu od zdrojů, ve všech pásech stejné
  for (const e of whole.els) if (e.k === "U" || e.k === "I") see(e.a), see(e.b);
  const groups = whole.els.flatMap((e) => (e.k === "T" ? ends(e) : pins(e) && e.k !== "A" ? [nodesOf(e)] : ends(e)));
  for (let k = 0; k < full.length; k++) for (const p of groups) if (p.includes(full[k])) p.forEach(see);
  for (const e of whole.els) nodesOf(e).forEach(see);
  const mine = new Set(net.els.flatMap(nodesOf));
  const order = full.filter((n) => mine.has(n));
  const grounded = mine.has(net.ground);
  if (grounded) order.push(net.ground);
  const y = (n: string) => 34 + order.indexOf(n) * ROW;
  const [W, H] = [62 + net.els.reduce((s, e) => s + widthOf(e), 0), 34 + (order.length - 1) * ROW + 40];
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
    } else if (e.k === "D") {
      // trojúhelník ukazuje ve směru propustného proudu
      const k = flip ? -1 : 1;
      L(`M${x - 8} ${m - 7 * k}h16L${x} ${m + 7 * k}Z`);
      L(e.bv ? `M${x - 9} ${m + 11 * k}v${-4 * k}h18v${-4 * k}` : `M${x - 9} ${m + 7 * k}h18`, 2.2, "none");
      if (e.led) L(`M${x - 11} ${m - 4}l-7 -7m0 4v-4h4`, 1.3, "none");
    } else {
      C(15);
      T("M=", 4, 12);
    }
    body.push(...o);
  };
  let left = 66;
  for (const e of net.els) {
    const x = left;
    left += widthOf(e);
    const p = pins(e);
    if (p) {
      // rámeček v mezeře pod nejvyšším ze svých uzlů, vývody svisle ke svým uzlům
      const ys = p.map(([, n]) => y(n)).sort((a, b) => a - b);
      const m = e.k === "A" ? ys[ys.length - 1] - ROW / 2 : ys[Math.floor((ys.length - 1) / 2)] + ROW / 2;
      const wide = Math.max(p.length * PIN, 34);
      const x0 = x - 12;
      p.forEach(([t, n], k) => {
        const xx = x0 + (wide - p.length * PIN) / 2 + (k + 0.5) * PIN;
        const up = y(n) < m;
        line(`M${xx} ${y(n)}V${m}`);
        touch(n, xx);
        dots.push(`<circle cx="${xx}" cy="${y(n)}" r="3" fill="#272425"/>`);
        body.push(`<text x="${xx + 2.5}" y="${up ? m - 19 : m + 26}" font-size="9.5" fill="#5b6776">${esc(t)}</text>`);
      });
      body.unshift(`<rect x="${x0}" y="${m - 16}" width="${wide}" height="32" rx="2" fill="#ffffff" stroke="#272425" stroke-width="1.8"/><text x="${x0 + wide / 2}" y="${m + 4}" text-anchor="middle" font-size="${boxName(e).length * 8 > wide ? 10 : 12}" font-weight="bold">${esc(boxName(e))}</text>`);
      const tx = x0 + wide + 5;
      body.push(`<text x="${tx}" y="${m - 2}" font-weight="bold">${esc(e.name)}</text><text x="${tx}" y="${m + 12}" fill="#5b6776" font-size="10.5">${esc(valueText(e))}</text>`);
      continue;
    }
    const mids: number[] = [];
    ends(e).forEach(([a, b], side) => {
      const xx = x + side * (COL * 0.42);
      const [y0, y1] = [Math.min(y(a), y(b)), Math.max(y(a), y(b))];
      // značka v mezeře mezi uzly, ne na cizí čáře
      const gaps = Math.round((y1 - y0) / ROW);
      const m = y0 + (Math.floor(gaps / 2) + 0.5) * ROW;
      line(`M${xx} ${y0}V${y1}`);
      for (const n of [a, b]) touch(n, xx), dots.push(`<circle cx="${xx}" cy="${y(n)}" r="3" fill="#272425"/>`);
      mids.push(m);
      symbol(e, xx, m, y(a) > y(b), side as 0 | 1);
      if (e.k !== "T" || side) body.push(`<text x="${xx + 18}" y="${m - 2}" font-weight="bold">${esc(e.name)}</text><text x="${xx + 18}" y="${m + 12}" fill="#5b6776" font-size="10.5">${esc(valueText(e))}</text>`);
    });
    // jádro transformátoru mezi vinutími
    if (e.k === "T") {
      const xc = x + COL * 0.21;
      const [t, b] = [Math.min(...mids) - 17, Math.max(...mids) + 17];
      body.push(`<path d="M${xc - 2.5} ${t}V${b}M${xc + 2.5} ${t}V${b}" stroke="#272425" stroke-width="2"/>`);
    }
  }
  const rails: string[] = [];
  for (const n of order) {
    const [x0, x1] = used.get(n) ?? [74, 74];
    rails.push(`<path d="M${Math.min(40, x0)} ${y(n)}H${x1}" stroke="${n === net.ground ? "#272425" : "#1F6FB2"}" stroke-width="2.2"/>`);
    rails.push(`<text x="34" y="${y(n) + 4}" text-anchor="end" font-weight="bold" fill="#1F6FB2">${esc(n.length > 5 ? `${n.slice(0, 4)}…` : n)}</text>`);
  }
  const g = y(net.ground);
  if (grounded) rails.push(`<path d="M46 ${g}v8M38 ${g + 8}h16M41 ${g + 12}h10M44 ${g + 16}h4" stroke="#272425" stroke-width="1.6" fill="none"/>`);
  return { W, H, svg: `${out.join("")}${rails.join("")}${body.join("")}${dots.join("")}` };
}
