/**
 * Vlna 24, kolo 3, stopa k – čisté funkce bez jádra: druhy oblouků a značky středu (R16), kontrola a brána, příkaz agenta,
 * druhy a tloušťky čar ve všech výstupech (R17: SVG, PDF, DXF, DWG) a přesné oblouky (A3 / E5).
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DwgReader } from "@node-projects/acad-ts";
import { describe, expect, it } from "vitest";
import { parseDrawing } from "./agent-drawing";
import { toDxf, toSvg, type DrawingResult, type PlacedView, type Poly, type ViewEnt } from "./drawing";
import { arcStep } from "./drawing-arcs";
import { centerCheck, centerGate, centerIssues, centerLine, centerMarkLines, markedArcs, patternArcs, symmetricAbout, viewArcs } from "./drawing-centers";
import { makeCenterMark } from "./drawing-centers-cmd";
import { drawingToDwg } from "./formats/dwg";
import { arcBeziers, drawingToPdf } from "./pdf";
import type { DrawingAnnotation } from "./types";

const L = (a: [number, number], b: [number, number]): ViewEnt => ({ t: "line", a, b });
const A = (c: [number, number], r: number, a0: number, da: number): ViewEnt => ({ t: "arc", c, r, a0, da });
const D = Math.PI / 180;

/** pohled y dolů: obrys se zaoblením R5 vpravo nahoře (tečné) a oříznutým obloukem R30 vlevo (konce v rozích) */
const ents: ViewEnt[] = [
  // dolní hrana a pravý bok se zaoblením R5 v rohu (55; −25) … (60; −25)
  L([0, 0], [60, 0]),
  L([60, 0], [60, -25]),
  A([55, -25], 5, 0, -90 * D), // od (60; −25) k (55; −30) – tečné k boku i horní hraně
  L([55, -30], [20, -30]),
  // oříznutý oblouk (střed −10; −28,333) od (20; −30) do (0; 0): oba konce v rozích, netečné
  A([-10, -85 / 3], Math.hypot(10, 85 / 3), Math.atan2(-5 / 3, 30), Math.atan2(85 / 3, 10) - Math.atan2(-5 / 3, 30)),
];

