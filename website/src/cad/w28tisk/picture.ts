/** Vlna 28, 3T28-01 – podložka shora s kusy (SVG). */
import { cadLocale, tr } from "../i18n";
import type { PrintOut } from "./job";

const f = (v: number) => Number(v.toFixed(1));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const say = (v: number) => v.toLocaleString(cadLocale(), { maximumFractionDigits: 1 });
export function platePicture(r: PrintOut, width = 420): string {
  const [bw, bd] = r.set.bed;
  const pad = 26;
  const k = Math.min((width - 2 * pad) / bw, 230 / bd);
  const [W, H] = [width, Math.round(bd * k + 2 * pad)];
  const x0 = (W - bw * k) / 2;
  const X = (v: number) => f(x0 + v * k);
  const Y = (v: number) => f(pad + (bd - v) * k);
  const c = Math.cos((r.plate.deg * Math.PI) / 180);
  const s = Math.sin((r.plate.deg * Math.PI) / 180);
  const turned = r.outline.map(([x, y]): [number, number] => [x * c - y * s, x * s + y * c]);
  const [lx, ly] = [Math.min(...turned.map((p) => p[0])), Math.min(...turned.map((p) => p[1]))];
  // díl, který se nevejde, se nakreslí uprostřed červeně, ať je vidět, o kolik přesahuje
  const spots = r.plate.spots.length ? r.plate.spots : [{ x: (bw - r.size[0]) / 2, y: (bd - r.size[1]) / 2 }];
  const ok = r.fit.ok;
  const parts = spots.map((q, i) => `<path d="M${turned.map(([x, y]) => `${X(x - lx + q.x)} ${Y(y - ly + q.y)}`).join("L")}Z" fill="${ok ? "#3b82c4" : "#e03930"}" fill-opacity=".28" stroke="${ok ? "#1f5f96" : "#e03930"}" stroke-width="1.4"/>${spots.length > 1 && r.size[0] * k > 18 ? `<text x="${X(q.x + r.size[0] / 2)}" y="${f(Y(q.y + r.size[1] / 2) + 4)}" text-anchor="middle">${i + 1}</text>` : ""}`);
  const e = r.set.edge;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Arial, sans-serif" font-size="11.5" fill="#26303b"><rect width="${W}" height="${H}" fill="#fff"/><clipPath id="p"><rect x="2" y="2" width="${W - 4}" height="${H - 4}"/></clipPath><rect x="${X(0)}" y="${Y(bd)}" width="${f(bw * k)}" height="${f(bd * k)}" fill="#f3f5f8" stroke="#6c6d6f"/>${e > 0 && 2 * e < Math.min(bw, bd) ? `<rect x="${X(e)}" y="${Y(bd - e)}" width="${f((bw - 2 * e) * k)}" height="${f((bd - 2 * e) * k)}" fill="none" stroke="#a9b2bd" stroke-dasharray="4 3"/>` : ""}<g clip-path="url(#p)">${parts.join("")}</g><text x="${f(W / 2)}" y="${H - 8}" text-anchor="middle">${esc(tr("podložka shora, {0} × {1} mm, výška {2} mm", say(bw), say(bd), say(r.set.bed[2])))}</text></svg>`;
}
