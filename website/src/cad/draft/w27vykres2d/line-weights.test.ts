/**
 * Stejná čára = stejná tloušťka v náhledu, v SVG i v uloženém PDF: přímo na hladině, z hladiny bloku, z hladiny 0 uvnitř bloku,
 * DleBloku i s vlastní tloušťkou; před převodem i po převodu do DWG a DXF. Čára na jiné hladině zůstane tenká všude stejně.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { applyDraftText } from "../agent";
import { emptyDraftDoc } from "../doc";
import { draftExport, draftImport } from "../io";
import { plotPages, type PlotRequest } from "../layout/cmd-plot";
import { pagesToPdf } from "../layout/pdf";
import { drawPage, pageToSvg } from "../layout/raster";
import type { DraftModel } from "../model";

/** střed díry → jaká má být: silné 0,5 mm různými cestami, poslední schválně tenká na hladině 0 */
const THICK: [number, number][] = [[15, 15], [15, 65], [105, 15], [105, 65], [45, 65], [75, 65], [45, 15]];
const THIN: [number, number] = [75, 15];
const R = 4.5;

let sample: DraftModel;
beforeAll(async () => {
  const r = await applyDraftText(
    emptyDraftDoc("deska"),
    [
      "hladina nová OBRYS barva 7 tloušťka 0.5",
      "hladina aktuální OBRYS",
      "obdélník 0,0 120,80",
      "kružnice 15,15 4.5", // přímo na hladině
      "kružnice 15,65 4.5",
      "blok DIRA 15,65 last", // v bloku s hladinou OBRYS
      "hladina aktuální 0",
      "vložit DIRA 105,15",
      "kružnice 200,200 4.5",
      "blok NULA 200,200 last", // na hladině 0 v bloku, blok vložený na OBRYS
      "hladina aktuální OBRYS",
      "vložit NULA 105,65",
      "vložit NULA 45,65",
      "hladina aktuální 0",
      "kružnice 75,65 4.5", // vlastní tloušťka
      "vlastnosti last tloušťka 0.5",
      "kružnice 300,300 4.5",
      "vlastnosti last tloušťka DleBloku",
      "blok PODLE 300,300 last", // DleBloku
      "vložit PODLE 45,15",
      "vlastnosti last tloušťka 0.5",
      "kružnice 75,15 4.5", // tenká
    ].join("; "),
  );
  expect(r.log.join("\n")).not.toContain("✗");
  sample = (r.newDoc ?? r.doc).draft!;
});

/** tloušťka každé díry podle papíru: [x, y, tloušťka] z úseku mezi změnami tloušťky */
const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
const REQ: PlotRequest = { format: "pdf", style: "mono", target: { kind: "model" }, explicitModel: true, size: "A3", landscape: true, ratio: 1 } as PlotRequest;

async function widths(m: DraftModel) {
  const page = plotPages(m, REQ)[0];
  // počátek výkresu na papíru podle levého dolního rohu obdélníku
  const pts = page.items.flatMap((i) => (i.k === "stroke" ? i.cmds.flatMap((c) => (c.k === "L" || c.k === "M" ? [c.p] : [])) : []));
  const x0 = Math.min(...pts.map((p) => p[0]));
  const y0 = Math.min(...pts.map((p) => p[1]));
  // PDF: posloupnost „w“ a „m“ – každá díra začíná v bodě [střed + R, střed]
  const pdf = new TextDecoder("latin1").decode(await pagesToPdf([page], { font: null, compress: false }));
  const inPdf: [number, number, number][] = [];
  let w = NaN;
  for (const l of pdf.split("\n")) {
    const a = /^([\d.]+) w$/.exec(l);
    if (a) w = Number(a[1]);
    const b = /^([\d.-]+) ([\d.-]+) m$/.exec(l);
    if (b) inPdf.push([Number(b[1]), Number(b[2]), w]);
  }
  const svg = [...pageToSvg(page).matchAll(/<path d="M\s*([\d.-]+)[ ,]([\d.-]+)[^"]*"[^>]*stroke-width="([\d.]+)"/g)].map((q): [number, number, number] => [Number(q[1]), page.h - Number(q[2]), Number(q[3])]);
  // náhled: stejné kreslení jako okno PDF (1,5 bodu na milimetr)
  const inView: [number, number, number][] = [];
  const g = new Proxy({ lineWidth: 0 } as Record<string, unknown>, {
    get: (t, k) => (k === "moveTo" ? (x: number, y: number) => void (t.at = [x / 1.5, page.h - y / 1.5]) : k === "stroke" ? () => void (t.at && inView.push([...(t.at as [number, number]), (t.lineWidth as number) / 1.5])) : (t[k as string] ?? (() => undefined))),
  });
  drawPage(g as unknown as CanvasRenderingContext2D, page, 1.5);
  const of = (list: [number, number, number][], [cx, cy]: [number, number], k: number) => {
    const hit = list.filter(([x, y]) => Math.abs(Math.hypot(x / k - x0 - cx, y / k - y0 - cy) - R) < 0.05);
    expect(hit.length, `díra ${cx},${cy}`).toBeGreaterThan(0);
    return hit[0][2];
  };
  return (c: [number, number]) => ({ pdf: of(inPdf, c, 1), svg: of(svg, c, 1), view: of(inView, c, 1) });
}

const check = async (m: DraftModel, what: string) => {
  const at = await widths(m);
  for (const c of THICK) {
    const w = at(c);
    expect(near(w.pdf, 0.5) && near(w.svg, 0.5) && near(w.view, 0.5), `${what}: díra ${c} má 0,5 mm (${JSON.stringify(w)})`).toBe(true);
  }
  const t = at(THIN);
  expect(near(t.pdf, 0.25) && near(t.svg, 0.25) && Math.abs(t.view - 1 / 3) < 0.01, `${what}: díra na hladině 0 je tenká (${JSON.stringify(t)})`).toBe(true);
};

describe("tloušťky čar: náhled = PDF = SVG", () => {
  it("nový výkres", () => check(sample, "nový"));
  it.each([["dwg", "R2000"], ["dwg", "R2018"], ["dxf", "R2000"], ["dxf", "R2018"]] as const)("po převodu %s %s", async (f, version) => {
    const out = await draftExport(sample, f, { version, name: "a" } as Parameters<typeof draftExport>[2]);
    await check((await draftImport(`a.${f}`, out.data as Uint8Array)).model, `${f} ${version}`);
  });
});
