/** Vlna 28, SI28 – jednoduchý graf (SVG) pro výpočty: ztráta podle průtoku, průběh teploty v čase. Bez prohlížeče, písmo z motivu. */
import { cadLocale } from "../i18n";

export type Series = { name?: string; color: string; pts: [number, number][] };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** kulaté dílky osy */
export function ticks(lo: number, hi: number, n = 5): number[] {
  const span = hi - lo || 1;
  const raw = span / n;
  const e = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * e).find((s) => s >= raw * 0.999)!;
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * span; k++) out.push(Number((k * step).toPrecision(12)));
  return out;
}
/** celé dekády v rozsahu, nejvýš sedm; kratší rozsah má aspoň kraje */
const decades = (a: number, b: number): number[] => {
  const n = Array.from({ length: Math.max(0, Math.floor(b + 1e-9) - Math.ceil(a - 1e-9) + 1) }, (_, k) => Math.ceil(a - 1e-9) + k);
  const s = Math.ceil(n.length / 7);
  return n.length < 2 ? [a, b] : n.filter((_, k) => k % s === 0);
};
export function chartSvg(o: { x: string; y: string; series: Series[]; mark?: { x: number; y: number; text: string }; line?: { y: number; text: string }; zero?: boolean; title?: string; width?: number; height?: number; /** popisek dílku osy x; dílky pak jen po celých (dekády) */ fx?: (v: number) => string }): string {
  const [W, H] = [o.width ?? 560, o.height ?? 320];
  const [r, t, b] = [o.fx ? 30 : 16, o.series.some((s) => s.name) || o.title ? 40 : 16, 46];
  let l = 58;
  const all = o.series.flatMap((s) => s.pts);
  const ys = [...all.map((p) => p[1]), ...(o.line ? [o.line.y] : []), ...(o.zero ? [0] : [])];
  const [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (!(y1 > y0)) [y0, y1] = [y0 - 1, y1 + 1];
  const yt = ticks(y0, y1);
  y1 = Math.max(y1, yt[yt.length - 1]) + (y1 - y0) * 0.04;
  // stálá velká hodnota s malou změnou: dílky potřebují víc platných míst, jinak by se opakovaly
  const step = yt.length > 1 ? yt[1] - yt[0] : 1;
  const fine = Math.min(9, Math.max(5, 1 + Math.floor(Math.log10(Math.max(Math.abs(y0), Math.abs(y1)) || 1)) - Math.floor(Math.log10(step) + 1e-9) + (Math.abs(step / 10 ** Math.floor(Math.log10(step) + 1e-9) - 2.5) < 1e-6 ? 1 : 0)));
  const fy = (v: number) => v.toLocaleString(cadLocale(), { maximumSignificantDigits: fine });
  l = Math.max(l, 20 + 6.6 * Math.max(0, ...yt.map((v) => fy(v).length)));
  const X = (v: number) => l + ((v - x0) / (x1 - x0 || 1)) * (W - l - r);
  const Y = (v: number) => H - b - ((v - y0) / (y1 - y0)) * (H - t - b);
  const f = (v: number) => v.toLocaleString(cadLocale(), { maximumSignificantDigits: 5 });
  const p = (v: number) => Number(v.toFixed(1));
  const txt = (x: number, y: number, s: string, a = "middle", e = "") => `<text x="${p(x)}" y="${p(y)}" text-anchor="${a}" ${e}>${esc(s)}</text>`;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Arial, sans-serif" font-size="12" fill="#26303b">`, `<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  for (const v of o.fx ? decades(x0, x1) : ticks(x0, x1)) out.push(`<path d="M${p(X(v))} ${t}V${H - b}" stroke="#e8edf2"/>`, txt(X(v), H - b + 16, o.fx ? o.fx(v) : f(v)));
  for (const v of yt) out.push(`<path d="M${l} ${p(Y(v))}H${W - r}" stroke="#e8edf2"/>`, txt(l - 6, Y(v) + 4, fy(v), "end"));
  out.push(`<path d="M${l} ${t}V${H - b}H${W - r}" fill="none" stroke="#8795a5"/>`, txt((l + W - r) / 2, H - 10, o.x), txt(0, 0, o.y, "middle", `transform="translate(14 ${p((t + H - b) / 2)}) rotate(-90)"`));
  if (o.line) out.push(`<path d="M${l} ${p(Y(o.line.y))}H${W - r}" stroke="#E03930" stroke-dasharray="6 4"/>`, ...(() => {
      // popisek meze na tu stranu, kde křivky vedou dál od čáry
      const gap = (k: 0 | 1) => Math.min(...o.series.flatMap((s) => (s.pts.length ? s.pts.filter((q) => (k ? q[0] > x0 + 0.65 * (x1 - x0) : q[0] < x0 + 0.35 * (x1 - x0))).map((q) => Math.abs(Y(q[1]) - Y(o.line!.y) + 8)) : [])));
      const right = gap(1) > gap(0);
      return [txt(right ? W - r - 4 : l + 6, Y(o.line!.y) - 5, o.line!.text, right ? "end" : "start", 'fill="#B3261E"')];
    })());
  for (const s of o.series) if (s.pts.length) out.push(`<polyline points="${s.pts.map((q) => `${p(X(q[0]))},${p(Y(q[1]))}`).join(" ")}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round"/>`);
  if (o.mark) {
    const right = X(o.mark.x) > (l + W - r) / 2;
    // bod u horního kraje: nad ním je legenda, popisek proto patří pod něj
    const dy = Y(o.mark.y) - 9 < t + 8 ? 20 : -9;
    out.push(`<circle cx="${p(X(o.mark.x))}" cy="${p(Y(o.mark.y))}" r="5" fill="#272425" stroke="#ffffff" stroke-width="1.5"/>`, txt(X(o.mark.x) + (right ? -10 : 10), Y(o.mark.y) + dy, o.mark.text, right ? "end" : "start", 'font-weight="bold" stroke="#ffffff" stroke-width="3" paint-order="stroke" stroke-linejoin="round"'));
  }
  let x = l;
  if (o.title) out.push(txt(l, 18, o.title, "start", 'font-weight="bold"'));
  else {
    const named = o.series.filter((q) => q.name);
    const wide = named.reduce((v, q) => v + 40 + 7 * q.name!.length, 0);
    // na úzkém displeji těsněji od kraje, a když ani to nestačí, menším písmem
    const tight = l + wide - 16 > W;
    const k = tight ? Math.min(1, (W - 12) / named.reduce((v, q) => v + 34 + 6.4 * q.name!.length, 0)) : 1;
    if (tight) x = 6;
    const legend = named.flatMap((q) => {
      const at = x;
      x += tight ? 34 + 6.4 * q.name!.length : 40 + 7 * q.name!.length;
      return [`<path d="M${at} 20H${at + 18}" stroke="${q.color}" stroke-width="3"/>`, txt(at + 24, 24, q.name!, "start")];
    });
    out.push(...(k < 1 ? [`<g transform="scale(${k.toFixed(3)})">`, ...legend, "</g>"] : legend));
  }
  return [...out, "</svg>"].join("");
}
