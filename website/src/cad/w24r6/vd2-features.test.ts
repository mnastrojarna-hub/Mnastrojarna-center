/**
 * Vlna 24, kolo 6, stopa vd2 – dokótovat a R8 / R16: rozpoznání prvků (úkos, složený úhel, pružina, plech, pole děr, sražení,
 * pero, zápich, skryté hrany). Každý test nese id řádku seznamu; geometrie je vlastní (neutrální názvy), jádro skutečné.
 */
import { describe, expect, it } from "vitest";
import { patternArcs, viewArcs } from "../drawing-centers";
import { runLines } from "./vd2-harness";
import type { ViewEnt } from "../drawing";

const T = 180_000;

describe("REG4-2-7 – kruhové pole děr se zahloubením není „opakovaný profil (ozubení)“", () => {
  it("půlky kružnice se středy posunutými o setiny mm se sjednotí; 4 díry × 2 oblouky nejsou vzor", () => {
    // dvě půlky kružnice R9 rozdělené švem – středy se v průmětu natočené kopie liší o 0,015 mm
    const halves = (cx: number, cy: number): ViewEnt[] => [
      { t: "arc", c: [cx + 0.0065, cy - 0.0035], r: 9, a0: 0, da: Math.PI * 0.999 } as ViewEnt,
      { t: "arc", c: [cx - 0.0065, cy + 0.0035], r: 9, a0: Math.PI, da: Math.PI * 0.999 } as ViewEnt,
    ];
    const ents = [halves(30, 52), halves(-30, 52), halves(30, -52), halves(-30, -52)].flat();
    // sjednocené půlky = celé kružnice (díry) → mezi oblouky ke kontrole nejsou
    expect(viewArcs(ents)).toHaveLength(0);
    // ani 8 samostatných oblouků (2 na střed) není opakovaný profil – vzor chce aspoň 8 různých středů
    const arcs = ents.map((e) => ({ c: (e as { c: [number, number] }).c, r: 9 }));
    expect(patternArcs(arcs).size).toBe(0);
  });

  it("příruba s kruhovým polem děr se zahloubením: R16 nehlásí opakovaný profil", async () => {
    const x = await runLines([
      'nový díl "Příruba T7"',
      "válec 160 20",
      "díra 50 skrz v 0 0 20",
      "díra 11 skrz v 60 0 20 zahloubení 18 11",
      "pole kruhové 6",
      "srazit 1 hrany kruhové poloměr 80",
      "výkres A3 na šířku pohledy přední,horní",
      "výkres dokótovat",
      "výkres stav",
    ]);
    const sh = (await x.sheet())!;
    expect(sh.cc.pattern ?? 0).toBe(0);
    expect(x.txt).not.toMatch(/opakovaný profil/);
  }, T);
});

describe("REG4-2-8 – dokótovat kótuje sražení v pohledech horní + pravý", () => {
  it("sražení horních hran: pravý pohled ukazuje sražení hran ∥ X jako úsečku – dokótovat ho okótuje, R8 úplná", async () => {
    const x = await runLines([
      'nový díl "Blok T8"',
      "kvádr 60 40 30",
      "srazit 2 hrany horní",
      "výkres A4 na výšku pohledy horní,pravý",
      "kótovat nic",
      "výkres dokótovat",
      "výkres stav",
    ]);
    expect(x.txt).not.toMatch(/sražení není v žádném pohledu vidět/);
    const sh = (await x.sheet())!;
    const ch = sh.s.annotations.filter((a) => a.type === "callout" && a.lines.some((l) => /2×45°/.test(l)));
    expect(ch.length).toBe(1);
    // pravý pohled = podél X: hrany sražení ∥ X jsou tam úsečkou
    expect(ch[0].view).toBe(sh.res.views.find((v) => Math.abs(v.cam?.d[0] ?? 0) > 0.999)?.key);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
  }, T);
});
