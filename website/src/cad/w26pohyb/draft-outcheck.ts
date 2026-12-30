/**
 * Vlna 26 N20-03: ověření vytištěného PDF 2D dokumentu zpětným čtením. Doporučený `výkres ověřit výstup pdf` 2D dokument dřív
 * odmítl a jiná cesta nebyla. Kontrola: počet stran, rozměr papíru, měřítko (změřené z poloh textů v souboru), texty znak po
 * znaku včetně české diakritiky, poloha a počet tahů – proti rozvržení, jak je v dokumentu TEĎ (tisk starší než úprava neprojde).
 */
import { tr } from "../i18n";
import type { DraftModel } from "../draft/model";
import type { PlotRequest } from "../draft/layout/cmd-plot";
import type { PlotItem, PlotPage } from "../draft/layout/plot";
import type { RbPage } from "../drawing-readback";
import type { Vec2 } from "../types";
import { noteBug } from "../w28hlaseni/quiet";

export type DraftPrint = { name: string; data: Uint8Array; req: PlotRequest };
const KEEP = 6;
const prints: DraftPrint[] = [];
/** vytištěná PDF této relace (nejnovější první) – `2d ověřit-pdf` a tlačítko panelu Tisk */
export function rememberPrint(p: DraftPrint): void {
  const i = prints.findIndex((x) => x.name === p.name);
  if (i >= 0) prints.splice(i, 1);
  prints.unshift(p);
  prints.length = Math.min(prints.length, KEEP);
}
export const lastPrint = (name?: string): DraftPrint | null => (name ? (prints.find((p) => p.name.toLowerCase() === name.toLowerCase()) ?? null) : (prints[0] ?? null));

/** vlna 27 (N19-20): zadání tisku do SVG / PNG – jde do štítku původu, `ověřit-pdf` se netýká */
const images: Omit<DraftPrint, "data">[] = [];
export function rememberImage(p: Omit<DraftPrint, "data">): void {
  images.unshift(p);
  images.length = Math.min(images.length, KEEP);
}
export const lastImage = (name: string): PlotRequest | undefined => images.find((p) => p.name === name)?.req;

