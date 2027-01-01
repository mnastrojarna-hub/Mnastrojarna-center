/**
 * Export výkresu do souborů – sdílí ho výkresové prostředí (tlačítka PDF / DWG / DXF / SVG / Kusovník CSV) a API pro agenty
 * `window.mcad.exportDrawing(format, { sheet, dwgVersion, width })` (bez dialogu uložení). Stejný výpočet jako výkresové
 * prostředí: výkres listu z jádra → vložení Chytrých kót, které ještě nejsou na listu → kóty a značky (withAnnotations) →
 * SVG / DXF R12 / PDF (jsPDF) / DWG (acad-ts) / PNG (rastr SVG v prohlížeči).
 */
import { dimAttachText, userDimAttach } from "./drawing-dim-attach";
import { annotationStatus, bomToCsv, withAnnotations, type DrawingMeta, type DrawingOptions, type DrawingResult } from "./drawing";
import { activeSheetIndex, lostEditsText, mergeSmart, newSheet, partDrawingOf, resolveSheet, sheetMeta, sheetOptions, type DrawingCompute, type DrawingExtras } from "./drawing-agent";
import { drawingKey, drawingLabel, drawingSets, setSheets } from "./drawing-sets";
import type { DwgVersion } from "./formats/dwg-versions";
import { DWG_VERSIONS } from "./formats/dwg-versions";
import { writeZip } from "./formats/zip";
import { tr } from "./i18n";
import { generalTolOf } from "./title-block";
import type { DrawingAnnotation, CadDoc } from "./types";
import { agentSheet, dimAuxGuard, dimExportWarnings, dimsGate, sheetDimCheck, skipCovered } from "./drawing-dimcheck";
import { tolExportWarnings, tolGate, tolRuleIssues } from "./drawing-tolrules";
import { refGate, refSource, refStateDeep } from "./reference/gate";
import { isControlSheet } from "./reference/print";
import { docOpenPoints, smartSkippedText } from "./drawing-openpoints";
import { dimRuleIssues, dimRulesGate } from "./drawing-dimrules";
import type { OutGate } from "./drawing-outgate";
import { offSheetIssues } from "./drawing-outcheck";
import { annRef } from "./w25e/ann-ids";
import { centerCheck, centerGate, centerLine } from "./drawing-centers";
import { concentricIssues, detailIssues, sheetTablesGate } from "./drawing-sheetcheck";
import { outdatedText, pendingOf, recomputeGate, sheetOutdated } from "./drawing-recompute";

export type DrawingExportFormat = "pdf" | "dxf" | "dwg" | "svg" | "csv" | "png";
export type DrawingExportOptions = {
  /** list: číslo (od 1) nebo název; "all" = všechny listy aktivního výkresu (PDF vícestránkové, ostatní formáty ZIP); bez zadání aktivní list */
  sheet?: number | string | "all";
  /** verze DWG (výchozí R2018) */
  dwgVersion?: DwgVersion;
  /** šířka PNG v pixelech (výchozí 2000) */
  width?: number;
  /** otevřené body hostitele pro stav výstupu (R21 – neplatné těleso, list ze starší revize modelu; cad/drawing-outgate.ts) */
  open?: string[];
};
/** `sheets` = počet listů v souboru; `files` = soubory uvnitř ZIP (více listů DXF / DWG / SVG / PNG) */
export type DrawingExportResult = {
  name: string;
  mime: string;
  bytes: number;
  base64: string;
  width?: number;
  height?: number;
  warnings?: string[];
  sheets?: number;
  files?: string[];
  /** kontrola hotového výstupu zpětným čtením souboru (R19 / R18c) a stav výstupu hotovo / pracovní s otevřenými body (R21) */
  check?: OutGate["check"];
  state?: OutGate["state"];
};

