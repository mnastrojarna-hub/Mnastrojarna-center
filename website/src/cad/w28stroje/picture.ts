/** Vlna 28, SI28-08 – obrázky strojů (SVG): list nebo lopatka s barvou podle hodnoty, rychlostní trojúhelníky, motor s teplotami ve stanicích, grafy pod sebou. */
import { cadLocale, tr } from "../i18n";
import { ticks } from "../w28potrubi/chart";
import type { Tri } from "./axial";
import type { Station } from "./engine";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const f1 = (v: number) => Number(v.toFixed(1));
const say = (v: number) => v.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 });
const text = (x: number, y: number, s: string, a = "middle", e = "") => `<text x="${f1(x)}" y="${f1(y)}" text-anchor="${a}" ${e}>${esc(s)}</text>`;
const open = (W: number, H: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Arial, sans-serif" font-size="12" fill="#26303b"><rect width="${W}" height="${H}" fill="#ffffff"/>`;

const STOPS: [number, number, number][] = [[49, 84, 196], [66, 165, 214], [110, 190, 120], [240, 205, 70], [224, 57, 48]];
/** modrá → červená pro 0 až 1 */
export function heatColor(t: number): string {
  const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x));
  return `#${[0, 1, 2].map((k) => Math.round(STOPS[i][k] + (x - i) * (STOPS[i + 1][k] - STOPS[i][k])).toString(16).padStart(2, "0")).join("")}`;
}
/** obrázky různé výšky pod sebou */
export function pile(svgs: readonly string[]): string {
  if (svgs.length === 1) return svgs[0];
  const size = svgs.map((s) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s)!.slice(1).map(Number));
  const W = Math.max(...size.map((s) => s[0]));
  let y = 0;
  const body = svgs.map((s, i) => {
    const at = y;
    y += size[i][1];
    return s.replace("<svg ", `<svg x="0" y="${at}" `);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}">${body.join("")}</svg>`;
}
function scale(x: number, y: number, w: number, lo: number, hi: number, name: string): string {
  const n = 24;
  const cells = Array.from({ length: n }, (_, i) => `<rect x="${f1(x + (i * w) / n)}" y="${y}" width="${f1(w / n + 0.5)}" height="9" fill="${heatColor((i + 0.5) / n)}"/>`).join("");
  return `${cells}${text(x, y + 22, say(lo), "start")}${text(x + w, y + 22, say(hi), "end")}${text(x + w / 2, y + 22, name)}`;
}
/** rozvinutá lopatka: poloměr vodorovně, tětiva svisle, barva podle hodnoty */
export function bladePicture(cuts: readonly { r: number; c: number; v: number; bad: boolean }[], R: number, name: string, width = 560): string {
  const H = 170;
  const [l, r] = [46, 16];
  const X = (v: number) => l + (v / R) * (width - l - r);
  const k = Math.min((width - l - r) / R, 80 / Math.max(...cuts.map((c) => c.c)));
  const vs = cuts.map((c) => c.v);
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  const dr = cuts.length > 1 ? cuts[1].r - cuts[0].r : R / 10;
  const out = [open(width, H)];
  const mid = 56;
  out.push(`<path d="M${l} ${mid}H${f1(X(cuts[0].r - dr / 2))}" stroke="#272425" stroke-width="7"/>`);
  for (const c of cuts) out.push(`<rect x="${f1(X(c.r - dr / 2))}" y="${f1(mid - c.c * k * 0.35)}" width="${f1(X(dr) - X(0) + 0.6)}" height="${f1(c.c * k)}" fill="${heatColor((c.v - lo) / (hi - lo || 1))}"/>`);
  const off = cuts.filter((c) => c.bad);
  for (const c of off) out.push(`<path d="M${f1(X(c.r))} ${f1(mid - c.c * k * 0.35 - 7)}v5" stroke="#B3261E" stroke-width="2"/>`);
  if (off.length) out.push(text(X(off[Math.floor(off.length / 2)].r), 14, tr("odtržený proud"), "middle", 'fill="#B3261E"'));
  for (const t of ticks(0, R * 1000, 6)) out.push(`<path d="M${f1(X(t / 1000))} 122v4" stroke="#8795a5"/>`, text(X(t / 1000), 137, say(t), "middle", 'font-size="10"'));
  out.push(`<path d="M${l} 122H${width - r}" stroke="#8795a5"/>`, text(8, 137, "r [mm]", "start", 'font-size="10"'), scale(l, 142, width - l - r, lo, hi, name));
  return `${out.join("")}</svg>`;
}
const arrow = (x0: number, y0: number, x1: number, y1: number, color: string): string => {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 2) return "";
  const [u, v] = [(x1 - x0) / d, (y1 - y0) / d];
  const h = Math.min(8, d / 2);
  return `<path d="M${f1(x0)} ${f1(y0)}L${f1(x1 - u * h)} ${f1(y1 - v * h)}" stroke="${color}" stroke-width="2.2"/><path d="M${f1(x1)} ${f1(y1)}L${f1(x1 - u * h - v * h * 0.45)} ${f1(y1 - v * h + u * h * 0.45)}L${f1(x1 - u * h + v * h * 0.45)} ${f1(y1 - v * h - u * h * 0.45)}Z" fill="${color}"/>`;
};
const [CABS, CREL, CU] = ["#1d4ed8", "#0f8a5f", "#E03930"];
/** rychlostní trojúhelníky: c absolutní, w relativní, U obvodová; stejné měřítko všech */
export function triangles(list: readonly { name: string; t: Tri }[], width = 560): string {
  const cols = Math.min(2, list.length);
  const lines = Math.ceil(list.length / cols);
  const cell = (width - 20) / cols;
  const left = (t: Tri) => Math.min(0, t.cu, t.cu - t.U);
  const span = Math.max(...list.map(({ t }) => Math.max(t.cu, 0) - left(t)));
  const tall = Math.max(...list.map(({ t }) => t.ca));
  const k = Math.min((cell - 40) / span, 92 / tall);
  const h = tall * k + 52;
  const H = Math.ceil(lines * h + 26);
  const out = [open(width, H)];
  list.forEach(({ name, t }, i) => {
    // vrchol trojúhelníku nahoře, obvodový směr doprava
    const top = 30 + (i % cols) * cell - left(t) * k;
    const oy = Math.floor(i / cols) * h + 24;
    const y1 = oy + t.ca * k;
    out.push(text(10 + (i % cols) * cell + 6, oy - 8, name, "start", 'font-weight="bold"'));
    out.push(arrow(top, oy, top + t.cu * k, y1, CABS));
    out.push(arrow(top + t.cu * k - t.U * k, y1, top + t.cu * k, y1, CU));
    out.push(arrow(top, oy, top + (t.cu - t.U) * k, y1, CREL));
    out.push(text(10 + (i % cols) * cell + 6, y1 + 16, `c ${say(Math.hypot(t.ca, t.cu))} · w ${say(Math.hypot(t.ca, t.wu))} · U ${say(t.U)} m/s`, "start", 'font-size="11"'));
  });
  const ly = H - 8;
  let x = 12;
  for (const [n, c] of [[tr("c absolutní rychlost"), CABS], [tr("w vůči lopatce"), CREL], [tr("U obvodová"), CU]] as const) {
    out.push(`<path d="M${x} ${ly - 4}h16" stroke="${c}" stroke-width="3"/>`, text(x + 21, ly, n, "start", 'font-size="11"'));
    x += 34 + 6.3 * n.length;
  }
  return `${out.join("")}</svg>`;
}
/** hodnota po mřížích jako barevné sloupky kanálu: výška = výška lopatky */
export function channelPicture(rows: readonly { name: string; hub: number; tip: number; v: number; bad: boolean }[], label: string, width = 560): string {
  const H = 176;
  const [l, r] = [14, 14];
  const top = Math.max(...rows.map((q) => q.tip));
  const k = 84 / top;
  const w = (width - l - r) / rows.length;
  const vs = rows.map((q) => q.v);
  const [lo, hi] = [Math.min(...vs), Math.max(...vs)];
  const out = [open(width, H), `<path d="M${l} 112H${width - r}" stroke="#8795a5" stroke-dasharray="9 3 2 3"/>`];
  rows.forEach((q, i) => {
    const x = l + i * w;
    out.push(`<rect x="${f1(x + w * 0.14)}" y="${f1(112 - q.tip * k)}" width="${f1(w * 0.72)}" height="${f1((q.tip - q.hub) * k)}" fill="${heatColor((q.v - lo) / (hi - lo || 1))}" stroke="${q.bad ? "#B3261E" : "#26303b"}" stroke-width="${q.bad ? 3 : 0.8}"/>`);
    if (w > 22) out.push(text(x + w / 2, 126, q.name, "middle", 'font-size="10"'), text(x + w / 2, 106 - q.tip * k, say(q.v), "middle", 'font-size="10"'));
  });
  out.push(scale(l, 138, width - l - r, lo, hi, label));
  return `${out.join("")}</svg>`;
}
/** podélný řez dvouproudovým motorem, barva podle celkové teploty ve stanici */
export function enginePicture(st: readonly Station[], bpr: number, width = 560): string {
  const H = 216;
  const T = (id: Station["id"]) => st.find((s) => s.id === id)!;
  const [lo, hi] = [T("2").T, T("4").T];
  const col = (t: number) => heatColor((t - lo) / (hi - lo));
  const s = width / 560;
  const axis = 150;
  const bands: [number, number, number, number, number, number][] = [
    // x0, x1, vnitřní a vnější poloměr na obou koncích
    [60, 92, 14, 104, 16, 104], [104, 150, 26, 54, 32, 52], [156, 218, 34, 52, 42, 51], [224, 268, 36, 60, 36, 60], [274, 306, 40, 56, 38, 58], [312, 372, 36, 60, 28, 68], [380, 470, 20, 66, 4, 50],
  ];
  const fill = [T("13").T, T("25").T, T("3").T, T("4").T, T("45").T, T("5").T, T("5").T];
  const poly = (b: (typeof bands)[number], y: number, c: string) => `<path d="M${f1(b[0] * s)} ${axis - y * b[2] * 1}L${f1(b[1] * s)} ${axis - y * b[4]}L${f1(b[1] * s)} ${axis - y * b[5]}L${f1(b[0] * s)} ${axis - y * b[3]}Z" fill="${c}" stroke="#26303b" stroke-width="0.7"/>`;
  const out = [open(width, H), `<path d="M${f1(30 * s)} ${axis}H${f1(500 * s)}" stroke="#8795a5" stroke-dasharray="9 3 2 3"/>`];
  if (bpr > 0) out.push(`<path d="M${f1(98 * s)} ${axis - 64}L${f1(98 * s)} ${axis - 104}L${f1(330 * s)} ${axis - 96}L${f1(330 * s)} ${axis - 72}Z" fill="${col(T("13").T)}" stroke="#26303b" stroke-width="0.7"/>`, arrow(336 * s, axis - 84, 372 * s, axis - 84, CABS));
  bands.forEach((b, i) => out.push(poly(b, 1, col(fill[i]))));
  out.push(arrow(20 * s, axis - 60, 52 * s, axis - 60, CABS), arrow(476 * s, axis - 26, 516 * s, axis - 26, CU));
  const tag = (x: number, y: number, n: string, t: number) => text(x * s, y, `${n} ${Math.round(t)} K`, "middle", 'font-size="10.5"');
  out.push(tag(78, 166, tr("dmychadlo"), T("13").T), tag(187, 166, tr("kompresor"), T("3").T), tag(287, 166, tr("komora"), T("4").T), tag(390, 166, tr("turbíny"), T("5").T));
  out.push(scale(14, 178, width - 28, lo, hi, `${tr("celková teplota")} [K]`));
  return `${out.join("")}</svg>`;
}
