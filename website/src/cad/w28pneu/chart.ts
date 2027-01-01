/** Vlna 28, LT28-03 – grafy pneumatiky (SVG): průběh zdvihu v čase, tlak v nádobě, krokový diagram. */
import { cadLocale, tr } from "../i18n";
import { chartSvg, ticks, type Series } from "../w28potrubi/chart";
import { PATM } from "./air";
import type { CylResult } from "./cylinder";
import { wayText } from "./cylinder";
import { stepText, type Sequence, type Step } from "./steps";
import type { TankOut } from "./tank";

type Size = { width?: number; height?: number };
const RED = "#E03930";
const BLUE = "#1d4ed8";
const DARK = "#272425";
const GREY = "#8795a5";
/** nejvýš `n` bodů rovnoměrně v čase, první a poslední zůstanou */
export function thin<T>(all: readonly T[], t: (x: T) => number, n = 260): T[] {
  if (all.length <= n) return [...all];
  const [a, b] = [t(all[0]), t(all[all.length - 1])];
  const out: T[] = [all[0]];
  for (const x of all) if (t(x) - t(out[out.length - 1]) >= (b - a) / n) out.push(x);
  if (out[out.length - 1] !== all[all.length - 1]) out.push(all[all.length - 1]);
  return out;
}
/** grafy pod sebou do jednoho obrázku */
export function stack(svgs: string[], W: number, H: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H * svgs.length}" width="${W}" height="${H * svgs.length}">${svgs.map((s, i) => s.replace("<svg ", `<svg x="0" y="${i * H}" `)).join("")}</svg>`;
}
/** zdvih k nakreslení: vzorky v čase, tlaky jsou absolutní; `to` = přidaná čára polohy (žádaná hodnota) m */
export type Motion = { way: "out" | "in"; done: boolean; time?: number; x: number; samples: readonly { t: number; x: number; v: number; pa: number; pb: number; ps?: number }[]; to?: number };
/** konec zobrazení: kousek za dojezdem, ať je vidět vyrovnání tlaků */
const until = (r: Motion): number => (r.done ? Math.min(1.35 * r.time! + 0.02, r.samples.at(-1)!.t) : r.samples.at(-1)!.t);

/** poloha, rychlost a tlaky jednoho nebo více zdvihů za sebou */
export function motionChart(runs: readonly Motion[], o: Size & { supply?: string } = {}): string {
  const W = o.width ?? 620;
  const H = o.height ?? 210;
  const series = (f: (s: Motion["samples"][number]) => number, name: string, color: string): Series => {
    const pts: [number, number][] = [];
    let t0 = 0;
    for (const run of runs) {
      const end = until(run);
      for (const s of thin(run.samples.filter((q) => q.t <= end), (q) => q.t)) pts.push([t0 + s.t, f(s)]);
      t0 += end;
    }
    return { name, color, pts };
  };
  const x = `${tr("čas")} [s]`;
  const base = { x, width: W, height: H, zero: true };
  const first = runs[0];
  return stack([
    chartSvg({ ...base, y: `${tr("poloha")} [mm]`, series: [series((s) => 1000 * s.x, first.to === undefined ? runs.map((q) => wayText(q.way)).join(" → ") : tr("poloha pístu"), DARK)], ...(first.to === undefined ? {} : { line: { y: 1000 * first.to, text: tr("žádaná") } }), ...(first.done ? { mark: { x: first.time!, y: first.to === undefined ? (first.way === "out" ? 1000 * first.x : 0) : 1000 * first.x, text: `${first.time!.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} s` } } : {}) }),
    chartSvg({ ...base, y: `${tr("rychlost")} [m/s]`, series: [series((s) => s.v, tr("rychlost pístu"), RED)] }),
    chartSvg({ ...base, y: `${tr("přetlak")} [bar]`, series: [series((s) => (s.pa - PATM) / 1e5, tr("za pístem"), BLUE), series((s) => (s.pb - PATM) / 1e5, tr("u pístnice"), RED), ...(o.supply ? [series((s) => (s.ps! - PATM) / 1e5, o.supply, GREY)] : [])] }),
  ], W, H);
}
export const cylChart = (r: CylResult, o: Size = {}): string => motionChart(r.runs, o);
export function tankChart(r: TankOut, o: Size = {}): string {
  return chartSvg({
    x: `${tr("čas")} [s]`, y: `${tr("přetlak")} [bar]`, zero: true, width: o.width, height: o.height,
    series: [{ color: BLUE, pts: thin(r.samples, (s) => s.t).map((s) => [s.t, (s.p - PATM) / 1e5]) }],
    ...(r.time === undefined ? {} : { mark: { x: r.time, y: (r.to - PATM) / 1e5, text: `${r.time.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} s` } }),
  });
}
/** krokový diagram: řádek na válec (dole zasunuto, nahoře vysunuto), svislé čáry = začátky kroků */
export function stepChart(r: Sequence, j: { steps: readonly Step[] }, o: Size = {}): string {
  const W = o.width ?? 620;
  const [l, right, top, row] = [46, 14, 34, 62];
  const H = top + row * r.lines.length + 42;
  const X = (t: number) => l + (t / (r.time || 1)) * (W - l - right);
  const f = (v: number) => Number(v.toFixed(1));
  const n = (v: number) => v.toLocaleString(cadLocale(), { maximumSignificantDigits: 4 });
  const txt = (x: number, y: number, s: string, a = "middle", e = "") => `<text x="${f(x)}" y="${f(y)}" text-anchor="${a}" ${e}>${s.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Arial, sans-serif" font-size="12" fill="#26303b">`, `<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  const bottom = top + row * r.lines.length;
  r.rows.forEach((q, i) => {
    const [a, b] = [X(q.from), X(q.to ?? r.time)];
    if (i % 2 === 0) out.push(`<rect x="${f(a)}" y="${top - 14}" width="${f(b - a)}" height="${bottom - top + 14}" fill="#f2f5f8"/>`);
    out.push(`<path d="M${f(a)} ${top - 14}V${bottom}" stroke="#8795a5" stroke-dasharray="3 3"/>`);
    // úzký krok: popisky se střídají ve dvou řadách
    out.push(txt((a + b) / 2, b - a > 44 || i % 2 ? top - 20 : top - 3, stepText(j.steps[i]), "middle", 'font-weight="bold"'));
  });
  r.lines.forEach((c, i) => {
    const y = (v: number) => top + row * (i + 1) - 10 - v * (row - 26);
    for (const v of [0, 1]) out.push(`<path d="M${l} ${f(y(v))}H${W - right}" stroke="#d3dae2"/>`, txt(l - 6, y(v) + 4, String(v), "end", 'font-size="10"'));
    out.push(txt(10, y(0.5) + 5, c.id, "start", 'font-weight="bold" font-size="14"'));
    out.push(`<polyline points="${thin(c.pts, (p) => p[0], 400).map((p) => `${f(X(p[0]))},${f(y(p[1]))}`).join(" ")}" fill="none" stroke="${RED}" stroke-width="2.4" stroke-linejoin="round"/>`);
  });
  for (const t of ticks(0, r.time, 6)) if (t <= r.time * 1.0001) out.push(`<path d="M${f(X(t))} ${bottom}v4" stroke="#8795a5"/>`, txt(X(t), bottom + 17, n(t)));
  out.push(`<path d="M${l} ${bottom}H${W - right}" stroke="#8795a5"/>`, txt((l + W - right) / 2, H - 8, `${tr("čas")} [s]`));
  return [...out, "</svg>"].join("");
}