export const DRAWING_FORMATS: DrawingExportFormat[] = ["pdf", "dxf", "dwg", "svg", "csv", "png"];
const MIME: Record<DrawingExportFormat, string> = { pdf: "application/pdf", dxf: "application/dxf", dwg: "application/acad", svg: "image/svg+xml", csv: "text/csv;charset=utf-8", png: "image/png" };

/** název souboru bez diakritiky a zvláštních znaků */
export const safeName = (s: string) => (s || "vykres").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(0, 60);

/**
 * Základ názvu souborů výkresu: název z razítka (jinak dokumentu); má-li dokument víc výkresů, s názvem výkresu
 * („Hridel_Vykres_2“), aby se exporty různých výkresů téhož dílu nepřepsaly. `key` = klíč výkresu listu (drawing-sets.ts).
 */
export const drawingBase = (name: string, doc: Pick<CadDoc, "drawings">, key: string) => safeName(name) + (drawingSets(doc as CadDoc).length > 1 ? `_${safeName(drawingLabel(key))}` : "");

/** revize modelu a výkresu do metadat souboru (vlna 22, bod 20): `modelRev` = `r·a1b2c3`, `rev` = písmeno revize listu */
export type FileRevs = { modelRev?: string; rev?: string };

/** předmět PDF: „Model r·a1b2c3 · rev. A“ (prázdné = bez revize modelu) */
export const pdfInfo = (r: FileRevs): { subject?: string; keywords?: string } =>
  r.modelRev ? { subject: [tr("Model {0}", r.modelRev), r.rev ? tr("rev. {0}", r.rev) : ""].filter(Boolean).join(" · "), keywords: [`model=${r.modelRev}`, r.rev ? `rev=${r.rev}` : ""].filter(Boolean).join(" ") } : {};

/** komentář DXF (skupina 999 před HEADER – čtečky ho přeskočí) s revizí modelu; ASCII (`r·` → `r-`) */
export const dxfWithRevs = (dxf: string, r: FileRevs): string =>
  r.modelRev ? `999\nMnastrojarna CAD model ${r.modelRev.replace("·", "-")}${r.rev ? ` rev ${r.rev}` : ""}\n${dxf}` : dxf;

/**
 * Soubor výkresu z hotového listu (`out` = výkres včetně kót a značek). `base` = základ názvu souboru, `title` = název do PDF,
 * `bom` = kusovník pro CSV. PNG jen v prohlížeči (rastr SVG přes canvas). `modelRev` / `rev` = revize do metadat PDF / DXF.
 */
export async function drawingFile(
  out: DrawingResult,
  format: DrawingExportFormat,
  o: { base: string; title: string; dwgVersion?: DwgVersion; bom?: { pos: number; name: string; qty: number }[]; width?: number } & FileRevs,
): Promise<{ name: string; mime: string; data: Uint8Array; width?: number; height?: number }> {
  const enc = (s: string) => new TextEncoder().encode(s);
  switch (format) {
    case "svg":
      return { name: `${o.base}_vykres.svg`, mime: MIME.svg, data: enc(out.svg) };
    case "dxf":
      return { name: `${o.base}_vykres.dxf`, mime: MIME.dxf, data: enc(dxfWithRevs(out.dxf, o)) };
    case "csv":
      if (!o.bom?.length) throw new Error(tr("Kusovník CSV je jen u sestavy s komponentami – díl kusovník nemá."));
      return { name: `${o.base}_kusovnik.csv`, mime: MIME.csv, data: enc(bomToCsv(o.bom as Parameters<typeof bomToCsv>[0])) };
    case "pdf": {
      const { drawingToPdf } = await import("./pdf");
      const blob = await drawingToPdf({ ...out, title: o.title, info: pdfInfo(o) });
      return { name: `${o.base}_vykres.pdf`, mime: MIME.pdf, data: new Uint8Array(await blob.arrayBuffer()) };
    }
    case "dwg": {
      const version = o.dwgVersion ?? "R2018";
      if (!DWG_VERSIONS.some((v) => v.id === version)) throw new Error(tr("Neznámá verze DWG „{0}“ – {1}", version, DWG_VERSIONS.map((v) => v.id).join(", ")));
      const { drawingToDwg } = await import("./formats/dwg");
      return { name: `${o.base}_vykres.dwg`, mime: MIME.dwg, data: new Uint8Array(await drawingToDwg(out, { version, info: { title: o.title, ...pdfInfo(o), ...(o.rev ? { revision: o.rev } : {}) } })) };
    }
    case "png": {
      const r = await svgToPng(out.svg, out.sheet.w, out.sheet.h, o.width ?? 2000);
      return { name: `${o.base}_vykres.png`, mime: MIME.png, data: r.data, width: r.width, height: r.height };
    }
    default:
      throw new Error(tr("Neznámý formát výkresu „{0}“ – pdf, dxf, dwg, svg, csv, png.", String(format)));
  }
}

