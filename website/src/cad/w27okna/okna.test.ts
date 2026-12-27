import { freeSpot, freeSpotEnd, type Box } from "./place";
import { tipSpot } from "./tip-place";
import { describe, expect, it } from "vitest";
import { SIDES, cellsOf, cross, dirKey, faceOn, labelTurns, neg, rolledUp, sideOf, sidesIn, type V3 } from "./cube";
import { choose, loadFilter, lock, onCommand, onDocKind, saveFilter, shownFilter, type FilterState } from "./filter-state";

describe("pohledová kostka (OK27-03)", () => {
  it("oblasti: 6 stran, 12 hran, 8 rohů", () => {
    const all = new Set(SIDES.flatMap((s) => cellsOf(s.n, s.u).map(dirKey)));
    const n = (k: number) => [...all].filter((x) => x.split(",").filter((v) => v !== "0").length === k).length;
    expect([n(1), n(2), n(3)]).toEqual([6, 12, 8]);
    expect(sideOf([0, 0, 1])).toBe("top");
    expect(sideOf([1, 0, 1])).toBeNull();
    expect(sidesIn([1, -1, 1])).toEqual(["front", "right", "top"]);
  });
  it("prostřední buňka každé strany je ta strana", () => {
    for (const s of SIDES) expect(sideOf(cellsOf(s.n, s.u)[4])).toBe(s.v);
  });
  it("shora jde jedním klikem vpravo, vlevo, dopředu i dozadu", () => {
    const f = faceOn([1, 0, 0], [0, 1, 0.0001], [0, -0.0001, 1])!;
    expect(f.side).toBe("top");
    expect([f.right, neg(f.right), f.up, neg(f.up)].map((d) => sideOf(d))).toEqual(["right", "left", "back", "front"]);
    expect(faceOn([0.7, 0.7, 0], [0, 0, 1], [0.7, -0.7, 0])).toBeNull();
  });
  it("čtyři pootočení vrátí obraz do výchozí polohy", () => {
    const d: V3 = [0, -1, 0];
    let up: V3 = [0, 0, 1];
    for (let i = 0; i < 4; i++) up = rolledUp(cross(up, d), true);
    expect(up.map((x) => x || 0)).toEqual([0, 0, 1]);
  });
  it("popisek nikdy není vzhůru nohama", () => {
    for (let a = 0; a < 360; a += 7) {
      const [x, y] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
      const tilt = (((a + labelTurns(x, y) * 90 + 180) % 360) + 360) % 360 - 180;
      expect(Math.abs(tilt)).toBeLessThanOrEqual(51.1);
    }
  });
});

describe("filtr výběru (OK27-06)", () => {
  const s0: FilterState = { own: "all", lent: null, locked: false };
  it("příkaz si filtr jen půjčí", () => {
    const m = choose(onCommand(s0, "measure"), "edge", "measure");
    expect(shownFilter(m)).toBe("edge");
    expect(shownFilter(onCommand(m, null))).toBe("all");
  });
  it("volba mimo příkaz platí i po měření", () => {
    const own = choose(s0, "face", null);
    expect(shownFilter(onCommand(choose(own, "edge", "measure"), null))).toBe("face");
  });
  it("jiný příkaz nezdědí filtr předchozího", () => expect(shownFilter(onCommand(choose(s0, "edge", "measure"), "ext1"))).toBe("all"));
  it("zámek drží i po příkazu a přežije znovuotevření", () => {
    const mem = new Map<string, string>();
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    const l = lock(choose(s0, "edge", "measure"), true);
    expect(shownFilter(onCommand(l, null))).toBe("edge");
    saveFilter(st, l);
    expect(loadFilter(st)).toBe("edge");
    saveFilter(st, lock(l, false));
    expect(loadFilter(st)).toBeNull();
  });
  it("jiný druh dokumentu: výchozí filtr, zamčený jen když tam dává smysl", () => {
    expect(shownFilter(onDocKind(choose(s0, "edge", null), true))).toBe("component");
    expect(shownFilter(onDocKind(lock(choose(s0, "edge", null), true), true))).toBe("edge");
    expect(shownFilter(onDocKind(lock(choose(s0, "feature", null), true), true))).toBe("component");
  });
});

describe("místo panelu", () => {
  const area = { w: 1000, h: 600 };
  const size = { w: 300, h: 200 };
  const over = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  it("první panel vlevo nahoře, další nikdy přes sebe ani přes kostku", () => {
    const taken: Box[] = [{ x: 840, y: 8, w: 156, h: 156 }];
    for (let i = 0; i < 5; i++) {
      const p = { ...freeSpot(area, size, taken), ...size };
      expect(taken.some((t) => over(p, t))).toBe(false);
      expect(p.x + p.w <= area.w && p.y + p.h <= area.h).toBe(true);
      taken.push(p);
    }
    expect(taken[1]).toMatchObject({ x: 12, y: 12 });
  });
  it("vysoký panel se radši zkrátí, než by zajel pod okno příkazu", () => {
    const okno = { x: 0, y: 0, w: 320, h: 700 };
    const p = freeSpot({ w: 1200, h: 700 }, { w: 320, h: 680 }, [okno, { x: 420, y: 8, w: 460, h: 40 }]);
    expect(p).toEqual({ x: 332, y: 60, h: 525 });
  });
  it("údaje o výběru vpravo dole", () => {
    expect(freeSpotEnd(area, size, [])).toEqual({ x: 688, y: 352 });
    const p = { ...freeSpotEnd(area, size, [{ x: 688, y: 352, ...size }]), ...size };
    expect(over(p, { x: 688, y: 352, ...size })).toBe(false);
  });
  it("není-li volno, zůstane hlavička v okně", () => {
    const p = freeSpot({ w: 320, h: 200 }, { w: 300, h: 400 }, [{ x: 0, y: 0, w: 320, h: 200 }]);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(120);
  });
});

describe("nápověda u kurzoru a naměřená hodnota", () => {
  const size = { w: 220, h: 20 }, area = { w: 1200, h: 700 };
  const over = (p: { x: number; y: number }, k: Box) => p.x < k.x + k.w && p.x + size.w > k.x && p.y < k.y + k.h && p.y + size.h > k.y;
  it("bez hodnot zůstává vpravo pod kurzorem", () => expect(tipSpot({ x: 100, y: 100 }, size, area, [])).toEqual({ x: 114, y: 116 }));
  it("hodnotu pod kurzorem i v rohu nezakryje a zůstane v okně", () => {
    for (const at of [{ x: 600, y: 300 }, { x: 1190, y: 690 }, { x: 5, y: 5 }]) {
      const k = { x: at.x - 60, y: at.y - 10, w: 160, h: 40 };
      const p = tipSpot(at, size, area, [k]);
      expect(over(p, k)).toBe(false);
      expect(p.x >= 0 && p.y >= 0 && p.x + size.w <= area.w && p.y + size.h <= area.h).toBe(true);
    }
  });
  it("zkrácený panel řekne svou výšku, aby nelezl přes panel pod sebou", () => {
    const p = freeSpot({ w: 640, h: 700 }, { w: 300, h: 500 }, [{ x: 12, y: 320, w: 300, h: 300 }, { x: 324, y: 12, w: 300, h: 660 }]);
    expect(p.y + (p.h ?? 500)).toBeLessThanOrEqual(320);
  });
});
