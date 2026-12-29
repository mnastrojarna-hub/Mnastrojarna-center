/**
 * Vlna 26 N22-11: diagram pohybu z vybraných kanálů pohybového CSV (motory, polohy a natočení komponent, pružiny, vůle, těžiště,
 * rychlosti…) na společné časové ose. Úhly lze rozbalit (359° → 1° pokračuje jako 361°), kurzor je společný všem průběhům.
 * Zdroj hodnot je totéž CSV, které studie exportuje – diagram a tabulka se nemohou lišit. Čisté funkce (Node i prohlížeč).
 */
import { tr } from "../i18n";
import type { MotionResult } from "../motion";
import { studyCsv } from "../motion-dynamic-report";
import type { CadDoc } from "../types";

export type Channel = { name: string; unit: string; t: number[]; v: number[] };
export type DiagramCmd = { channels: string[]; unwrap: boolean; list: boolean };

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const cell = (s: string): number => (/^[+-]?\d+(?:,\d+)?(?:e[+-]?\d+)?$/i.test(s) ? parseFloat(s.replace(",", ".")) : NaN);

/** řádek CSV se středníkem a uvozovkami */
function split(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ";") out.push(cur), (cur = "");
    else cur += c;
  }
  return [...out, cur];
}

/** číselné sloupce CSV studie jako kanály (krok a čas jsou osa, sloupce textů a prázdné sloupce ne) */
export function motionChannels(res: MotionResult, doc: CadDoc): Channel[] {
  const rows = studyCsv(res, doc).replace(/^\uFEFF/, "").split(/\r\n/).filter(Boolean).map(split);
  const [head, ...body] = rows;
  if (!head || !body.length) return [];
  return head
    .map((h, k): Channel | null => {
      if (k < 2) return null;
      const pts = body.map((r) => [cell(r[1] ?? ""), cell(r[k] ?? "")] as const).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v));
      if (!pts.length) return null;
      const u = /\s*\[([^\]]+)\]$/.exec(h);
      const unit = u?.[1] ?? (/ R[XYZ]$/.test(h) ? "°" : / [XYZ]$/.test(h) ? "mm" : "");
      return { name: u && !/^\d/.test(u[1]) ? h.slice(0, u.index) : h, unit, t: pts.map((p) => p[0]), v: pts.map((p) => p[1]) };
    })
    .filter((c): c is Channel => !!c);
}

/** proměnlivé kanály napřed – to, co se v diagramu má smysl kreslit */
export const moves = (c: Channel): boolean => Math.max(...c.v) - Math.min(...c.v) > 1e-6;

/** spojitý úhel: skok o víc než 180° mezi sousedními hodnotami je přechod přes ±180° */
export function unwrapDeg(v: readonly number[]): number[] {
  let k = 0;
  return v.map((x, i) => {
    if (i) {
      const d = x - v[i - 1];
      if (d > 180) k -= 360 * Math.round(d / 360);
      else if (d < -180) k += 360 * Math.round(-d / 360);
    }
    return x + k;
  });
}

export const MAX_CHANNELS = 12;

/** kanály podle jmen: přesný název, jinak část názvu; neznámý = ✗ s výpisem, nikdy tiché vynechání */
export function pickChannels(all: readonly Channel[], want: readonly string[], unwrap: boolean): Channel[] {
  const out: Channel[] = [];
  for (const w of want) {
    const q = plain(w);
    const exact = all.filter((c) => plain(c.name) === q || plain(`${c.name} [${c.unit}]`) === q);
    const hit = exact.length ? exact : all.filter((c) => plain(c.name).includes(q) && moves(c));
    if (!hit.length) {
      const near = all.filter((c) => plain(c.name).includes(q));
      throw new Error(near.length ? tr("kanál „{0}“ se ve studii nemění ({1}) – zadejte jeho celý název, má-li se přesto kreslit", w, near.slice(0, 6).map((c) => c.name).join(", ")) : tr("kanál „{0}“ studie nemá – kanály: {1}", w, channelList(all)));
    }
    for (const c of hit) if (!out.some((x) => x.name === c.name && x.unit === c.unit)) out.push(c);
  }
  if (out.length > MAX_CHANNELS) throw new Error(tr("diagram: {0} kanálů najednou je nečitelných (nejvýš {1}) – zpřesněte názvy: {2}", out.length, MAX_CHANNELS, out.slice(0, 20).map((c) => `„${c.name}“`).join(", ")));
  return unwrap ? out.map((c) => (c.unit === "°" ? { ...c, v: unwrapDeg(c.v) } : c)) : out;
}