/** Rastr listu: SVG → obrázek → canvas → PNG (bílé pozadí, šířka v px, výška podle formátu listu). */
export async function svgToPng(svg: string, wMm: number, hMm: number, width: number): Promise<{ data: Uint8Array; width: number; height: number }> {
  if (typeof document === "undefined") throw new Error(tr("PNG výkresu jde vytvořit jen v prohlížeči."));
  const W = Math.round(Math.max(200, Math.min(8000, width || 2000)));
  const H = Math.round((W * hMm) / wMm);
  const img = new Image();
  img.decoding = "async";
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/width="[^"]*mm" height="[^"]*mm"/, `width="${W}" height="${H}"`))}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g) throw new Error(tr("Prohlížeč nepodporuje kreslení do canvasu."));
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  g.drawImage(img, 0, 0, W, H);
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
  if (!blob) throw new Error(tr("PNG výkresu se nepodařilo vytvořit."));
  return { data: new Uint8Array(await blob.arrayBuffer()), width: W, height: H };
}

/** bajty → base64 (po částech – velké soubory) */
export function toBase64(u8: Uint8Array): string {
  if (typeof Buffer !== "undefined") return Buffer.from(u8).toString("base64");
  let b = "";
  for (let i = 0; i < u8.length; i += 0x8000) b += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(b);
}

/** otevřený bod výstupu kontrolního výkresu (R12): příloha protokolu, ne výrobní výkres (kolo 4, OPP2-18) */
export const controlSheetPoint = (name: string) => tr("list „{0}“ je kontrolní výkres – příloha protokolu 1 : 1 (R12), ne výrobní výkres; výrobní list: výkres výkresy 1", name);

/** Hotový list výkresu (výpočet jako výkresové prostředí včetně Chytrých kót, které ještě nejsou na listu). */
export type SheetOut = { out: DrawingResult; meta: DrawingMeta; name: string; lost: number; warnings: string[]; /** poznámky listu po doplnění Chytrých kót */ anns: DrawingAnnotation[] };

