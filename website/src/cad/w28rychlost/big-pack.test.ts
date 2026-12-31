import { describe, expect, it } from "vitest";
import type { DrawingResult, PlacedView, Poly, ViewEnt } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { viewHull } from "../w27vykres/spread";
import { packSheet, unpackSheet } from "./big-pack";
import { splitSheet } from "./seg-index";

/** list se 30 000 hranami ve dvou pohledech, kótami, texty, balónky a tabulkou */
function sheet(): DrawingResult {
  const polys: Poly[] = [];
  const view = (key: string, px: number): PlacedView => {
    const ents: ViewEnt[] = [];
    for (let i = 0; i < 15_000; i++) {
      const [x, y] = [(i % 150) + 0.123456789, Math.floor(i / 150)];
      if (i % 7 === 0) {
        const arc = { c: [x, y] as [number, number], r: 0.4, a0: 0.1, da: i % 14 ? 2 * Math.PI : 1.2 };
        ents.push({ t: "arc", ...arc, ...(i % 21 ? {} : { hidden: true }) });
        polys.push({ layer: "visible", pts: [[px + x + 0.4, 20 + y], [px + x, 20.4 + y], [px + x - 0.4, 20 + y]], arc: { ...arc, c: [px + x, 20 + y] } });
      } else {
        ents.push({ t: "line", a: [x, y], b: [x + 0.8, y + 0.5] });
        polys.push({ layer: i % 3 ? "visible" : "thin", ...(i % 3 ? {} : { width: 0.25, tan: [true, false] as [boolean, boolean] }), pts: [[px + x, 20 + y], [px + x + 0.8, 20.5 + y]] });
      }
      if (i % 5000 === 100) polys.push({ layer: "dim", u: `dim:${key}${i}`, pts: [[px + 5, 10], [px + 90, 60]] });
    }
    return { key, px, py: 20, s: 1, x0: 0, y0: 0, w: 151, h: 101, ents, cam: { d: [0, 0, 1], x: [1, 0, 0] } } as unknown as PlacedView;
  };
  const views = [view("front", 25), view("top", 160)];
  polys.push({ layer: "center", pts: [[30, 30], [30, 90]] }, { layer: "title", fill: true, pts: [[300, 250], [310, 250], [310, 260]] });
  return {
    sheet: { name: "A3", w: 420, h: 297 }, views, polys, scale: "1:1", scaleValue: 1, svg: "<svg/>", dxf: "", warnings: ["w"], dimLook: null,
    texts: [{ x: 60, y: 50, s: "Ø10", size: 3.5, u: "dim:front100" }, { x: 380, y: 200, s: "volný", size: 3.5 }, { x: 30, y: 60, s: "osa", size: 3.5 }],
    balloons: [{ pos: 1, x: 80, y: 60, a: [90, 70], r: 4 }, { pos: 2, x: 390, y: 150, a: [385, 160], r: 4 }],
    tables: [{ kind: "bom", x: 280, y: 100, w: 60, h: 40 }], frameRect: { x: 20, y: 10, w: 390, h: 277 }, dimView: { front100: "front" },
    marks: [{ id: "n1", type: "note", view: "front", name: "poznámka", body: [[100, 80, 112, 86]], lead: [] }],
  } as unknown as DrawingResult;
}

describe("velký list z vlákna jádra", () => {
  it("přenosná pole složí tentýž list, obrysy i překryvy vyjdou stejně", async () => {
    const d = sheet();
    const plain = structuredClone(d);
    const { result, transfer } = packSheet(d);
    expect(result.polys.length).toBeLessThan(20);
    const back = await unpackSheet(structuredClone(result, { transfer: transfer as ArrayBuffer[] }));
    expect("pack" in back).toBe(false);
    expect(back).toEqual(plain);
    expect(splitSheet(back.polys)?.rest).toHaveLength(result.polys.length);
    expect(splitSheet(plain.polys)).toBeNull();
    const pick = (h: [number, number][]) => h.map((q) => q.map((x) => +x.toFixed(9)).join()).sort();
    back.views.forEach((v, i) => expect(pick(viewHull(v))).toEqual(pick(viewHull(plain.views[i]))));
    const [a, b] = [sheetOverlaps(back), sheetOverlaps(plain)];
    expect(b.byKind).toMatchObject({ "balloon-geometry": 1, "text-geometry": expect.any(Number), "mark-view": expect.any(Number), "view-view": 1, "table-geometry": 1 });
    expect({ ...a, hits: a.hits.map((h) => h.kind + h.what) }).toEqual({ ...b, hits: b.hits.map((h) => h.kind + h.what) });
  });
  it("jiné hrany (přidané, vynechané) se počítají celé; list s kótami navíc hrany z paměti použije", async () => {
    const back = await unpackSheet(structuredClone(packSheet(sheet()).result));
    expect(splitSheet(back.polys.slice(1))).toBeNull();
    expect(splitSheet([...back.polys, { layer: "dim", u: "dim:x", pts: [[0, 0], [1, 1]] }])).not.toBeNull();
  });
});
