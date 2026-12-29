/**
 * BALÍK 3 (layout) – TISK (PLOT, Ctrl+P) a EXPORT-PDF: rozvržení 1:1 na papír (nebo na jiný formát s měřítkem / Vejít),
 * model (okno / rozsah v měřítku); výstup PDF (vektorově), PNG (rastr v DPI), SVG. V GUI bez zadání otevře panel Tisk
 * s náhledem; textem vrací soubor v `results[].data.file` (base64 / text) a údaje tisku v `data.plot`.
 */
import { SMALL_TEXT_CODE, smallTextLine } from "../../w28stavba/notes-scale";
import { purposeOnPage } from "../../w27rucne/manual-draft";
import { tr } from "../../i18n";
import { registerCommand, type CmdCtx } from "../commands";
import type { DraftModel, Vec2 } from "../model";
import { currentLayout } from "./cmd-layout";
import { loadPdfFont, pagesToPdf } from "./pdf";
import { fallbackFontWarning } from "../../w25vykres19/plot-font";
import { checkDraftPdf, lastPrint, rememberImage, rememberPrint, verifyDraftPrint } from "../../w26pohyb/draft-outcheck";
import { plotSpaceLines } from "../../w25vykres19/plot-check";
import { plotLayoutObj, plotModel, type PlotOpts, type PlotPage, type PlotStyle } from "./plot";
import { pageToPng, pageToSvg } from "./raster";
import { findLayout, layoutsOf, parseSheet } from "./sheets";
import { activeViewport } from "./state";
import { isCtb } from "../w27vykres2d/pen";
import { fold, isW, parseRatio } from "./util";

const toB64 = (u8: Uint8Array) => {
  let b = "";
  for (let i = 0; i < u8.length; i += 0x8000) b += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(b);
};
const safe = (s: string) => (s || "vykres").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(0, 80);

export type PlotRequest = PlotOpts & { /** kolo 19 (N19-20): prostor modelu zvolen výslovně (model / okno / rozsah) */ explicitModel?: boolean; target: { kind: "layout"; id: string } | { kind: "model" } | { kind: "all" }; format: "pdf" | "png" | "svg"; dpi?: number; name?: string; /** vlna 25 A09: soubor do úložiště odkazů – přímý odkaz na PDF (doručí engine/ops/draft.ts) */ link?: boolean };

/** styl tisku z tabulky stylů rozvržení */
export const styleFromTable = (t: string | undefined): PlotStyle => (/mono/i.test(t ?? "") ? "mono" : /gray|grey|šed/i.test(t ?? "") ? "gray" : "color");

/** zápis tisku z argumentů (společné pro TISK a EXPORT-PDF) */
export function parsePlotArgs(c: CmdCtx, a: string[], defAll = false): PlotRequest {
  const m = c.tx.model;
  const cur = currentLayout(c);
  const inLayout = c.session.space.startsWith("layout:") || !!activeViewport(c.session, m);
  const req: PlotRequest = { target: defAll ? { kind: "all" } : inLayout && cur ? { kind: "layout", id: cur.id } : { kind: "model" }, format: "pdf" };
  for (let i = 0; i < a.length; i++) {
    const t = a[i];
    const f = fold(t);
    if (isW(t, "rozvržení", "layout")) {
      const l = findLayout(m, a[++i] ?? "");
      if (!l) throw new Error(tr("rozvržení „{0}“ neexistuje – rozvržení: {1}", a[i] ?? "", layoutsOf(m).map((x) => x.name).join(", ") || "—"));
      req.target = { kind: "layout", id: l.id };
    } else if (isW(t, "model", "modell")) {
      req.target = { kind: "model" };
      req.explicitModel = true;
    }
    else if (isW(t, "vše", "vse", "all", "alle", "alles")) req.target = { kind: "all" };
    else if (isW(t, "aktuální", "aktualni", "current", "aktuell")) req.target = cur ? { kind: "layout", id: cur.id } : { kind: "model" };
    else if (["pdf", "png", "svg"].includes(f)) req.format = f as PlotRequest["format"];
    else if (parseSheet(t)) req.size = parseSheet(t)!.size;
    else if (isW(t, "na-šířku", "landscape", "quer")) req.landscape = true;
    else if (isW(t, "na-výšku", "portrait", "hoch")) req.landscape = false;
    else if (isW(t, "měřítko", "scale", "maßstab", "massstab")) {
      const v = a[++i] ?? "";
      req.ratio = isW(v, "vejít", "fit", "einpassen", "vejit") ? "fit" : parseRatio(v);
    } else if (isW(t, "vejít", "fit", "einpassen")) req.ratio = "fit";
    else if (isW(t, "mono", "černobíle", "monochrome", "schwarzweiß", "sw")) req.style = "mono";
    else if (isW(t, "barevně", "barva", "color", "farbe")) req.style = "color";
    else if (isW(t, "šedě", "šedá", "gray", "grayscale", "grau")) req.style = "gray";
    else if (isW(t, "ctb", "tabulka", "table", "tabelle")) {
      if (!m.ctb) throw new Error(tr("výkres nemá načtenou tabulku tisku – tabulka-tisku \"soubor.ctb\""));
      req.style = "ctb";
    } else if (isW(t, "tloušťky", "lineweights", "linienstärken")) req.lineweights = !isW(a[++i], "ne", "no", "nein", "0", "vyp", "off");
    else if (isW(t, "okno", "window", "fenster")) {
      const p = c.parsePoint(a[i + 1] ?? "");
      const q = c.parsePoint(a[i + 2] ?? "");
      if (!p || !q) throw new Error(tr("okno x,y x,y"));
      req.window = [p, q] as [Vec2, Vec2];
      req.target = { kind: "model" };
      req.explicitModel = true;
      i += 2;
    } else if (isW(t, "rozsah", "extents", "grenzen")) {
      req.window = undefined;
      req.target = { kind: "model" };
      req.explicitModel = true;
    } else if (isW(t, "dpi")) {
      const v = Number(a[++i]);
      if (!(v >= 30 && v <= 1200)) throw new Error(tr("DPI 30–1200"));
      req.dpi = v;
    } else if (isW(t, "název", "nazev", "name", "soubor", "file", "datei")) req.name = a[++i];
    else if (isW(t, "odkaz", "link", "odkazem")) req.link = true;
    else throw new Error(tr("neznámé zadání tisku „{0}“ – rozvržení X, model, vše, pdf/png/svg, A4–A0, na-šířku, měřítko 1:1|vejít, mono|barevně|šedě|ctb, tloušťky ano|ne, okno x,y x,y, dpi N, název X, odkaz", t));
  }
  return req;
}

