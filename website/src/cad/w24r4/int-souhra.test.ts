/**
 * Vlna 24 kolo 4 – souhra stop při integraci.
 *
 * vp × v: výrobní DXF píše kóty jako DIMENSION s blokem *Dn (stopa v, TXT-08), zpětné čtení (stopa vp, OPP2-14) nečte
 * skryté hladiny. Kóta na skryté hladině nebo neviditelná (60 = 1) se v CADu nevykreslí vůbec – ani její blok; entity bloku
 * na hladině „0“ převezmou hladinu kóty.
 */
import { describe, expect, it } from "vitest";
import { inlineDimBlocks } from "../drawing-dxf-dims";
import { readDxfPage } from "../drawing-readback";

const dxf = (o: { dimLayer?: string; dimExtra?: string; tables?: string }) => {
  const line = (layer: string, y: number) => `0\nLINE\n8\n${layer}\n10\n0\n20\n${y}\n30\n0\n11\n50\n21\n${y}\n31\n0\n`;
  return (
    `0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n2\n${o.tables ?? ""}0\nENDTAB\n0\nENDSEC\n` +
    `0\nSECTION\n2\nBLOCKS\n0\nBLOCK\n8\n0\n2\n*D1\n70\n1\n10\n0\n20\n0\n30\n0\n3\n*D1\n${line("0", 10)}${line("KOTY", 20)}0\nENDBLK\n8\n0\n0\nENDSEC\n` +
    `0\nSECTION\n2\nENTITIES\n${line("OBRYS", 5)}0\nDIMENSION\n8\n${o.dimLayer ?? "KOTY"}\n${o.dimExtra ?? ""}2\n*D1\n70\n0\n1\n50\n0\nENDSEC\n0\nEOF\n`
  );
};
/** y čar listu (DXF y obrácené výškou listu 100: OBRYS 5 → 95, blok hladina 0 10 → 90, blok KOTY 20 → 80) */
const ys = (pg: { lines: [number, number][][] }) => pg.lines.map((l) => Math.round(l[0][1])).sort((a, b) => a - b);
const layerRow = (name: string, flags: number, color: number) => `0\nLAYER\n2\n${name}\n70\n${flags}\n62\n${color}\n`;

describe("souhra vp × v – DIMENSION ve zpětném čtení DXF", () => {
  it("viditelná kóta: entity bloku se čtou, hladina 0 převezme hladinu kóty", () => {
    const s = inlineDimBlocks(dxf({ dimLayer: "KOTY2" }));
    expect(s).not.toMatch(/\nDIMENSION\n/);
    expect(s).toMatch(/\nLINE\n8\nKOTY2\n10\n0\n20\n10\n/);
    const pg = readDxfPage(dxf({ dimLayer: "KOTY2" }), { w: 100, h: 100 });
    expect(ys(pg)).toEqual([80, 90, 95]);
  });

  it("kóta na zmrazené nebo vypnuté hladině ani neviditelná kóta se nečte (ani entity bloku na vlastní hladině)", () => {
    const frozen = readDxfPage(dxf({ dimLayer: "SKRYTA", tables: layerRow("SKRYTA", 1, 7) }), { w: 100, h: 100 });
    expect(ys(frozen)).toEqual([95]);
    const off = readDxfPage(dxf({ dimLayer: "SKRYTA", tables: layerRow("SKRYTA", 0, -7) }), { w: 100, h: 100 });
    expect(ys(off)).toEqual([95]);
    const inv = readDxfPage(dxf({ dimExtra: "60\n1\n" }), { w: 100, h: 100 });
    expect(ys(inv)).toEqual([95]);
    // skrytá jiná hladina kótu neskryje
    expect(ys(readDxfPage(dxf({ dimLayer: "KOTY2", tables: layerRow("SKRYTA", 1, 7) }), { w: 100, h: 100 }))).toEqual([80, 90, 95]);
  });
});
