/**
 * Vlna 24, kolo 7, stopa z7 – RES-INT3-B29 a RES-INT3-U32 (e2e cad-w24r2-s): „Zobrazit vše“ ve skicáři po KEY-039 (kóty
 * v obálce, kolo 4 a2) přiblížilo jedinou vodorovnou úsečku s kótou podle šířky – kóta nad úsečkou udělala z výšky 0
 * (dřív náhradních 50 mm) ~3 mm. Tečný oblouk do [-20; 20] pak ležel mimo plátno (B29) a podklad vložený do takového pohledu
 * byl tak malý, že druhý bod kalibrace [20; 30] nešel kliknout (U32 – pole vzdálenosti prázdné). Scénář přesně jako e2e:
 * úsečka z počátku délky 40 zadaná z klávesnice (kóta 14 px nad úsečkou při úvodním měřítku), klávesa F, plátno 1230 × 740 px.
 */
import { describe, expect, it } from "vitest";
import { dimFitPoints, sketchFitView } from "../sketch-fit";
import { fitView, pointVisible } from "../sketch-kbd";
import { newUnderlay, underlayCorners } from "../sketch-underlay";
import type { SketchDim, SketchEntity, Vec2 } from "../types";

const size = { w: 1230, h: 740 };
/** úvodní měřítko prázdné skici (sketcher.tsx fit bez bodů) – kóta kreslení je 14 px nad úsečkou */
const scale0 = Math.min(size.w, size.h) / 160;
const line: SketchEntity = { id: "e1", type: "line", a: [0, 0], b: [40, 0] };
const dim: SketchDim = { id: "d1", type: "length", refs: [{ e: "e1", k: "self" }], value: 40, driving: true, offset: [0, 14 / scale0] };
const geo: Vec2[] = [line.a, line.b];

describe("z7 – Zobrazit vše ve skicáři: kóta nad vodorovnou úsečkou pohled nepřiblíží (B29, U32)", () => {
  it("B29: po F je kolem úsečky místo na tečný oblouk do [-20; 20] (počátek, konec i popisek kóty na plátně)", () => {
    const v = sketchFitView(geo, dimFitPoints([line], [dim]), size)!;
    for (const p of [[-20, 20], [0, 0], [40, 0], dimFitPoints([line], [dim])[0]] as Vec2[]) expect(pointVisible(v, size, p), JSON.stringify({ p, v })).toBe(true);
    // stejný pohled jako před KEY-039 (výška 0 → 50 mm): kóta 3 mm nad úsečkou leží uvnitř náhradní výšky
    expect(v.scale).toBeCloseTo(Math.min(size.w / (40 * 1.5), size.h / (50 * 1.5)), 9);
    expect(v.cx).toBeCloseTo(20, 9);
    expect(v.cy).toBeCloseTo(0, 9);
  });
  it("U32: podklad vložený do pohledu po F je dost velký – oba body kalibrace ([20; 0] a [20; 30]) jsou na plátně", () => {
    const v = sketchFitView(geo, dimFitPoints([line], [dim]), size)!;
    // sketcher.tsx importUnderlay: obrázek 400 × 200 px vložený do viditelné části plátna, pak „zobrazit vše“ s podkladem
    const u = newUnderlay({ src: "data:image/png;base64,", w: 400, h: 200, center: [v.cx, v.cy], fit: [size.w / v.scale, size.h / v.scale] });
    const after = fitView([...geo, ...underlayCorners(u)], size)!;
    expect(pointVisible(after, size, [20, 0])).toBe(true);
    expect(pointVisible(after, size, [20, 30])).toBe(true);
  });
  it("KEY-039 platí dál: popisek kóty 20 mm nad obrysem 24 × 12 je na plátně", () => {
    const ents: SketchEntity[] = [
      { id: "e1", type: "line", a: [0, 0], b: [24, 0] },
      { id: "e2", type: "line", a: [24, 0], b: [24, 12] },
      { id: "e3", type: "line", a: [24, 12], b: [0, 12] },
      { id: "e4", type: "line", a: [0, 12], b: [0, 0] },
    ];
    const d: SketchDim = { id: "d1", type: "length", refs: [{ e: "e3", k: "self" }], value: 24, driving: true, offset: [0, 20] };
    const s = { w: 1400, h: 600 };
    const pts = ents.flatMap((e) => (e.type === "line" ? [e.a, e.b] : []));
    const v = sketchFitView(pts, dimFitPoints(ents, [d]), s)!;
    expect(pointVisible(v, s, dimFitPoints(ents, [d])[0], 24)).toBe(true);
    for (const p of pts) expect(pointVisible(v, s, p, 24)).toBe(true);
  });
  it("bez kót a u bodu: náhradní rozměr 50 mm jako dřív; nic k zobrazení = null", () => {
    expect(sketchFitView([[5, 5]], [], size)).toEqual({ cx: 5, cy: 5, scale: Math.min(size.w / 75, size.h / 75) });
    expect(sketchFitView([[0, 0], [0, 30]], [], size)!.scale).toBeCloseTo(Math.min(size.w / 75, size.h / 45), 9);
    expect(sketchFitView([], [], size)).toBeNull();
  });
});
