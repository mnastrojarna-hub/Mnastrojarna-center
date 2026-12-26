/**
 * Je ověřovaný výstup POSLEDNÍ revizí zakázky? (vlna 25 kolo 4, A13 bod 3 – ver3 1d: `mncad overit` starého mezikroku
 * `Deska.step` z 1. běhu proti finálnímu `.mncad` vrátil `verdict=native` bez upozornění.)
 *
 * Štítek výstupu nese počet řádků deníku v okamžiku exportu (`n=`). Je-li menší než deník, přehraje se deník CELÝ a výstup
 * se porovná s posledním stavem: STEP geometrií (objem, povrch, obálka – jako doklad původu), PDF / DXF (u 2D i DWG / SVG) zpětným čtením, PNG revizí ve štítku.
 * Shoda = výstup odpovídá i poslední revizi (pozdější řádky geometrii ani list nezměnily, např. `předat`); jinak ⚠
 * `origin.not-latest` „není poslední revize (rN/rM)“ – N = řádků deníku při exportu, M = řádků deníku celkem.
 */
import type { EngineHost } from "./host";
import type { ReplayRun } from "../provenance";

export type LatestInfo = { ok: boolean; at: number; of: number; rev: string | null };

export async function latestOf(host: EngineHost, a: { runs: readonly ReplayRun[]; lines: number; at: number | null; /** revize ve štítku výstupu */ stampRev?: string | null; format: string; name: string; kind: import("../types").CadDoc["kind"]; outGeo: import("../provenance").GeoPrint | null; data: Uint8Array }): Promise<LatestInfo | null> {
  if (a.at === null || a.at >= a.lines) return a.at === null ? null : { ok: true, at: a.at, of: a.lines, rev: null };
  const [{ replayRuns, geoOf }, { geoDiff }, { modelRev }] = await Promise.all([import("./provenance-replay"), import("../provenance"), import("./result-key")]);
  const rp = await replayRuns(host, a.runs, a.name, a.kind);
  const doc = rp.doc ?? (rp.ws.tabs().length ? rp.ws.present() : null);
  if (!doc) return { ok: false, at: a.at, of: a.lines, rev: null };
  const rev = (doc.kind ?? "part") === "part" ? modelRev(doc) : null;
  let ok = false;
  const drawn = a.format === "pdf" || a.format === "dxf";
  // obrázek a soubory, které se s výkresem obsahem neporovnávají: rozhoduje revize dokumentu ve štítku
  if (a.format === "png" || (doc.kind !== "draft" && (a.format === "svg" || a.format === "dwg"))) ok = !!a.stampRev && a.stampRev === modelRev(doc);
  else if (drawn || a.format === "svg" || a.format === "dwg") {
    if (doc.kind === "draft") ok = !(await (await import("../w26vyroba/draft-origin")).draftOutputDiff(doc, `vystup.${a.format}`, a.format, a.data));
    else if (doc.drawings?.length) {
      const { drawingGateSheets } = await import("./files");
      const { verifyFile } = await import("../drawing-outgate");
      const g = await drawingGateSheets({ kernel: host.kernel, ws: rp.ws, ...(host.fonts ? { fonts: host.fonts } : {}) }, doc, "doc");
      const fonts = host.fonts ? await host.fonts() : undefined;
      const v = await verifyFile(g.sheets, a.format, a.data, { extra: g.extra, ...(fonts ? { fonts } : {}) });
      ok = v.check.state !== "mismatch";
    }
  } else if (a.outGeo) {
    const g = await geoOf(host.kernel, doc);
    ok = !!g && !geoDiff(a.outGeo, g).filter((x) => !/^(ploch|hran|faces|edges|Flächen|Kanten)/.test(x)).length;
  }
  return { ok, at: a.at, of: a.lines, rev };
}