describe("R16 – druhy oblouků a značky středu (drawing-centers.ts)", () => {
  it("zaoblení mezi tečnými hranami nepotřebuje značku; oříznutý oblouk ano (bez tečnosti)", () => {
    const k = viewArcs(ents);
    const fillet = k.find((a) => Math.abs(a.r - 5) < 1e-9)!;
    expect(fillet.kind).toBe("fillet");
    expect(fillet.tan).toEqual([true, true]);
    const trim = k.find((a) => a.r > 10)!;
    expect(trim.kind).toBe("trim");
    expect(trim.fixed).toEqual({ x: false, y: false });
    expect(markedArcs(ents).map((a) => a.kind)).toEqual(["trim"]);
  });

  it("koncový rádius drážky (180°, tečné rovnoběžky): značka; tečnost určí jen souřadnici napříč (y), podél (x) ne", () => {
    const slot: ViewEnt[] = [L([0, -5], [30, -5]), L([0, 5], [30, 5]), A([30, 0], 5, -90 * D, 180 * D)];
    const [a] = viewArcs(slot);
    expect(a.kind).toBe("end");
    expect(a.fixed).toEqual({ x: false, y: true });
  });

  it("drážka z rotace: oblouk končí kolmo na obrysu, svislé okraje drážky jsou tečné – konec je roh → oříznutý", () => {
    const groove: ViewEnt[] = [L([0, -20], [26, -20]), A([30, -20], 4, 0, 180 * D), L([34, -20], [60, -20]), L([26, -20], [26, 20]), L([34, -20], [34, 20])];
    const [a] = viewArcs(groove);
    expect(a.kind).toBe("trim");
  });

  it("kružnice přerušená jinou dírou (≥ 300°) se počítá jako kružnice – osy kreslí „Osy děr a válců“", () => {
    expect(viewArcs([A([0, 0], 5, 10 * D, 160 * D), A([0, 0], 5, 180 * D, 170 * D)])).toEqual([]);
    expect(viewArcs([A([0, 0], 5, 0, 2 * Math.PI)])).toEqual([]);
  });

  it("značka: kříž s rameny přes oblouk; střed mimo rám / velký poloměr → osa ve směru poloměru; souměrnost → přes celý pohled", () => {
    const cross = centerMarkLines([100, 100], 10, 0, 90 * D);
    expect(cross).toHaveLength(2);
    expect(cross[0]).toEqual([[97, 100], [112.5, 100]]); // vpravo přes oblouk, vlevo krátce
    expect(cross[1]).toEqual([[100, 97], [100, 112.5]]);
    const far = centerMarkLines([84, 300], 250, -100 * D, 20 * D, { x: 20, y: 10, w: 267, h: 190 });
    expect(far).toHaveLength(1);
    expect(far[0][0][0]).toBeCloseTo(84);
    expect(far[0][1][0]).toBeCloseTo(84);
    const sym = centerMarkLines([84, 300], 250, -100 * D, 20 * D, { x: 20, y: 10, w: 267, h: 190 }, { x: [40, 80] });
    expect(sym[0][1][1]).toBeCloseTo(82.5); // přes celý pohled (40…80) a o přesah dál
  });

  it("souměrnost pohledu podle přímky středem", () => {
    const plate: ViewEnt[] = [L([0, 0], [80, 0]), L([0, 0], [0, -30]), L([80, 0], [80, -30]), A([40, 216.78], 250, -100.89 * D, 21.78 * D)];
    expect(symmetricAbout(plate, 0, 40, 0.01)).toBe(true);
    expect(symmetricAbout(plate, 0, 30, 0.01)).toBe(false);
  });

  it("kontrola: bez os a bez kót chybí značka i poloha; ruční značka + kóta do středu = určeno; brána jen pro list agenta", () => {
    const view: PlacedView = { key: "top", px: 40, py: 40, s: 1, x0: -10, y0: -30, w: 70, h: 30, ents, cam: { d: [0, 0, -1], x: [1, 0, 0] } as PlacedView["cam"] };
    const none = centerCheck([view], [], { centerLines: false });
    expect(none.total).toBe(1);
    expect(none.items[0].missing).toEqual(["mark", "x", "y"]);
    // značka středu ručně (svázaná s obloukem) + kóty do středu ve dvou směrech
    const arc = ents[4] as Extract<ViewEnt, { t: "arc" }>;
    const anns: DrawingAnnotation[] = [
      { id: "m", view: "top", type: "centerline", a: [arc.c[0] - arc.r, arc.c[1]], b: [arc.c[0] + arc.r, arc.c[1]], mark: { c: arc.c, r: arc.r } },
      { id: "h", view: "top", type: "dim", kind: "horizontal", a: [0, 0], b: arc.c, offset: 8 },
    ];
    const half = centerCheck([view], anns, { centerLines: false });
    expect(half.items[0].missing).toEqual(["y"]);
    const full = centerCheck([view], [...anns, { id: "v", view: "top", type: "dim", kind: "vertical", a: [0, 0], b: arc.c, offset: 8 }], { centerLines: false });
    expect(full).toEqual({ total: 1, ok: 1, items: [] });
    // hlášení: list agenta ✗, člověk ⚠; brána exportu jen u agenta
    expect(centerIssues(half, { agent: true })[0]).toMatchObject({ level: "error", code: "drawing.arc-center" });
    expect(centerIssues(half, { agent: false })[0]).toMatchObject({ level: "warn", code: "drawing.arc-center" });
    expect(() => centerGate({ by: "agent" }, "List 1", half)).toThrow(/R16/);
    expect(() => centerGate({ by: "user" }, "List 1", half)).not.toThrow();
    expect(() => centerGate({ by: "agent" }, "List 1", full)).not.toThrow();
  });

  it("opakovaný profil (věnec ≥ 8 stejných oblouků kolem společného středu – zuby) se neoznačuje ani nekontroluje; kusy jedné kružnice ano", () => {
    // 24 oblouků R1,2 se středy na kružnici R22 (paty zubů) + oříznutý oblouk R30 mimo věnec
    const teeth = Array.from({ length: 24 }, (_, i) => A([22 * Math.cos((i * 15 * D)), 22 * Math.sin(i * 15 * D)], 1.2, i * 15 * D + 60 * D, 60 * D));
    const lone = A([100, 0], 30, 100 * D, 40 * D);
    const pat = patternArcs([...teeth, lone] as Extract<ViewEnt, { t: "arc" }>[]);
    expect(pat.size).toBe(24);
    expect(pat.has(lone as Extract<ViewEnt, { t: "arc" }>)).toBe(false);
    expect(markedArcs([...teeth, lone]).map((a) => a.r)).toEqual([30]);
    // osm kusů jedné kružnice (stejný střed) vzor není
    const pieces = Array.from({ length: 8 }, (_, i) => A([0, 0], 26, i * 45 * D, 20 * D)) as Extract<ViewEnt, { t: "arc" }>[];
    expect(patternArcs(pieces).size).toBe(0);
    // kontrola: věnec se vypíše jako nezkontrolovaný, ne jako „určeno“
    const v: PlacedView = { key: "top", px: 0, py: 0, s: 1, x0: -40, y0: -40, w: 160, h: 80, ents: [...teeth, lone] };
    const r = centerCheck([v], [], { centerLines: true });
    expect(r.pattern).toBe(24);
    expect(centerLine(r)).toContain("nezkontrolováno: opakovaný profil (ozubení, drážkování) – 24 oblouků");
  });

  it("oblouk proložený obrysem křivky platí jen s konci na hranách; u dílu s ozubením (teeth) se proložené oblouky neberou", () => {
    const F = (c: [number, number], r: number, a0: number, da: number): ViewEnt => ({ t: "arc", c, r, a0, da, fit: true });
    // profil drážky z rotace (proložený, konce na obrysu válce) a volný kus křivky bez navazujících hran (bok zubu)
    const groove = [L([0, -20], [26, -20]), F([30, -20], 4, 180 * D, -180 * D), L([34, -20], [60, -20])];
    const flank = F([80, 5], 9, 200 * D, 30 * D);
    expect(viewArcs([...groove, flank]).map((a) => a.r)).toEqual([4]);
    expect(viewArcs([...groove, flank], 0, true)).toEqual([]);
    const v: PlacedView = { key: "front", px: 0, py: 0, s: 1, x0: 0, y0: -30, w: 100, h: 40, ents: [...groove, flank], teeth: true };
    const r = centerCheck([v], [], { centerLines: true });
    expect(r.total).toBe(0);
    expect(r.pattern).toBe(1);
  });

  it("příkaz agenta `výkres značka středu …` a značka svázaná s obloukem pohledu (bez tichého přichycení)", () => {
    expect(parseDrawing(["značka", "středu", "pohled", "horní", "střed", "40", "-216,78", "r", "250"])).toEqual({ k: "cmark", view: "top", c: [40, -216.78], r: 250 });
    expect(parseDrawing(["mark", "center", "view", "front", "at", "1", "2"])).toEqual({ k: "cmark", view: "front", c: [1, 2] });
    const res = { views: [{ key: "top", px: 0, py: 0, s: 1, x0: -10, y0: -30, w: 70, h: 30, ents } as PlacedView] } as Pick<DrawingResult, "views">;
    const arc = ents[4] as Extract<ViewEnt, { t: "arc" }>;
    const m = makeCenterMark(res, {}, "top", [arc.c[0], -arc.c[1]]);
    expect(m.ann.mark).toEqual({ c: arc.c, r: arc.r });
    expect(() => makeCenterMark(res, {}, "top", [5, 5])).toThrow(/není oblouk se středem/);
  });
});