/** stránky tisku podle požadavku (rozvržení s výchozím stylem z vzhledu stránky) */
export function plotPages(m: DraftModel, req: PlotRequest): PlotPage[] {
  return pagesOf(m, req).map((p) => purposeOnPage(m, p)); // MG27-13: účel ručně kresleného listu na okraji
}
function pagesOf(m: DraftModel, req: PlotRequest): PlotPage[] {
  const one = (id: string): PlotPage => {
    const l = findLayout(m, id);
    if (!l) throw new Error(tr("vytištěné rozvržení už v dokumentu není"));
    const o: PlotOpts = { ...req, style: req.style ?? (isCtb(m, l.plot?.styleTable) ? "ctb" : styleFromTable(l.plot?.styleTable)), lineweights: req.lineweights ?? l.plot?.lineweights !== false };
    if (o.ratio === undefined && typeof l.plot?.scale === "number" && l.plot.scale !== 1) o.ratio = l.plot.scale;
    return plotLayoutObj(m, l, o);
  };
  if (req.target.kind === "layout") return [one(req.target.id)];
  if (req.target.kind === "all") {
    const ls = layoutsOf(m);
    if (ls.length) return ls.map((l) => one(l.id));
  }
  return [plotModel(m, { ...req, style: req.style ?? "color" })];
}

/** provede tisk: soubor + údaje pro agenty */
export async function runPlot(c: CmdCtx, req: PlotRequest): Promise<void> {
  const m = c.tx.model;
  const pages = plotPages(m, req);
  const base = safe(req.name ?? `${c.ui?.docName?.() ?? tr("výkres")}${pages.length === 1 ? `-${pages[0].name}` : ""}`);
  let file: { name: string; mime: string; data: Uint8Array | string };
  const pdfFont = req.format === "pdf" ? await loadPdfFont() : undefined;
  if (req.format === "pdf") file = { name: `${base}.pdf`, mime: "application/pdf", data: await pagesToPdf(pages, { title: req.name ?? pages.map((p) => p.name).join(", "), font: pdfFont ?? null }) };
  else if (req.format === "svg") file = { name: `${base}.svg`, mime: "image/svg+xml", data: pageToSvg(pages[0], pages[0].name) };
  else file = { name: `${base}.png`, mime: "image/png", data: await pageToPng(pages[0], req.dpi ?? 150) };
  const bytes = typeof file.data === "string" ? new TextEncoder().encode(file.data).length : file.data.length;
  const space = req.target.kind === "model" ? "model" : "layout"; // kolo 19 (N19-20)
  c.out("plot", pages.map((p) => ({ name: p.name, w: p.w, h: p.h, scale: p.scale, ratio: p.ratio, items: p.items.length, space })));
  for (const l of plotSpaceLines(m, { target: req.target, explicitModel: !!req.explicitModel }, pages)) {
    c.log(l);
    if (l.startsWith("⚠")) c.out("plotSpaceWarn", l); // vlna 26 (Q26-05): řádek ⚠ dostane v protokolu vlastní kód (draft/agent.ts logCode)
  }
  c.out("file", { name: file.name, mime: file.mime, bytes, ...(typeof file.data === "string" ? { text: file.data } : { base64: toB64(file.data) }), ...(req.link ? { link: true } : {}) });
  if (req.format === "pdf" && typeof file.data !== "string") rememberPrint({ name: file.name, data: file.data, req }); // N20-03: `ověřit-pdf`
  if (req.format !== "pdf") rememberImage({ name: file.name, req });
  c.ui?.download?.(file.name, file.data, file.mime);
  // N19-19c: náhradní písmo bez diakritiky nikdy potichu (w25vykres19/plot-font.ts)
  const fw = req.format === "pdf" && !pdfFont ? fallbackFontWarning(pages.flatMap((pg) => pg.items.flatMap((it) => (it.k === "text" ? [it.s] : [])))) : null;
  if (fw) c.log(fw);
  const small = smallTextLine(pages); // ST28-06
  if (small) {
    c.log(small);
    c.out("logCodes", { [small]: SMALL_TEXT_CODE });
  }
  const p0 = pages[0];
  for (const pg of pages) if (pg.outside) c.log(tr("⚠ {0}: {1} objektů přesahuje papír při měřítku {2} – v souboru jsou oříznuté nebo chybí; celé: měřítko Vejít na papír", pg.name, pg.outside, pg.ratio));
  c.log(tr("✓ {0}: {1} stran, {2}×{3} mm, měřítko {4} ({5} kB)", file.name, pages.length, Math.round(p0.w * 10) / 10, Math.round(p0.h * 10) / 10, p0.ratio, Math.max(1, Math.round(bytes / 1024))));
}

