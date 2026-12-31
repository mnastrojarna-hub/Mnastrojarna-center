// MO28-96: první list – dutý díl a sestava se schovaným dílem mají řez, plný díl ne; osy zakrytých děr se nekreslí
import { describe, expect, it } from "vitest";
import { sheetMeta, sheetOptions } from "../drawing-agent";
import { drawExtras } from "../engine/asm-status";
import { testKit } from "../w26vykres/testkit";
import { defaultDrawingOptions, enclosed, type DrawingOptions, type DrawingResult } from "../drawing";
import { firstSection, markFreshSheet, settleSection, takeFreshSheet } from "./first-section";

const RUN = await testKit();
const sheetOf = async (lines: string[], opts: Partial<DrawingOptions> = {}): Promise<DrawingResult> => {
  const x = await RUN([...lines, "výkres nový"]);
  expect(x.errors.map((e) => e.text)).toEqual([]);
  const s = { ...x.doc.drawings![0], options: { ...x.doc.drawings![0].options, ...opts } };
  const d = { ...x.doc, drawings: [s] };
  return (await RUN.kernel.drawing(d, sheetMeta(d, s, 0, await drawExtras(x.ws as never, RUN.kernel as never, d)), sheetOptions(s))) as DrawingResult;
};
const O = (p: Partial<DrawingOptions> = {}): DrawingOptions => ({ ...defaultDrawingOptions, ...p });

describe("řez na prvním listu (MO28-96)", () => {
  it("dutý rotační díl ano – v pohledu, kde osa leží v rovině listu; plný a hranolový ne", async () => {
    const sheet = (l: string[]) => sheetOf(['nový díl "D"', ...l]);
    const tube = await sheet(["skica XZ: čára 0 40 100 40 100 50 0 50 uzavřít", "rotovat osa X"]);
    expect(firstSection(tube, O(), false)).toEqual({ section: expect.objectContaining({ plane: "XZ", offset: 0 }), sectionIn: "front" });
    expect(firstSection(tube, O({ section: { plane: "XZ", offset: 5 } as never }), false)).toBeNull();
    const along = await sheet(["skica XZ: čára 40 0 40 100 50 100 50 0 uzavřít", "rotovat osa Z"]);
    expect(firstSection(along, O(), false)?.sectionIn).toBe("front");
    expect(firstSection(await sheet(["válec 40 100"]), O(), false)).toBeNull();
    expect(firstSection(await sheet(["kvádr 40 30 20"]), O(), false)).toBeNull();
  }, 240000);

  it("sestava: schovaný díl → řez nárysem, bez schovaného dílu nic; kříž zakryté díry se nekreslí", async () => {
    const asm = (cover: boolean) =>
      sheetOf([
        'nový díl "Disk"', "skica XZ: čára 0 0 0 60 20 60 20 0 uzavřít", "rotovat osa X", "válec 8 60 v -10 0 40 osa X odebrat",
        'nový díl "Víko"', "skica XZ: čára 20 0 20 80 60 80 60 70 30 70 30 0 uzavřít", "rotovat osa X",
        'nový díl "Čep"', "skica XZ: čára 31 0 31 10 50 10 50 0 uzavřít", "rotovat osa X",
        'nový díl "Hrnec"', "skica XZ: čára 60 0 60 80 70 80 70 0 uzavřít", "rotovat osa X",
        'nová sestava "S"', 'vložit "Disk" v 0 0 0', 'vložit "Čep" v 0 0 0', ...(cover ? ['vložit "Víko" v 0 0 0', 'vložit "Hrnec" v 0 0 0'] : []),
      ], { balloons: true, views: { ...defaultDrawingOptions.views, front: true, top: true, left: true, right: true, iso: false } });
    const crosses = (r: DrawingResult, key: string) => {
      const v = r.views.find((q) => q.key === key)!;
      const [x, y] = [v.px + (v.w * v.s) / 2, v.py + (v.h * v.s) / 2];
      // čárkované osy mimo střed pohledu, uvnitř pohledu
      return r.polys.filter((p) => p.layer === "center" && p.pts.length === 2 && p.pts.every((q) => q[0] > v.px - 5 && q[0] < v.px + v.w * v.s + 5 && q[1] > v.py - 5 && q[1] < v.py + v.h * v.s + 5) && !p.pts.some((q) => Math.abs(q[0] - x) < 0.5 || Math.abs(q[1] - y) < 0.5)).length;
    };
    const open = await asm(false);
    const shut = await asm(true);
    expect(shut.balloonInfo?.hidden?.length).toBe(1);
    expect(open.balloonInfo?.hidden ?? []).toEqual([]);
    const pick = firstSection(shut, O(), true);
    expect(pick?.sectionIn).toBe("front");
    expect(firstSection(open, O(), true)).toBeNull();
    // díra disku je zleva vidět, zprava ji kryje víko s hrncem
    const total = (r: DrawingResult) => ["left", "right"].map((k) => crosses(r, k));
    expect(Math.min(...total(shut))).toBe(0);
    expect(Math.max(...total(shut))).toBeGreaterThan(0);
  }, 240000);

  it("díl uvnitř jiného: všechny kusy v kvádru jednoho kusu, stejně velký a přečnívající ne", () => {
    const b = (x0: number, x1: number, r: number): [[number, number, number], [number, number, number]] => [[x0, -r, -r], [x1, r, r]];
    const it = (pos: number, ...boxes: ReturnType<typeof b>[]) => ({ pos, bbox: boxes[0], boxes });
    expect(enclosed([it(1, b(0, 100, 50)), it(2, b(10, 20, 40), b(30, 40, 40)), it(3, b(0, 100, 50)), it(4, b(90, 110, 10)), it(5, b(10, 20, 5), b(200, 210, 5))])).toEqual([2]);
  });

  it("oprava po výpočtu: rovina mimo → bez řezu, menší obrys → samostatný pohled", () => {
    const v = (w: number) => ({ views: [{ key: "front", w, h: 10 }] }) as unknown as DrawingResult;
    const o = O({ section: { plane: "XZ", offset: 0 } as never, sectionIn: "front" });
    expect(settleSection(v(100), v(100), o)).toBeNull();
    expect(settleSection(v(100), v(80), o)).toEqual({ section: o.section, sectionIn: undefined });
    expect(settleSection(v(100), { ...v(100), issues: [{ kind: "section-miss" }] } as never, o)).toEqual({ section: null, sectionIn: undefined });
    markFreshSheet("a");
    expect([takeFreshSheet("a"), takeFreshSheet("a"), takeFreshSheet("b")]).toEqual([true, false, false]);
  });
});
