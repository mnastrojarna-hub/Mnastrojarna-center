/** Vlna 26 (N22-08 zbytek): přeplněný list sestavy – odkaz pozice nevede přes jiný díl, dokud je jinde volné místo */
import { describe, expect, it } from "vitest";
import { layoutBalloons, type BView } from "../drawing-balloons";
import { testKit } from "../w26vykres/testkit";
import type { Vec2, Vec3 } from "../types";

const box = (x0: number, z0: number, x1: number, z1: number) => [[[x0, 0, z0], [x1, 10, z1]]] as [Vec3, Vec3][];

describe("rozmístění pozic", () => {
  /** tři díly nad sebou v pohledu 60 × 60; prostřední je vidět jen uprostřed, nad i pod ním leží jiné */
  const own = (q: Vec2) => (q[0] < 100 || q[0] > 160 || q[1] < 100 || q[1] > 160 ? -1 : q[1] < 118 ? 0 : q[1] > 142 ? 1 : 2);
  const view: BView = {
    key: "front", rect: { x: 100, y: 100, w: 60, h: 60 }, project: (p) => [p[0], p[2]],
    seen: { at: own, spots: (i: number) => [{ p: [130, [109, 151, 130][i]] as Vec2, d: 9 }], area: () => 100 },
  };
  const items = [{ pos: 1, boxes: box(100, 100, 160, 118) }, { pos: 2, boxes: box(100, 142, 160, 160) }, { pos: 3, boxes: box(100, 118, 160, 142) }];
  // boky pohledu zabírají kóty: v první řadě je místo jen nad a pod pohledem, na bocích až ve druhé
  const obstacles = [{ x: 85, y: 95, w: 14, h: 70 }, { x: 161, y: 95, w: 14, h: 70 }];
  const run = () => layoutBalloons({ items, views: [view], obstacles, bounds: { x: 0, y: 0, w: 260, h: 260 }, R: 4 });
  it("vnější řada bez cizího dílu má přednost před blízkým místem přes cizí díl", () => {
    // dřív krok „zkrátit dlouhý odkaz“ přesunul pozici 3 nad pohled a odkaz vedl přes díl 1
    expect(run()).toMatchObject({ through: [], crossings: 0, lost: 0 });
  });
});

describe("list sestavy se třemi podsestavami na malém formátu", async () => {
  const kit = await testKit();
  it("přes jiný díl vede jen odkaz válečku zavřeného mezi stojinami a víčkem – list to řekne a poradí", async () => {
    const L: string[] = [];
    for (const [i, s] of ["A", "B", "C"].entries()) {
      L.push(`nový díl "Základna ${s}"`, "kvádr 60 50 10", `nový díl "Stojina ${s}"`, "kvádr 10 50 30", `nový díl "Váleček ${s}"`, `válec ${10 + i * 2} 40`, `nový díl "Víčko ${s}"`, "kvádr 60 50 6");
      L.push(`nová sestava "Modul ${s}"`, `vložit "Základna ${s}" ukotvit`, `vložit "Stojina ${s}" v 0 0 10`, `vložit "Stojina ${s}" v 50 0 10`, `vložit "Váleček ${s}" v 30 25 0`, `vložit "Víčko ${s}" v 0 0 40`);
    }
    L.push('nová sestava "Stroj"', 'vložit "Modul A" ukotvit', 'vložit "Modul B" v 0 60 0', 'vložit "Modul C" v 70 0 0', "výkres A3", "výkres pozice ano", "výkres pozice stav", "výkres stav");
    const x = await kit(L);
    expect(x.txt).toMatch(/Pozice: \d+ .*nevešlo se 0 · křížení odkazů 0/);
    // váleček je v každém pohledu obklopený jinými díly: čistý odkaz geometricky neexistuje, ostatních 9 pozic čistý má
    expect(x.txt).toMatch(/ℹ pozice 3, 7, 11: odkaz vede přes jiný díl – na listu není volnější místo; pomůže větší formát, další pohled nebo řez/);
  }, 300_000);
});
