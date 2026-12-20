/**
 * Kolo 18 (fronta): pdf.js pro hostitele bez prohlížeče (CLI `mncad`, MCP). Dřív `předloha "výkres.pdf"` a
 * `vymodelovat podle "výkres.pdf"` v CLI končily ✗ host.app-only + op.failed a agent PDF obcházel jiným nástrojem.
 *
 * Sestavení „legacy“ z pdfjs-dist (stejná verze jako /public/vendor) se do svazku CLI přibalí; pracovní vlákno pdf.js
 * běží v Node jako „fake worker“ ze stejného svazku (`globalThis.pdfjsWorker`), takže nepotřebuje soubor workeru vedle.
 */
import type { PdfJs } from "../pdfjs";

let cached: Promise<{ lib: PdfJs; docOptions: Record<string, unknown> }> | null = null;

export function nodePdfJs(): Promise<{ lib: PdfJs; docOptions: Record<string, unknown> }> {
  cached ??= (async () => {
    const g = globalThis as { pdfjsWorker?: unknown };
    // @ts-expect-error – pdfjs-dist nemá k workeru deklarace typů (modul se jen předá pdf.js jako falešný worker)
    if (!g.pdfjsWorker) g.pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    const lib = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as PdfJs;
    return { lib, docOptions: { verbosity: 0, disableFontFace: true, useSystemFonts: false, isEvalSupported: false } };
  })();
  cached.catch(() => (cached = null));
  return cached;
}
