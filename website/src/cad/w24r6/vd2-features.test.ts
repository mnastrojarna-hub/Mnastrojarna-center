/**
 * Vlna 24, kolo 6, stopa vd2 – dokótovat a R8 / R16: rozpoznání prvků (úkos, složený úhel, pružina, plech, pole děr, sražení,
 * pero, zápich, skryté hrany). Každý test nese id řádku seznamu; geometrie je vlastní (neutrální názvy), jádro skutečné.
 */
import { describe, expect, it } from "vitest";
import { patternArcs, viewArcs } from "../drawing-centers";
import { angLabel, angNominal } from "../dim-angles";
import { kernelOnce, runLines } from "./vd2-harness";
import { AGENT_GUIDE } from "../agent-guide";
import type { Poly, ViewEnt } from "../drawing";
import { withAnnotations } from "../drawing";
import { sheetOverlaps } from "../drawing-overlaps";
import { dimTextCrossings } from "../drawing-overlaps-dim";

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

describe("REG4-2-2 / RPL-67_pruzina_vykres – pružina: konce drátu a očka určuje tabulka pružiny, ne kóty úhlu / středu", () => {
  it("REG4-2-2: šikmá rovina s šumem ve třetí složce normály má úhel i osu (ne „0° od osy “)", () => {
    const q = { kind: "plane" as const, p: [0, 0, 0] as [number, number, number], n: [0.6, 0.8, 5e-5] as [number, number, number] };
    const a = angNominal(q);
    expect(a.ref).toBeTruthy();
    expect(a.value).toBeGreaterThan(30);
    expect(angLabel(q, "F1")).not.toMatch(/od osy\s*$/);
  });

  it("REG4-2-2: tažná pružina s očky – dokótovat + tabulka pružiny, R8 úplná bez úhlů čelních ploch drátu, export projde", async () => {
    const x = await runLines([
      'nový díl "Pružina T12"',
      "pružina tažná d 2 De 16 n 10,5 F0 8 očka boční",
      "výkres A3 na šířku pohledy přední,levý měřítko 2:1",
      "výkres tabulka pružiny ano",
      "výkres dokótovat",
      "výkres export pdf",
    ]);
    expect(x.txt).not.toMatch(/úhel šikmé plochy/);
    expect(x.txt).not.toMatch(/drawing\.dims-incomplete/);
    expect(x.pdfs).toHaveLength(1);
    const sh = (await x.sheet())!;
    expect(sh.dc.unchecked.join(" ")).toMatch(/konce drátu pružiny/);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
  }, T);

  it("REG4-2-2: poloviční očko – oblouky oček R16 nekontroluje (tabulka pružiny), list bez ✗ arc-center", async () => {
    const x = await runLines([
      'nový díl "Pružina T13"',
      "pružina tažná d 2 De 16 n 10,5 F0 8 očka boční očko2 poloviční",
      "výkres A3 na šířku pohledy přední,levý měřítko 2:1",
      "výkres dokótovat",
      "výkres stav",
    ]);
    const sh = (await x.sheet())!;
    expect(sh.cc.items).toHaveLength(0);
    expect(sh.cc.spring ?? 0).toBeGreaterThan(0);
    expect(x.txt).not.toMatch(/drawing\.arc-center/);
    expect(x.txt).toMatch(/oblouky pružiny \(očka, háky\)/);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
  }, T);

  it("RPL-67_pruzina_vykres: tlačná pružina s broušenými konci – žádný požadavek úhlu stoupání drátu, R8 úplná", async () => {
    const x = await runLines([
      'nový díl "Pružina T14"',
      "pružina tlačná d 2,5 De 20 L0 45 n 7 konce broušené",
      "výkres A3 pohledy přední,horní pružiny plně",
      "výkres pružiny zjednodušeně",
      "výkres stav",
    ]);
    expect(x.txt).not.toMatch(/úhel šikmé plochy|poloha šikmé plochy/);
    const sh = (await x.sheet())!;
    expect(sh.dc.items.some((q) => q.ang)).toBe(false);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
  }, T);

  it("díl bez pružiny: malé šikmé plochy dál žádají úhel (výjimka jen pro drát pružiny)", async () => {
    const x = await runLines(['nový díl "Klín T15"', "skica XZ: čára 0 0 80 0 80 20 40 40 0 40 uzavřít", "vysunout 50", "výkres A3 na šířku pohledy přední,horní", "kótovat nic"]);
    const sh = (await x.sheet())!;
    expect(sh.dc.items.some((q) => q.ang?.kind === "plane")).toBe(true);
  }, T);
});

