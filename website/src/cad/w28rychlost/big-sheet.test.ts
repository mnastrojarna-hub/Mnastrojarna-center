import { describe, expect, it } from "vitest";
import { toDxf, toSvg, type DrawingResult, type Poly } from "../drawing";
import { embedBlobs, putBlob } from "../blobs";
import { modelRev } from "../engine/result-key";
import { exportModelRev } from "../engine/export-job";
import { emptyDoc, type CadDoc } from "../types";
import { stepColorCount } from "../w27barvy/step-paint";
import { BIG_SHEET, LAZY_DXF, lazyFiles, withinPolys } from "./big-sheet";

const lines = (n: number): Poly[] => Array.from({ length: n }, (_, i) => ({ layer: i % 100 < 50 ? "visible" : "hidden", pts: [[i % 400, 1], [i % 400, 2.5]] }));

describe("velký list výkresu", () => {
  it("SVG: společné cesty nesou všechny čáry ve svém stylu, malý list zůstává po prvcích", () => {
    const few = toSvg(420, 297, lines(10), []);
    expect(few.match(/<polyline/g)).toHaveLength(10);
    const n = BIG_SHEET + 40;
    const big = toSvg(420, 297, lines(n), []);
    expect(big).not.toContain("<polyline");
    expect(big.match(/M\d/g)).toHaveLength(n);
    const dashed = [...big.matchAll(/<path [^>]*stroke-dasharray[^>]*>/g)].reduce((s, m) => s + m[0].match(/M\d/g)!.length, 0);
    expect(dashed).toBe(lines(n).filter((p) => p.layer === "hidden").length);
    expect(big.length).toBeLessThan(n * 40);
  });
  it("DXF velkého listu se spočítá až při čtení a je týž", async () => {
    const polys = lines(LAZY_DXF);
    const d = await lazyFiles({ sheet: { name: "A3", w: 420, h: 297 }, polys, texts: [], dxf: "", dimLook: null } as unknown as DrawingResult);
    expect(d.dxf).toBe(toDxf(297, polys, [], null));
    const small = { polys: [], dxf: "x" } as unknown as DrawingResult;
    expect(await lazyFiles(small)).toBe(small);
  });
  it("paměť listů: nejnovější vždy, další jen do meze čar", () => {
    expect(withinPolys([900, 50, 20], (x) => x, 4, 100)).toEqual([900]);
    expect(withinPolys([10, 50, 60, 5], (x) => x, 4, 100)).toEqual([10, 50]);
    expect(withinPolys([1, 1, 1], (x) => x, 2, 100)).toEqual([1, 1]);
  });
});

it("revize exportu bez vkládání dat importu = revize uloženého souboru", () => {
  const data = putBlob(new TextEncoder().encode("ISO-10303-21;".repeat(500)));
  const part = { ...emptyDoc("Import"), features: [{ id: "i1", type: "import", name: "Import", format: "step", fileName: "a.step", data }] } as unknown as CadDoc;
  const asm = { ...emptyDoc("S"), kind: "assembly", components: [{ id: "c1", name: "A", source: { kind: "part", doc: part }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] } as unknown as CadDoc;
  for (const d of [part, asm]) {
    expect((embedBlobs(d) as { blobs?: object }).blobs).toBeTruthy();
    expect(exportModelRev(d)).toBe(modelRev(embedBlobs(d) as unknown as CadDoc));
  }
});

it("barvy ve STEP se spočítají i přes hranici bloku", async () => {
  const c = (r: string) => `#1=COLOUR_RGB('',${r},0.,0.);\n`;
  const text = c("0.1") + " ".repeat(0x80000 - c("0.1").length - 10) + c("0.2") + " ".repeat(600_000) + c("0.1") + c("0.3");
  expect(await stepColorCount(new TextEncoder().encode(text))).toBe(3);
});