export const channelList = (all: readonly Channel[], max = 40): string => {
  const l = [...all.filter(moves), ...all.filter((c) => !moves(c))].map((c) => `„${c.name}“${c.unit ? ` [${c.unit}]` : ""}${moves(c) ? "" : tr(" (stálý)")}`);
  return l.slice(0, max).join(", ") + (l.length > max ? tr(" … a dalších {0}", l.length - max) : "");
};

/** hodnota kanálu v čase (lineárně mezi záznamy) – společný kurzor */
export function valueAt(c: Channel, t: number): number {
  const n = c.t.length;
  if (t <= c.t[0]) return c.v[0];
  if (t >= c.t[n - 1]) return c.v[n - 1];
  let i = 1;
  while (c.t[i] < t) i++;
  const d = c.t[i] - c.t[i - 1];
  return d < 1e-12 ? c.v[i] : c.v[i - 1] + ((c.v[i] - c.v[i - 1]) * (t - c.t[i - 1])) / d;
}

export const CHANNEL_COLORS = ["#E03930", "#2563eb", "#16a34a", "#9333ea", "#ea580c", "#0891b2", "#be185d", "#4d7c0f", "#1e3a8a", "#92400e", "#0f766e", "#6b7280"];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f = (v: number, d = 3) => (Number.isFinite(v) ? String(Math.round(v * 10 ** d) / 10 ** d).replace(".", ",") : "–");

/** hezký krok dílků osy (1, 2, 5 × 10ⁿ) */
function ticks(lo: number, hi: number, n: number): number[] {
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const st = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw - 1e-12)!;
  const out: number[] = [];
  for (let x = Math.ceil(lo / st - 1e-9) * st; x <= hi + st * 1e-9; x += st) out.push(Math.abs(x) < st * 1e-9 ? 0 : x);
  return out;
}