describe("R4O1-14 – zápich (rotovaný kruh) uvnitř válce: R8 položka radiální polohy středu, dokótovat ji doplní, R16 projde", () => {
  const DISC = ['nový díl "Kotouč T16"', "válec 60 40", "skica XZ: kružnice 6 v 28 20", "rotovat odebrat", "výkres A3 na šířku pohledy přední,horní"];
  it("bez kót: položka „poloha středu zápichu R3 – Ø56“ chybí", async () => {
    const x = await runLines([...DISC, "kótovat nic", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    const q = sh.dc.items.find((i) => /poloha středu zápichu/.test(i.label));
    expect(q?.label).toBe("poloha středu zápichu R3 – Ø56");
    expect(q?.status).toBe("missing");
  }, T);
  it("dokótovat doplní Ø56 přes středy oblouků – R8 úplná a R16 1/1, export projde", async () => {
    const x = await runLines([...DISC, "výkres dokótovat", "výkres stav", "výkres export pdf"]);
    const sh = (await x.sheet())!;
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    expect(sh.cc.items).toHaveLength(0);
    expect(x.txt).not.toMatch(/drawing\.arc-center/);
    expect(x.pdfs).toHaveLength(1);
  }, T);
  it("drážka se středem na povrchu válce (R = poloměr válce) položku nepřidá – střed určuje Ø válce", async () => {
    const x = await runLines(['nový díl "Kotouč T17"', "válec 60 40", "skica XZ: kružnice 6 v 30 20", "rotovat odebrat", "výkres A3 na šířku pohledy přední,horní", "kótovat nic"]);
    const sh = (await x.sheet())!;
    expect(sh.dc.items.some((i) => /poloha středu zápichu/.test(i.label))).toBe(false);
  }, T);
});

describe("R4O1-5 – úkos: úhel úkosu je položka R8 (dřív „nezkontrolováno“ a list bez úhlu HOTOVO)", () => {
  const BLOCK = ['nový díl "Blok T18"', "kvádr 100 60 10", "skica XY odsazení 10: obdélník 40 30 v 50 30", "vysunout 20 úkos 5", "výkres A3 na šířku pohledy přední,horní,levý"];
  it("bez kóty úhlu: položka „úhel úkosu 5°“ chybí → ✗ dims-incomplete", async () => {
    const x = await runLines([...BLOCK, "kótovat nic", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    const q = sh.dc.items.find((i) => i.id.startsWith("brep:draft:"));
    expect(q?.label).toMatch(/^úhel úkosu 5° \(Vysunutí 1 · F\d+, F\d+, F\d+, F\d+\)$/);
    expect(q?.status).toBe("missing");
    expect(sh.dc.unchecked.join(" ")).not.toMatch(/šikmé rovinné plochy/);
    expect(x.txt).toMatch(/úhel úkosu 5°/);
  }, T);
  it("dokótovat doplní úhlovou kótu na ploše úkosu – R8 úplná", async () => {
    const x = await runLines([...BLOCK, "výkres dokótovat", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    expect(sh.dc.items.find((i) => i.id.startsWith("brep:draft:"))?.status).toBe("ok");
    expect(sh.s.annotations.some((a) => a.type === "dim" && a.kind === "angle")).toBe(true);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
  }, T);
});

describe("R4O1-6 – díra se složeným úhlem: směr osy určí poloha výstupu osy (položky R8)", () => {
  const BLOCK = ['nový díl "Blok T19"', "kvádr 100 60 40", "díra 8 skrz v 50 30 směr 0,3 0,4 -0,866", "výkres A3 na šířku pohledy přední,horní,levý"];
  it("bez kót: poloha výstupu X / Y chybí (dřív jen „nezkontrolováno: složený úhel“)", async () => {
    const x = await runLines([...BLOCK, "kótovat nic", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    const ex = sh.dc.items.filter((i) => i.id.startsWith("holeexit:"));
    expect(ex.map((i) => i.label)).toEqual(["poloha Díra 1 – X 63,86 (výstup osy díry se složeným úhlem)", "poloha Díra 1 – Y 48,48 (výstup osy díry se složeným úhlem)"]);
    expect(ex.every((i) => i.status === "missing")).toBe(true);
    expect(sh.dc.unchecked.join(" ")).not.toMatch(/složený úhel/);
  }, T);
  it("dokótovat doplní vstup i výstup – R8 úplná", async () => {
    const x = await runLines([...BLOCK, "výkres dokótovat", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    expect(sh.dc.items.filter((i) => i.id.startsWith("holeexit:")).every((i) => i.status === "ok")).toBe(true);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
  }, T);
});

describe("R4O1-11 – klín / kužel: úhel určený délkami je alternativní úplné okótování; úhel i délky = R18b ⚠", () => {
  const WEDGE = ['nový díl "Klín T20"', "skica XZ: čára 0 0 80 0 80 20 40 40 0 40 uzavřít", "vysunout 50", "výkres A3 na šířku pohledy přední,horní,levý"];
  const CONE = ['nový díl "Čep T21"', "skica XZ: čára 0 0 0 10 30 10 50 6 70 6 70 0 uzavřít", "rotovat osa X", "výkres A3 na šířku pohledy přední,levý"];
  const angAnn = (sh: { s: { annotations: readonly { type: string; kind?: string; id: string }[] } }) => sh.s.annotations.find((a) => a.type === "dim" && a.kind === "angle");
  it("klín okótovaný výškami a délkou (bez úhlu): úhel šikmé plochy splněn délkami, R8 úplná", async () => {
    // vlna 27: odvozený úhel (26,57°) s okrouhlými rohy kótuje list rovnou délkami – nic se nemaže ani nedoplňuje ručně
    const y = await runLines([...WEDGE, "výkres dokótovat", "výkres kontrola úplnosti"]);
    const sh = (await y.sheet())!;
    expect(angAnn(sh)).toBeUndefined();
    const q = sh.dc.items.find((i) => i.id.startsWith("brep:obl:"))!;
    expect(q.status).toBe("ok");
    expect(q.why).toBe("určeno délkami (alternativní okótování)");
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    expect(sh.dc.overdet ?? []).toHaveLength(0);
    expect(y.txt).not.toMatch(/chybí.*úhel šikmé plochy/);
  }, T);
  it("klín s úhlem i oběma výškami: předurčený rozměr → ⚠ R18b drawing.dim-chain-closed", async () => {
    const x = await runLines([...WEDGE, "výkres dokótovat", "výkres kóta úhel pohled přední 40 40 80 20 0 0 80 0", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    expect(sh.dc.overdet?.map((o) => o.ann)).toEqual([angAnn(sh)!.id]);
    expect(x.txt).toMatch(/uzavřený řetězec kót bez pomocné kóty v závorce \(R18b\): úhel šikmé plochy F\d+ – 26,57° od osy X – úhel je určen i délkami na listu/);
  }, T);
  it("kužel: dokótovat doplní průměry a polohy obou konců, úhel nepřidá (určen délkami) – R8 úplná, bez R18b", async () => {
    const x = await runLines([...CONE, "výkres dokótovat", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    expect(angAnn(sh)).toBeUndefined();
    expect(sh.dc.items.find((i) => i.id.startsWith("brep:cone:"))?.status).toBe("ok");
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    expect(sh.dc.overdet ?? []).toHaveLength(0);
  }, T);
  it("kužel s úhlem a polohou jednoho konce: druhý konec je dopočtený – R8 úplná; s oběma polohami ⚠ R18b", async () => {
    const x = await runLines([...CONE, "výkres dokótovat"]);
    const p30 = /(\w+) 30 \(poloha konce kužele F\d+ – X 30\)/.exec(x.txt)?.[1];
    expect(p30).toBeDefined();
    const ANG = "výkres kóta úhel pohled přední 30 10 50 6 0 0 70 0";
    const y = await runLines([...CONE, "výkres dokótovat", `výkres smazat ${p30}`, ANG, "výkres kontrola úplnosti"]);
    const sh = (await y.sheet())!;
    expect(sh.dc.items.filter((i) => i.id.startsWith("brep:conepos:")).every((i) => i.status === "ok")).toBe(true);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    expect(sh.dc.overdet ?? []).toHaveLength(0);
    const z = await runLines([...CONE, "výkres dokótovat", ANG, "výkres kontrola úplnosti"]);
    expect((await z.sheet())!.dc.overdet).toHaveLength(1);
    expect(z.txt).toMatch(/\(R18b\): úhel kužele F\d+ – vrcholový 22,62° \(sklon k ose 11,31°\) – úhel je určen i délkami na listu/);
  }, T);
});

describe("R4O1-12 – drážka pro pero na hřídeli: poloha souměrná k ose dílu, dokótovat neměří od hrany, která v místě není", () => {
  const SHAFT = (y: number) => [
    'nový díl "Hřídel T22"',
    "skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít",
    "rotovat osa X",
    `skica XY odsazení 15: drážka 30 8 v 58 ${y}`,
    "vysunout 4 odebrat obráceně",
    "výkres A3 na šířku pohledy přední,horní,levý",
  ];
  it("drážka souměrná k ose: poloha napříč je určena osou (bez kóty „16“ od siluety Ø40), R8 úplná", async () => {
    const x = await runLines([...SHAFT(0), "výkres dokótovat", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    const q = sh.dc.items.find((i) => /^skpos:.*:1$/.test(i.id))!;
    expect(q.label).toBe("poloha Vysunutí 1 – Y -4");
    expect(q.status).toBe("ok");
    expect(q.why).toBe("osa souměrnosti");
    expect(x.txt).not.toMatch(/\(poloha Vysunutí 1 – Y -4\)/);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
  }, T);
  it("drážka mimo osu: dokótovat kótuje polohu od povrchové přímky čepu Ø30 v místě drážky (14), ne od siluety Ø40 (19)", async () => {
    const x = await runLines([...SHAFT(3), "výkres dokótovat", "výkres kontrola úplnosti"]);
    const sh = (await x.sheet())!;
    expect(x.txt).toMatch(/\w+ 14 \(poloha Vysunutí 1 – Y -1\)/);
    expect(sh.dc.items.find((i) => /^skpos:.*:1$/.test(i.id))?.status).toBe("ok");
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
  }, T);
});

describe("R4O1-12 – kontrola listu: text kóty přeťatý čarou / šipkou jiné kóty je překryv; dokótovat ho obchází", () => {
  const T0 = { s: "16", size: 3.5, anchor: "middle" as const, layer: "dim" as const, u: "dim:a1" };
  const line = (a: [number, number], b: [number, number], u = "dim:a2"): Poly => ({ pts: [a, b], layer: "dim", u });
  it("geometrie: čára tělem písma = zásah; čára pod účařím, vlastní čára kóty a čára mimo kótu ne; svislý text; šipka", () => {
    const t = { ...T0, x: 100, y: 100 };
    expect(dimTextCrossings({ polys: [line([90, 98.5], [110, 98.5])], texts: [t] })).toHaveLength(1);
    expect(dimTextCrossings({ polys: [line([90, 100.3], [110, 100.3])], texts: [t] })).toHaveLength(0);
    expect(dimTextCrossings({ polys: [line([90, 98.5], [110, 98.5], "dim:a1")], texts: [t] })).toHaveLength(0);
    expect(dimTextCrossings({ polys: [{ pts: [[90, 98.5], [110, 98.5]], layer: "visible" }], texts: [t] })).toHaveLength(0);
    // svislý text (otočený o -90°): vodorovná čára přes jeho střed
    const v = { ...T0, x: 50, y: 50, rotate: -90 };
    expect(dimTextCrossings({ polys: [line([40, 50], [60, 50])], texts: [v] })).toHaveLength(1);
    expect(dimTextCrossings({ polys: [line([40, 46], [60, 46])], texts: [v] })).toHaveLength(0);
    const arrow: Poly = { pts: [[99.5, 98.5], [102.5, 98], [102.5, 99]], layer: "dim", fill: true, u: "dim:a3" };
    const h = dimTextCrossings({ polys: [arrow], texts: [t] });
    expect(h.map((x) => [x.by, x.arrow])).toEqual([["dim:a3", true]]);
    // Chytrá kóta (gen:dim:…) je také kóta
    expect(dimTextCrossings({ polys: [line([90, 98.5], [110, 98.5], "gen:dim:front:w")], texts: [t] })).toHaveLength(1);
  });
  it("hřídel: ruční kóta „16“ přes šipku jiné kóty → Překryvy na listu ≥ 1 (text kóty × čára jiné kóty), ne „0“", async () => {
    const x = await runLines([
      'nový díl "Hřídel T25"',
      "skica XZ: čára 0 0 0 10 30 10 30 8,5 33 8,5 33 15 83 15 83 20 98 20 98 12,5 140 12,5 140 0 uzavřít",
      "rotovat osa X",
      "skica XY odsazení 15: drážka 30 8 v 58 0",
      "vysunout 4 odebrat obráceně",
      "srazit 1,5 hrany -X kruhové",
      "výkres A3 na šířku pohledy přední,horní,levý",
      "výkres dokótovat",
      "výkres kóta svisle pohled horní 58 -4 58 4",
      "výkres kóta svisle pohled horní 58 -20 58 -4",
      // vlna 27: dokótování řady rovná mimo obrys, „16“ by se s nimi samo nepotkalo – kóta přes jeho text se vloží ručně
      "výkres kóta vodorovně pohled horní 33 -15 83 -15 odsazení -3",
      "výkres stav",
    ]);
    const sh = (await x.sheet())!;
    const ov = sheetOverlaps(withAnnotations(sh.res, sh.s.annotations));
    expect(ov.byKind["text-dim"]).toBeGreaterThanOrEqual(1);
    expect(ov.hits.some((h) => h.kind === "text-dim" && h.what.startsWith("„16“ × "))).toBe(true);
    expect(x.txt).toMatch(/Překryvy na listu: [1-9]\d* \([^)]*text kóty × čára jiné kóty/);
  }, T);
  it("plech s prolisem a lemem: dokótovat rozmístí kóty tak, že žádný text kóty nepřetíná čára jiné kóty – HOTOVO", async () => {
    const x = await runLines(['nový díl "Plech T26"', "skica XY: obdélník 100 60", "prvek sheet.base sketchId=$last t=2 r=1,5", "plech prolis 10 1,5 v 20 0", "plech lem díry 6 2 v -30 -15 dolů", "výkres A3 na šířku pohledy přední,horní", "výkres dokótovat", "výkres stav"]);
    const sh = (await x.sheet())!;
    const out = withAnnotations(sh.res, sh.s.annotations);
    expect(dimTextCrossings(out).map((h) => h.text.s)).toEqual([]);
    expect(sheetOverlaps(out).total).toBe(0);
    expect(x.txt).toMatch(/Překryvy na listu: 0/);
  }, T);
});

describe("R4O1-16 – kapsa zespodu: kóty v pohledu, kde je vidět (spodní), kóta na skryté hraně ⚠", () => {
  const POCKET = (views: string) => [
    'nový díl "Kapsa T23"',
    "kvádr 120 80 20",
    "skica XY: obdélník 50 30 v 45 35 zaoblení-rohů 5",
    "vysunout 8 odebrat",
    `výkres A3 na šířku pohledy ${views}`,
  ];
  it("s pohledem spodní: Chytré kóty i dokótovat kótují kapsu ve spodním pohledu, v horním nic, hloubka jednou – R8 úplná", async () => {
    const x = await runLines([...POCKET("přední,horní,spodní"), "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav"]);
    const sh = (await x.sheet())!;
    const dims = sh.s.annotations.filter((a) => a.type === "dim");
    expect(dims.filter((a) => a.view === "top")).toHaveLength(0);
    expect(dims.filter((a) => a.view === "bottom").length).toBeGreaterThanOrEqual(5);
    expect(x.txt).toMatch(/spodní: [^\n]*↧8/);
    // hloubka kapsy jen jednou (↧8), ne ještě „8“ v předním pohledu
    expect(x.txt).not.toMatch(/přední: [^\n]*\b8\b/);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    expect(sh.dc.hidden ?? []).toHaveLength(0);
  }, T);
  it("bez Chytrých kót (`kótovat nic`, GUI „Doplnit vše“): doplnění kótuje polohy kapsy a R5 ve spodním pohledu, ne na čárkovaných hranách horního", async () => {
    const x = await runLines([...POCKET("přední,horní,spodní"), "kótovat nic", "výkres dokótovat", "výkres kontrola úplnosti", "výkres stav"]);
    const sh = (await x.sheet())!;
    const dims = sh.s.annotations.filter((a) => a.type === "dim");
    // poloha kapsy X 20 / Y 20 a 4× R5: viditelné jen zespodu
    expect(dims.filter((a) => a.view === "bottom" && (a.kind === "radius" || a.kind === "horizontal" || a.kind === "vertical")).length).toBeGreaterThanOrEqual(3);
    expect(dims.some((a) => a.view === "bottom" && a.kind === "radius")).toBe(true);
    expect(dims.some((a) => a.view === "top" && a.kind === "radius")).toBe(false);
    expect(x.txt).toMatch(/spodní: [^\n]*4× R5/);
    expect(sh.dc.size.ok).toBe(sh.dc.size.total);
    expect(sh.dc.pos.ok).toBe(sh.dc.pos.total);
    // celkové rozměry zůstávají v horním pohledu (obrys dílu je tam vidět)
    expect(dims.filter((a) => a.view === "top").length).toBeGreaterThanOrEqual(2);
  }, T);
  it("ruční kóta na čárkované hraně horního pohledu, list má pohled spodní → ⚠ s odkazem na spodní pohled", async () => {
    const x = await runLines([...POCKET("přední,horní,spodní skryté ano"), "výkres kóta vodorovně pohled horní 20 50 70 50", "výkres kontrola úplnosti", "výkres stav"]);
    const sh = (await x.sheet())!;
    const man = sh.s.annotations.find((a) => a.type === "dim" && a.view === "top" && !a.auto)!;
    expect(man).toBeDefined();
    expect(sh.dc.hidden).toEqual([{ ann: man.id, view: "top", alt: "bottom" }]);
    expect(x.txt).toContain(`kóta ${man.id} na skryté (čárkované) hraně v pohledu horní – v pohledu spodní je hrana viditelná, kótujte tam`);
  }, T);
  it("bez pohledu spodní je kóta skryté hrany přípustná (výjimka návodu) – bez ⚠; viditelná hrana bez ⚠", async () => {
    const x = await runLines([...POCKET("přední,horní skryté ano"), "výkres kóta vodorovně pohled horní 20 50 70 50"]);
    expect((await x.sheet())!.dc.hidden ?? []).toHaveLength(0);
    expect(x.txt).not.toMatch(/na skryté \(čárkované\) hraně/);
    const y = await runLines([...POCKET("přední,horní,spodní skryté ano"), "výkres kóta vodorovně pohled horní 0 80 120 80"]);
    expect((await y.sheet())!.dc.hidden ?? []).toHaveLength(0);
  }, T);
});

describe("R4O1-20 – pravidlo strany plochy u dílu s více tělesy platí pro obálku aktivního tělesa", () => {
  it("příklad tupého svaru V z návodu projde bez ⚠ select.fallback a vybere čelo aktivní desky (x = 0)", async () => {
    const block = /```\n(nový díl Tupý spoj\n[\s\S]*?)```/.exec(AGENT_GUIDE)?.[1];
    expect(block).toBeDefined();
    const lines = block!.split("\n").map((l) => l.replace(/\s+#.*$/, "").trim()).filter(Boolean);
    expect(lines).toContain("svar tupý V 60 otupení 1 mezera 2 plocha +X");
    const x = await runLines(lines);
    expect(x.txt).not.toMatch(/plocha podle pravidla nenalezena/);
    expect(x.txt).not.toMatch(/select\.fallback/);
    const w = x.doc.features.find((f) => f.type === "ext" && f.ext === "weld.groove") as { body?: string; data: { faces: number[] } } | undefined;
    expect(w?.data.faces).toHaveLength(1);
    const kernel = await kernelOnce();
    // indexy ploch svaru patří jeho tělesu PŘED svarem (svar úpravu vyřízne a plochy přečísluje)
    expect(w!.body).toBe("Těleso 1");
    const t = (await kernel.topology({ ...x.doc, activeBody: w!.body, features: x.doc.features.slice(0, x.doc.features.indexOf(w as never)) }))!;
    const f = t.faces.find((q) => q.index === w!.data.faces[0])!;
    expect(f.normal![0]).toBeCloseTo(1, 6);
    expect(f.center![0]).toBeCloseTo(0, 6);
    expect(t.activeBbox?.[1][0]).toBeCloseTo(0, 6);
  }, T);
  it("pravidlo +X u druhého tělesa a u jediného tělesa: obálka tělesa, bez ⚠", async () => {
    const x = await runLines(['nový díl "Dvě desky T24"', "kvádr 100 200 10 v -100 0 0", "kvádr 100 200 10 v 2 0 0 nové", "skořepina 2 otevřít +X"]);
    expect(x.txt).not.toMatch(/plocha podle pravidla nenalezena/);
    const y = await runLines(['nový díl "Dvě desky T24"', "kvádr 100 200 10 v -100 0 0", "kvádr 100 200 10 v 2 0 0 nové", "těleso 1", "skořepina 2 otevřít +X"]);
    expect(y.txt).not.toMatch(/plocha podle pravidla nenalezena/);
  }, T);
});

describe("R4O1-21 – návod: úkos, složený úhel, pero na hřídeli, úhel určený délkami, skryté hrany v souladu s dokótovat", () => {
  it("návod popisuje postupy a nemá rozpor s kontrolou kót", () => {
    const g = AGENT_GUIDE.replace(/\s+/g, " ");
    // úkos: položka R8 (úhel + rozměr u základny), ne „nezkontrolováno“
    expect(g).toMatch(/\*\*úkos\*\* .*je položka `úhel úkosu 5° \(Vysunutí 1 · F3, F4, F5, F6\)`: úhlová kóta na kterékoli ploše úkosu .*\*\*a\*\* rozměr u základny/);
    expect(g).not.toMatch(/úkos \(`vysunout … úkos 2`, prvek Úkos\) a úprava svarových ploch tupého svaru \(V, ½V …\) – zůstávají/);
    // složený úhel: výstup osy ve dvou osách, ne „nezkontrolováno“
    expect(g).toMatch(/\*\*díra se složeným úhlem\*\* .*poloha Díra 1 – X 63,86 \(výstup osy díry se složeným úhlem\)/);
    expect(g).not.toMatch(/Nezkontrolováno \(ověří konstruktér\): díra šikmo ke všem třem osám/);
    // drážka pro pero na hřídeli: šířka souměrně k ose, hloubka t1 / d − t1, ne od siluety jiného osazení
    expect(g).toMatch(/\*\*drážka pro pero na hřídeli\*\* .*souměrně k ose čepu .*hloubka t1 od povrchu nebo d − t1 od protilehlé površky/);
    // úhel klínu / kužele určený délkami + R18b
    expect(g).toMatch(/\*\*Úhel určený délkami\*\* .*drawing\.dim-chain-closed.*úhel je určen i délkami na listu/);
    // skryté hrany: dokótovat kótuje v pohledu, kde je obrys vidět; ⚠ kóta na skryté hraně
    expect(g).toMatch(/\*\*Chytré kóty i `výkres dokótovat` kótují prvek v pohledu, kde je jeho obrys vidět\*\*/);
    expect(g).toMatch(/kóta a5 na skryté \(čárkované\) hraně v pohledu horní – v pohledu spodní je hrana viditelná/);
    // pravidlo strany u více těles (R4O1-20)
    expect(g).toMatch(/Pravidlo strany .* u dílu s více tělesy vybírá z ploch \*\*aktivního tělesa\*\*/);
  });
});
