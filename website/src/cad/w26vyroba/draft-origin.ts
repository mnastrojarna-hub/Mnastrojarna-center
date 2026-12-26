/**
 * Původ samostatného 2D výkresu (vlna 26, N19-20): soubor `2d tisk` / `2d export dxf` v zakázce nese stejný štítek původu jako
 * výkres z modelu a `mncad overit` ho porovná s přehraným deníkem. PDF se čte zpět proti rozvržením (w26pohyb/draft-outcheck.ts),
 * DXF se načte a porovná s novým exportem přehraného výkresu téže verze.
 */
import type { DraftCmdResult } from "../draft/session";
import type { OpCtx } from "../engine/ops/util";
import { tr } from "../i18n";
import { stampDxfOrigin, stampPdfOrigin, type Origin } from "../provenance";
import type { CadDoc } from "../types";
import type { PlotRequest } from "../draft/layout/cmd-plot";
import { lastPrint } from "../w26pohyb/draft-outcheck";

/** příkaz 2D výkresu, který zapíše soubor – v dávce řádků `2d …` je vždy sám, aby štítek počítal přesně řádky před ním */
export const DRAFT_OUT_RE = /^(?:-?(?:tisk|tisknout|plot|print|drucken)|export\S*|uložit-jako|saveas|dxfout)(?:\s|$)/i;

type FileData = { name: string; text?: string; base64?: string } | undefined;

/** štítek pro soubory právě provedeného příkazu; null = žádné PDF / DXF, nebo dokument bez zakázky */
export async function originForDraftFiles(ctx: OpCtx, results: readonly DraftCmdResult[]): Promise<Origin | null> {
  if (!results.some((x) => x.ok && /\.(pdf|dxf)$/i.test((x.data?.file as FileData)?.name ?? ""))) return null;
  const { ensureForOutput, exportOriginFor } = await import("../engine/provenance-replay");
  const { runOf } = await import("../engine/run-doc");
  await ensureForOutput(ctx);
  return exportOriginFor(runOf(ctx).doc);
}

/** zadání tisku do souboru (rozvržení, papír, měřítko …) – ověření pak vytiskne totéž; název souboru se nezapisuje */
const printTag = (req: PlotRequest | undefined): string => {
  if (!req) return "";
  const { name: _n, link: _l, dpi: _d, ...rest } = req;
  return `%MNCAD print: ${encodeURIComponent(JSON.stringify(rest))}\n`;
};
const latin = (d: Uint8Array) => new TextDecoder("latin1").decode(d);

function printReqOf(data: Uint8Array): PlotRequest | null {
  const m = /%MNCAD print: (\S+)/.exec(latin(data.subarray(Math.max(0, data.length - 6144))));
  try {
    const r = m ? (JSON.parse(decodeURIComponent(m[1])) as PlotRequest) : null;
    return r && typeof r === "object" && ["layout", "model", "all"].includes(r.target?.kind) ? { ...r, format: "pdf" } : null;
  } catch {
    return null;
  }
}

/** papír a rozbalená kresba stran PDF, které zapsal tisk 2D výkresu (draft/layout/pdf.ts); null = jiná stavba souboru */
async function pageStreams(data: Uint8Array): Promise<string[] | null> {
  const s = latin(data);
  const out: string[] = [];
  for (const m of s.matchAll(/\/Type \/Page \/Parent[^\n]*?\/MediaBox (\[[^\]]*\])[^\n]*?\/Contents (\d+) 0 R/g)) {
    const at = s.indexOf(`\n${m[2]} 0 obj\n`);
    const h = at < 0 ? null : /^\n\d+ 0 obj\n<< [^>]*?\/Length (\d+)( \/Filter \/FlateDecode)? >>\nstream\n/.exec(s.slice(at, at + 200));
    if (!h) return null;
    const raw = data.slice(at + h[0].length, at + h[0].length + Number(h[1]));
    const body = h[2] ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()) : raw;
    out.push(`${m[1]}\n${latin(body)}`);
  }
  return out.length ? out : null;
}

/** tentýž tisk z přehraného výkresu má na chlup stejnou kresbu každé strany */
async function samePrint(doc: CadDoc, data: Uint8Array, req: PlotRequest): Promise<boolean> {
  const [{ plotPages }, { loadPdfFont, pagesToPdf }] = await Promise.all([import("../draft/layout/cmd-plot"), import("../draft/layout/pdf")]);
  try {
    const font = /\/BaseFont \/Helvetica\b/.test(latin(data)) ? null : ((await loadPdfFont()) ?? null);
    const [a, b] = await Promise.all([pageStreams(data), pagesToPdf(plotPages(doc.draft!, req), { font }).then(pageStreams)]);
    return !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
  } catch {
    return false; // rozvržení už ve výkresu není nebo soubor nejde rozbalit – rozhodne zpětné čtení
  }
}

/** PDF a textové DXF se štítkem; binární DXF a ostatní formáty beze změny */
export function stampDraftOutput(name: string, data: Uint8Array, o: Origin): Uint8Array {
  if (/\.pdf$/i.test(name)) return stampPdfOrigin(data, o, printTag(lastPrint(name)?.req));
  if (/\.dxf$/i.test(name) && !new TextDecoder("latin1").decode(data.subarray(0, 18)).startsWith("AutoCAD Binary")) return new TextEncoder().encode(stampDxfOrigin(new TextDecoder().decode(data), o));
  return data;
}

/** v čem se soubor liší od 2D výkresu; null = odpovídá */
export async function draftOutputDiff(doc: CadDoc, name: string, format: string, data: Uint8Array): Promise<string | null> {
  if (!doc.draft) return tr("2D výkres je prázdný");
  if (format === "pdf") {
    const { verifyDraftPrint } = await import("../w26pohyb/draft-outcheck");
    const req = printReqOf(data);
    if (req && (await samePrint(doc, data, req))) return null;
    const r = await verifyDraftPrint(doc.draft, { name, data, ...(req ? { req } : {}) });
    if (!r.ok) return r.errors.slice(0, 3).join("; ") || r.line;
    return req ? tr("texty a papír sedí, kresba (čáry, kružnice nebo výplně) se liší") : null;
  }
  const [{ draftFromFile }, { draftExport }, { modelRev }] = await Promise.all([import("../draft/io/files"), import("../draft/io"), import("../engine/result-key")]);
  const read = (d: Uint8Array) => draftFromFile("vystup.dxf", d);
  try {
    const got = read(data);
    const f = await draftExport(doc.draft, "dxf", { version: got.version as never });
    const want = read(f.text !== undefined ? new TextEncoder().encode(f.text) : (f.data as Uint8Array));
    const rev = (model: typeof got.model) => modelRev({ ...doc, draft: model });
    return rev(got.model) === rev(want.model) ? null : tr("obsah DXF se liší od výkresu");
  } catch (e) {
    return tr("{0} nejde přečíst zpět: {1}", name, (e as Error).message);
  }
}
