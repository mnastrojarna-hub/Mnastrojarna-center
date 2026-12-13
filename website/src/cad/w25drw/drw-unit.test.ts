/** Vlna 25 kolo 11 (stopa drw): jednotkové testy pomocníků – tabulka r23, přenos „?“, písmeno řezu, koridory celkových kót */
import { describe, expect, it } from "vitest";
import type { DrawingAnnotation, Vec2 } from "../types";
import { calloutMarked, carryQ, qKindOf } from "./carry-q";
import { cutLetterAt } from "./cut-letter";
import { DIM_ROOM, fitLegend, legendWidths } from "./legend-fit";
import { onEdgeCorridor } from "./overall-corridor";

const call = (l0: string): DrawingAnnotation => ({ id: "a1", view: "front", type: "callout", tip: [0, 0], at: [10, 10], lines: [l0] });
const l0 = (a: DrawingAnnotation) => (a.type === "callout" ? a.lines[0] : "");

describe("w25 drw – přenos značky „?“ popisu (carry-q)", () => {
  it("druh značky z textu", () => {
    expect(qKindOf("↧5")).toBeNull();
    expect(qKindOf("↧5?")).toBe("all");
    expect(qKindOf("16× Ø8? skrz")).toBe("all");
    expect(qKindOf("16× Ø8 skrz (poloha?)")).toBe("pos");
    expect(qKindOf("Ø6 ±?")).toBe("tol");
  });
  it("přegenerovaný popis dostane značku původního (celá, poloha), bez značky beze změny", () => {
    expect(l0(carryQ(call("↧5?"), call("↧5")))).toBe("↧5?");
    expect(l0(carryQ(call("12× Ø7? skrz"), call("12× Ø6 skrz")))).toMatch(/^12× Ø6\? skrz$/);
    expect(l0(carryQ(call("12× Ø7 skrz (poloha?)"), call("12× Ø7 skrz")))).toMatch(/\(poloha\?\)/);
    expect(l0(carryQ(call("↧5"), call("↧6")))).toBe("↧6");
    // už označený zůstane (žádné zdvojení)
    expect(l0(carryQ(call("↧5?"), call("↧5?")))).toBe("↧5?");
    expect(calloutMarked(call("↧5?"))).toBe(true);
    expect(calloutMarked(call("↧5"))).toBe(false);
  });
});

describe("w25 drw – poloha tabulky r23 (legend-fit)", () => {
  const frame = { x: 10, y: 10, w: 277, h: 190 };
  const title = { x: 107, y: 10, w: 180, h: 48 };
  it("šířky od plné po nejužší", () => {
    expect(legendWidths(180)).toEqual([180, 150, 120, 100, 80, 60]);
    expect(legendWidths(100)).toEqual([100, 80, 60]);
  });
  it("plná šířka se nevejde → užší tabulka ve volném místě s odstupem od pohledů, nikdy přes razítko", () => {
    const views = [{ x: 100, y: 60, w: 110, h: 135 }];
    const heightOf = (w: number) => (w >= 120 ? 12 : 18);
    const cands = (w: number, h: number) => [{ x: title.x + title.w - w, y: title.y + title.h + 2, w, h }];
    const { rect, free } = fitLegend({ title, frame, busy: views, full: 180 }, heightOf, cands);
    expect(free).toBe(true);
    expect(rect.w).toBeLessThan(180);
    const hit = (a: typeof rect, b: typeof rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    expect(hit(rect, title)).toBe(false);
    expect(hit(rect, { x: views[0].x - DIM_ROOM, y: views[0].y - DIM_ROOM, w: views[0].w + 2 * DIM_ROOM, h: views[0].h + 2 * DIM_ROOM })).toBe(false);
  });
  it("žádné místo → první poloha a free=false (list ohlásí ⚠, žádné tiché přetečení)", () => {
    const busy = [{ x: 0, y: 0, w: 400, h: 400 }];
    const cands = (w: number, h: number) => [{ x: 20, y: 70, w, h }];
    const r = fitLegend({ title, frame, busy, full: 180 }, () => 12, cands);
    expect(r.free).toBe(false);
    expect(r.rect).toEqual({ x: 20, y: 70, w: 180, h: 12 });
  });
});

describe("w25 drw – písmeno řezu mimo pás vynášecích čar (cut-letter)", () => {
  const id = (q: Vec2): Vec2 => q;
  it("hrana ve směru šipky v pásu dosavadní polohy → písmeno se posune; bez hran zůstane", () => {
    // čára řezu vodorovná (u = +x), šipka dolů (a = 0,−1 v souřadnicích listu y dolů → a = [0, 1])
    const e: Vec2 = [50, 100];
    const a: Vec2 = [0, 1];
    const u: Vec2 = [1, 0];
    const legacy: Vec2 = [52.5, 112.5];
    expect(cutLetterAt(e, a, u, legacy, [], id)).toEqual(legacy);
    const edge = { t: "line" as const, a: [0, 110] as Vec2, b: [40, 110] as Vec2 };
    const p = cutLetterAt(e, a, u, legacy, [edge], id);
    expect(p).not.toEqual(legacy);
    // nový pás písmena (−0,72…+0,2 × 5 mm kolem účaří) neobsahuje souřadnici 110
    expect(p[1] - 3.6 > 110 || p[1] + 1 < 110).toBe(true);
  });
});

describe("w25 drw – koridory celkových kót (overall-corridor)", () => {
  const view = { x0: 100, y0: 50, x1: 200, y1: 110 };
  it("text na prodloužení hrany pohledu vně pohledu = v koridoru; jinde ne", () => {
    expect(onEdgeCorridor([{ x0: 70, y0: 108, x1: 95, y1: 113 }], view)).toBe(true);
    expect(onEdgeCorridor([{ x0: 70, y0: 90, x1: 95, y1: 95 }], view)).toBe(false);
    // dál než REACH od pohledu – nevadí
    expect(onEdgeCorridor([{ x0: 20, y0: 108, x1: 40, y1: 113 }], view)).toBe(false);
    // svislá hrana: text pod pohledem přes x = 100
    expect(onEdgeCorridor([{ x0: 95, y0: 120, x1: 105, y1: 124 }], view)).toBe(true);
  });
});