registerCommand({
  id: "PLOT",
  names: { cs: ["tisk", "tisknout"], en: ["plot", "print"], de: ["plot", "drucken"] },
  group: "output",
  readonly: true,
  desc: () => tr("tisk do PDF (vektorově, tloušťky v mm, přesné měřítko), PNG nebo SVG: aktuální rozvržení 1:1, jiné rozvržení, model (rozsah / okno) v měřítku; volby formát A4–A0, orientace, měřítko 1:1 / vejít, mono / barevně / šedě, tloušťky; v GUI bez zadání panel Tisk s náhledem (Ctrl+P)"),
  usage: () => tr("tisk | tisk rozvržení Výroba mono | tisk model okno 0,0 200,100 A4 měřítko 1:2 | tisk png dpi 300 | tisk svg | tisk odkaz"),
  async: async (c, a) => {
    if (!a.length && c.interactive && c.ui?.openPanel) {
      c.ui.openPanel("plot");
      return c.log(tr("panel Tisk – nastavte a stiskněte Tisk PDF"));
    }
    await runPlot(c, parsePlotArgs(c, a));
  },
});

/** N20-03: vytištěné PDF se přečte zpět a porovná s dokumentem; bez předchozího tisku se zkontroluje tisk do paměti */
registerCommand({
  id: "VERIFYPDF",
  names: { cs: ["ověřit-pdf"], en: ["verifypdf"], de: ["pdfprüfen"] },
  group: "output",
  readonly: true,
  desc: () => tr("vytištěné PDF přečte zpět a porovná s dokumentem: počet stran, rozměr papíru, měřítko, texty s diakritikou; bez zadání poslední tisk, s volbami tisku nový tisk do paměti"),
  usage: () => tr("ověřit-pdf | ověřit-pdf vše | ověřit-pdf rozvržení Výroba | ověřit-pdf soubor vykres.pdf"),
  async: async (c, a) => {
    const file = a.length === 2 && isW(a[0], "soubor", "file", "datei") ? a[1] : undefined;
    const kept = !a.length || file ? lastPrint(file) : null;
    if (file && !kept) throw new Error(tr("soubor „{0}“ se v této relaci netiskl – z příloh: výkres ověřit výstup pdf \"{0}\"", file));
    let r;
    if (kept) r = await verifyDraftPrint(c.tx.model, kept);
    else {
      const req = parsePlotArgs(c, a, !a.length);
      const pages = plotPages(c.tx.model, req);
      r = await checkDraftPdf("PDF", await pagesToPdf(pages, { font: (await loadPdfFont()) ?? null }), pages);
    }
    c.out("verify", r);
    if (!r.ok) throw new Error(r.line);
    const line = `✓ ${r.line}`;
    c.out("logCodes", { [line]: "drawing.output-verified" });
    c.log(line);
  },
});

registerCommand({
  id: "EXPORTPDF",
  names: { cs: ["export-pdf"], en: ["exportpdf"], de: ["pdfexport"] },
  group: "output",
  readonly: true,
  desc: () => tr("export všech rozvržení do jednoho vícestránkového PDF (každá strana svým formátem, 1:1); bez rozvržení model; volby jako TISK (aktuální, rozvržení X, mono, název)"),
  usage: () => tr("export-pdf | export-pdf mono | export-pdf aktuální | export-pdf název \"Sada výkresů\""),
  async: async (c, a) => {
    const req = parsePlotArgs(c, a, true);
    req.format = "pdf";
    await runPlot(c, req);
  },
});