/** list `idx` dokumentu (index v doc.drawings) – výpočet jako výkresové prostředí; engine/files.ts z něj skládá listy celého dokumentu */
export async function renderSheet(doc: CadDoc, idx: number, compute: DrawingCompute, extras?: DrawingExtras, opts: { agent?: boolean; /** kusovník CSV: obsah listu (tabulky R22) se nekontroluje */ csv?: boolean } = {}): Promise<SheetOut> {
  const has = !!doc.drawings?.length;
  const s = has ? doc.drawings![idx] : newSheet(doc);
  const o = sheetOptions(s);
  const meta = sheetMeta(doc, s, idx, extras);
  const res = await compute(doc, meta, o);
  let anns = s.annotations;
  let userLost = 0;
  if (o.dimensions === "smart" && res.smart) {
    const m = mergeSmart(anns, o, res.smart, false, res.views);
    if (m) anns = m.annotations;
    userLost = m?.userLost ?? 0;
  }
  const st = annotationStatus(res, anns);
  // krátká id poznámek (a4) k listu: kontrola výstupu jimi jmenuje kótu tak, jak ji přijme `výkres upravit` (Q26-08)
  const out: DrawingResult = { ...withAnnotations(res, anns), annRefs: Object.fromEntries(anns.map((a, i) => [a.id, annRef(anns, i)])) };
  // poznámka za hranou listu (Q26-08): otevřený bod už před zápisem souboru, ne až ✗ zpětného čtení bez příčiny
  const offSheet = has ? offSheetIssues(out) : [];
  // kontrolní výkres (R12): příloha protokolu 1 : 1 s kótami předlohy – R8 a brány výrobního výkresu se na něj nevztahují
  // (kolo 4, OPP2-18); jeho výstup není „hotovo pro výrobu“ (otevřený bod níže)
  const ctl = has && isControlSheet(doc, s);
  // neúplné kóty a funkční prvky bez tolerance – export je ohlásí u listu (vlna 22, bod 18 – cad/drawing-dimcheck.ts)
  const dc = (has || opts.agent) && !ctl ? sheetDimCheck(doc, out, anns, o) : null;
  // R15 (vlna 24): list agenta nepřepočítaný po změně modelu / s osiřelými kótami se nezapíše (✗ drawing.outdated / dim-detached)
  if (opts.agent && has && agentSheet(s)) recomputeGate(doc, s, s.name || tr("list {0}", idx + 1), res.views, anns, o);
  // R8 (vlna 24): export textovou cestou (agent) – list agenta s neúplnými kótami se nezapíše (✗ drawing.dims-incomplete)
  // R12 (vlna 24, K2-7): dokument s předlohou – list agenta bez platného úplného protokolu 1 : 1 se nezapíše (✗ drawing.ref-unverified);
  // uložený protokol se přepočítá z dokumentu (kolo 4, OPP2-8 – podvržené počty v .mcad / JSON neprojdou)
  const refAgent = !!opts.agent && agentSheet(has ? s : undefined) && !ctl;
  refGate(doc, has ? s : undefined, s.name || tr("list {0}", idx + 1), refAgent, refAgent && refSource(doc) ? await refStateDeep(doc, compute as never, extras) : undefined);
  if (opts.agent) dimsGate(has ? s : undefined, s.name || tr("list {0}", idx + 1), dc);
  // R9–R11 (vlna 24 – drawing-tolrules.ts): hlavička tolerancí, tolerance textem, funkční prvky, třída závitu – list agenta
  // s ✗ se nezapíše; ostatní nálezy (⚠ uložení, odhad funkce) jdou do varování exportu
  const tolIssues = has || opts.agent ? tolRuleIssues(doc, s, res, anns, dc, { agent: opts.agent && !ctl ? agentSheet(has ? s : undefined) : false }) : [];
  if (opts.agent) tolGate(has ? s : undefined, s.name || tr("list {0}", idx + 1), tolIssues);
  // R16 (vlna 24 kolo 3): střed každého oříznutého / koncového oblouku určen (značka + poloha ve dvou osách) – list agenta
  // se jinak nezapíše (✗ drawing.arc-center), list člověka ⚠ v hlášení exportu
  const cc = dc ? centerCheck(out.views, anns, o) : null;
  if (opts.agent) centerGate(has ? s : undefined, s.name || tr("list {0}", idx + 1), cc);
  const ccl = has && cc?.items.length ? centerLine(cc) : null;
  // R18 (vlna 24): funkční kóta v závorce, uzavřený / rozporný řetězec kót – list agenta s ✗ se nezapíše, ⚠ = otevřený bod
  const rules = dimRuleIssues(res.views, anns, { agent: agentSheet(has ? s : undefined) && !ctl, functional: o.dimFunctional, canMakeAux: dimAuxGuard(doc, out, anns, o, dc) });
  if (opts.agent) dimRulesGate(s.name || tr("list {0}", idx + 1), rules);
  // R22 (vlna 24, kolo 4 – OPP1-11, OPP1-12): list sestavy bez kusovníku / pozic, díl s ozubením bez tabulky ozubení – list
  // agenta se nezapíše (✗ drawing.asm-incomplete / drawing.gear-table-missing), u člověka otevřený bod
  // (kontrolní výkres předlohy R12 je příloha protokolu, ne výrobní list – tabulky R22 se na něj nevztahují, souhra vp × vr)
  const tabs = (has || opts.agent) && !opts.csv && !ctl ? sheetTablesGate(doc, has ? s : undefined, s.name || tr("list {0}", idx + 1), out, o, agentSheet(has ? s : undefined), !!opts.agent, partDrawingOf(extras)) : [];
  // C1 / C4 (vlna 24): detail bez kóty a průměry na soustředných kružnicích – `výkres stav` je hlásí ⚠, jsou to otevřené
  // body výstupu (R21, kolo 6 – VER4-vp-R21); kontrolní výkres předlohy je příloha protokolu, ne výrobní list
  const sheetChk = has && !ctl && !opts.csv ? [...detailIssues(out, anns, s.id), ...concentricIssues(out, anns, o, s.id, doc)] : [];
  const dims = [...(has ? [...dimExportWarnings(dc), ...tolExportWarnings(tolIssues, s.meta)] : []), ...(ccl ? [ccl] : []), ...rules.map((x) => x.text), ...tabs.map((x) => x.text), ...sheetChk.map((x) => x.text)];
  // člověk: nepřepočítaný list se exportuje, ale ne bez výhrady
  const od = has ? sheetOutdated(doc, s) : null;
  const moved = od ? pendingOf(res.views, anns).moved : [];
  // ruční kóty, které po změně modelu neodpovídají geometrii – export je ohlásí (vlna 22, bod 20 – cad/drawing-dim-attach.ts)
  const det = has ? dimAttachText(userDimAttach(res.views, anns), o, res.views) : null;
  // vynechané Chytré kóty („vynecháno: …“ – výkres stav je hlásí ⚠) jsou otevřený bod výstupu (kolo 4, R21 / REG-1-2)
  // (šikmá díra / kužel, které list sám kryje – pomocný pohled podél osy, M1-18 – nejsou vynechané)
  const skipped = has ? smartSkippedText(s.annotations, res, o, skipCovered(res.smart?.report, res.views, anns, dc)) : null;
  // ruční úpravy kót, které se při přegenerování ztratily, nikdy tiše (zkouška 959, nález 8)
  return { anns, out, meta, name: s.name, lost: Object.values(st).filter((x) => x !== "ok").length, warnings: [...res.warnings, ...offSheet, ...(skipped ? [skipped] : []), ...(userLost ? [lostEditsText(userLost)] : []), ...dims, ...(det ? [det] : []), ...(od && moved.length ? [outdatedText(s.name || tr("list {0}", idx + 1), od, moved)] : []), ...(ctl ? [controlSheetPoint(s.name)] : [])] };
}