/** syntetický list: obrys s obloukem R250, skrytá hrana, osa, řezová čára se zesílenými konci, šrafa, kóta */
const sheet: Pick<DrawingResult, "polys" | "texts" | "sheet"> = {
  sheet: { name: "A4", w: 297, h: 210 },
  polys: [
    { layer: "visible", pts: [[50, 50], [150, 50]] },
    { layer: "visible", pts: [[150, 50], [50, 50]], arc: { c: [100, 50 + Math.sqrt(250 ** 2 - 50 ** 2)], r: 250, a0: Math.atan2(-Math.sqrt(250 ** 2 - 50 ** 2), 50), da: -2 * Math.asin(50 / 250) } },
    { layer: "hidden", pts: [[60, 60], [140, 60]] },
    { layer: "center", pts: [[100, 40], [100, 130]] },
    { layer: "cut", pts: [[40, 140], [160, 140]] },
    { layer: "cut", width: 0.5, pts: [[40, 140], [47, 140]] },
    { layer: "hatch", pts: [[70, 70], [80, 80]] },
    { layer: "dim", pts: [[50, 30], [150, 30]] },
  ],
  texts: [],
};
/** po vrstvách: druh čáry (vzorek čárkování) a tloušťka [mm] */
const ISO128: Record<string, { dash: string | null; w: number }> = {
  visible: { dash: null, w: 0.5 },
  hidden: { dash: "3 1.5", w: 0.25 },
  center: { dash: "12 3 1.5 3", w: 0.18 },
  cut: { dash: "12 3 1.5 3", w: 0.18 },
  hatch: { dash: null, w: 0.18 },
};

