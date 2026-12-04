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

describe("R4O1-10 / REG4-2-6 – prolis plechu: Ø, hloubka a poloha osy jsou položky R8; kuželová stěna není sražení", () => {
  const plate = (extra: string[]) => [
    'nový díl "Deska T10"',
    "skica XY: obdélník 120 80",
    "prvek sheet.base sketchId=$last t=1,5 r=1",
    "plech prolis 12 2 v 45 -15 v 45 15",
    "plech lem díry 8 3 v -45 -25 dolů",
    "výkres A3 na šířku pohledy přední,horní",
    ...extra,
  ];

  it("R4O1-10: bez kót prolisu ✗ dims-incomplete s položkami Ø, hloubka a poloha osy X / Y", async () => {
    const x = await runLines(plate(["kótovat nic", "výkres kontrola úplnosti"]));
    const sh = (await x.sheet())!;
    const ids = sh.dc.items.map((q) => q.id);
    expect(ids).toEqual(expect.arrayContaining(["brep:form:d:Prolis (důlek) 1", "brep:form:h:Prolis (důlek) 1", "brep:formaxis:0:45", "brep:formaxis:1:-15", "brep:formaxis:1:15"]));
    expect(sh.dc.items.find((q) => q.id.startsWith("brep:form:d:"))!.label).toMatch(/^2× Ø12 prolisu/);
    // kuželová stěna prolisu není sražení „4× 0,25×30°“
    expect(sh.dc.items.some((q) => q.entity?.t === "chamfer")).toBe(false);
    expect(sh.dc.items.filter((q) => /prolis/.test(q.label)).every((q) => q.status === "missing")).toBe(true);
    expect(x.txt).toMatch(/Ø12 prolisu/);
  }, T);

  it("R4O1-10: dokótovat doplní popis „2× Ø12“ v pohledu shora, hloubku a polohy os – list úplný", async () => {
    const x = await runLines(plate(["výkres dokótovat", "výkres kontrola úplnosti"]));
    const sh = (await x.sheet())!;
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    const co = sh.s.annotations.find((a) => a.type === "callout" && a.lines[0] === "2× Ø12");
    expect(co?.view).toBe("top");
    expect(x.txt).not.toMatch(/×30°/);
  }, T);

  it("REG4-2-6: tenký prolis vedle lemu díry – žádné sražení „0,01×30°“, Ø prolisu nesplní Ø lemu téže hodnoty", async () => {
    const x = await runLines([
      'nový díl "Deska T11"',
      "skica XY: obdélník 100 60",
      "prvek sheet.base sketchId=$last t=2 r=1,5",
      "plech prolis 10 1,5 v 20 0",
      "plech lem díry 6 2 v -30 -15 dolů",
      "výkres A3 na šířku pohledy přední,horní",
      "výkres dokótovat",
      "výkres stav",
    ]);
    expect(x.txt).not.toMatch(/×30°/);
    expect(x.txt).toMatch(/Překryvy na listu: 0/);
    const sh = (await x.sheet())!;
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    // Ø10 prolisu je splněn popisem na prolisu, ne kótou Ø10 lemu díry
    const q = sh.dc.items.find((i) => i.id.startsWith("brep:form:d:"))!;
    expect(q.status).toBe("ok");
    const used = sh.s.annotations.find((a) => a.type === "callout" && a.lines[0] === "Ø10");
    expect(used).toBeTruthy();
  }, T);
});