export type DiagramLayout = { w: number; h: number; x0: number; x1: number; t0: number; t1: number };
/** svislé pásy podle jednotky, společná časová osa; `cursor` = čas společného kurzoru */
export function diagramSvg(chs: readonly Channel[], o: { w?: number; band?: number; font?: number; title?: string; cursor?: number } = {}): { svg: string; box: DiagramLayout } {
  const fs = o.font ?? 12;
  const w = o.w ?? 900;
  const units = [...new Set(chs.map((c) => c.unit))];
  const band = o.band ?? 220;
  const [x0, x1] = [fs * 5.2, w - fs];
  const t0 = Math.min(...chs.map((c) => c.t[0]));
  const t1 = Math.max(...chs.map((c) => c.t[c.t.length - 1]), t0 + 1e-9);
  const X = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
  const out: string[] = [];
  let y0 = o.title ? fs * 2 : fs * 0.4;
  if (o.title) out.push(`<text x="${x0}" y="${fs * 1.3}" font-size="${fs * 1.15}" font-weight="bold" fill="#272425">${esc(o.title)}</text>`);
  const top = y0;
  for (const u of units) {
    const list = chs.filter((c) => c.unit === u);
    let lo = Math.min(...list.flatMap((c) => c.v));
    let hi = Math.max(...list.flatMap((c) => c.v));
    if (hi - lo < 1e-9) (lo -= 1), (hi += 1);
    const m = (hi - lo) * 0.05;
    (lo -= m), (hi += m);
    const b0 = y0 + fs * 0.8;
    const b1 = y0 + band;
    const Y = (v: number) => b1 - ((v - lo) / (hi - lo)) * (b1 - b0);
    out.push(`<g data-band="${esc(u)}"><rect x="${x0}" y="${b0}" width="${x1 - x0}" height="${b1 - b0}" fill="#fff" stroke="#cfd6de"/>`);
    for (const v of ticks(lo, hi, Math.max(2, Math.floor((b1 - b0) / (fs * 2.6))))) out.push(`<line x1="${x0}" x2="${x1}" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" stroke="#e8ecf0"/><text x="${x0 - 5}" y="${(Y(v) + fs * 0.35).toFixed(2)}" text-anchor="end" font-size="${fs}" fill="#4a5664">${f(v)}</text>`);
    for (const t of ticks(t0, t1, Math.max(2, Math.floor((x1 - x0) / (fs * 7))))) out.push(`<line x1="${X(t).toFixed(2)}" x2="${X(t).toFixed(2)}" y1="${b0}" y2="${b1}" stroke="#e8ecf0"/><text x="${X(t).toFixed(2)}" y="${b1 + fs * 1.2}" text-anchor="middle" font-size="${fs}" fill="#4a5664">${f(t)}</text>`);
    out.push(`<text x="${x0 + 5}" y="${b0 + fs * 1.2}" font-size="${fs}" font-weight="bold" fill="#4a5664">[${esc(u || "–")}]</text><text x="${x1 - 5}" y="${b1 - 5}" text-anchor="end" font-size="${fs}" fill="#4a5664">t [s]</text>`);
    for (const c of list) out.push(`<polyline data-channel="${esc(c.name)}" fill="none" stroke="${CHANNEL_COLORS[chs.indexOf(c) % CHANNEL_COLORS.length]}" stroke-width="1.8" points="${c.t.map((t, i) => `${X(t).toFixed(2)},${Y(c.v[i]).toFixed(2)}`).join(" ")}"/>`);
    out.push("</g>");
    y0 = b1 + fs * 1.6;
  }
  if (o.cursor !== undefined) out.push(`<line data-cursor="${o.cursor}" x1="${X(o.cursor).toFixed(2)}" x2="${X(o.cursor).toFixed(2)}" y1="${top}" y2="${y0 - fs * 1.6}" stroke="#272425" stroke-width="1.2" stroke-dasharray="4 3"/>`);
  const legend = y0 + fs * 0.6;
  chs.forEach((c, i) => {
    const y = legend + i * fs * 1.5;
    out.push(`<line x1="${x0}" x2="${x0 + fs * 2}" y1="${y}" y2="${y}" stroke="${CHANNEL_COLORS[i % CHANNEL_COLORS.length]}" stroke-width="2.5"/><text x="${x0 + fs * 2.6}" y="${y + fs * 0.35}" font-size="${fs}" fill="#272425">${esc(c.name)}${c.unit ? ` [${esc(c.unit)}]` : ""}${o.cursor !== undefined ? `: ${f(valueAt(c, o.cursor))}` : ""}</text>`);
  });
  const h = Math.ceil(legend + chs.length * fs * 1.5);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Roboto, Arial, sans-serif">${o.title ? `<rect width="${w}" height="${h}" fill="#fff"/>` : ""}${out.join("")}</svg>`, box: { w, h, x0, x1, t0, t1 } };
}

/** text příkazu `pohyb diagram …`: výpis kanálů, nebo řádky s mezemi + SVG */
export function runDiagram(res: MotionResult, doc: CadDoc, cmd: DiagramCmd, log: string[]): string | null {
  const all = motionChannels(res, doc);
  if (!all.length) throw new Error(tr("pohyb diagram: studie nemá číselné kanály – pohyb motor … a pohyb spustit"));
  if (cmd.list) {
    log.push(tr("Kanály diagramu ({0}): {1}", all.length, channelList(all)), tr("zápis: pohyb diagram kanály \"{0}\" [\"další\"] [rozbalit]", all.find(moves)?.name ?? all[0].name));
    return null;
  }
  const chs = cmd.channels.length ? pickChannels(all, cmd.channels, cmd.unwrap) : pickChannels(all, all.filter(moves).slice(0, MAX_CHANNELS).map((c) => c.name), cmd.unwrap);
  if (!chs.length) throw new Error(tr("pohyb diagram: ve studii se nic nemění – kanály: {0}", channelList(all)));
  log.push(tr("✓ diagram pohybu: kanálů {0}, t {1}–{2} s{3}", chs.length, f(chs[0].t[0]), f(chs[0].t[chs[0].t.length - 1]), cmd.unwrap ? tr(", úhly rozbalené") : ""));
  for (const c of chs) {
    const lo = Math.min(...c.v);
    const hi = Math.max(...c.v);
    log.push(tr("  {0}{1}: min {2} (t = {3} s) · max {4} (t = {5} s)", c.name, c.unit ? ` [${c.unit}]` : "", f(lo), f(c.t[c.v.indexOf(lo)]), f(hi), f(c.t[c.v.indexOf(hi)])));
  }
  return diagramSvg(chs, { title: tr("{0} – diagram pohybu", doc.name || tr("sestava")) }).svg;
}