describe("R17 – druh a tloušťka čáry podle významu ve všech výstupech; A3 / E5 přesné oblouky", () => {
  it("SVG: obrys, skrytá, osa, řezová čára (tlusté konce), šrafa – každý svůj vzorek a tloušťka; oblouk příkazem A", () => {
    const svg = toSvg(297, 210, sheet.polys, []);
    const els = [...svg.matchAll(/<(polyline|path) fill="none" stroke="[^"]+" stroke-width="([\d.]+)"(?: stroke-dasharray="([^"]+)")?/g)].map((m) => ({ w: Number(m[2]), dash: m[3] ?? null }));
    expect(els).toHaveLength(sheet.polys.length);
    sheet.polys.forEach((p, i) => {
      if (p.layer === "dim") return;
      const want = p.width != null ? { dash: null, w: p.width } : ISO128[p.layer];
      expect(els[i], p.layer).toEqual(want);
    });
    // osa a skrytá hrana se nezamění: jiný vzorek i tloušťka
    expect(ISO128.center.dash).not.toBe(ISO128.hidden.dash);
    expect(svg).toMatch(/d="M 150 50 A 250 250 0 0 0 50 50"/);
  });

  it("DXF R12: hladiny s typy čar (skrytá HIDDEN, osa CENTER, řez REZY ≠ OSY), tlusté konce řezu POLYLINE se šířkou, oblouk ARC", () => {
    const dxf = toDxf(210, sheet.polys, []);
    const layerLt = Object.fromEntries([...dxf.matchAll(/\n0\nLAYER\n2\n(\w+)\n70\n0\n62\n(\d+)\n6\n(\w+)/g)].map((m) => [m[1], m[3]]));
    expect(layerLt).toMatchObject({ OBRYS: "CONTINUOUS", SKRYTE: "HIDDEN", OSY: "CENTER", REZY: "CENTER", SRAFY: "CONTINUOUS" });
    const ltPattern = (n: string) => new RegExp(`LTYPE\\n2\\n${n}\\n70\\n0\\n3\\n[^\\n]+\\n72\\n65\\n73\\n(\\d+)`).exec(dxf)?.[1];
    expect(ltPattern("HIDDEN")).toBe("2");
    expect(ltPattern("CENTER")).toBe("4");
    expect(dxf).toMatch(/\nLINE\n8\nSKRYTE\n/);
    expect(dxf).toMatch(/\nLINE\n8\nOSY\n/);
    expect(dxf).toMatch(/\nLINE\n8\nREZY\n/);
    expect(dxf).toMatch(/\nPOLYLINE\n8\nREZY\n6\nCONTINUOUS\n66\n1\n10\n0\n20\n0\n30\n0\n40\n0\.5\n41\n0\.5\n/);
    expect(dxf).toMatch(/\nARC\n8\nOBRYS\n10\n100\n20\n[-\d.]+\n30\n0\n40\n250\n50\n78\.463\d*\n51\n101\.53\d*\n/);
    expect(dxf).not.toMatch(/\nLINE\n8\nOSY\n10\n40\n/); // řezová čára není na hladině os
  });

  it("DWG: hladiny s tloušťkou a typem čáry, řez na REZY, tlustý konec souvislý 0,5 mm, oblouk ARC", async () => {
    const buf = await drawingToDwg(sheet, { version: "R2018" });
    const doc = DwgReader.readFromStream(buf);
    const lay = (n: string) => doc.layers!.tryGetValue(n)!;
    expect([lay("OBRYS").lineType.name.toUpperCase(), lay("OBRYS").lineWeight]).toEqual(["CONTINUOUS", 50]);
    expect([lay("SKRYTE").lineType.name, lay("SKRYTE").lineWeight]).toEqual(["HIDDEN", 25]);
    expect([lay("OSY").lineType.name, lay("OSY").lineWeight]).toEqual(["CENTER", 18]);
    expect([lay("REZY").lineType.name, lay("REZY").lineWeight]).toEqual(["CENTER", 18]);
    const es = [...doc.entities!] as unknown as { objectName: string; layer: { name: string }; lineWeight: number; lineType?: { name: string }; radius?: number }[];
    const cut = es.filter((e) => e.layer.name === "REZY");
    expect(cut).toHaveLength(2);
    const thick = cut.find((e) => e.lineWeight === 50)!;
    expect(thick.lineType?.name.toUpperCase()).toBe("CONTINUOUS");
    expect(es.filter((e) => e.objectName === "ARC").map((e) => Math.round(e.radius!))).toEqual([250]);
  });

  it("PDF: tloušťky a čárkování po vrstvách, oblouk R250 Bézierovou křivkou (≤ 45° na úsek) místo lomené čáry", async () => {
    const fonts = { regular: new Uint8Array(fs.readFileSync(path.resolve(__dirname, "../../public/fonts/Roboto-Regular.ttf"))).buffer };
    const blob = await drawingToPdf({ ...sheet, title: "t" }, fonts);
    const raw = Buffer.from(await blob.arrayBuffer());
    const s = raw.toString("latin1");
    let content = "";
    for (const m of s.matchAll(/\/FlateDecode[^>]*>>\s*stream\r?\n/g)) {
      const start = m.index! + m[0].length;
      const end = s.indexOf("endstream", start);
      try {
        content += zlib.inflateSync(raw.subarray(start, end)).toString("latin1") + "\n";
      } catch {
        /* písmo */
      }
    }
    const k = 72 / 25.4;
    // tloušťky [mm] a vzorky čárkování [mm] tak, jak je stránka nastavuje (operátory w a d)
    const widths = new Set([...content.matchAll(/([\d.]+) w\n/g)].map((m) => Math.round((Number(m[1]) / k) * 100) / 100));
    for (const mm of [0.5, 0.25, 0.18]) expect(widths.has(mm), `tloušťka ${mm}`).toBe(true);
    const dashes = [...content.matchAll(/\[([\d. ]*)\] [\d.]+ d\n/g)].map((m) => m[1].trim().split(/\s+/).filter(Boolean).map((x) => Math.round((Number(x) / k) * 100) / 100).join(" "));
    expect(dashes).toContain("3 1.5");
    expect(dashes).toContain("12 3 1.5 3");
    // oblouk 23° = jedna křivka c (dřív desítky úseček)
    const curves = [...content.matchAll(/((?:[-\d.]+ ){6}c\n)+S/g)];
    expect(curves.length).toBe(1);
    expect(curves[0][0].split("\n").filter((l) => l.endsWith(" c"))).toHaveLength(1);
    // odchylka Bézierovy křivky od kružnice pod 0,001 mm i u R250
    const a = sheet.polys[1].arc!;
    const bz = arcBeziers(a);
    const [x1, y1, x2, y2, x3, y3] = bz.curves[0];
    const B = (t: number) => {
      const u = 1 - t;
      return [u ** 3 * bz.start[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, u ** 3 * bz.start[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3];
    };
    for (let t = 0; t <= 1; t += 0.1) {
      const p = B(t);
      expect(Math.abs(Math.hypot(p[0] - a.c[0], p[1] - a.c[1]) - a.r)).toBeLessThan(1e-3);
    }
  });

  it("A3: kreslení oblouku nezávisí na kvalitě zobrazení – krok dělení (náhled) jen podle poloměru a tětivové odchylky ≤ 0,005 mm", () => {
    const r = 250;
    const t = arcStep(r);
    expect(r * (1 - Math.cos(t / 2))).toBeLessThanOrEqual(0.005 + 1e-12);
    // výstupy nesou oblouk analyticky (poly.arc), body jsou jen pro náhled
    const p: Poly = sheet.polys[1];
    expect(p.arc).toBeTruthy();
  });
});