/**
 * Otevřené body R22 listu ve výkresovém prostředí (člověk, export jednoho listu z obrazovky – vlna 24 kolo 4, INT2-R22-ASM):
 * list sestavy bez kusovníku / pozic / výkresů dílů, díl s ozubením bez tabulky – stejné nálezy jako `renderSheet` (export
 * agenta je odmítne), tady jen jako body stavu výstupu PRACOVNÍ. Kontrolní výkres předlohy (R12) je výjimka.
 */
export function guiSheetPoints(doc: CadDoc, s: NonNullable<CadDoc["drawings"]>[number], name: string, out: DrawingResult, o: Partial<DrawingOptions>, extras?: Pick<DrawingExtras, "partDrawings">): string[] {
  if (isControlSheet(doc, s)) return [];
  return sheetTablesGate(doc, s, name, out, o, false, false, partDrawingOf(extras)).map((x) => x.text);
}

/**
 * Listy k exportu: číslo / název (aktivní výkres), "all" = všechny listy výkresu aktivního listu, bez zadání aktivní list.
 * Vrací indexy v doc.drawings (bez uloženého výkresu [0] = nový list s výchozími volbami).
 */
export function exportSheets(doc: CadDoc, sheet: DrawingExportOptions["sheet"]): number[] {
  const has = !!doc.drawings?.length;
  if (!has) {
    if (sheet !== undefined && sheet !== 1 && sheet !== "all") throw new Error(tr("Dokument zatím nemá výkres – export prvního listu: bez „sheet“ nebo sheet 1."));
    return [0];
  }
  if (sheet === "all") return setSheets(doc, activeSheetIndex(doc));
  return [sheet === undefined ? activeSheetIndex(doc) : resolveSheet(doc, sheet)];
}