/** stejné zadání tisku (panel × příkaz): bez názvu souboru a bez voleb s výchozí hodnotou */
export const reqKey = (r: PlotRequest): string =>
  JSON.stringify(
    Object.entries(r)
      .filter(([k, v]) => v !== undefined && !["name", "explicitModel", "link", "dpi"].includes(k) && !(k === "lineweights" && v === true))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

export type DraftOutCheck = { ok: boolean; errors: string[]; line: string; pages: { name: string; w: number; h: number; ratio: string; measured: number | null; texts: number }[] };

const mm = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");
const TOL = 0.25;
type T = { s: string; x: number; y: number };

/**
 * Texty strany tak, jak je zapisuje PDF: úseky psané písmem; značky, které písmo nemá (↧ ⌴ …), jsou čáry – `marks` = celý text
 * a body, kterými jejich čáry procházejí.
 */
async function expected(p: PlotPage): Promise<{ texts: T[]; marks: { s: string; pts: Vec2[] }[] }> {
  const { loadPdfFont, symbolLines, textRuns } = await import("../draft/layout/pdf");
  const font = await loadPdfFont();
  const texts: T[] = [];
  const marks: { s: string; pts: Vec2[] }[] = [];
  for (const i of p.items) {
    if (i.k !== "text" || !i.s.trim()) continue;
    if (!font) {
      texts.push({ s: i.s, x: i.p[0], y: i.p[1] });
      continue;
    }
    const fs = (i.h * font.unitsPerEm) / font.capHeight;
    const at = (dx: number, dy: number): Vec2 => [i.p[0] + (i.x[0] * dx + i.y[0] * dy) * fs, i.p[1] + (i.x[1] * dx + i.y[1] * dy) * fs];
    for (const r of textRuns(font, i.s)) {
      if (r.sym) marks.push({ s: i.s, pts: symbolLines(r.s).flat().map(([x, y]) => at(r.em + x, -y)) });
      else if (r.s.trim()) texts.push({ s: r.s, x: at(r.em, 0)[0], y: at(r.em, 0)[1] });
    }
  }
  return { texts, marks };
}

/** poměr velikosti souboru proti rozvržení: rozpětí shodných jedinečných textů (1 = tisk v zadaném měřítku); null = nejde změřit */
function measured(exp: T[], got: T[]): number | null {
  const uniq = (l: T[]) => new Map(l.filter((t) => l.filter((x) => x.s === t.s).length === 1).map((t) => [t.s, t] as const));
  const [E, G] = [uniq(exp), uniq(got)];
  const common = [...E.keys()].filter((k) => G.has(k));
  let best: [number, number] | null = null;
  for (let i = 1; i < common.length; i++) {
    const [a, b] = [common[0], common[i]];
    const de = Math.hypot(E.get(a)!.x - E.get(b)!.x, E.get(a)!.y - E.get(b)!.y);
    if (!best || de > best[0]) best = [de, Math.hypot(G.get(a)!.x - G.get(b)!.x, G.get(a)!.y - G.get(b)!.y)];
  }
  return best && best[0] > 5 ? best[1] / best[0] : null;
}

async function checkPage(exp: PlotPage, got: RbPage, errors: string[]): Promise<number | null> {
  const n = exp.name;
  if (Math.abs(exp.w - got.w) > TOL || Math.abs(exp.h - got.h) > TOL) errors.push(tr("„{0}“: papír v souboru {1} × {2} mm, rozvržení má {3} × {4} mm", n, mm(got.w), mm(got.h), mm(exp.w), mm(exp.h)));
  const { texts: want, marks } = await expected(exp);
  // bílé písmo je vidět jen na tmavé ploše (políčko vlastního razítka)
  const onFill = (t: { x: number; y: number }) => got.fills.some((f) => t.x >= Math.min(...f.map((q) => q[0])) && t.x <= Math.max(...f.map((q) => q[0])) && t.y >= Math.min(...f.map((q) => q[1])) && t.y <= Math.max(...f.map((q) => q[1])));
  const have = [...got.texts, ...(got.pale ?? []).filter(onFill)].filter((t) => t.s.trim() !== "").map((t) => ({ s: t.s, x: t.x, y: got.h - t.y }));
  const left = [...have];
  const missing: string[] = [];
  let off = 0;
  for (const t of want) {
    let k = -1;
    let d = Infinity;
    left.forEach((g, i) => {
      const q = g.s === t.s ? Math.hypot(g.x - t.x, g.y - t.y) : Infinity;
      if (q < d) [k, d] = [i, q];
    });
    if (k < 0) missing.push(t.s);
    else {
      left.splice(k, 1);
      if (d > TOL) off++;
    }
  }
  // značka kreslená čarami musí mít v souboru všechny své body
  const verts = marks.length ? got.lines.flat() : [];
  for (const k of marks) if (!missing.includes(k.s) && !k.pts.every(([x, y]) => verts.some((v) => Math.hypot(v[0] - x, got.h - v[1] - y) <= TOL))) missing.push(k.s);
  const show = (l: string[]) => l.slice(0, 3).map((s) => `„${s}“`).join(", ") + (l.length > 3 ? ` … (${l.length})` : "");
  const m = measured(want, have);
  if (missing.length) {
    const czech = missing.some((s) => /[^\u0000-\u007f]/.test(s)) && missing.every((s) => /[^\u0000-\u007f]/.test(s));
    errors.push(czech ? tr("„{0}“: texty s diakritikou nebo značkou v souboru nejsou správně: {1} – tisk opakujte s dostupným písmem Roboto", n, show(missing)) : tr("„{0}“: v souboru chybí text {1}", n, show(missing)));
  }
  if (left.length) errors.push(tr("„{0}“: soubor má navíc text {1} (dokument se od tisku změnil?)", n, show(left.map((t) => t.s))));
  if (m !== null && Math.abs(m - 1) > 0.002) errors.push(tr("„{0}“: měřítko v souboru neodpovídá – rozměry jsou {1} × větší než v rozvržení", n, String(Math.round(m * 1000) / 1000).replace(".", ",")));
  else if (off) errors.push(tr("„{0}“: {1} textů je na jiném místě než v rozvržení", n, off));
  const strokes = exp.items.reduce((s, i) => s + (i.k === "stroke" ? i.cmds.filter((c) => c.k === "M").length : 0), 0);
  if (strokes && !got.lines.length) errors.push(tr("„{0}“: soubor nemá žádné čáry výkresu", n));
  return m;
}

/** soubor PDF proti stránkám, které by se z dokumentu vytiskly teď */
export async function checkDraftPdf(name: string, data: Uint8Array, pages: PlotPage[]): Promise<DraftOutCheck> {
  const errors: string[] = [];
  const out: DraftOutCheck["pages"] = [];
  let got: RbPage[] = [];
  try {
    got = await (await import("../drawing-readback")).readPdfPages(data);
  } catch (e) {
    errors.push(tr("{0} nejde přečíst zpět: {1}", name, (e as Error).message));
  }
  if (!errors.length && got.length !== pages.length) errors.push(tr("počet stran: soubor {0}, rozvržení k tisku {1}", got.length, pages.length));
  for (let i = 0; i < Math.min(got.length, pages.length); i++) {
    const m = await checkPage(pages[i], got[i], errors);
    out.push({ name: pages[i].name, w: got[i].w, h: got[i].h, ratio: pages[i].ratio, measured: m, texts: got[i].texts.length });
  }
  const list = out.map((p) => tr("„{0}“ {1} × {2} mm, měřítko {3}{4}, textů {5}", p.name, mm(p.w), mm(p.h), p.ratio, p.measured === null ? tr(" (nezměřeno – málo textů)") : "", p.texts)).join("; ");
  return { ok: !errors.length, errors, pages: out, line: errors.length ? tr("{0} neodpovídá dokumentu: {1}", name, errors.join("; ")) : (out.some((p) => p.texts) ? tr("{0} ověřeno zpětným čtením: stran {1}/{1} – {2}; diakritika v pořádku", name, out.length, list) : tr("{0} ověřeno zpětným čtením: stran {1}/{1} – {2}; výkres nemá texty, diakritika se neověřovala", name, out.length, list)) };
}

/**
 * `req` známé (tisk téže relace) = stránky podle něj; cizí soubor se porovná se všemi rozvrženími, jednotlivými rozvrženími
 * a modelem a platí nejlepší shoda.
 */
export async function verifyDraftPrint(model: DraftModel, src: { name: string; data: Uint8Array; req?: PlotRequest }): Promise<DraftOutCheck> {
  const { plotPages } = await import("../draft/layout/cmd-plot");
  const { layoutsOf } = await import("../draft/layout/sheets");
  const reqs: PlotRequest[] = src.req
    ? [src.req]
    : [{ target: { kind: "all" }, format: "pdf" }, ...layoutsOf(model).map((l): PlotRequest => ({ target: { kind: "layout", id: l.id }, format: "pdf" })), { target: { kind: "model" }, format: "pdf" }];
  let best: DraftOutCheck | null = null;
  for (const req of reqs) {
    let pages: PlotPage[];
    try {
      pages = plotPages(model, req);
    } catch (bug0) {
      noteBug(bug0, "draft-outcheck.verifyDraftPrint");
      continue; // rozvržení vytištěné dřív už v dokumentu není
    }
    const r = await checkDraftPdf(src.name, src.data, pages);
    if (r.ok) return r;
    if (!best || r.errors.length < best.errors.length) best = r;
  }
  return best ?? { ok: false, errors: [tr("vytištěné rozvržení už v dokumentu není")], pages: [], line: tr("{0} neodpovídá dokumentu: {1}", src.name, tr("vytištěné rozvržení už v dokumentu není")) };
}