/** Hotové listy pro export / tisk (stejný výpočet jako exportDrawing). */
export async function drawingSheetsOut(doc: CadDoc, sheet: DrawingExportOptions["sheet"], compute: DrawingCompute, extras?: DrawingExtras, opts: { agent?: boolean; csv?: boolean } = {}): Promise<SheetOut[]> {
  const out: SheetOut[] = [];
  for (const i of exportSheets(doc, sheet)) out.push(await renderSheet(doc, i, compute, extras, opts));
  return out;
}

/**
 * Soubor z více listů: PDF = jedno vícestránkové PDF; DXF / DWG / SVG / PNG = ZIP s jedním souborem na list
 * (DXF R12 rozvržení nemá, DWG se zapisuje do modelového prostoru – proto soubor na list); CSV = kusovník (jednou).
 */
export async function drawingFileSheets(
  sheets: { out: DrawingResult; name: string }[],
  format: DrawingExportFormat,
  o: { base: string; title: string; dwgVersion?: DwgVersion; bom?: { pos: number; name: string; qty: number }[]; width?: number } & FileRevs,
): Promise<{ name: string; mime: string; data: Uint8Array; files?: string[] }> {
  if (sheets.length === 1 || format === "csv") return drawingFile(sheets[0].out, format, o);
  if (format === "pdf") {
    const { drawingsToPdf } = await import("./pdf");
    const blob = await drawingsToPdf(sheets.map((x) => x.out), o.title, undefined, pdfInfo(o));
    return { name: `${o.base}_vykres.pdf`, mime: MIME.pdf, data: new Uint8Array(await blob.arrayBuffer()) };
  }
  const files: { name: string; data: Uint8Array }[] = [];
  for (const [i, sh] of sheets.entries()) {
    const f = await drawingFile(sh.out, format, o);
    const ext = f.name.slice(f.name.lastIndexOf("."));
    files.push({ name: `${o.base}_list${i + 1}_${safeName(sh.name)}${ext}`, data: f.data });
  }
  return { name: `${o.base}_vykres_${format}_listy.zip`, mime: "application/zip", data: writeZip(files), files: files.map((f) => f.name) };
}

/**
 * Výkres dílu bez nepředepsaných tolerancí (ISO 2768 / tabulka podle desetinných míst / text) není úplný – export to
 * ohlásí u každého takového listu. Sestava je nevyžaduje (montážní výkres netoleruje nekótované rozměry).
 */
export function generalTolWarnings(doc: CadDoc, sheets: Pick<SheetOut, "meta" | "name">[]): string[] {
  if (doc.kind === "assembly") return [];
  const miss = sheets.filter((s) => !generalTolOf(s.meta));
  if (!miss.length) return [];
  const where = sheets.length > 1 ? tr(" (listy: {0})", miss.map((s) => `„${s.name}“`).join(", ")) : "";
  return [tr("Výkres nemá nepředepsané tolerance{0} – zadejte je: výkres nepředepsané ISO 2768-mK (třída f/m/c/v + H/K/L) nebo výkres nepředepsané desetinná (X. ±0,1 / X.X ±0,1 / X.XX ±0,01 / X.XXX ±0,005)", where)];
}

/**
 * Výkres listu dokumentu jako soubor (API pro agenty): list podle čísla / názvu (jinak aktivní), výpočet jako výkresové
 * prostředí včetně Chytrých kót, které ještě nejsou na listu, kót a značek. Vrací název, MIME, velikost, base64
 * a varování (pohled se nevešel, kóta bez geometrie…).
 */
export async function exportDrawing(doc: CadDoc, format: DrawingExportFormat, opts: DrawingExportOptions, compute: DrawingCompute, extras?: DrawingExtras): Promise<DrawingExportResult> {
  if (!DRAWING_FORMATS.includes(format)) throw new Error(tr("Neznámý formát výkresu „{0}“ – pdf, dxf, dwg, svg, csv, png.", String(format)));
  if (!doc.features.length && !doc.components?.length) throw new Error(tr("Výkres: model je prázdný – nejdřív vymodelujte díl"));
  // textová cesta (výkres export, window.mcad.exportDrawing, CLI --formats): list s porušením pravidel textu agenta se
  // neexportuje (vlna 23, R4/R5/R7 – soubor s 10 větami nad razítkem ani „list poznámek“ nevznikne); export z GUI jde jinudy
  // i výchozí list dokumentu bez výkresu (D5: název dílu a materiál v razítku)
  (await import("./drawing-agent")).exportGuard(doc, doc.drawings?.length ? exportSheets(doc, opts.sheet) : []);
  const sheets = await drawingSheetsOut(doc, opts.sheet, compute, extras, { agent: true, ...(format === "csv" ? { csv: true } : {}) });
  const meta = sheets[0].meta;
  const sheet0 = doc.drawings?.[exportSheets(doc, opts.sheet)[0]];
  const base = drawingBase(meta.name || doc.name, doc, sheet0 ? drawingKey(sheet0) : "");
  // výstupní brána (R19–R21): otevřené body → razítko „PRACOVNÍ“ → zápis → zpětné čtení a porovnání s listem (rozdíl = ✗)
  const { gateOutput } = await import("./drawing-outgate");
  const origin = (await import("./engine/provenance-replay")).exportOriginFor(doc);
  const fo = { base, title: meta.name, dwgVersion: opts.dwgVersion, bom: meta.bom, width: opts.width, modelRev: meta.modelRev, rev: meta.revision || undefined };
  const { file: f, gate } = await gateOutput(sheets, format, (ss) => drawingFileSheets(ss as SheetOut[], format, fo), { agent: true, extra: [...generalTolWarnings(doc, sheets), ...(await docOpenPoints(doc, { compute, ...(extras ? { extras } : {}) })), ...(opts.open ?? [])], ...(meta.bom ? { bomRows: meta.bom.length } : {}), ...(origin ? { origin } : {}) });
  const multi = sheets.length > 1;
  const lost = sheets.reduce((n, x) => n + x.lost, 0);
  const warnings = [...sheets.flatMap((x) => x.warnings.map((w) => (multi ? `${x.name}: ${w}` : w))), ...(lost ? [tr("Kóty a poznámky bez geometrie: {0}", lost)] : []), ...generalTolWarnings(doc, sheets)];
  const px = f as { width?: number; height?: number };
  const one = !multi && px.width ? { width: px.width, height: px.height } : {};
  return { name: f.name, mime: f.mime, bytes: f.data.length, base64: toBase64(f.data), ...one, ...(warnings.length ? { warnings } : {}), ...(multi && format !== "csv" ? { sheets: sheets.length } : {}), ...("files" in f && f.files ? { files: f.files } : {}), check: gate.check, state: gate.state };
}
